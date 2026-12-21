// Leggere un tour komoot pubblico, senza entrare.
//
// Provato contro l'API vera il 21/12/2026: `/v007/tours/<id>` e
// `/v007/tours/<id>/coordinates` rispondono **200 senza credenziali**, anche per
// i tour soltanto pianificati, e le coordinate portano la quota di ogni punto.
// Il `.gpx` invece risponde 403: vuole l'accesso, e qui non si usa.
//
// Le prove non vanno in rete: le due risposte vere stanno in `test/fixtures/`,
// prese da quel tour li' (Hebridean Hopscotch E4, Berneray -> Harris).
//
// La parte che conta sono i tre esiti diversi, perche' sono tre messaggi
// diversi per chi incolla un link: un tour che si legge, un tour **privato**
// (403), un tour **che non c'e'** (404). Nessuno dei tre e' «non ho capito».
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idDaLinkKomoot, tourPubblico, tracciaPubblica } from '../src/lib/komoot.js';

const fixture = f => JSON.parse(readFileSync(new URL('fixtures/' + f, import.meta.url), 'utf8'));
const TOUR = fixture('komoot-tour.json');
const COORD = fixture('komoot-coordinate.json');

// Un `fetch` finto che risponde quello che gli si dice, senza uscire di casa.
const finto = (stato, corpo) => async () => ({
  ok: stato >= 200 && stato < 300,
  status: stato,
  json: async () => corpo,
  text: async () => JSON.stringify(corpo),
});

test('riconosce un indirizzo di tour', () => {
  assert.deepEqual(idDaLinkKomoot('https://www.komoot.com/tour/417792198'),
    { tipo: 'tour', id: '417792198' });
  assert.deepEqual(idDaLinkKomoot('https://www.komoot.de/tour/417792198?ref=wtd'),
    { tipo: 'tour', id: '417792198' });
  assert.deepEqual(idDaLinkKomoot('komoot.com/tour/970606502/zoom'),
    { tipo: 'tour', id: '970606502' });
});

// Gli «smarttour» e le guide sono i link che stanno nel diario del viaggio: non
// rispondono su `/v007/tours/`, ne' nella forma `e1061582968` ne' in quella
// numerica. Restano buoni da leggere, e chi li incolla deve sentirselo dire -
// non vedere un errore generico.
test('uno smarttour si legge ma non si importa', () => {
  for (const u of ['https://www.komoot.com/smarttour/e1061582968',
                   'https://www.komoot.com/smarttour/14119045',
                   'https://www.komoot.com/guide/50138/bikepacking-in-scozia']) {
    assert.equal(idDaLinkKomoot(u).tipo, 'da-leggere', u);
  }
});

test('un indirizzo che non e komoot non e affar suo', () => {
  assert.equal(idDaLinkKomoot('https://www.park4night.com/it/place/33611'), null);
  assert.equal(idDaLinkKomoot('https://www.komoot.com/'), null);
  assert.equal(idDaLinkKomoot(''), null);
  assert.equal(idDaLinkKomoot(null), null);
});

test('privato e inesistente sono due errori diversi', async () => {
  await assert.rejects(() => tourPubblico('1', { fetch: finto(403) }), /privato/);
  await assert.rejects(() => tourPubblico('1', { fetch: finto(404) }), /non esiste|non c/);
  // E nessuno dei due si confonde con «komoot non risponde».
  await assert.rejects(() => tourPubblico('1', { fetch: finto(500) }), /komoot/i);
});

test('di un tour pubblico si leggono nome e numeri', async () => {
  const t = await tourPubblico('417792198', { fetch: finto(200, TOUR) });
  assert.match(t.nome, /Hebridean Hopscotch/);
  assert.equal(t.tipo, 'tour_planned');
  assert.equal(t.km, 73.3);
  assert.equal(t.durata_s, TOUR.duration);
  assert.equal(t.salita_dichiarata_m, 553);
});

