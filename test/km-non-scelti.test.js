// Una tappa messa da parte esce da tutti i conti.
//
// Disegno: docs/superpowers/specs/2026-12-22-maturita-spunta-e-contrasto-design.md
//
// **Chiesto dal proprietario il 22/12/2026**: «si alla frase e che toglie anche
// i km». Togliere la spunta non e' un promemoria: la tappa resta scritta, con i
// suoi chilometri e le sue note, ma esce dai totali, dalla mappa in chiaro, dal
// filmato e dal preventivo. E' il modo di tenere due strade per lo stesso
// giorno senza che il totale le sommi tutte e due.
//
// La scelta e la maturita' sono due domande diverse. La maturita' e' una
// domanda sul tempo, e dentro al viaggio non si applica: l'itinerario e'
// l'itinerario, e dire quanto sara' lungo e' il mestiere di quella pagina. La
// scelta e' una domanda su cosa fa parte del viaggio, e vale dappertutto --
// anche dentro un viaggio concluso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';
import { SOLO_TAPPE_SCELTE } from '../src/lib/viaggi-maturi.js';
import { tappaScelta } from '../src/lib/tappe.js';

const app = sorgente('public/app.js');

// La domanda vera di questa prova e' «**ogni** somma passa dalla regola?», e
// per rispondere bisogna guardare le somme una per una.
//
// La prima versione chiedeva soltanto che il frammento comparisse **da
// qualche parte nel file**: trips.js lo nomina cinque volte, quindi restava
// verde anche con una somma scoperta -- ed era scoperta davvero, quella del
// riepilogo per periodo, trovata dalla revisione finale. Una prova che vede
// una citazione invece di una condizione non prova niente.
const sommeDiKm = src => {
  const fuori = [];
  for (let i = src.indexOf('sum(distance_km'); i >= 0; i = src.indexOf('sum(distance_km', i + 1)) {
    // La query a cui la somma appartiene: se sta dentro una sottoquery fra
    // parentesi, si chiude con la sua; se no, finisce col pezzo di SQL.
    const apre = src.lastIndexOf('(SELECT', i);
    const inizio = apre >= 0 && src.slice(apre, i).indexOf('`') < 0 ? apre : src.lastIndexOf('`', i);
    let fine = src.indexOf('`', i);
    if (inizio === apre) {
      let liv = 0;
      for (let j = apre; j < src.length; j++) {
        if (src[j] === '(') liv++;
        else if (src[j] === ')' && --liv === 0) { fine = j; break; }
      }
    }
    fuori.push(src.slice(inizio, fine));
  }
  return fuori;
};

test('ogni somma di chilometri passa dalla regola della scelta', () => {
  let trovate = 0;
  // Due pagine che sommano in due modi danno due numeri, e uno dei due e' falso.
  // `preventivo.js` e' nell'elenco dal 23/12/2026: la somma dei chilometri del
  // preventivo e' traslocata li' dentro quando il carico di un viaggio ha
  // avuto bisogno del budget. Una somma che cambia file senza che questa prova
  // la segua e' una somma che torna scoperta in silenzio.
  for (const f of ['src/routes/trips.js', 'src/routes/pianifica.js', 'src/lib/preventivo.js']) {
    const somme = sommeDiKm(sorgente(f));
    trovate += somme.length;
    const scoperte = somme.filter(s => !/SOLO_TAPPE_SCELTE/.test(s))
      .map(s => s.replace(/\s+/g, ' ').slice(0, 90));
    assert.deepEqual(scoperte, [], f + ': queste somme contano anche le tappe messe da parte');
  }
  // Il conto si fa sul totale, non file per file: una somma puo' cambiare file
  // - il preventivo l'ha fatto - e pretenderla in ognuno vorrebbe dire che un
  // trasloco legittimo fa fallire la prova. Che la regex funzioni ancora lo
  // dimostra la prova qui sotto, su un pezzo di codice finto.
  assert.ok(trovate, 'non trovo piu\u2019 nessuna somma in nessuno di quei file');
});

test('la prova si accorgerebbe di una somma scoperta', () => {
  // Il guardiano guardato: tolta la regola da una somma, la prova deve
  // accorgersene. Senza questo, basta una regex troppo larga per tornare
  // verdi senza garantire niente.
  const finto = 'q(`SELECT coalesce(sum(distance_km),0) FROM legs WHERE trip_id=$1`)';
  const somme = sommeDiKm(finto);
  assert.equal(somme.length, 1, 'la somma non si trova nemmeno');
  assert.ok(!/SOLO_TAPPE_SCELTE/.test(somme[0]), 'una somma senza regola passerebbe per buona');
});

test('una tappa messa da parte resta fuori anche a viaggio concluso', () => {
  // Le due regole si incrociano: la scelta vince sulla maturita'.
  assert.ok(!/closed/.test(SOLO_TAPPE_SCELTE),
    'il frammento della scelta non ha uscite di sicurezza: una tappa tolta e\u2019 tolta');
  assert.ok(/legs\.scelta/.test(SOLO_TAPPE_SCELTE));
});

