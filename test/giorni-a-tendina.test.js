// I giorni a tendina.
//
// Disegno: docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md
//
// Per mettere una tappa al giorno 13 bisognava battere «13» in una finestrella,
// e per sapere che giorno fosse il 13 bisognava contare a mano dalla partenza.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { giorniPerTendina } = esegui(app, ['giorniPerTendina'], {
  iso: d => (typeof d === 'string' ? d.slice(0, 10) : new Date(d).toISOString().slice(0, 10)),
  fdate: d => new Date(d).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }),
});

// Il numero da solo non dice niente, la data da sola non si lega alle soste,
// che vanno a numero: vanno insieme.
test('il giorno porta con se\u2019 la sua data', () => {
  const v = giorniPerTendina({ start_date: '2027-05-08' }, 3);
  assert.deepEqual(v.map(x => x.giorno), [1, 2, 3]);
  assert.match(v[0].etichetta, /^giorno 1 \u00b7 /);
  assert.ok(v[0].etichetta.includes('8'));
  assert.ok(v[1].etichetta.includes('9'), 'il giorno 2 non e\u2019 il giorno dopo');
});

// Un viaggio in costruzione spesso non ha ancora una data di partenza: li' il
// numero va da solo, non accompagnato da «Invalid Date».
test('senza partenza restano i numeri nudi', () => {
  const v = giorniPerTendina({ start_date: null }, 2);
  assert.deepEqual(v.map(x => x.etichetta), ['giorno 1', 'giorno 2']);
});

test('almeno un giorno c\u2019e\u2019 sempre, anche se nessuno l\u2019ha ancora numerato', () => {
  assert.equal(giorniPerTendina({ start_date: null }, 0).length >= 1, true);
});

// Il 29 marzo 2027 in Europa si va avanti di un'ora. Sommando giorni a
// mezzanotte locale, la notte del cambio sparisce un giorno e tutti quelli
// dopo scalano: il viaggio di Scozia parte l'8 maggio e ne ha trenta.
test('il cambio dell\u2019ora non fa sparire un giorno', () => {
  const v = giorniPerTendina({ start_date: '2027-03-27' }, 4);
  assert.ok(v[1].etichetta.includes('28'), 'il giorno 2 non e\u2019 il 28');
  assert.ok(v[2].etichetta.includes('29'), 'il giorno 3 non e\u2019 il 29: l\u2019ora legale ne ha mangiato uno');
  assert.ok(v[3].etichetta.includes('30'));
});

test('la tendina ha preso il posto della finestrella', () => {
  // `data-giorno-quale`: da quando il calendario sta anche nella
  // pianificazione, `data-giorno` da solo trova prima le sue celle.
  const i = app.indexOf('data-giorno-quale]');
  const corpo = app.slice(i, i + 1200);
  assert.ok(!/promptDlg\('\u{1F4C5} Che giorno/u.test(corpo), 'si batte ancora un numero a mano');
  assert.match(corpo, /giorniPerTendina/, 'la tendina non usa l\u2019elenco dei giorni');
  assert.match(app, /nessun giorno/, 'non si pu\u00f2 pi\u00f9 togliere il numero');
});
