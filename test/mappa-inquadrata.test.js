// La mappa costruita di nascosto va inquadrata quando si va a vederla.
//
// Revisione finale del 22/12/2026, rilievi C1 e I5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');

// C1. Aprendo `#/trip/<id>` si apriva «Il giro», quindi la mappa nasceva
// dentro una scheda nascosta, dove Leaflet la misura 0x0. `fitBounds` su una
// misura zero non fallisce in silenzio: sceglie lo zoom massimo. Toccando
// «🗺️ Mappa» si vedeva una strada a zoom 19 in mezzo al mare, con le tessere
// caricate - niente che somigli a un guasto. Misurato allora: zoom 19, centro
// 52.0748N 3.6500E, cioe' il Mare del Nord fra Susegana e Skye.
//
// **Dal 23/12/2026 la causa non c'e' piu'**: la mappa sta in cima alla pagina
// e nasce visibile, quindi Leaflet la misura giusta al primo disegno e
// l'inquadratura si fa subito. Quel che resta da sorvegliare e' proprio
// questo - che nessuno la faccia tornare a nascere di nascosto - e che
// l'inquadratura rimandata non si accenda per sbaglio: riquadrare quando non
// serve sposterebbe la mappa sotto le mani di chi la stava spostando.
test('la mappa del viaggio nasce in chiaro, non dentro una tendina', () => {
  // L'ancora e' il riquadro della mappa, non la scheda che lo contiene: la
  // scheda e' diventata il banco a due colonne, e `data-mappa-viaggio` sta
  // sulla colonna. Quel che conta non e' cambiato - il riquadro nasce prima
  // delle tendine, quindi visibile e misurabile.
  const m = app.indexOf('<div id="map" class="map tall">');
  assert.notEqual(m, -1, 'il riquadro della mappa del viaggio non c\u2019e\u2019 piu\u2019');
  assert.match(app.slice(Math.max(0, m - 200), m), /data-mappa-viaggio/,
    'il riquadro non sta piu\u2019 dentro la colonna marcata: adattaAltezzaMappa non lo riconoscerebbe');
  const t = app.indexOf('data-tendina="tappe"');
  assert.ok(m < t, 'la mappa e\u2019 tornata dentro una tendina: nascera\u2019 misurata zero');
  assert.ok(!app.includes('data-scheda="mappa"'), 'la scheda della mappa e\u2019 tornata');
});

test('nascendo in chiaro, l’inquadratura non si rimanda', () => {
  assert.match(app, /mappaDaInquadrare = false;/,
    'la mappa nasce visibile ma l\u2019inquadratura resta rimandata: chi la sposta se la ritrova spostata');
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
