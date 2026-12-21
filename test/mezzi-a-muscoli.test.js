// Un giro in bici o a piedi e' una tratta del viaggio come le altre, ma con un
// mezzo che fin qui non esisteva. I mezzi vivono in quattro posti diversi - due
// nel browser, uno sul server, e l'elenco delle durate - e **il posto che conta
// e' quello sul server**: li' un mezzo sconosciuto non da' errore, viene
// riscritto in «camper» e salvato cosi'. Il guasto e' silenzioso: la tappa si
// salva, la pagina non protesta, e il giro in bici diventa un pezzo di strada
// percorsa in camper, coi suoi chilometri dentro i totali del gasolio.
//
// Queste prove non guardano che le parole «bici» e «piedi» compaiano nei file:
// **estraggono le due tabelle e il filtro dal sorgente e li eseguono**, perche'
// una voce scritta male o messa nella tabella sbagliata passerebbe qualunque
// ricerca di parole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const server = leggi('../src/routes/trips.js');
const browser = leggi('../public/app.js');

// Prende una dichiarazione `const NOME = ...;` dal sorgente, dall'inizio fino
// al punto e virgola che la chiude davvero: contando parentesi e graffe, e
// saltando quello che sta dentro una stringa.
function dichiarazione(src, nome) {
  const re = new RegExp('^(?:export )?const ' + nome + ' = ', 'm');
  const m = re.exec(src);
  assert.ok(m, 'manca la dichiarazione di ' + nome);
  let i = m.index, prof = 0, virg = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (virg) { if (c === '\\') i++; else if (c === virg) virg = null; continue; }
    if (c === '"' || c === "'" || c === '`') { virg = c; continue; }
    if ('({['.includes(c)) prof++;
    else if (')}]'.includes(c)) prof--;
    else if (c === ';' && prof === 0) return src.slice(m.index, i + 1).replace(/^export /, '');
  }
  assert.fail('non trovo la fine di ' + nome);
}

// Le dichiarazioni estratte, eseguite insieme: quello che torna e' il valore
// vero, non una copia scritta a mano nella prova.
function esegui(src, nomi) {
  const corpo = nomi.map(n => dichiarazione(src, n)).join('\n');
  return new Function(corpo + '\nreturn {' + nomi.join(', ') + '};')();
}

const SRV = esegui(server, ['MEZZI', 'mezzoValido', 'A_MUSCOLI']);
const WEB = esegui(browser, ['MEZZI', 'MEZZO_ICONA', 'DURATA_MEZZO', 'A_MUSCOLI']);

test('bici e piedi sono mezzi veri, anche per il server', () => {
  assert.ok(SRV.MEZZI.bici, 'il server non conosce la bici');
  assert.ok(SRV.MEZZI.piedi, 'il server non conosce i piedi');
  assert.equal(SRV.mezzoValido('bici'), 'bici');
  assert.equal(SRV.mezzoValido('piedi'), 'piedi');
});

test('non generano una spesa: non hanno un biglietto', () => {
  assert.equal(SRV.MEZZI.bici.categoria, undefined);
  assert.equal(SRV.MEZZI.piedi.categoria, undefined);
});

test('un mezzo che non esiste resta camper', () => {
  assert.equal(SRV.mezzoValido('monopattino'), 'camper');
  assert.equal(SRV.mezzoValido(''), 'camper');
  assert.equal(SRV.mezzoValido(null), 'camper');
});

// Review Focus 1: il guasto silenzioso. Il salvataggio di una tappa passa il
// mezzo da `mezzoValido`, quindi se quello lascia passare «bici» la tappa resta
// in bici; prima di questa attivita' tornava «camper» senza dirlo.
test('la tappa salvata prende il mezzo da mezzoValido', () => {
  assert.match(dichiarazione(server, 'datiMezzo'), /mezzo: mezzoValido\(b\?\.mezzo\)/);
  assert.equal(SRV.mezzoValido('bici'), 'bici');
});

test('il browser li conosce in tutt\'e tre le tabelle', () => {
  for (const m of ['bici', 'piedi']) {
    assert.ok(WEB.MEZZI[m], 'MEZZI non ha ' + m);
    assert.ok(WEB.MEZZO_ICONA[m], 'MEZZO_ICONA non ha ' + m);
    assert.ok(WEB.DURATA_MEZZO[m], 'DURATA_MEZZO non ha ' + m);
  }
});

// Una durata «di guida» su un giro a piedi e' il genere di bugia tranquilla che
// questo progetto non vuole: resta plausibile e non e' piu' vera.
test('la durata non si guida ne si naviga', () => {
  assert.equal(WEB.DURATA_MEZZO.bici, 'di pedalata');
  assert.equal(WEB.DURATA_MEZZO.piedi, 'di cammino');
});

// Chi e' a muscoli deve saperlo tutt'e due le parti, perche' i conti stanno sul
// server e il disegno nel browser, e non c'e' un modulo in comune fra i due.
test('bici e piedi sono i mezzi a muscoli, da tutt\'e due le parti', () => {
  for (const A of [SRV.A_MUSCOLI, WEB.A_MUSCOLI]) {
    assert.ok(A.has('bici'));
    assert.ok(A.has('piedi'));
    assert.equal(A.has('camper'), false);
    assert.equal(A.has('traghetto'), false);
    assert.equal(A.size, 2);
  }
});

// Un mezzo a muscoli che non sta fra i mezzi veri sarebbe un elenco che parla
// di qualcuno che non esiste.
test('ogni mezzo a muscoli e anche un mezzo', () => {
  for (const m of SRV.A_MUSCOLI) {
    assert.ok(SRV.MEZZI[m], m + ' e a muscoli ma non e un mezzo del server');
    assert.ok(WEB.MEZZI[m], m + ' e a muscoli ma non e un mezzo del browser');
  }
});
