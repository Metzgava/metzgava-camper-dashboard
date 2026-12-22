// La spunta dice chi e' quella scelta, non chi e' la riserva.
//
// Disegno: docs/superpowers/specs/2026-12-22-maturita-spunta-e-contrasto-design.md
//
// **Chiesto dal proprietario il 22/12/2026**: «devo avere la possibilita' su
// tappe e soste di poter fleggare quella che sceglierò». Sulle soste la casella
// c'era gia', ma rovesciata: diceva «questa e' una riserva», e per dire «questa
// e' quella buona» bisognava lasciarla vuota -- cioe' non fare niente, che e'
// anche quello che fa chi non ha ancora deciso. Sulle tappe non c'era affatto.
//
// Sotto la casella la colonna resta `alternativa`: girare il significato nel
// database avrebbe voluto dire riscrivere 60 righe per cambiare delle parole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');

test('la scheda della sosta chiede chi e\u2019 quella scelta, non chi e\u2019 la riserva', () => {
  const i = app.indexOf('function sostaForm');
  const j = app.indexOf('\nfunction ', i + 10);
  assert.ok(i > 0 && j > i, 'sostaForm non si trova piu\u2019');
  const scheda = app.slice(i, j);
  assert.ok(/Questa \u00e8 quella scelta/.test(scheda), 'manca la casella in positivo');
  assert.ok(!/Riserva: un/.test(scheda), 'la casella rovesciata e\u2019 ancora l\u00ec');
});

test('una sosta nuova nasce scelta, e togliendo la spunta diventa una riserva', () => {
  const { alternativaDallaScelta } = esegui(app, ['alternativaDallaScelta']);
  assert.equal(alternativaDallaScelta(true), false);
  assert.equal(alternativaDallaScelta('on'), false, 'FormData manda «on», non true');
  assert.equal(alternativaDallaScelta(undefined), true, 'una spunta tolta non compare affatto in FormData');
});
