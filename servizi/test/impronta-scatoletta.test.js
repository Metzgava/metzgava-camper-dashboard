// Che codice sta girando in camper.
//
// **Nasce dal 02/12/2026.** Per cinque ore il guasto e' stato cercato in
// produzione, nel cloud di Bluetti e nelle regole di scelta della fonte. Era
// invece sulla scatoletta: la copia di `agente.py` in camper era stata presa
// **cinque minuti prima** della correzione che serviva, e nessuna parte del
// sistema sapeva dirlo. Prove verdi, commit in produzione, pagina che
// risponde, «dati di adesso»: tutto vero, e il camper girava codice di sette
// ore prima.
//
// Adesso la scatoletta dichiara l'impronta del codice che sta eseguendo, e
// qui si confronta con quella che ci si aspetta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { impronta, confronta, ATTESA } from '../src/lib/impronta-scatoletta.js';

const file = {
  'agente.py': 'aaaaaaaaaaaa',
  'blink.py': 'bbbbbbbbbbbb',
  'bluetti_registri.py': 'cccccccccccc',
  'collegamenti.py': 'dddddddddddd',
  'impronta_codice.py': 'eeeeeeeeeeee',
  'quando_bluetti.py': 'ffffffffffff',
  'terze-parti/encryption.py': 'gggggggggggg',
};
const invio = (x = {}) => ({ quando: new Date(), impronta: { impronta: impronta(file), file }, ...x });

// ---------------------------------------------------------------------------
// Il valore d'oro: i due linguaggi devono comporre allo stesso modo
// ---------------------------------------------------------------------------

test('la composizione combacia con quella di Python, cifra per cifra', () => {
  // **La prova piu' importante del file.** L'impronta la calcola Python sulla
  // scatoletta e la confronta Node qui. Se le due composizioni divergono anche
  // di un byte, la pagina direbbe «la scatoletta e' indietro» **per sempre**,
  // cioe' questa rete di sicurezza diventerebbe rumore -- e un allarme che
  // suona sempre si impara a ignorare.
  //
  // Questo valore e' uscito da `scatoletta/impronta_codice.py` su un ingresso
  // fisso. Non si aggiorna: se diventa rosso, e' Node che ha cambiato idea.
  const oro = { 'a.py': 'bf0ec3694e12', 'b/c.py': '458a4770df2b', 'z.py': null };
  assert.equal(impronta(oro), '1004585395');
});

test('un file che manca non e’ un file vuoto', () => {
  // La distinzione sta un piano sotto, dove si guardano i byte: un file vuoto
  // ha un'impronta vera (lo sha256 del nulla), un file che manca non ce l'ha.
  // Qui si chiude l'anello, perche' `impronta()` vede solo le impronte.
  const vuoto = createHash('sha256').update(Buffer.alloc(0)).digest('hex').slice(0, 12);
  assert.notEqual(impronta({ 'a.py': null }), impronta({ 'a.py': vuoto }));
});

test('l’ordine con cui arrivano i file non cambia l’impronta', () => {
  const rovescio = Object.fromEntries(Object.entries(file).reverse());
  assert.equal(impronta(file), impronta(rovescio));
});

test('il nome entra nell’impronta', () => {
  // Due file che si scambiano il contenuto devono dare impronte diverse.
  assert.notEqual(impronta({ 'a.py': 'uno', 'b.py': 'due' }),
                  impronta({ 'a.py': 'due', 'b.py': 'uno' }));
});

// ---------------------------------------------------------------------------
// Il verdetto
// ---------------------------------------------------------------------------

test('stesse impronte: allineata', () => {
  assert.equal(confronta(invio(), { impronta: impronta(file), file }).stato, 'allineata');
});

test('un file diverso: indietro, e si dice QUALE', () => {
  // Dire soltanto «indietro» lascerebbe dove ero stasera: a confrontare file
  // a mano con `shasum`. Il nome del file e' la meta' utile della risposta.
  const atteso = { file: { ...file, 'agente.py': '000000000000' } };
  atteso.impronta = impronta(atteso.file);
  const r = confronta(invio(), atteso);
  assert.equal(r.stato, 'indietro');
  assert.deepEqual(r.diversi, ['agente.py']);
});

test('piu’ file diversi si elencano tutti, in ordine', () => {
  const atteso = { file: { ...file, 'agente.py': '0', 'blink.py': '0' } };
  atteso.impronta = impronta(atteso.file);
  assert.deepEqual(confronta(invio(), atteso).diversi, ['agente.py', 'blink.py']);
});

