// I posti dove dormire sulla mappa, con i loro dati.
//
// Prima c'erano due buchi, e il secondo nascondeva il primo:
//
// 1. **Le proposte non si disegnavano affatto.** La mappa della
//    pianificazione disegnava le tratte e le soste, ma non i posti della
//    lavagna - cioe' proprio le piazzole e i campeggi su cui si sta
//    decidendo. Su un elenco di codici non si vede che due alternative
//    distano un chilometro.
// 2. **E non avevano le coordinate**, quindi non si sarebbero potute
//    disegnare comunque.
//
// E il pop-up di una sosta diceva solo il nome. Un nome, su una mappa,
// e' quello che si sa gia': quel che serve e' quanto costa, che giorno e',
// e come arrivarci.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const PAGINA = leggi('../public/app.js');
const DB = leggi('../src/lib/db.js');

// Il corpo di una funzione di primo livello: dalla riga che la apre alla
// graffa in colonna zero. Non si misura a caratteri, che si spostano.
function corpo(sorgente, nome) {
  const i = sorgente.indexOf(`function ${nome}(`);
  assert.ok(i > -1, `${nome} non si trova piu’`);
  const fine = sorgente.indexOf('\n}', i);
  assert.ok(fine > i, `${nome} non finisce con una graffa in colonna zero`);
  return sorgente.slice(i, fine);
}

test('una proposta puo’ portarsi dietro il sito del campeggio', () => {
  // park4night dice dove sta e com’e’; il sito del gestore dice se e’
  // aperto, quanto costa quest’anno e se si prenota. Sono due cose diverse
  // e servono tutt’e due.
  assert.match(DB, /ALTER TABLE proposte\s+ADD COLUMN IF NOT EXISTS sito TEXT/i,
    'manca la colonna `sito` sulle proposte');
});

test('la mappa disegna i posti della lavagna, non solo le tratte', () => {
  const m = corpo(PAGINA, 'disegnaGiro');
  assert.match(m, /d\.proposte/,
    'la mappa non guarda nemmeno le proposte: le piazzole non ci finiscono');
  assert.match(m, /lat != null/,
    'non si scartano le proposte senza coordinate: finirebbero a zero gradi');
});

test('e distingue i posti scelti dalle riserve', () => {
  // Una riserva e un posto scelto non possono avere lo stesso segno: la
  // mappa serve proprio a vedere quale si e’ deciso e cosa c’e’ intorno.
  const m = corpo(PAGINA, 'disegnaGiro');
  assert.match(m, /stato === 'scelto'/,
    'scelti e riserve si disegnano uguali: la mappa non dice piu’ niente');
});

test('il pop-up di un posto porta i suoi dati, non solo il nome', () => {
  const m = corpo(PAGINA, 'disegnaGiro');
  const i = m.indexOf('popupProposta');
  assert.ok(i > -1, 'il pop-up delle proposte non e’ una cosa sua');
  const p = corpo(PAGINA, 'popupProposta');
  assert.match(p, /prezzo/, 'il pop-up non dice quanto costa');
  assert.match(p, /giorno/, 'il pop-up non dice di che giorno e’');
  assert.match(p, /p\.link/, 'il pop-up non porta il link a park4night');
  assert.match(p, /p\.sito/, 'il pop-up non porta il sito del campeggio');
  assert.match(p, /perche/, 'il pop-up non dice perche’ e’ stato proposto');
});

test('il pop-up di una tratta dice anche quanto costa percorrerla', () => {
  // I chilometri da soli non si confrontano: fra due strade si sceglie sul
  // costo, e il costo e’ gasolio piu’ pedaggio.
  const m = corpo(PAGINA, 'disegnaGiro');
  assert.match(m, /costoTratta\(/, 'il pop-up della tratta non conta niente');
  const c = corpo(PAGINA, 'costoTratta');
  assert.match(c, /km_per_liter/, 'il costo del gasolio non guarda il consumo');
  assert.match(c, /fuel_price/, 'il costo del gasolio non guarda il prezzo al litro');
  assert.match(c, /toll_per_km/, 'il pedaggio non si conta');
  // **Zero non e' «non lo so».** Una tratta senza chilometri non costa
  // zero: non si sa quanto costa, e dirlo zero e' la bugia che rassicura.
  assert.match(c, /return null/,
    'senza chilometri deve dire che non lo sa, non zero');
});
