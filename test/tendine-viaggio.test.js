// Le sei tendine della pagina di un viaggio.
//
// Disegno: docs/superpowers/specs/2026-12-23-la-pagina-del-viaggio-design.md
//
// Le cinque schede erano un buon rimedio al rotolo, e hanno portato un difetto
// loro: per vedere una cosa bisognava sapere dietro quale linguetta stava, e
// chi arrivava sulla scheda sbagliata non sapeva nemmeno che le altre
// esistessero. Il tasto del filmato, per dirne una, si poteva premere solo da
// dentro la scheda della mappa.
//
// Adesso la strada e' una sola, dall'alto in basso: i numeri, la mappa col suo
// filmato, il calendario, e sotto sei tendine. Una tendina chiusa **dice che
// cosa contiene**, col numero: nascondere senza dirlo e' la cosa che questo
// progetto non fa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { TENDINE, tendinaDallHash } = esegui(app, ['TENDINE', 'DA_SCHEDA', 'tendinaDallHash']);

test('le tendine sono sei, e si chiamano cosi’', () => {
  assert.deepEqual(Object.keys(TENDINE),
    ['tappe', 'spese', 'foto', 'diario', 'info', 'allenamenti']);
  assert.equal(TENDINE.tappe[1], 'Tappe e soste');
  assert.equal(TENDINE.spese[1], 'Spese e budget');
  assert.equal(TENDINE.allenamenti[1], 'Allenamenti');
});

test('ogni tendina ha la sua sezione nella pagina', () => {
  for (const k of Object.keys(TENDINE))
    assert.ok(app.includes(`data-tendina="${k}"`), `manca la sezione ${k}`);
});

// **Gli indirizzi vecchi.** Chi ha messo `#/trip/38/conti` fra i preferiti, o
// l'ha mandato a qualcuno, deve ritrovarci le spese - non una pagina che
// sembra quella sbagliata. La mappa non ha piu' una tendina perche' sta in
// cima: il suo indirizzo apre la pagina e basta, che e' esattamente dove la
// mappa si trova.
test('un indirizzo vecchio apre la tendina giusta', () => {
  assert.equal(tendinaDallHash('#/trip/38/conti'), 'spese');
  assert.equal(tendinaDallHash('#/trip/38/giro'), 'tappe');
  assert.equal(tendinaDallHash('#/trip/38/diario'), 'diario');
  assert.equal(tendinaDallHash('#/trip/38/utile'), 'info');
  assert.equal(tendinaDallHash('#/trip/38/mappa'), null);
});

test('un indirizzo nuovo apre la sua tendina', () => {
  assert.equal(tendinaDallHash('#/trip/38/spese'), 'spese');
  assert.equal(tendinaDallHash('#/trip/38/allenamenti'), 'allenamenti');
});

// Niente nome, o un nome inventato: la pagina si apre con tutte le tendine
// chiuse. Non e' un ripiego, e' il disegno - si arriva sui numeri e sulla
// mappa, e si apre quel che serve.
test('senza nome, o con un nome che non esiste, non si apre niente', () => {
  assert.equal(tendinaDallHash('#/trip/38'), null);
  assert.equal(tendinaDallHash('#/trip/38/constructor'), null);
  assert.equal(tendinaDallHash('#/trip/38/inventata'), null);
  assert.equal(tendinaDallHash(''), null);
  assert.equal(tendinaDallHash(null), null);
});

// Una tendina chiusa deve dire quante cose contiene, e una vuota deve dire che
// e' vuota invece di sparire: un viaggio senza foto ha una tendina «Foto ·
// nessuna», non una tendina in meno. Sparire e' il modo piu' veloce per far
// credere che una cosa non si possa fare.
test('ogni tendina porta il conto di quel che contiene', () => {
  const i = app.indexOf('function cartellinoTendina');
  assert.notEqual(i, -1, 'manca cartellinoTendina');
  const { cartellinoTendina } = esegui(app, ['cartellinoTendina']);
  assert.match(cartellinoTendina(0), /nessun|vuot/i,
    'una tendina vuota non dice che e\u2019 vuota');
  assert.match(cartellinoTendina(7), /\b7\b/, 'il conto non compare');
  assert.match(cartellinoTendina(1), /\b1\b/, 'il conto di una cosa sola non compare');
});