// Komoot dichiara un dislivello piu' alto di quello che risulta misurando la
// traccia: il suo numero si tiene da parte col nome che ha, «dichiarato», e non
// si spaccia per una misura.
test('il dislivello di komoot resta quello dichiarato da komoot', async () => {
  const t = await tourPubblico('1', { fetch: finto(200, TOUR) });
  assert.ok('salita_dichiarata_m' in t);
  assert.equal(t.salita_m, undefined, 'il numero di komoot si presenta come una misura nostra');
});

test('la traccia esce come punti con la quota', async () => {
  const p = await tracciaPubblica('1', { fetch: finto(200, COORD) });
  assert.ok(p.length > 10);
  assert.equal(p.length, COORD.items.length);
  for (const x of p) {
    assert.equal(typeof x.lat, 'number');
    assert.equal(typeof x.lon, 'number');
    assert.equal(typeof x.alt, 'number');
  }
  assert.equal(p[0].lat, COORD.items[0].lat);
  assert.equal(p[0].lon, COORD.items[0].lng);
});

// Review Focus 4: una traccia con un punto solo o senza quote.
test('un punto senza quota non diventa quota zero', async () => {
  const senza = { items: [{ lat: 57.7, lng: -7.1 }, { lat: 57.8, lng: -7.2, alt: 12.5 }] };
  const p = await tracciaPubblica('1', { fetch: finto(200, senza) });
  assert.equal(p[0].alt, null, 'una quota che manca diventa zero metri sul livello del mare');
  assert.equal(p[1].alt, 12.5);
});

test('una traccia di un punto solo torna un punto solo, non un errore', async () => {
  const p = await tracciaPubblica('1', { fetch: finto(200, { items: [{ lat: 57.7, lng: -7.1, alt: 7 }] }) });
  assert.equal(p.length, 1);
});

test('una traccia vuota e vuota, non null', async () => {
  assert.deepEqual(await tracciaPubblica('1', { fetch: finto(200, { items: [] }) }), []);
  assert.deepEqual(await tracciaPubblica('1', { fetch: finto(200, {}) }), []);
});

// Il `.gpx` vuole le credenziali e qui non si usa: se qualcuno lo rimettesse,
// la lettura di un tour pubblico smetterebbe di funzionare per chi non ha un
// account komoot, e nessuna prova con un fetch finto se ne accorgerebbe.
test('la lettura pubblica non passa dal gpx', () => {
  const src = readFileSync(new URL('../src/lib/komoot.js', import.meta.url), 'utf8');
  const inizio = src.indexOf('export async function tourPubblico');
  assert.notEqual(inizio, -1);
  assert.doesNotMatch(src.slice(inizio), /\.gpx/,
    'la lettura pubblica chiede il gpx, che senza credenziali risponde 403');
});

// L'elenco degli allenamenti e' un'altra cosa e resta com'e': chiede i tour
// **registrati** dell'utente connesso, e li porta negli allenamenti.
test('la sincronizzazione degli allenamenti non e stata toccata', () => {
  const src = readFileSync(new URL('../src/lib/komoot.js', import.meta.url), 'utf8');
  assert.match(src, /type=tour_recorded/);
  assert.match(src, /export async function listTours/);
});

// **21/12/2026, trovato uscendo in rete e non con le fixture:** chiedendo
// `Accept: application/json` komoot risponde **406**. Vuole il suo
// `application/hal+json`, lo stesso che l'elenco degli allenamenti chiede da
// sempre. Nessuna prova con un `fetch` finto se ne sarebbe accorta - il finto
// risponde quello che gli si dice - quindi la prova guarda **cosa viene
// chiesto**, non cosa torna.
test('chiede a komoot il formato che komoot accetta', async () => {
  const visti = [];
  const spia = async (url, opt) => { visti.push({ url, opt }); return {
    ok: true, status: 200, json: async () => TOUR, text: async () => '' }; };
  await tourPubblico('1', { fetch: spia });
  await tracciaPubblica('1', { fetch: spia });
  assert.equal(visti.length, 2);
  for (const v of visti) {
    const accept = v.opt?.headers?.Accept || '';
    assert.match(accept, /hal\+json/,
      'con il solo application/json komoot risponde 406 Not Acceptable');
  }
});
