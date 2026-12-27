// **Il capo di una tappa e dove la sua traccia comincia davvero.**
//
// Il caso, misurato il 27/12/2026 sul viaggio «Cansiglio». Il ritorno era
// stato importato dal file di CarLock, che porta gli indirizzi e non le
// coordinate: l'indirizzo d'arrivo, geocodificato, e' finito nel centro del
// paese, **9,1 km** piu' a nord del punto dove il camper era davvero -- su,
// in mezzo al bosco. Fra quei due punti il calcolatore di
// strade ha disegnato una riga che non c'entrava col viaggio: 48,94 km dove
// il tracker ne diceva 41, e a un quarto del percorso passava 9 km lontano
// dalla strada fatta.
//
// Arrivata la traccia registrata, la riga si sostituisce -- quello il
// programma lo faceva gia'. Ma i capi restavano dove li aveva messi la
// geocodifica, e una pallina a nove chilometri dall'inizio della propria
// linea e' peggio di prima: adesso la riga e' vera, e il capo la smentisce.
//
// La regola e' quella di sempre in questo programma: **una misura batte una
// supposizione**. Il capo che viene dal tracker coincide con il primo punto
// della traccia -- misurato: sette cifre uguali -- quindi non si muove mai da
// se'. Si muove solo quello indovinato da un indirizzo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { capiDaRimettere } from '../src/lib/tracciati.js';

// Una traccia con la forma di quel ritorno. **I numeri sono d'esempio**: le
// coordinate vere di un viaggio non si scrivono nel codice, e qui conta la
// geometria -- un capo in cima, uno in fondo, e le distanze che ne escono.
const riga = [[46.0, 12.0], [45.9, 11.95], [45.7, 11.9]];

test('il capo indovinato da un indirizzo si rimette dove comincia la traccia', () => {
  // Il capo indovinato sta 9,1 km a nord dell'inizio della traccia (un grado
  // di latitudine sono 111,32 km); quello d'arrivo, trenta metri dalla fine.
  const r = capiDaRimettere({ from: { lat: 46.0 + 9.1 / 111.32, lon: 12.0 },
                              to: { lat: 45.7 + 0.03 / 111.32, lon: 11.9 } }, riga);
  assert.ok(r.from, 'il capo di partenza resta a nove chilometri dalla sua riga');
  assert.equal(r.from.lat, 46.0);
  assert.equal(r.from.lon, 12.0);
  // I metri si dicono: una correzione silenziosa e' una correzione che non si
  // puo' controllare.
  assert.ok(r.from.metri > 9000 && r.from.metri < 9300, 'metri sbagliati: ' + r.from.metri);
  // L'arrivo era gia' a trenta metri dalla fine della traccia: non si tocca.
  assert.equal(r.to, null, 'ha spostato un capo che era gia' + '\u2019 al suo posto');
});

test('il capo che viene dal tracker non si muove', () => {
  // Le coordinate che CarLock dichiara sono quelle del primo e dell'ultimo
  // punto: la differenza sta oltre il quinto decimale.
  const r = capiDaRimettere({ from: { lat: 46.00000012, lon: 12.00000034 },
                              to: { lat: 45.69999988, lon: 11.90000021 } }, riga);
  assert.deepEqual(r, { from: null, to: null });
});

test('senza una traccia non si rimette niente', () => {
  const capi = { from: { lat: 46.2, lon: 12.0 }, to: { lat: 45.6, lon: 11.9 } };
  // Una riga di un punto solo non ha due capi: spostarci sopra la partenza
  // **e** l'arrivo schiaccerebbe la tappa in un punto.
  assert.deepEqual(capiDaRimettere(capi, [[46.0, 12.0]]), { from: null, to: null });
  assert.deepEqual(capiDaRimettere(capi, []), { from: null, to: null });
  assert.deepEqual(capiDaRimettere(capi, null), { from: null, to: null });
});

test('un capo senza coordinate non si confronta con niente', () => {
  // `null` qui vuol dire «non lo so», e non lo so non si misura: spostare un
  // capo che non c'e' vorrebbe dire inventarlo.
  const r = capiDaRimettere({ from: { lat: null, lon: null }, to: null }, riga);
  assert.deepEqual(r, { from: null, to: null });
});

