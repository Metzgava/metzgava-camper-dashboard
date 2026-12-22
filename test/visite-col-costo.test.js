// Una visita costa, e sa di che giorno e'.
//
// Disegno: docs/superpowers/specs/2026-12-22-maturita-spunta-e-contrasto-design.md
//
// **Chiesto dal proprietario il 22/12/2026**: «le soste e le visite devono
// avere le opzioni che ci sono in quelle dei viaggi gia' chiusi». Un posto da
// vedere non aveva costo: il biglietto del castello non si poteva scrivere dove
// stava il castello, e finiva fra le spese staccato dal posto a cui si
// riferiva -- o non ci finiva affatto.
//
// Col costo serve anche il giorno. Senza, una visita del 2027 nascerebbe con
// una spesa datata oggi, matura subito: il rovescio esatto della regola dei
// totali. E «Fissa la partenza» scrive la data anche sulle visite -- che la
// prima apertura della scheda cancellava, perche' la scheda non la mostrava.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { campiSosta, campiDaAzzerare } = esegui(app, ['campiSosta', 'campiDaAzzerare'], {});

test('una visita ha il costo e il giorno, non le notti n\u00e9 gli orari', () => {
  assert.deepEqual(campiSosta('da_vedere'), { notti: false, orari: false, costo: true, data: true });
});

test('una sosta dove si dorme ha tutto', () => {
  assert.deepEqual(campiSosta('camping'), { notti: true, orari: true, costo: true, data: true });
  assert.deepEqual(campiSosta('area_sosta'), { notti: true, orari: true, costo: true, data: true });
});

test('un tipo che non si conosce chiede tutto', () => {
  // Nascondere i campi di una cosa che non si sa che cos'e' vorrebbe dire
  // perdere quello che ci si era scritto.
  assert.deepEqual(campiSosta('qualcosa_di_nuovo'), { notti: true, orari: true, costo: true, data: true });
});

test('salvando, una visita non perde la sua data', () => {
  assert.deepEqual(campiDaAzzerare('da_vedere').sort(),
    ['arrival_time', 'departure_time', 'to_date'].sort());
  assert.ok(!campiDaAzzerare('da_vedere').includes('from_date'),
    'la data d\u2019arrivo di una visita non si cancella salvando');
  assert.ok(!campiDaAzzerare('da_vedere').includes('cost'),
    'il costo di una visita non si cancella salvando');
  assert.deepEqual(campiDaAzzerare('camping'), []);
});

test('la scheda azzera quello che non mostra, e solo quello', () => {
  const i = app.indexOf('const fd = Object.fromEntries(new FormData(e.target));');
  const j = app.indexOf('const corpo =', i);
  assert.ok(i > 0 && j > i, 'il salvataggio della sosta non si trova piu\u2019');
  const pezzo = app.slice(i, j);
  assert.ok(/campiDaAzzerare/.test(pezzo), 'la cancellazione non passa dalla regola');
  assert.ok(!/fd\.from_date = ''/.test(pezzo), 'la data d\u2019arrivo si cancella ancora a mano');
});

test('la scheda non promette piu\u2019 che una visita non costa', () => {
  const i = app.indexOf('id="riga-da-vedere"');
  const j = app.indexOf('</div>', i);
  assert.ok(i > 0 && j > i, 'la riga di spiegazione non si trova piu\u2019');
  const pezzo = app.slice(i, j);
  assert.ok(!/niente costo/.test(pezzo), 'la spiegazione e\u2019 diventata una bugia');
  assert.ok(/niente notti/.test(pezzo), 'non dice piu\u2019 cosa manca davvero');
});

test('per una visita resta in vista il giorno, non gli orari', () => {
  const i = app.indexOf('const secondoIlTipo = ');
  const j = app.indexOf('tipo.onchange', i);
  assert.ok(i > 0 && j > i, 'secondoIlTipo non si trova piu\u2019');
  const pezzo = app.slice(i, j);
  assert.ok(/c\.data/.test(pezzo), 'la riga delle date non guarda il campo nuovo');
  assert.ok(/cella-partenza|cella-ora/.test(pezzo),
    'gli orari e la partenza non si nascondono uno per uno: o c\u2019\u00e8 tutto o non c\u2019\u00e8 niente');
});