test('la regola in JavaScript dice la stessa cosa di quella in SQL', () => {
  // Una tappa che non ha mai sentito parlare della colonna (CarLock, un vecchio
  // viaggio letto prima della migrazione) e\u2019 scelta: il database la
  // preimposta a s\u00ec, e il programma deve dire lo stesso.
  assert.equal(tappaScelta({ scelta: true }), true);
  assert.equal(tappaScelta({ scelta: false }), false);
  assert.equal(tappaScelta({}), true);
  assert.equal(tappaScelta(null), true);
});

test('il gasolio corretto a mano non si butta quando togli la spunta', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf('async function syncFuelExpense');
  const j = src.indexOf('\n}', src.indexOf('DELETE FROM expenses', i));
  assert.ok(i > 0 && j > i, 'syncFuelExpense non si trova piu\u2019');
  const pezzo = src.slice(i, j);
  assert.ok(/scelta|tappaScelta/.test(pezzo), 'una tappa non scelta deve perdere il gasolio automatico');
  assert.ok(/NOT edited/.test(pezzo),
    'dentro una spesa corretta a mano c\u2019\u00e8 un importo speso davvero');
});

test('anche il pedaggio se ne va, e con la stessa salvaguardia', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf('export async function syncTollExpense');
  const j = src.indexOf('const s = await getSettings();', i);
  assert.ok(i > 0 && j > i, 'syncTollExpense non si trova piu\u2019');
  const pezzo = src.slice(i, j);
  assert.ok(/scelta|tappaScelta/.test(pezzo), 'una tappa non scelta deve perdere il pedaggio stimato');
  assert.ok(/!ex\.edited/.test(pezzo), 'un pedaggio scritto a mano non si butta');
});

test('una tappa non scelta si disegna come una strada ancora da scegliere', () => {
  // Estratti anche i due colori: cos\u00ec la prova legge i valori veri, non quelli
  // che le avrei passato io.
  const { stileTratta } = esegui(app, ['tappaScelta', 'COLORE_MESSA_DA_PARTE', 'TRATTO_MESSA_DA_PARTE', 'stileTratta'], {
    inCamper: () => true, aMuscoli: () => false, stradaDedotta: () => false,
    COLORE_CAMPER: '#0f766e', COLORE_MEZZO: {}, COLORE_ALTRI_MEZZI: '#6366f1',
    TRATTO_A_MUSCOLI: '6 4', TRATTO_RICOSTRUITO: '2 7', mezzoDi: () => 'camper',
  });
  const messa = stileTratta({ mezzo: 'camper', scelta: false });
  assert.equal(messa.dashArray, '8 7', 'lo stesso tratto delle strade fuori mappa: vuol dire la stessa cosa');
  assert.equal(messa.color, '#64748b');
  assert.notEqual(stileTratta({ mezzo: 'camper', scelta: true }).color, '#64748b');
});

test('il filmato salta le tappe messe da parte', () => {
  const i = app.indexOf('const tratteDelFilmato =');
  const j = app.indexOf('\n\n', i);
  assert.ok(i > 0 && j > i, 'tratteDelFilmato non si trova piu\u2019');
  assert.ok(/tappaScelta/.test(app.slice(i, j)),
    'il filmato si fermerebbe su una strada che non si e\u2019 scelta');
});

// Trovato dalla revisione finale, sulla tappa 5 del database di prova (un
// traghetto da 180,50 EUR): mettendola da parte i suoi chilometri sparivano
// dal viaggio, ma i 180,50 EUR restavano nel totale. Due traghetti messi a
// confronto per lo stesso giorno sono proprio il caso: i chilometri ne
// contavano uno, il totale li sommava tutti e due.
//
// Il disegno nominava «il gasolio e i pedaggi automatici», ma la tariffa e'
// della stessa famiglia -- spesa automatica della tappa, stessa salvaguardia
// «edited» -- e lasciarla dentro da' un totale che nessuno sa spiegare.
test('anche la tariffa se ne va, e con la stessa salvaguardia', () => {
  const rotte = sorgente('src/routes/trips.js');
  const i = rotte.indexOf('async function syncTariffaSpesa');
  const j = rotte.indexOf('\n}', i);
  assert.ok(i > 0 && j > i, 'la tariffa automatica non si trova piu\u2019');
  const corpo = rotte.slice(i, j);
  assert.ok(/tappaScelta\(leg\)/.test(corpo),
    'la tariffa resta nel totale anche quando la tappa e\u2019 messa da parte');
  assert.ok(/!ex\.edited|NOT edited/.test(corpo),
    'una tariffa corretta a mano e\u2019 un importo pagato davvero: non si cancella');
});
