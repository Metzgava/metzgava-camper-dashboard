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
  assert.ok(/gasolioAncoraPreventivo\(/.test(corpo), 'il gasolio non guarda se i chilometri sono veri');
  const dopo = corpo.slice(corpo.indexOf('gasolioAncoraPreventivo('));
  assert.match(dopo.slice(0, 400), /DELETE FROM expenses/,
    'la spesa gia\u2019 scritta resta fra le spese: il riquadro continua a dire 974 \u20ac');
  assert.match(dopo.slice(0, 400), /NOT edited/,
    'cancellerebbe anche una spesa corretta a mano');
});

// Revisione finale del 22/12/2026, rilievo C3. `kmVeri` guarda solo da dove
// arriva il dato, e `legs.source` vale 'manual' per ogni tappa battuta a mano
// - comprese quelle di un viaggio del 2024 fatto davvero, coi chilometri
// copiati dal contachilometri. Senza questo secondo controllo bastava
// riordinare le tappe di quel viaggio per portargli via il gasolio che ha
// speso, in silenzio e senza nemmeno il bollino sulla riga.
import { gasolioAncoraPreventivo } from '../src/lib/tappe.js';

test('il gasolio di un viaggio in bozza e\u2019 ancora un preventivo', () => {
  assert.equal(gasolioAncoraPreventivo({ source: 'manual' }, 'bozza', '2026-12-22'), true);
  assert.equal(gasolioAncoraPreventivo({ source: 'carlock' }, 'bozza', '2026-12-22'), false);
});

test('un viaggio concluso con le tappe a mano tiene il gasolio che ha speso', () => {
  const t = { source: 'manual', date: '2024-07-18' };
  assert.equal(gasolioAncoraPreventivo(t, 'closed', '2026-12-22'), false);
  assert.equal(gasolioAncoraPreventivo(t, 'open', '2026-12-22'), false);
});

// Un viaggio comincia il giorno della partenza, ma le tappe della settimana
// dopo sono ancora tutte da fare: il loro gasolio resta preventivo.
test('dentro un viaggio in corso, la tappa di domani e\u2019 ancora preventivo', () => {
  assert.equal(gasolioAncoraPreventivo({ source: 'manual', date: '2026-12-29' }, 'open', '2026-12-22'), true);
  assert.equal(gasolioAncoraPreventivo({ source: 'manual', date: '2026-12-22' }, 'open', '2026-12-22'), false);
});

// Una tappa senza data dentro un viaggio in corso: non si sa quando e'. La
// direzione sicura e' non cancellare - una spesa tolta non si recupera, una
// spesa di troppo si vede e si cancella a mano.
test('senza data, dentro un viaggio in corso, la spesa resta', () => {
  assert.equal(gasolioAncoraPreventivo({ source: 'manual', date: null }, 'open', '2026-12-22'), false);
});

test('syncFuelExpense chiede se il gasolio e\u2019 ancora un preventivo', () => {
  const i = trips.indexOf('async function syncFuelExpense');
  const corpo = trips.slice(i, trips.indexOf('\nasync function', i + 10));
  assert.ok(/gasolioAncoraPreventivo\(/.test(corpo),
    'cancella guardando solo la provenienza del dato: un viaggio concluso perde il gasolio vero');
  assert.ok(/status/.test(corpo), 'syncFuelExpense non legge lo stato del viaggio');
});
