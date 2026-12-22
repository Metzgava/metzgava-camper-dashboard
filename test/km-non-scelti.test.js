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

test('ogni somma di chilometri passa dalla regola della scelta', () => {
  // Due pagine che sommano in due modi danno due numeri, e uno dei due e' falso.
  for (const f of ['src/routes/trips.js', 'src/routes/pianifica.js']) {
    const src = sorgente(f);
    assert.ok(/sum\(distance_km\)|distance_km, mezzo FROM legs|distance_km/.test(src), f + ': non trovo piu\u2019 le somme');
    assert.ok(/SOLO_TAPPE_SCELTE|tappaScelta/.test(src), f + ': le somme non passano dalla regola');
  }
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