// I riquadri coi numeri sono il colpo d'occhio di tutto il viaggio: non
// appartengono a nessuna tendina e stanno sopra.
test('i riquadri dei numeri stanno fuori dalle tendine', () => {
  const i = app.indexOf('<div class="tiles" style="margin-bottom:14px">');
  // Non `data-tendina=` e basta: quella scrittura compare anche nel selettore
  // dentro apriTendina, molto prima del disegno, e l'ancora direbbe il falso.
  const j = app.indexOf('data-tendina="tappe"');
  assert.ok(i > 0 && j > i, 'i riquadri sono finiti dentro una tendina');
});

// **La mappa esce dalla sua scheda e sale in cima.** Era il difetto piu'
// concreto delle schede: il tasto del filmato viveva dentro la scheda della
// mappa, e da ogni altra scheda non si sapeva che ci fosse.
test('la mappa sta in cima, fuori da ogni tendina', () => {
  const m = app.indexOf('<div id="map" class="map tall">');
  const t = app.indexOf('data-tendina="tappe"');
  assert.ok(m > 0, 'la mappa non c\u2019e\u2019 piu\u2019');
  assert.ok(m < t, 'la mappa e\u2019 finita dentro una tendina');
  assert.ok(!app.includes('data-scheda="mappa"'),
    'la scheda della mappa e\u2019 ancora li\u2019');
});

// Aprire una tendina non deve ridisegnare la pagina: ridisegnare rifarebbe la
// mappa, e aprire una tendina costerebbe una chiamata al server.
test('aprire una tendina non ridisegna la pagina', () => {
  const i = app.indexOf('function apriTendina');
  assert.notEqual(i, -1, 'manca apriTendina');
  const corpo = app.slice(i, i + 900);
  assert.match(corpo, /replaceState/, 'la tendina non finisce nell\u2019indirizzo');
  assert.ok(!/\brender\(/.test(corpo), 'aprire una tendina ridisegna tutta la pagina');
});

// Il ridisegno in sottofondo dei punti d'interesse si fermava su un confronto
// esatto con «#/trip/<id>»: col nome di una tendina nell'indirizzo non
// arriverebbe mai piu'.
test('il ridisegno in sottofondo riconosce l’indirizzo con la tendina', () => {
  assert.ok(!app.includes("location.hash !== '#/trip/' + id"),
    'il confronto esatto con #/trip/<id> e\u2019 ancora li\u2019');
});

// --- quel che il server deve mandare --------------------------------------

// Il preventivo sta solo nel carico della pianificazione. Senza allargare
// datiViaggio, la tendina «Spese e budget» direbbe «nessuna» su un viaggio che
// ha otto voci di preventivo dentro: un numero sbagliato, e per giunta quello
// rassicurante.
test('il carico del viaggio porta il budget e i percorsi', () => {
  const trips = sorgente('src/routes/trips.js');
  const i = trips.indexOf('return { trip, legs, expenses, photos, workouts, soste, giornate, proposte');
  assert.notEqual(i, -1, 'non trovo cosa restituisce datiViaggio');
  assert.match(trips.slice(i, i + 200), /\bbudget\b/, 'datiViaggio non manda il budget');
  assert.match(trips.slice(i, i + 200), /\bpercorsi\b/, 'datiViaggio non manda i percorsi');
  // E che siano calcolati, non due nomi vuoti.
  const prima = trips.slice(Math.max(0, i - 900), i);
  assert.match(prima, /budgetDi\(/, 'il budget non viene calcolato');
  assert.match(prima, /percorsiDi\(/, 'i percorsi non vengono caricati');
});
