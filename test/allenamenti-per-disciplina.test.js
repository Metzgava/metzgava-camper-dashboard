import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

// Il riquadro «Allenamenti» diceva un numero solo: «7 · 154 km di attività».
// Ma pedalare e camminare non sono la stessa cosa, e sommarli fa un totale
// che non risponde a nessuna domanda: 154 km sono tanti in escursione e pochi
// in bici. Il riquadro si divide per disciplina.
const conta = () => esegui(sorgente('public/app.js'), ['perDisciplina']).perDisciplina;

test('somma per disciplina, dalla piu\' lunga alla piu\' corta', () => {
  const r = conta()([
    { sport: 'Escursione', distance_m: 8000, calories: 600 },
    { sport: 'Bicicletta', distance_m: 42000, calories: 1200 },
    { sport: 'Bicicletta', distance_m: 31000, calories: 900 },
  ]);
  assert.deepEqual(r.map(x => [x.sport, x.n, x.km]), [['Bicicletta', 2, 73], ['Escursione', 1, 8]]);
});

// Il nuoto in piscina e la palestra non hanno chilometri. Scrivere «0 km»
// direbbe che non ci si e' mossi, che e' falso: la distanza li' non si misura.
// Un chilometraggio che non c'e' resta null, e il riquadro non lo stampa.
test('una disciplina senza distanza non dice zero chilometri', () => {
  const r = conta()([{ sport: 'Palestra', distance_m: null }, { sport: 'Palestra', distance_m: 0 }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].n, 2);
  assert.equal(r[0].km, null, 'una palestra non fa zero chilometri: non ne fa e basta');
});

// Mezza disciplina misurata e mezza no: i chilometri che ci sono si dicono,
// perche' sono veri; non si finge che manchino.
test('se almeno una uscita ha i chilometri, il totale si dice', () => {
  const r = conta()([{ sport: 'Corsa', distance_m: 10000 }, { sport: 'Corsa', distance_m: null }]);
  assert.equal(r[0].km, 10);
});

test('senza allenamenti non si inventa nessuna riga', () => {
  assert.deepEqual(conta()([]), []);
  assert.deepEqual(conta()(null), []);
});

// Un'uscita senza disciplina scritta non sparisce dal conto: finirebbe nel
// numero grande in cima e non in nessuna riga sotto, e le righe non
// tornerebbero piu' col totale.
test('un\'uscita senza disciplina finisce comunque in una riga', () => {
  const r = conta()([{ sport: null, distance_m: 5000 }]);
  assert.equal(r.length, 1);
  assert.equal(r[0].n, 1);
  assert.ok(r[0].sport, 'serve un nome, anche generico');
});

test('il riquadro usa le righe per disciplina', () => {
  const src = sorgente('public/app.js');
  const i = src.indexOf('<div class="label">Allenamenti</div>');
  assert.notEqual(i, -1);
  assert.ok(src.slice(i, i + 700).includes('perDisciplina'),
    'il riquadro somma ancora tutto insieme');
});
