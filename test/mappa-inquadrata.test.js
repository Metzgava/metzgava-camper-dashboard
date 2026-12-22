// La mappa costruita di nascosto va inquadrata quando si va a vederla.
//
// Revisione finale del 22/12/2026, rilievi C1 e I5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');

// C1. Aprendo `#/trip/<id>` si apre «Il giro», quindi la mappa nasce dentro
// una scheda nascosta, dove Leaflet la misura 0x0. `fitBounds` su una misura
// zero non fallisce in silenzio: sceglie lo zoom massimo. `invalidateSize`
// rimisura il contenitore ma non rifa' l'inquadratura, quindi toccando
// «🗺️ Mappa» si vedeva una strada a zoom 19 in mezzo al mare, con le tessere
// caricate - niente che somigli a un guasto. Misurato: zoom 19, centro
// 52.0748N 3.6500E, cioe' il Mare del Nord fra Susegana e Skye.
test('passando alla mappa, se era nata di nascosto, la si inquadra', () => {
  const i = app.indexOf('function apriScheda');
  const corpo = app.slice(i, app.indexOf('\n}', i));
  assert.ok(/inquadraIlViaggio/.test(corpo),
    'apriScheda rimisura la mappa ma non la reinquadra: resta allo zoom massimo sul centro del viaggio');
  assert.ok(/mappaDaInquadrare/.test(corpo),
    'reinquadra sempre: chi sposta la mappa e torna dal Giro se la ritrova spostata');
});

test('la mappa del viaggio lascia detto come si inquadra tutta', () => {
  const i = app.indexOf('function mappaDelViaggio');
  const corpo = app.slice(i, app.indexOf('\n}\n', i));
  assert.ok(/inquadraIlViaggio = /.test(corpo), 'nessuno sa piu\u2019 inquadrare tutto il viaggio');
});

// I5. `public/ospite.html` carica la stessa `app.js`, e li' `#map` non sta
// dentro nessuna scheda: `closest()` da' null, `?.hidden` da' undefined, e la
// guardia scritta al contrario non scattava. Toccando due volte una voce di
// legenda l'ospite si ritrovava la mappa allungata a tutta la finestra.
test('fuori dalle schede la mappa non si tocca', () => {
  let altezza = null;
  const finto = {
    style: { set height(v) { altezza = v; } },
    closest: () => null,
    getBoundingClientRect: () => ({ height: 300 }),
  };
  const { adattaAltezzaMappa } = esegui(app, ['adattaAltezzaMappa'], {
    $: s => (s === '#map' ? finto : null),
    getComputedStyle: () => ({ position: 'static' }),
    window: { innerHeight: 900 },
  });
  adattaAltezzaMappa();
  assert.equal(altezza, null, 'sulla pagina dell\u2019ospite la mappa si allunga a tutta la finestra');
});

test('dentro la sua scheda, aperta, la mappa si misura', () => {
  let altezza = null;
  const scheda = { hidden: false };
  const finto = {
    style: { set height(v) { altezza = v; } },
    closest: () => scheda,
    getBoundingClientRect: () => ({ height: 300 }),
  };
  const { adattaAltezzaMappa } = esegui(app, ['adattaAltezzaMappa'], {
    $: s => (s === '#map' ? finto : null),
    getComputedStyle: () => ({ position: 'static' }),
    window: { innerHeight: 900 },
  });
  adattaAltezzaMappa();
  assert.equal(altezza, '876px');
});