test('la soglia e\u0300 quella dei capi lontani, e si puo\u0300 stringere', () => {
  // Centocinquanta metri: dentro la soglia di duecento, fuori da una di
  // cento. La soglia non e' un gusto, e' la stessa che fa comparire
  // l'avviso «la traccia comincia lontano dal punto salvato».
  const capo = { from: { lat: 46.0 + 0.15 / 111.32, lon: 12.0 }, to: null };  // 150 m piu' a nord
  assert.equal(capiDaRimettere(capo, riga).from, null);
  assert.ok(capiDaRimettere(capo, riga, { lontano: 100 }).from, 'con la soglia stretta andava rimesso');
});

// ---------------------------------------------------------------------------
// E quello che succede nel programma vero: chi la chiama, e cosa si vede.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs';
const rotta = readFileSync(new URL('../src/routes/trips.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

const laSostituzione = (() => {
  const i = rotta.indexOf('I punti appena letti non si buttano');
  assert.ok(i > 0, 'il ramo che sostituisce la ricostruzione non si trova piu\u2019');
  const fine = rotta.indexOf('create++;', i);
  assert.ok(fine > i, 'non si delimita il ramo: finestra non affidabile');
  return rotta.slice(i, fine);
})();

test('sostituendo la ricostruzione, i capi seguono la traccia', () => {
  assert.match(laSostituzione, /capiDaRimettere\(/,
    'la riga diventa vera e il capo resta dove l\u2019aveva messo il geocodificatore');
  assert.match(laSostituzione, /from_lat=/, 'l\u2019aggiornamento non scrive i capi');
  // E si dice: una correzione silenziosa su un dato che lui ha visto e'
  // indistinguibile da un errore nostro.
  assert.match(laSostituzione, /capi_rimessi/, 'i capi si spostano senza dirlo');
  const risposta = rotta.slice(rotta.indexOf('res.json({ ok: true, create'), rotta.indexOf('res.json({ ok: true, create') + 300);
  assert.match(risposta, /capi_rimessi/, 'la risposta non riporta i capi rimessi');
});

test('la pagina dice, a parole, quando la strada e\u0300 ricostruita', () => {
  // Il titolo del bollino «CarLock» lo diceva gia', ma un `title` sul telefono
  // non esiste: non c'e' il passaggio del mouse. Il 27/12/2026 una tappa con
  // la strada disegnata dal calcolatore si leggeva come una tappa registrata,
  // e il cartello «strada da ridisegnare» non compariva perche' si accende
  // oltre i 15 km di scarto -- qui erano 7,9.
  const i = app.indexOf('CarLock</span>');
  assert.ok(i > 0, 'il bollino CarLock non si trova piu\u2019');
  const intorno = app.slice(i - 1200, i + 400);
  // **Scritto, non nel titolo.** La prima stesura di questa prova cercava
  // «strada ricostruita» nell'intorno e passava subito: quelle parole stavano
  // dentro il `title` di un altro cartello. Una prova che passa per il testo
  // invisibile prova esattamente la cosa sbagliata. Qui si pretende il
  // contenuto di un cartello, cioe' quello che si legge.
  assert.match(intorno, />[^<>]*ricostruita[^<>]*<\/span>/,
    'una strada disegnata dal programma si legge come una traccia registrata');
});

test('importando dal file si dice che le strade sono disegnate', () => {
  // Il file dei tragitti di CarLock porta orari, indirizzi e chilometri: la
  // strada no, e nemmeno le coordinate dei capi. Chi tocca quel tasto non ha
  // modo di saperlo, e si ritrova una riga inventata sopra un viaggio vero.
  // L'ancora e' la chiamata che **importa**, non quella dell'anteprima:
  // sono la stessa rotta a due indirizzi, e la prima non salva niente.
  const i = app.indexOf('/import/carlock`,');
  assert.ok(i > 0, 'la chiamata all\u2019import dal file non si trova piu\u2019');
  const dopo = app.slice(i, i + 3000);
  assert.match(dopo, /strade?[^]{0,40}(ricostruit|disegnat)/i,
    'dopo l\u2019import nessuno dice che le strade non sono quelle percorse');
});
