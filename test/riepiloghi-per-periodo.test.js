// I riepiloghi per periodo rispondono invece di rompersi.
//
// Trovato il 22/12/2026 leggendo il registro del server alla fine del piano
// «maturita', spunta e contrasto»: ogni chiamata a /api/summary finiva in
// «ReferenceError: null_id is not defined». La riga era stata storpiata dal
// commit 187baa6, che per giunta aveva cambiato il nome del parametro da
// trip_id a trip mentre la pagina continua a mandare trip_id: anche senza
// l'errore, il filtro per viaggio non avrebbe piu' filtrato niente.
//
// Due bugie tranquille in una riga: una che urla 500, e una che avrebbe
// risposto 200 con i numeri di tutti i viaggi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente } from './sorgente.js';

const rotte = sorgente('src/routes/trips.js');

// La riga vera, presa dal sorgente e fatta girare da sola: se nomina qualcosa
// che non esiste, qui esplode come esplodeva in pagina.
const rigaTripId = () => {
  const m = rotte.match(/^\s*const tripId = .*$/m);
  assert.ok(m, 'la riga che legge il viaggio dai parametri non si trova piu\u2019');
  return m[0].trim();
};
const calcola = query => {
  const num = (v, d) => (v === undefined || v === null || v === '' || isNaN(+v) ? d : +v);
  const req = { query };
  // eslint-disable-next-line no-new-func
  return new Function('num', 'req', `${rigaTripId()}\nreturn tripId;`)(num, req);
};

test('la riga non nomina niente che non esiste', () => {
  assert.doesNotThrow(calcola.bind(null, {}),
    'i riepiloghi si rompono prima ancora di leggere il database');
});

test('senza viaggio non si filtra per viaggio', () => {
  assert.equal(calcola({}), null);
  assert.equal(calcola({ trip_id: '' }), null);
});

test('col viaggio si filtra per quel viaggio', () => {
  // La pagina manda trip_id (public/app.js, i riepiloghi): se la rotta legge
  // un altro nome, risponde coi numeri di tutti i viaggi senza dirlo.
  assert.equal(calcola({ trip_id: '38' }), 38);
  assert.ok(/trip_id/.test(rigaTripId()),
    'la rotta legge un parametro che la pagina non manda');
});

test('la pagina manda proprio trip_id', () => {
  const app = sorgente('public/app.js');
  assert.ok(/trip_id=/.test(app), 'la pagina ha cambiato nome al parametro');
});