test('un file che la scatoletta non ha e’ un file diverso', () => {
  const zoppo = { ...file };
  delete zoppo['blink.py'];
  const r = confronta(invio({ impronta: { impronta: impronta(zoppo), file: zoppo } }),
                      { impronta: impronta(file), file });
  assert.equal(r.stato, 'indietro');
  assert.ok(r.diversi.includes('blink.py'));
});

test('nessun invio ancora: non so, e non si afferma niente', () => {
  // Dopo un riavvio del server, per un paio di minuti non si sa. Non e'
  // «indietro»: e' «non lo so», che e' un'altra cosa e va detta cosi'.
  const r = confronta(null, { impronta: impronta(file), file });
  assert.equal(r.stato, 'non_so');
  assert.equal(r.diversi.length, 0);
});

test('un invio SENZA impronta e’ «indietro», non «non so»', () => {
  // **Il caso che conta davvero.** Una scatoletta cosi' vecchia da non
  // conoscere questa funzione non manda niente: trattarlo come «non so» e
  // tacere vorrebbe dire che proprio la versione piu' vecchia -- quella che
  // questa rete di sicurezza esiste per trovare -- passa inosservata.
  const r = confronta({ quando: new Date(), impronta: null },
                      { impronta: impronta(file), file });
  assert.equal(r.stato, 'muta');
});

test('un invio con un’impronta malfatta non fa esplodere niente', () => {
  for (const rotta of [{}, { file: null }, { file: 'ciao' }, { file: [] }]) {
    const r = confronta({ quando: new Date(), impronta: rotta },
                        { impronta: impronta(file), file });
    assert.ok(['muta', 'indietro'].includes(r.stato), `stato: ${r.stato}`);
  }
});

// ---------------------------------------------------------------------------
// L'attesa non deve marcire
// ---------------------------------------------------------------------------

test('l’impronta attesa combacia con i file veri della scatoletta', () => {
  // **Questa prova e' il cuore della riparazione.** Un elenco scritto a mano
  // che nessuno aggiorna e' esattamente il guasto del 02/12: la correzione
  // c'era, e non era salita. Qui, se qualcuno tocca un file della scatoletta
  // e non rigenera l'attesa, questa prova diventa rossa e lo dice.
  //
  // Per rigenerarla: `node strumenti/impronta-scatoletta.mjs`
  const dove = new URL('../../scatoletta/', import.meta.url);
  const vero = {};
  for (const nome of Object.keys(ATTESA.file)) {
    let byte = null;
    try { byte = readFileSync(new URL(nome, dove)); } catch { byte = null; }
    vero[nome] = byte === null ? null
      : createHash('sha256').update(byte).digest('hex').slice(0, 12);
  }
  assert.deepEqual(vero, ATTESA.file,
    'l’impronta attesa e’ stantia: rigenerala con «node strumenti/impronta-scatoletta.mjs»');
  assert.equal(impronta(vero), ATTESA.impronta);
});

// ---------------------------------------------------------------------------
// In pagina
// ---------------------------------------------------------------------------

test('la rotta dello stato porta il verdetto alla pagina', () => {
  const rotta = readFileSync(new URL('../src/routes/stato.js', import.meta.url), 'utf8');
  assert.match(rotta, /^ {4}scatoletta_codice: confronta\(ultimoInvio\(\)\)/m,
    'il verdetto non e’ una chiave di primo livello: la pagina non lo vede');
});

test('la porta della scatoletta si ricorda quel che le viene dichiarato', () => {
  const porta = readFileSync(new URL('../src/routes/ingresso.js', import.meta.url), 'utf8');
  assert.match(porta, /segnaInvio\(req\.body\?\.impronta \?\? null\)/,
    'la porta non registra l’impronta dichiarata');
});

test('la pagina tace quando va bene, e parla quando la scatoletta e’ muta', () => {
  // Una riga verde «tutto a posto» a ogni apertura diventa arredamento, e
  // l'arredamento non si legge piu'. Ma «muta» deve parlare: e' il caso per
  // cui tutto questo esiste.
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /c\.stato === 'allineata' \|\| c\.stato === 'non_so'\) return ''/);
  assert.match(app, /c\.stato === 'muta'/);
  // L'ancora e' cambiata il 30/12/2026, non la pretesa: la fascia non si
  // disegna piu' in ogni stanza ma **solo su Adesso**, percio' nel guscio c'e'
  // `h.startsWith('#/adesso') ? fasciaCodice() : ''` al posto della chiamata
  // nuda. Che compaia dove deve e non dove non deve lo prova
  // `avvisi-e-tendine.test.js`, eseguendo `guscio` per davvero.
  const guscio = app.slice(app.indexOf('function guscio('));
  assert.match(guscio.slice(0, 1200), /fasciaCodice\(\)/,
    'la fascia non e’ disegnata da nessuna parte');
});
