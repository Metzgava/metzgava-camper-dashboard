// Quello che si incolla nella cassetta: capirlo senza chiedere niente a
// nessuno. Sbagliare qui vuol dire andare a bussare al sito di qualcun altro
// perché uno ha scritto «chiedere a Paolo di park4night».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { capisciIncollato } from '../src/lib/cassetta.js';

test('un indirizzo di park4night è un posto', () => {
  const r = capisciIncollato('https://park4night.com/it/place/277443');
  assert.equal(r.tipo, 'park4night');
  assert.equal(r.p4n_id, '277443');
});

test('il solo numero è un posto di park4night', () => {
  assert.equal(capisciIncollato('277443').tipo, 'park4night');
});

test('un link di Google Maps con un punto solo è un posto', () => {
  assert.equal(capisciIncollato('https://www.google.com/maps/dir/?api=1&destination=45.0956,7.3474').tipo, 'maps-punto');
});

test('un link di Google Maps con partenza e arrivo è un percorso', () => {
  const r = capisciIncollato('https://www.google.com/maps/dir/?api=1&origin=45.0,7.0&destination=46.0,8.0');
  assert.equal(r.tipo, 'maps-percorso');
  assert.equal(r.punti.length, 2);
});

test('un link accorciato di Maps va seguito prima di leggerlo', () => {
  assert.equal(capisciIncollato('https://maps.app.goo.gl/abc123').tipo, 'maps-corto');
});

test('un altro indirizzo è un link', () => {
  assert.equal(capisciIncollato('https://www.visitnorway.com/lofoten').tipo, 'link');
});

test('del testo è un appunto, anche se dentro c’è la parola park4night', () => {
  assert.equal(capisciIncollato('chiedere a Paolo di park4night').tipo, 'nota');
  assert.equal(capisciIncollato('').tipo, 'nota');
  assert.equal(capisciIncollato(null).tipo, 'nota');
});

// Un indirizzo komoot cadeva in `{tipo: 'link'}`, come un sito qualunque: la
// cassetta sa riconoscere park4night e Maps, e proprio quello che porta dentro
// un giro in bici non lo vedeva.
//
// Due esiti, non uno. Un `komoot.com/tour/<numero>` si importa; uno smarttour o
// una guida no - non rispondono su `/v007/tours/` - e chi li incolla deve
// sentirsi dire **perche'**, invece di vedere il link finire fra i link.
test('un tour komoot si riconosce', () => {
  const r = capisciIncollato('https://www.komoot.com/tour/417792198');
  assert.equal(r.tipo, 'komoot-tour');
  assert.equal(r.id, '417792198');
  assert.equal(r.url, 'https://www.komoot.com/tour/417792198');
});

test('uno smarttour lo dice, invece di finire fra i link', () => {
  for (const u of ['https://www.komoot.com/smarttour/e1061582968',
                   'https://www.komoot.com/guide/50138/bikepacking']) {
    const r = capisciIncollato(u);
    assert.equal(r.tipo, 'komoot-da-leggere', u);
    assert.equal(r.url, u);
  }
});

test('una pagina komoot che non e ne un tour ne una guida resta un link', () => {
  assert.equal(capisciIncollato('https://www.komoot.com/').tipo, 'link');
});

// «guarda il giro su komoot» e' un appunto, non un indirizzo: la cassetta non
// deve andare a cercare un tour dentro una frase.
test('una frase che nomina komoot resta una nota', () => {
  assert.equal(capisciIncollato('guarda il giro su komoot.com/tour/417792198 domani').tipo, 'nota');
});

// Il messaggio della cassetta non e' un dettaglio: e' tutto quello che chi
// incolla un link riceve indietro. Uno smarttour messo fra i link senza una
// parola lascia chi l'ha incollato ad aspettare una tratta che non arrivera'
// mai, percio' il messaggio dice anche **cosa serve al suo posto**.
test('la cassetta spiega perche uno smarttour non si importa', () => {
  const rotta = readFileSync(new URL('../src/routes/pianifica.js', import.meta.url), 'utf8');
  const i = rotta.indexOf("letto.tipo === 'komoot-da-leggere'");
  assert.notEqual(i, -1, 'la cassetta non ha un ramo per i komoot che non si importano');
  const ramo = rotta.slice(i, i + 900);
  assert.match(ramo, /non si importa/, 'il messaggio non dice che non si importa');
  assert.match(ramo, /komoot\.com\/tour/, 'il messaggio non dice cosa serve al suo posto');
});
