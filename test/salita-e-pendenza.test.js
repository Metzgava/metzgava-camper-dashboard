// Di un giro in bici o a piedi i numeri che contano non sono litri e pedaggi:
// sono **quanto si sale** e **quanto e' ripida la peggiore salita**. Il
import { readFileSync } from 'node:fs';
// proprietario ha una soglia sua - 500 metri di dislivello, pendenze sotto il
// 10-12% - e senza questi due numeri un giro non si puo' nemmeno giudicare.
//
// Il punto delicato e' la differenza fra «non lo so» e «zero».
//
//   `Number('')` fa `0`, ed e' finito. Una casella lasciata vuota, passata
//   diritta a `num`, diventa uno zero che sembra misurato. Howmore ha davvero
//   10 metri di dislivello: uno zero vero esiste, e vale quanto un numero
//   grande. Se il vuoto diventa zero, i due casi si confondono per sempre e
//   non c'e' modo di distinguerli dopo. E' la direzione rassicurante
//   dell'errore: la scheda resta piena e non dice piu' la verita'.
//
// E' lo stesso inciampo dell'altezza del camper, e la difesa e' la stessa:
// riconoscere il vuoto **prima** di convertirlo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { num } from '../src/lib/util.js';
import { sorgente, esegui } from './sorgente.js';

const server = sorgente('src/routes/trips.js');
const { numeriAltimetrici } = esegui(server, ['numeroAmmesso', 'numeriAltimetrici'], { num });

test('una casella vuota vuol dire «non lo so», non zero', () => {
  assert.equal(numeriAltimetrici({ salita_m: '' }, {}).salita_m, null);
  assert.equal(numeriAltimetrici({ pendenza_max: '' }, {}).pendenza_max, null);
  assert.equal(numeriAltimetrici({ salita_m: '   ' }, {}).salita_m, null);
});

test('uno zero scritto e uno zero misurato', () => {
  assert.equal(numeriAltimetrici({ salita_m: '0' }, {}).salita_m, 0);
  assert.equal(numeriAltimetrici({ salita_m: 0 }, {}).salita_m, 0);
  assert.equal(numeriAltimetrici({ pendenza_max: '0' }, {}).pendenza_max, 0);
});

test('quello che non arriva non si tocca', () => {
  assert.equal(numeriAltimetrici({}, { salita_m: 390 }).salita_m, 390);
  assert.equal(numeriAltimetrici({}, { pendenza_max: 9.4 }).pendenza_max, 9.4);
});

// Scourie-Kylesku: 390 metri e 9,4% misurati davvero.
test('i numeri misurati arrivano interi', () => {
  const r = numeriAltimetrici({ salita_m: '390', pendenza_max: '9.4' }, {});
  assert.equal(r.salita_m, 390);
  assert.equal(r.pendenza_max, 9.4);
});

// Il dislivello si conta in metri interi: mezzo metro di salita non esiste come
// informazione, e la colonna e' un intero.
test('il dislivello si arrotonda a metri interi', () => {
  assert.equal(numeriAltimetrici({ salita_m: '389.6' }, {}).salita_m, 390);
});

// Una pendenza negativa o una salita negativa sono una misura sbagliata, non un
// numero: meglio «non lo so» di un numero che non puo' esistere.
test('un numero che non puo esistere diventa «non lo so»', () => {
  assert.equal(numeriAltimetrici({ salita_m: '-10' }, {}).salita_m, null);
  assert.equal(numeriAltimetrici({ pendenza_max: '-3' }, {}).pendenza_max, null);
  assert.equal(numeriAltimetrici({ salita_m: 'tanta' }, {}).salita_m, null);
});

// Cancellare un numero misurato deve essere possibile: chi scrive la casella
// vuota su una tappa che aveva 390 metri sta dicendo «non lo so piu'», e il
// null deve arrivare al database invece di lasciare li' il vecchio numero.
test('svuotare la casella cancella il numero che c era', () => {
  assert.equal(numeriAltimetrici({ salita_m: '' }, { salita_m: 390 }).salita_m, null);
});

test('le due colonne esistono nel database, e ammettono il vuoto', () => {
  const db = sorgente('src/lib/db.js');
  assert.match(db, /ALTER TABLE legs ADD COLUMN IF NOT EXISTS salita_m INT;/);
  assert.match(db, /ALTER TABLE legs ADD COLUMN IF NOT EXISTS pendenza_max NUMERIC\(4,1\);/);
  // NOT NULL o un DEFAULT 0 trasformerebbero «non lo so» in «zero» dentro al
  // database, dove nessuna prova sul codice lo vedrebbe piu'.
  assert.doesNotMatch(db, /legs ADD COLUMN IF NOT EXISTS (salita_m|pendenza_max)[^;]*(NOT NULL|DEFAULT)/);
});

test('la rotta che salva una tappa scrive davvero le due colonne', () => {
  assert.match(server, /salita_m=\$\d+/);
  assert.match(server, /pendenza_max=\$\d+/);
});

// Se il proprietario corregge il dislivello a mano, quel numero non e' piu'
// ne' misurato da noi ne' dichiarato da komoot: e' suo. Lasciare la
// provenienza com'era farebbe dire alla pagina «600 m dichiarati» di un numero
// che ha scritto lui, cioe' attribuire a komoot una cifra che komoot non ha
// mai detto.
test('un dislivello corretto a mano perde la provenienza di prima', () => {
  const src = sorgente('src/routes/trips.js');
  assert.match(src, /salita_fonte=\$32/, 'l\u2019UPDATE non tocca la provenienza');
  const { fonteDopoLaMano } = esegui(src, ['fonteDopoLaMano']);
  // Non l'ha toccato: resta quello che era.
  assert.equal(fonteDopoLaMano({}, { salita_fonte: 'dichiarata' }), 'dichiarata');
  assert.equal(fonteDopoLaMano({}, { salita_fonte: 'misurata' }), 'misurata');
  // L'ha scritto lui: la provenienza di prima non vale piu'.
  assert.equal(fonteDopoLaMano({ salita_m: 600 }, { salita_fonte: 'dichiarata' }), null);
  assert.equal(fonteDopoLaMano({ salita_m: '' }, { salita_fonte: 'misurata' }), null);
  assert.equal(fonteDopoLaMano({ salita_m: 0 }, { salita_fonte: 'dichiarata' }), null);
});

// E i due campi devono esistere nel modulo, se no si correggono solo
// chiamando l'API a mano.
test('il modulo ha i campi per dislivello e pendenza', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /name="salita_m"/, 'nessun campo per il dislivello');
  assert.match(app, /name="pendenza_max"/, 'nessun campo per la pendenza');
  // Si mostrano solo dove hanno senso: un camper non ha un dislivello da dire.
  assert.match(app, /\$\('#altimetria', el\)\.hidden = !A_MUSCOLI\.has\(mezzo\(\)\)/,
    'i campi altimetrici si offrono anche su una tappa in camper');
});
