// Il banco sull'iPad, nella pagina del viaggio.
//
// Disegno: docs/superpowers/specs/2026-12-23-la-pagina-del-viaggio-design.md
//
// Sulla pagina della pianificazione mappa ed elenco stanno gia' affiancati da
// 1150 px in su, e la mappa resta ferma mentre l'elenco scorre. La pagina del
// viaggio aveva la mappa in cima e tutto il resto sotto: alla terza tendina la
// mappa era gia' scorsa via sopra la testa, che e' esattamente il guasto per
// cui il banco era stato fatto di la'.
//
// Le stesse classi, non classi nuove: due banchi che si comportano uguale ma
// con regole proprie divergono al primo ritocco.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, mediaDi } from './sorgente.js';

const app = sorgente('public/app.js');
const css = sorgente('public/style.css');

test('la pagina del viaggio ha gli involucri del banco', () => {
  const i = app.indexOf('<div id="map" class="map tall">');
  assert.notEqual(i, -1, 'non trovo piu\u2019 il riquadro della mappa del viaggio');
  const attorno = app.slice(Math.max(0, i - 900), i + 300);
  assert.match(attorno, /banco-corpo/, 'manca l\u2019involucro del banco');
  assert.match(attorno, /banco-mappa/, 'manca l\u2019involucro della colonna della mappa');
});

// La mappa sta nella colonna di sinistra: dentro `.banco-mappa`, non accanto.
// Se finisse fuori, le due colonne ci sarebbero lo stesso e la mappa sarebbe
// nella colonna sbagliata - un guasto che una prova sul numero di colonne non
// vedrebbe.
test('la mappa sta dentro la colonna di sinistra', () => {
  const m = app.indexOf('<div id="map" class="map tall">');
  const b = app.lastIndexOf('banco-mappa', m);
  const c = app.lastIndexOf('banco-corpo', m);
  assert.ok(b !== -1 && b < m, 'la mappa non sta dentro banco-mappa');
  assert.ok(c !== -1 && c < b, 'banco-mappa non sta dentro banco-corpo');
});

// Il calendario e le tendine stanno nell'altra colonna, dentro il banco: fuori
// si ritroverebbero sotto la mappa invece che di fianco.
test('il calendario e le tendine stanno nell’altra colonna', () => {
  const i = app.indexOf('calendarioDelViaggio(trip, giorniDelCalendario)');
  assert.notEqual(i, -1, 'non trovo piu\u2019 il calendario nella pagina');
  const chiusura = app.indexOf('</div>', app.indexOf('<div id="map" class="map tall">'));
  assert.ok(i > chiusura, 'il calendario e\u2019 dentro la colonna della mappa');
  assert.match(app.slice(Math.max(0, i - 400), i), /banco-lato|banco-corpo/,
    'il calendario non sta in una colonna del banco: finirebbe sotto la mappa');
});

// --- le regole, e la soglia ------------------------------------------------

// **Due colonne solo da 1150 px.** Il numero viene da un conto gia' scritto
// accanto alle regole del banco: sotto, le colonne diventano piu' strette di
// quelle che si erano scartate perche' non si leggevano.
test('due colonne solo da 1150 px in su', () => {
  assert.equal(mediaDi(css, '.banco-corpo { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)'),
    '@media (min-width: 1150px)',
    'le due colonne non sono dietro la soglia dei 1150 px');
});

test('la mappa resta ferma mentre l’elenco scorre', () => {
  const i = css.indexOf('.banco-mappa { position: sticky');
  assert.notEqual(i, -1, 'la mappa del banco non e\u2019 appiccicata');
  assert.equal(mediaDi(css, '.banco-mappa { position: sticky'), '@media (min-width: 1150px)',
    'l\u2019appiccicatura non sta dietro la stessa soglia delle due colonne');
});

// `overflow: hidden` fa da contenitore di scorrimento, e un figlio appiccicato
// dentro non si appiccica piu': scorre via col resto, cioe' proprio il guasto
// che il banco doveva togliere. `clip` taglia gli angoli senza aprirlo.
test('la scheda taglia con clip, non con hidden', () => {
  const i = css.indexOf(':has(> .banco-corpo)');
  assert.notEqual(i, -1, 'manca la regola che taglia la scheda del banco');
  const riga = css.slice(i, css.indexOf('}', i) + 1);
  assert.match(riga, /overflow:\s*clip/, 'la scheda non taglia con clip');
  assert.ok(!/overflow:\s*hidden/.test(riga),
    'overflow: hidden fa da contenitore di scorrimento e scollerebbe la mappa');
});

// --- il riquadro grigio ----------------------------------------------------

// Quando la mappa cambia misura perche' cambiano le colonne, Leaflet non
// ridisegna le mattonelle finche' non glielo si dice: resta un riquadro
// grigio. Leaflet guarda il resize della finestra da solo, ma non un riquadro
// che cambia perche' cambia la pagina intorno.
test('un riquadro che cambia misura non resta grigio', () => {
  const i = app.indexOf('function mappaDelViaggio');
  assert.notEqual(i, -1, 'non trovo piu\u2019 mappaDelViaggio');
  const dove = app.slice(i, app.indexOf('\n}', i));
  assert.match(dove, /ResizeObserver/,
    'niente guarda il riquadro della mappa: cambiando colonne resterebbe grigio');
  const j = dove.indexOf('ResizeObserver');
  assert.match(dove.slice(j, j + 200), /invalidateSize/,
    'il guardiano del riquadro non rimisura la mappa');
});
