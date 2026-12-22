// La sosta scelta in chiaro, le riserve dietro una fisarmonica.
//
// Disegno: docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md
//
// Un giorno con un posto scelto e quattro riserve occupava cinque righe
// uguali. Su trenta giorni fanno centocinquanta righe, e per arrivare al
// giorno dopo bisogna scorrere quattro posti dove non si e' dormito.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { raggruppaSoste } = esegui(app, ['quandoSta', 'giornoDelGruppo', 'raggruppaSoste']);
const s = (id, giorno, alternativa) => ({ id, giorno, alternativa });

test('le riserve stanno dietro alla sosta del loro giorno', () => {
  const g = raggruppaSoste([s(1, 3, false), s(2, 3, true), s(3, 3, true)]);
  assert.equal(g.length, 1);
  assert.equal(g[0].principale.id, 1);
  assert.deepEqual(g[0].alternative.map(x => x.id), [2, 3]);
});

// Scozia giorno 13 ha due varianti: la terraferma e Skye, ciascuna con le sue
// quattro riserve. Mescolarle direbbe «altre 8 qui vicino» di posti che
// stanno a centoventi chilometri l'uno dall'altro.
test('due varianti nello stesso giorno restano due gruppi', () => {
  const g = raggruppaSoste([s(56, 13, false), s(57, 13, true), s(105, 13, false), s(106, 13, true)]);
  assert.deepEqual(g.map(x => x.principale.id), [56, 105]);
  assert.deepEqual(g.map(x => x.alternative.map(a => a.id)), [[57], [106]]);
});

// Una riserva il cui posto principale sta in un'altra variante non ha nessuno
// dietro cui nascondersi: resta in chiaro, perche' nasconderla la farebbe
// sparire. Non e' un caso di scuola: e' la riserva del giorno 14 in terraferma
// del viaggio di Scozia, rimasta li' quando si e' scelta la variante di Skye.
test('una riserva senza il suo principale resta in chiaro', () => {
  const g = raggruppaSoste([s(1, 13, false), s(65, 14, true), s(110, 14, false)]);
  assert.deepEqual(g.map(x => x.principale && x.principale.id), [1, null, 110]);
  assert.deepEqual(g[1].alternative.map(x => x.id), [65]);
});

// Le soste arrivano in ordine di data e di id. Una riserva aggiunta dopo - dal
// programma, che e' il modo normale - prende un id piu' alto e finisce in fondo
// all'elenco, lontanissima dal suo posto scelto. Deve ritrovarlo lo stesso: a
// guardare solo il gruppo appena aperto, ogni riserva aggiunta dall'interfaccia
// resterebbe in chiaro per sempre. Visto in locale, non in teoria.
test('una riserva aggiunta dopo ritrova il suo posto', () => {
  const g = raggruppaSoste([s(186, 4, false), s(187, null, false), s(188, null, false), s(189, 4, true)]);
  assert.equal(g.length, 3);
  assert.equal(g[0].principale.id, 186);
  assert.deepEqual(g[0].alternative.map(x => x.id), [189]);
});

test('una sosta senza giorno non si attacca a quella di prima', () => {
  const g = raggruppaSoste([s(1, 3, false), s(2, null, true)]);
  assert.equal(g.length, 2);
  assert.equal(g[1].principale, null);
});

test('niente soste, niente gruppi', () => {
  assert.deepEqual(raggruppaSoste([]), []);
  assert.deepEqual(raggruppaSoste(null), []);
});

// Chiusa di suo, e si deve capire che cosa c'e' dentro prima di aprirla.
test('le riserve nascono chiuse e dicono quante sono', () => {
  assert.ok(/altre \$\{/.test(app), 'la fisarmonica non dice quante riserve nasconde');
  assert.ok(app.includes('raggruppaSoste('), 'nessuno usa i gruppi');
});

// Una sezione che chiudo e ritrovo aperta al ricarico non e' un comando: e'
// una decorazione. Chiusa di suo la prima volta, poi come l'ho lasciata.
test('la fisarmonica si ricorda come l\u2019ho lasciata', () => {
  const { eraAperto } = esegui(app, ['CHIAVE_APERTE', 'eraAperto'], {
    localStorage: { getItem: () => '{"g13":true}' },
  });
  assert.equal(eraAperto(38, 'g13'), true);
  assert.equal(eraAperto(38, 'g14'), false, 'una sezione mai toccata nasce chiusa');
});

// «Rivedi il tracciato» si fermava su tutte e cinque: cinque fermate nello
// stesso posto, e quattro in posti dove non si e' dormito.
test('il filmato si ferma solo sulla sosta scelta', () => {
  const i = app.indexOf('soste: soloCamper');
  assert.notEqual(i, -1, 'non trovo le soste passate al filmato');
  assert.match(app.slice(i, i + 200), /!s\.alternativa|!x\.alternativa/,
    'il filmato si ferma ancora sulle riserve');
});

// Revisione finale del 22/12/2026, rilievo I4. Il raggruppamento guarda
// `stops.giorno`, una colonna che si riempie a mano una sosta per volta; la
// riscrittura una tantum riempie `alternativa` e il giorno no. Su un viaggio
// dove i giorni non sono stati messi, le riserve sarebbero tutte rimaste in
// chiaro: la fisarmonica inerte proprio sui dati per cui e' stata fatta, e
// niente a dirlo. Le soste pero' arrivano in ordine di data: quando il giorno
// manca, la data di arrivo dice lo stesso chi sta con chi.
test('senza il giorno, le riserve si raccolgono per data di arrivo', () => {
  const d = (id, from_date, alternativa) => ({ id, giorno: null, from_date, alternativa });
  const g = raggruppaSoste([d(1, '2027-05-22', false), d(2, '2027-05-22', true), d(3, '2027-05-23', false)]);
  assert.deepEqual(g.map(x => x.principale.id), [1, 3]);
  assert.deepEqual(g[0].alternative.map(x => x.id), [2]);
});

// Il giorno, quando c'e', resta quello che comanda: due varianti dello stesso
// giorno possono avere date d'arrivo diverse, e la data le rimescolerebbe.
test('il giorno vince sulla data quando c\u2019e\u2019', () => {
  const g = raggruppaSoste([
    { id: 56, giorno: 13, from_date: '2027-05-22', alternativa: false },
    { id: 57, giorno: 13, from_date: '2027-05-23', alternativa: true },
  ]);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].alternative.map(x => x.id), [57]);
});

// Una sosta senza giorno e senza data non si attacca a niente: nascosta
// dietro un posto a caso sparirebbe.
test('senza giorno e senza data resta in chiaro', () => {
  const g = raggruppaSoste([
    { id: 1, giorno: 3, alternativa: false },
    { id: 2, giorno: null, from_date: null, alternativa: true },
  ]);
  assert.deepEqual(g.map(x => x.principale && x.principale.id), [1, null]);
});
