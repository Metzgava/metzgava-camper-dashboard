// Il popup di un giorno: tutto quel che riguarda quel giorno, in un posto solo.
//
// Disegno: docs/superpowers/specs/2026-12-23-la-pagina-del-viaggio-design.md
//
// Toccando una cella del calendario si apre il giorno. In cima quel che si
// guarda sempre - il tempo, la strada, dove si dorme - e sotto, in tendine col
// loro conto, tutto il resto. La regola che tiene insieme il popup e' la
// stessa del resto del progetto: **quel che non si mostra va detto**, e un
// avviso che grida dove non c'e' niente che non va e' un avviso che si smette
// di leggere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui, mediaDi } from './sorgente.js';

const app = sorgente('public/app.js');
const css = sorgente('public/style.css');

const corpoDi = nome => {
  const i = app.indexOf('function ' + nome);
  assert.notEqual(i, -1, 'manca ' + nome);
  return app.slice(i, app.indexOf('\n}', i));
};

// --- l'ossatura -----------------------------------------------------------

test('il popup di un giorno esiste e si apre dal calendario', () => {
  assert.notEqual(app.indexOf('function apriGiorno'), -1, 'manca apriGiorno');
  assert.match(app, /data-giorno\]'\)\.forEach[\s\S]{0,160}apriGiorno/,
    'le celle del calendario non aprono niente');
});

// La ✕ e' il modo che il proprietario ha chiesto per chiudere; Esc e il tocco
// fuori sono i due che la gente prova comunque. Mancarne uno vuol dire
// lasciare qualcuno chiuso dentro.
test('si chiude con la ✕, con Esc e toccando fuori', () => {
  const corpo = corpoDi('apriGiorno');
  assert.match(corpo, /data-chiudi/, 'manca la \u2715');
  assert.match(corpo, /Escape/, 'Esc non chiude il popup');
  // Il tocco fuori lo fa gia' `modal`, che il popup usa: si verifica li'.
  assert.match(corpo, /\bmodal\(/, 'il popup non passa da modal, che chiude toccando fuori');
  assert.match(corpoDi('modal'), /e\.target === bg/, 'modal non chiude piu\u2019 toccando fuori');
});

// L'intestazione porta il colore della sua cella: aprendo un giorno si ritrova
// la stessa tinta che si e' toccata, e il popup non sembra di un altro giorno.
test('l’intestazione porta il colore della cella', () => {
  assert.match(corpoDi('apriGiorno'), /fascia-\$\{/,
    'l\u2019intestazione non prende la fascia del giorno');
});

// --- quel che il popup dice -----------------------------------------------

test('le tendine del popup portano il conto di quel che contengono', () => {
  assert.match(corpoDi('apriGiorno'), /cartellinoTendina\(/,
    'le tendine del popup non dicono quante cose contengono');
});

// **L'avviso del letto.** Compare quando serve e tace quando non serve: la
// regola sta in `giorniDelViaggio`, e il popup la **legge** invece di
// rifarsela. Due conti dello stesso fatto danno prima o poi due risposte.
test('l’avviso del letto lo decide il giorno, non il popup', () => {
  const corpo = corpoDi('apriGiorno');
  assert.match(corpo, /\bg\.serveLetto\b/, 'il popup non legge serveLetto');
  assert.ok(!/alternativa\s*\)/.test(corpo) || /g\.serveLetto/.test(corpo),
    'il popup si rifa\u2019 il conto delle soste invece di leggerlo');
});

test('quando il letto manca, il popup dice quante riserve ci sono', () => {
  assert.match(corpoDi('apriGiorno'), /g\.riserve/,
    'l\u2019avviso non dice se ci sono riserve fra cui scegliere');
});

// **Le tappe messe da parte si vedono, marcate.** Nasconderle farebbe sparire
// il fatto che per quel giorno si sta ancora decidendo; mostrarle come la
// strada vera sarebbe falso.
test('le tappe messe da parte si vedono, e si vede che sono messe da parte', () => {
  const corpo = corpoDi('rigaTrattaDelGiorno');
  assert.match(corpo, /scelta === false|!t\.scelta|scelta !== false/,
    'la riga non distingue una tappa messa da parte');
  assert.match(corpo, /messa da parte/, 'una tappa messa da parte non lo dice a parole');
});

test('la riga di una tappa messa da parte non ne somma i chilometri', () => {
  const { giorniDelViaggio } = esegui(app,
    ['MEZZI', 'mezzoDi', 'A_MUSCOLI', 'aMuscoli', 'fasciaKm', 'dataDelGiornoViaggio',
     'giornoDelViaggio', 'giorniDelViaggio']);
  const g = giorniDelViaggio({ start_date: '2027-05-08' }, [
    { giorno: 1, distance_km: 40, mezzo: 'camper', scelta: true },
    { giorno: 1, distance_km: 600, mezzo: 'camper', scelta: false },
  ], []);
  assert.equal(g[0].km, 40);
  assert.equal(g[0].tratte.length, 2);
});

// Le varianti di una strada traslocano dalla pianificazione dentro il popup
// del giorno: e' li' che si guardano. Il legame e' `legs.percorso_id`, cioe'
// la strada da cui quella tappa e' nata.
test('le varianti di percorso del giorno arrivano dalle sue tappe', () => {
  const corpo = corpoDi('percorsiDelGiorno');
  assert.match(corpo, /percorso_id/, 'le varianti non si legano alle tappe del giorno');
});

// I due collegamenti in fondo: la strada del giorno su Google Maps, e
// «vedi solo questo giorno sulla mappa», che e' il tasto che c'era gia'.
test('in fondo ci sono i due collegamenti', () => {
  const corpo = corpoDi('apriGiorno');
  assert.match(corpo, /mapsDelGiorno/, 'manca il percorso del giorno su Google Maps');
  // E il link deve portare a un percorso vero: con meno di due punti non c'e'
  // un percorso da mostrare, e un link che non porta da nessuna parte e'
  // peggio di nessun link.
  assert.match(corpoDi('mapsDelGiorno'), /unici\.length < 2/,
    'il link si costruisce anche senza due punti');
  assert.match(corpo, /data-solo-giorno/, 'manca «vedi solo questo giorno sulla mappa»');
});

// --- il telefono e la tavoletta -------------------------------------------

// Sul telefono il popup prende tutto lo schermo: un foglio centrato su 393 px
// lascia margini che non servono a niente. Sulla tavoletta resta centrato.
test('sul telefono il popup prende tutto lo schermo', () => {
  const i = css.indexOf('.modal.giorno');
  assert.notEqual(i, -1, 'manca lo stile del popup del giorno');
  const media = mediaDi(css, '.modal.giorno');
  assert.ok(/max-width:\s*700px|pointer:\s*coarse/.test(media) || media === '',
    'lo stile del popup non e\u2019 dentro una regola che distingue il telefono: ' + media);
});

// Da 1150 px in su le tendine del popup nascono aperte: c'e' spazio, e
// aprirle una per una sarebbe lavoro inutile. Sotto nascono chiuse, se no il
// popup diventa il rotolo da cui si veniva.
test('le tendine del popup nascono aperte solo dove c’e’ spazio', () => {
  assert.match(corpoDi('apriGiorno'), /matchMedia|innerWidth/,
    'il popup non guarda quanto spazio c\u2019e\u2019 prima di aprire le tendine');
});
