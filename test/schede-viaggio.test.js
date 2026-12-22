// Le cinque schede dentro un viaggio.
//
// Disegno: docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md
//
// La pagina di un viaggio era un rotolo: 28 tappe, 90 soste, 8 voci di
// preventivo, 30 giornate di diario, e la mappa schiacciata in mezzo. Niente
// va tolto: va solo smesso di mostrarlo tutto insieme.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { schedaDallHash } = esegui(app, ['SCHEDE', 'schedaDallHash']);

test('la scheda si legge dall\u2019indirizzo', () => {
  assert.equal(schedaDallHash('#/trip/38/mappa'), 'mappa');
  assert.equal(schedaDallHash('#/trip/38/conti'), 'conti');
});

// Un indirizzo vecchio - mandato a qualcuno, messo nei preferiti - non deve
// aprire una pagina vuota: apre Il giro, che e' quello che si guarda di piu'.
test('senza nome di scheda si apre Il giro', () => {
  assert.equal(schedaDallHash('#/trip/38'), 'giro');
  assert.equal(schedaDallHash('#/trip/38/'), 'giro');
  assert.equal(schedaDallHash('#/trip/38/sbagliata'), 'giro');
  assert.equal(schedaDallHash(''), 'giro');
});

test('le cinque sezioni esistono, e sono cinque', () => {
  for (const k of ['mappa', 'giro', 'conti', 'diario', 'utile'])
    assert.ok(app.includes(`data-scheda="${k}"`), `manca la sezione ${k}`);
});

// I riquadri coi numeri sono il colpo d'occhio: non appartengono a una scheda
// sola, e devono restare sopra la riga delle schede.
test('i riquadri dei numeri stanno fuori dalle schede', () => {
  const i = app.indexOf('<div class="tiles" style="margin-bottom:14px">');
  const j = app.indexOf('data-scheda=');
  assert.ok(i > 0 && j > i, 'i riquadri sono finiti dentro una scheda');
});

// Leaflet misura il contenitore quando lo disegna. In una scheda nascosta
// quella misura e' zero, e passando alla mappa resta un quadratino grigio.
test('passando alla mappa la si rimisura', () => {
  const i = app.indexOf('function apriScheda');
  assert.notEqual(i, -1, 'manca apriScheda');
  assert.match(app.slice(i, i + 900), /invalidateSize\(\)/,
    'cambiando scheda la mappa non viene rimisurata: resta grande zero');
});

// Cambiare scheda non deve ridisegnare la pagina: ridisegnare rifa' la mappa,
// e un tocco su una linguetta costerebbe una chiamata al server e una mappa nuova.
test('cambiare scheda non ridisegna la pagina', () => {
  const i = app.indexOf('function apriScheda');
  const corpo = app.slice(i, i + 900);
  assert.match(corpo, /replaceState/, 'la scheda non finisce nell\u2019indirizzo');
  assert.ok(!/\brender\(/.test(corpo), 'cambiare scheda ridisegna tutta la pagina');
});

// I riquadri coi numeri restano sopra le schede, come vuole il disegno - ma
// sono alti: misurati in locale, 418 px su una finestra alta 681. Aprendo la
// scheda della mappa, la mappa nasceva tutta sotto il bordo dello schermo e
// «la mappa si vede bene» non succedeva affatto. Allora la si va a vedere.
test('aprendo la scheda della mappa la mappa si va a vedere', () => {
  const i = app.indexOf('function apriScheda');
  const corpo = app.slice(i, i + 1400);
  assert.match(corpo, /scrollIntoView/, 'la mappa resta sotto il bordo dello schermo');
  assert.match(corpo, /requestAnimationFrame/,
    'lo scorrimento parte subito, e il scrollTo(0, 0) di render lo annulla');
});

// Il ridisegno in sottofondo dei punti d'interesse si fermava su un confronto
// esatto con «#/trip/<id>»: con la scheda nell'indirizzo non sarebbe mai piu' arrivato.
test('il ridisegno in sottofondo riconosce l\u2019indirizzo con la scheda', () => {
  assert.ok(!app.includes("location.hash !== '#/trip/' + id"),
    'il confronto esatto con #/trip/<id> e\u2019 ancora li\u2019: con la scheda non combacia mai');
});
