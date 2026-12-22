// **Il banco di lavoro: la mappa resta ferma, l'elenco scorre.**
//
// Sull'iPad si scelgono percorsi e soste, e si scelgono guardando la mappa.
// Fino al 22/12/2026 mappa ed elenco stavano uno sopra l'altro dentro la
// stessa scheda: alla terza tappa la mappa era gia' scorsa via sopra la testa,
// e per confrontare bisognava risalire.
//
// Due colonne solo dove c'e' posto: sotto i mille pixel -- iPad in verticale
// compreso -- una mappa e un elenco affiancati non si leggono ne' l'una ne'
// l'altro, e due colonne strette sono peggio di una larga.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, mediaDi, fettaDi } from './sorgente.js';

const css = sorgente('public/style.css');
const app = sorgente('public/app.js');

test('mappa ed elenco del giro stanno in due involucri, non uno sopra l\u2019altro', () => {
  const s = fettaDi(app, 'const sezioneGiro', 4000);
  assert.match(s, /class="banco-corpo"/);
  assert.match(s, /class="banco-mappa"/);
  assert.match(s, /class="banco-lista"/);
  const iM = s.indexOf('banco-mappa'), iL = s.indexOf('banco-lista');
  assert.ok(iL > iM, 'la mappa viene prima dell\u2019elenco');
  const iMappa = s.indexOf('id="mappa-giro"');
  assert.ok(iMappa > iM && iMappa < iL, 'la mappa deve stare dentro il suo involucro');
});

test('l\u2019intestazione della scheda resta fuori dalle due colonne', () => {
  // Il titolo e il conto delle tappe valgono per tutte e due le colonne: dentro
  // una sola, l'altra resterebbe senza intestazione.
  const s = fettaDi(app, 'const sezioneGiro', 4000);
  assert.ok(s.indexOf('Il giro') < s.indexOf('banco-corpo'),
    'il titolo deve venire prima dell\u2019involucro a due colonne');
});

test('due colonne solo dove c\u2019e\u2019 posto, e la mappa resta ferma', () => {
  const blocco = mediaDi(css, '.banco-corpo { grid-template-columns:');
  assert.match(blocco, /min-width:\s*1150px/);
  assert.match(css, /\.banco-mappa\s*\{[^}]*position:\s*sticky/);
});

test('sotto i mille resta una colonna sola', () => {
  // La regola base, fuori da ogni @media: una colonna. Se mancasse, la griglia
  // non saprebbe cosa fare e le due parti si affiancherebbero ovunque.
  const base = /\.banco-corpo\s*\{([^}]*)\}/.exec(css);
  assert.ok(base, 'manca la regola base di .banco-corpo');
  assert.equal(mediaDi(css, '.banco-corpo {'), '', 'la regola base non deve stare dentro un @media');
  assert.match(base[1], /grid-template-columns:\s*(1fr|minmax\(0,\s*1fr\))/);
});

test('quando il riquadro della mappa cambia, Leaflet viene avvisato', () => {
  // Girando l'iPad, o passando da una colonna a due, la mappa cambia riquadro,
  // e una mappa che non si rimisura resta coi riquadri grigi e meta' traccia
  // fuori dal bordo. Del cambio di finestra Leaflet si occupa gia' da se'
  // (`trackResize`): questo e' per il riquadro che cambia senza che la
  // finestra cambi, quando a muoversi e' la pagina intorno.
  const s = fettaDi(app, 'function disegnaGiro', 6000);
  assert.match(s, /ResizeObserver/, 'nessuno guarda il riquadro della mappa del giro');
  assert.match(s, /invalidateSize/);
  const iOss = s.indexOf('ResizeObserver');
  assert.match(s.slice(iOss, iOss + 400), /invalidateSize/,
    'chi guarda il riquadro deve rimisurare la mappa');
});
