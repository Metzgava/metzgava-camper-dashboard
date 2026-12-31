// Dove si dice «Codice indietro», e come si chiude «Quanto si sente».
//
// **L'avviso del codice stava in ogni stanza.** Nasce dal 02/12/2026, quando
// in camper girava una versione vecchia e la pagina non aveva modo di dirlo:
// cinque ore di caccia a un guasto gia' corretto. Ma ripeterlo in tutte e
// cinque le stanze e' il modo di farlo diventare arredamento, e l'arredamento
// non si legge piu'. Resta su **Adesso**, che e' la pagina che si apre per
// prima e quella da cui si guarda il camper.
//
// L'avviso della radio invece resta dappertutto, e non e' un'incoerenza: il
// codice indietro e' un dubbio sui numeri, la radio spenta e' un guasto in
// corso che sta falsando quello che hai sotto gli occhi in **questo** momento,
// in qualunque stanza tu sia.
//
// **«Quanto si sente» si chiude**, perche' serve a montare la scatoletta e poi
// non la si guarda per mesi. Ma chiusa non deve nascondere una brutta notizia:
// il sommario dice sempre il peggiore, se no un apparecchio «al limite» --
// cioe' quello che funziona oggi e domani no -- sparirebbe dietro una tendina.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const presa = (nome, appoggi = {}) => {
  const i = app.indexOf(`function ${nome}(`);
  assert.ok(i > -1, `in app.js non c'e' ${nome}`);
  const j = app.indexOf('\n}', i);
  const nomi = Object.keys(appoggi);
  return new Function(...nomi, `${app.slice(i, j + 2)}\nreturn ${nome};`)(...nomi.map(n => appoggi[n]));
};
const esc = s => String(s ?? '');

// --- l'avviso del codice, stanza per stanza -------------------------------

const STANZE = [['#/adesso', '🔆', 'Adesso'], ['#/energia', '🧮', 'Energia'],
  ['#/storia', '📈', 'Storia'], ['#/comandi', '🎛️', 'Comandi'],
  ['#/impianto', '🔧', 'Impianto']];

const guscioIn = (hash, { codice = 'CODICE-INDIETRO', radio = 'RADIO-FERMA',
                         muta = 'SCATOLETTA-MUTA' } = {}) =>
  presa('guscio', {
    location: { hash }, STANZE, esc,
    etaInTestata: () => 'dati di adesso',
    fasciaCodice: () => codice,
    fasciaRadio: () => radio,
    // Aggiunta il 31/12/2026 con la terza fascia: queste prove **eseguono**
    // il guscio, quindi ogni avviso che nasce va passato. Le pretese di
    // prima non cambiano; dove sta questa lo prova `scatoletta-muta.test.js`.
    fasciaMuta: () => muta,
  })('<p>dentro</p>');

test('l’avviso del codice si vede su Adesso', () => {
  assert.match(guscioIn('#/adesso'), /CODICE-INDIETRO/);
});

test('e non si ripete nelle altre quattro stanze', () => {
  for (const h of ['#/energia', '#/storia', '#/comandi', '#/impianto'])
    assert.doesNotMatch(guscioIn(h), /CODICE-INDIETRO/, h);
});

test('senza indirizzo si e’ su Adesso, e l’avviso c’e’', () => {
  // All'apertura `location.hash` e' vuoto: la pagina parte da Adesso.
  assert.match(guscioIn(''), /CODICE-INDIETRO/);
});

test('l’avviso della radio invece resta in tutte le stanze', () => {
  for (const h of ['#/adesso', '#/energia', '#/storia', '#/comandi', '#/impianto'])
    assert.match(guscioIn(h), /RADIO-FERMA/, h);
});

// --- «Quanto si sente», chiudibile ----------------------------------------

const sentiti = lista => ({
  istantanee: lista.map(([nome, rssi]) => ({ apparecchio: nome, dati: { rssi } })),
});
const vista = (lista, aperte = new Set()) => presa('vistaSegnale', {
  dati: sentiti(lista), esc,
  antenna: r => `[${r}]`,
  apertoSe: c => (aperte.has(c) ? ' open' : ''),
  riassuntoSegnale: presa('riassuntoSegnale', { QUANTO: JSON.parse(
    JSON.stringify([[-60, 'ottimo', 4], [-75, 'buono', 3], [-85, 'debole', 2], [-999, 'al limite', 1]])) }),
})();

test('la sezione e’ una tendina che si ricorda se l’hai aperta', () => {
  const chiusa = vista([['bait interno', -55]]);
  assert.match(chiusa, /<details[^>]*data-chiave="segnale"/);
  assert.match(chiusa, /<summary/);
  assert.doesNotMatch(chiusa, /<details[^>]* open/, 'di suo nasce chiusa');
  assert.match(vista([['bait interno', -55]], new Set(['segnale'])), /<details[^>]* open/);
});

test('gli apparecchi stanno dentro la tendina', () => {
  const v = vista([['bait interno', -55], ['bait esterno', -88]]);
  assert.match(v, /bait interno/);
  assert.match(v, /bait esterno/);
  assert.ok(v.indexOf('bait interno') > v.indexOf('</summary>'),
    'le righe stanno fuori dalla tendina: chiuderla non chiuderebbe niente');
});

test('chiusa, dice lo stato del peggiore', () => {
  // Il motivo per cui esiste: «al limite» vuol dire che oggi funziona e
  // domani no. Nascosto dietro una tendina chiusa non lo saprebbe nessuno.
  assert.match(vista([['a', -55], ['b', -90]]), /<summary[^>]*>[^<]*al limite/);
  assert.match(vista([['a', -55], ['b', -80]]), /<summary[^>]*>[^<]*debole/);
});

test('chiusa, se vanno tutti bene lo dice in una riga', () => {
  const s = vista([['a', -55], ['b', -70]]).match(/<summary[^>]*>([^<]*)/)[1];
  assert.match(s, /Quanto si sente/);
  assert.match(s, /2/, 'quanti sono si legge anche da chiusa');
  assert.doesNotMatch(s, /debole|al limite/);
});

test('niente apparecchi, niente sezione', () => {
  assert.equal(vista([]), '');
});
