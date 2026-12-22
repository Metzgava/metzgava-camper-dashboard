// 👀 Da vedere: un punto d'interesse e' una sosta, con la scheda piu' corta.
//
// Disegno: docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md
//
// Il filtro «👀 da vedere» esiste gia' in pianificazione; il tipo no, e un
// castello finiva per forza sotto «Altro», con una scheda che gli chiedeva
// quante notti ci si dorme.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const rotte = sorgente('src/routes/trips.js');
const { TIPI_SOSTA, campiSosta } = esegui(app, ['TIPI_SOSTA', 'campiSosta']);

test('\u00abda vedere\u00bb e\u2019 un tipo di sosta', () => {
  assert.ok(TIPI_SOSTA.da_vedere, 'manca il tipo da_vedere');
  assert.equal(TIPI_SOSTA.da_vedere[1], 'Da vedere');
});

// Un castello non si prenota per due notti. Dal 22/12/2026 il costo pero' ce
// l'ha -- il biglietto -- e con lui il giorno: vedi test/visite-col-costo.test.js.
test('un posto da vedere non chiede notti n\u00e9 orari', () => {
  assert.deepEqual(campiSosta('da_vedere'), { notti: false, orari: false, costo: true, data: true });
});

test('una sosta normale li chiede tutti', () => {
  for (const k of ['sosta', 'infratto', 'area_sosta', 'camping', 'appartamento', 'altro'])
    assert.deepEqual(campiSosta(k), { notti: true, orari: true, costo: true, data: true }, `tipo ${k}`);
});

// Un tipo che non si conosce si tratta come una sosta normale: nascondere i
// campi di una cosa che non si sa che cos'e' vorrebbe dire perdere quello che
// ci si era scritto dentro.
test('un tipo mai visto chiede tutto, invece di nascondere', () => {
  assert.deepEqual(campiSosta('qualcosa_di_nuovo'), { notti: true, orari: true, costo: true, data: true });
  assert.deepEqual(campiSosta(undefined), { notti: true, orari: true, costo: true, data: true });
});

// La scheda nasconde notti e costo, ma i campi nascosti si spediscono lo
// stesso: un camping da 18 euro convertito in «da vedere» si portava dietro i
// suoi 18 euro, che restavano fra le spese del viaggio mentre la scheda
// diceva «niente costo». E' la bugia tranquilla, scritta a macchina.
test('passando a \u00abda vedere\u00bb, notti e orari se ne vanno davvero', () => {
  const i = app.indexOf('function sostaForm');
  const corpo = app.slice(i, i + 13000);
  assert.match(corpo, /campiDaAzzerare\(fd\.kind\)/, 'il salvataggio non consulta la regola dei campi');
  assert.match(corpo, /si tolgono/, 'niente avvisa che notti e orari si perdono');
});

// Il server tiene la sua lista di tipi e **riscrive in silenzio** quello che
// non conosce: scegliendo «Da vedere» rispondeva 200 e salvava «Area sosta».
// Visto in locale, leggendo il database dopo il salvataggio. Una risposta che
// dice di aver salvato una cosa diversa da quella che si e' chiesta e' la
// bugia tranquilla nella sua forma peggiore.
test('il server conosce \u00abda vedere\u00bb e non lo riscrive', () => {
  const { tipoSosta } = esegui(rotte, ['TIPI_SOSTA', 'tipoSosta']);
  assert.equal(tipoSosta('da_vedere'), 'da_vedere');
  assert.equal(tipoSosta('camping'), 'camping');
  assert.equal(tipoSosta('una_cosa_mai_vista'), 'area_sosta',
    'un tipo inventato deve ancora ripiegare su area_sosta');
});

test('la scheda si accorcia davvero quando si sceglie \u00abda vedere\u00bb', () => {
  const i = app.indexOf('function sostaForm');
  const corpo = app.slice(i, i + 9000);
  assert.match(corpo, /campiSosta\(/, 'la scheda non consulta campiSosta');
  assert.match(corpo, /riga-orari/, 'le date e gli orari non si possono nascondere');
  assert.match(corpo, /riga-notti/, 'le notti non si possono nascondere');
  assert.match(corpo, /riga-costo/, 'il costo non si pu\u00f2 nascondere');
  assert.match(corpo, /Un posto da vedere, non dove si dorme/,
    'niente dice perch\u00e9 la scheda si \u00e8 accorciata');
});
