// Il gasolio entra fra le spese solo quando i chilometri sono veri.
//
// Disegno: docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md
//
// Il 22 dicembre 2026 un viaggio di maggio 2027 risultava con 974 € di gasolio
// gia' speso: 26 spese automatiche nate insieme alle tappe. I chilometri erano
// quelli che il navigatore aveva previsto - una stima - e una stima non e' una
// spesa. Il preventivo e' il posto dove sta un gasolio non ancora comprato.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { kmVeri } from '../src/lib/tappe.js';

const trips = readFileSync('src/routes/trips.js', 'utf8');

test('i chilometri veri vengono dal tracker o dal tracciato caricato', () => {
  assert.equal(kmVeri({ source: 'carlock' }), true);
  assert.equal(kmVeri({ source: 'manual', tracciato_vero: true }), true);
});

test('una tappa pianificata non ha chilometri veri', () => {
  assert.equal(kmVeri({ source: 'manual', distance_km: 420 }), false);
  assert.equal(kmVeri({}), false);
  assert.equal(kmVeri(null), false);
});

// Il guasto vero: le 26 spese di Scozia esistevano gia'. Smettere di crearle
// non le toglie, e il riquadro continuerebbe a dire 974 € di gia' speso.
test('su una tappa pianificata la spesa che c\u2019era se ne va', () => {
  const i = trips.indexOf('async function syncFuelExpense');
  const corpo = trips.slice(i, trips.indexOf('\nasync function', i + 10));
  assert.match(corpo, /kmVeri\(/, 'il gasolio non guarda se i chilometri sono veri');
  const dopo = corpo.slice(corpo.indexOf('kmVeri('));
  assert.match(dopo.slice(0, 400), /DELETE FROM expenses/,
    'la spesa gia\u2019 scritta resta fra le spese: il riquadro continua a dire 974 \u20ac');
  assert.match(dopo.slice(0, 400), /NOT edited/,
    'cancellerebbe anche una spesa corretta a mano');
});
