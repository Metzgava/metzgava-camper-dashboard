// Da una traccia vera a una tratta del viaggio.
//
import { sorgente, esegui } from './sorgente.js';
// **I chilometri escono dalla traccia, non da un router.** Il calcolatore di
// strade di questa app sa fare solo l'automobile (`geo.js`: `route/v1/driving`,
// `directions/driving-car`), quindi far nascere un giro in bici di li' vorrebbe
// dire scrivere chilometri d'automobile sotto l'etichetta «bici». E' il motivo
// per cui la prima stesura del disegno e' stata buttata.
//
// Il dislivello si misura col metodo del viaggio, lo stesso con cui sono stati
// misurati i ventisei giri di Scozia: **ricampiona** la linea a passo costante,
// **liscia** il profilo, e somma **solo gli scalini veri**. Sommare ingenuamente
// tutte le differenze positive gonfia la salita di due o tre volte, perche' il
// rumore di un metro su e uno giu' lungo un rettilineo diventa dislivello.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tappaDaTraccia } from '../src/lib/traccia-in-tappa.js';
import { mezzoDelloSport } from '../src/lib/komoot.js';
import { puntiGpx, intestazioneGpx } from '../src/lib/gpx.js';

// Una linea dritta verso est, lunga quanto si vuole, con le quote che si danno.
// A questa latitudine un grado di longitudine fa circa 61 km.
const linea = (quote, passoM = 100) => {
  const gradiPerMetro = 1 / 61000;
  return quote.map((alt, i) => ({ lat: 57.7, lon: -7.18 + i * passoM * gradiPerMetro, alt }));
};
const piatto = n => new Array(n).fill(10);
// Rumore di misura: su e giu' di un paio di metri lungo una strada piana.
const piattoConRumore = n => new Array(n).fill(0).map((_, i) => 10 + (i % 2 ? 2 : -2));

test('i chilometri escono dalla traccia, non da un router', () => {
  // Cento punti a cento metri l'uno dall'altro: poco meno di dieci chilometri.
  const t = tappaDaTraccia(linea(piatto(100)), { mezzo: 'bici' });
  assert.ok(t.distance_km > 9 && t.distance_km < 10.2, 'misurati ' + t.distance_km + ' km');
});

test('il dislivello si liscia prima di sommarlo', () => {
  // Una strada piana con due metri di rumore non fa salita. Sommando le
  // differenze positive farebbe duecento metri di dislivello dal niente.
  assert.equal(tappaDaTraccia(linea(piattoConRumore(100)), { mezzo: 'bici' }).salita_m, 0);
});

test('una salita vera si conta', () => {
  // Dieci metri ogni cento: cinquanta punti, cinquecento metri di dislivello.
  const t = tappaDaTraccia(linea(piatto(50).map((_, i) => 10 + i * 10)), { mezzo: 'bici' });
  assert.ok(Math.abs(t.salita_m - 490) <= 25, 'misurati ' + t.salita_m + ' m');
});

test('la pendenza massima si conta su 300 m', () => {
  // Dieci metri ogni cento fa il 10%.
  const t = tappaDaTraccia(linea(piatto(50).map((_, i) => 10 + i * 10)), { mezzo: 'bici' });
  assert.ok(Math.abs(t.pendenza_max - 10) <= 1.5, 'misurata ' + t.pendenza_max + '%');
});

// Review Focus 4: una traccia senza quote.
test('senza quote il dislivello e null, non zero', () => {
  const senza = linea(piatto(50)).map(({ lat, lon }) => ({ lat, lon, alt: null }));
  const t = tappaDaTraccia(senza, { mezzo: 'bici' });
  assert.equal(t.salita_m, null);
  assert.equal(t.pendenza_max, null);
  // I chilometri invece si misurano lo stesso: non dipendono dalle quote.
  assert.ok(t.distance_km > 4);
});

test('una quota che manca a meta traccia non fa finta di niente', () => {
  const punti = linea(piatto(50));
  punti[20].alt = null;
  const t = tappaDaTraccia(punti, { mezzo: 'bici' });
  assert.equal(t.salita_m, null, 'un profilo bucato si somma come se fosse intero');
});

test('una traccia di un punto solo non diventa una tappa', () => {
  assert.equal(tappaDaTraccia([{ lat: 57.7, lon: -7.18, alt: 7 }], { mezzo: 'bici' }), null);
  assert.equal(tappaDaTraccia([], { mezzo: 'bici' }), null);
  assert.equal(tappaDaTraccia(null, { mezzo: 'bici' }), null);
});

// Review Focus 3: un anello. Partenza e arrivo sono lo stesso punto, e va bene.
test('un anello si chiude: i due capi coincidono e non e un errore', () => {
  const andata = linea(piatto(30));
  const anello = [...andata, ...andata.slice(0, -1).reverse()];
  const t = tappaDaTraccia(anello, { mezzo: 'bici', nome: 'Barra e Vatersay' });
  assert.ok(t, 'un anello non diventa una tappa');
  assert.equal(t.from_lat, t.to_lat);
  assert.equal(t.from_lon, t.to_lon);
  assert.equal(t.from_name, t.to_name, 'i due capi di un anello hanno nomi diversi');
  assert.match(t.from_name, /Barra e Vatersay/);
});

test('la riga da disegnare e la traccia, punto per punto', () => {
  const punti = linea(piatto(30));
  const t = tappaDaTraccia(punti, { mezzo: 'bici' });
  assert.equal(t.geometry.length, punti.length);
  assert.deepEqual(t.geometry[0], [punti[0].lat, punti[0].lon]);
  // Due numeri per punto, non un oggetto: e' il formato che la mappa legge.
  assert.equal(t.geometry[5].length, 2);
});

test('il mezzo arriva nella tappa, e non diventa camper', () => {
  assert.equal(tappaDaTraccia(linea(piatto(10)), { mezzo: 'bici' }).mezzo, 'bici');
  assert.equal(tappaDaTraccia(linea(piatto(10)), { mezzo: 'piedi' }).mezzo, 'piedi');
});

// Un giro importato non si fa in camper nemmeno per sbaglio: chi non dice il
// mezzo non sta importando un giro.
test('un mezzo che non va a muscoli non si importa come giro', () => {
  assert.throws(() => tappaDaTraccia(linea(piatto(10)), { mezzo: 'camper' }), /muscoli|bici|piedi/);
  assert.throws(() => tappaDaTraccia(linea(piatto(10)), {}), /muscoli|bici|piedi/);
});

// Una tappa importata e' una proposta, non un fatto: resta da confermare, come
// ogni tappa che l'app mette in mappa da sola.
test('una tappa importata nasce da confermare', () => {
  assert.equal(tappaDaTraccia(linea(piatto(10)), { mezzo: 'bici' }).da_confermare, true);
});

// La durata non si inventa: komoot la dichiara, e se non c'e' resta vuota. Una
// durata stimata da una velocita' media scelta da noi sarebbe un numero nostro
// presentato come un numero del giro.
test('la durata arriva da fuori o resta vuota', () => {
  assert.equal(tappaDaTraccia(linea(piatto(10)), { mezzo: 'bici' }).duration_min, null);
  assert.equal(tappaDaTraccia(linea(piatto(10)), { mezzo: 'bici', durata_s: 3600 }).duration_min, 60);
});

// Il piano lo dice e vale la pena fissarlo in una prova: questa strada non
// passa dal calcolatore di strade. Si guarda il codice senza i commenti -
// spiegare perche' un router non si usa vuol dire nominarlo.
test('la tappa non nasce da un router', () => {
  const src = readFileSync(new URL('../src/lib/traccia-in-tappa.js', import.meta.url), 'utf8')
    .split('\n').filter(r => !r.trim().startsWith('//')).join('\n');
  for (const vietato of ['percorsiConTappe', 'variantiTratto', 'contaVarianti',
                         'tappeDaPercorso', 'route/v1', 'directions/', 'geo.js']) {
    assert.ok(!src.includes(vietato),
      'la tappa importata passa da ' + vietato + ', che sa fare solo l\u2019automobile');
  }
});

// Lo sport che komoot dichiara dice con cosa si va. Le sue parole sono tante e
// cambiano, percio' si guarda la radice; e quello che non si riconosce non si
// indovina, perche' il mezzo sbagliato porta con se' il colore sbagliato, lo
// strato sbagliato e la durata sbagliata.
test('lo sport di komoot dice il mezzo', () => {
  for (const s of ['touringbicycle', 'mtb', 'racebike', 'citybike', 'e_touringbicycle'])
    assert.equal(mezzoDelloSport(s), 'bici', s);
  for (const s of ['hike', 'jogging', 'nordicwalking', 'mountaineering'])
    assert.equal(mezzoDelloSport(s), 'piedi', s);
});

test('uno sport che non si riconosce non si indovina', () => {
  for (const s of ['skitour', 'climbing', 'sailing', 'rowing', '', null])
    assert.equal(mezzoDelloSport(s), null, String(s));
  // Un motore non e' muscoli, per quanto la parola finisca in «cycle».
  assert.equal(mezzoDelloSport('motorcycle'), null);
});

// La rotta della cassetta scrive la tappa senza passare dal calcolatore di
// strade, e col mezzo che lo sport ha detto.
test('la cassetta scrive la tappa dalla traccia, non da una variante', () => {
  const rotta = readFileSync(new URL('../src/routes/pianifica.js', import.meta.url), 'utf8');
  const i = rotta.indexOf('async function giroDaKomoot');
  assert.notEqual(i, -1, 'la cassetta non sa fare una tappa da un tour komoot');
  const corpo = rotta.slice(i, rotta.indexOf('\n}', i));
  assert.ok(corpo.includes('tappaDaTraccia'), 'la tappa non nasce dalla traccia');
  for (const vietato of ['contaVarianti', 'nuovoPercorso', 'percorsiConTappe', 'tappeDaPercorso'])
    assert.ok(!corpo.includes(vietato), 'la tappa passa da ' + vietato + ', che calcola in automobile');
  // Le due colonne altimetriche devono arrivare al database: misurarle e poi
  // non scriverle lascerebbe la scheda vuota e nessuno saprebbe perche'.
  assert.ok(corpo.includes('salita_m') && corpo.includes('pendenza_max'),
    'il dislivello misurato non viene scritto');
  assert.ok(corpo.includes('da_confermare'), 'la tappa importata non nasce da confermare');
});

// ---- La seconda strada: un file GPX ----
//
// Komoot non da' tutto: gli smarttour e le guide non si importano, e un giro
// registrato da qualcun altro potrebbe non essere pubblico. Un GPX arriva da
// qualunque parte, e deve diventare la **stessa** tappa che diventerebbe un
// tour komoot: se le due strade dessero due tappe diverse, quale delle due e'
// quella vera?
test('un GPX diventa la stessa tappa di una traccia komoot', () => {
  const punti = puntiGpx(readFileSync(new URL('fixtures/giro.gpx', import.meta.url), 'utf8'));
  assert.equal(punti.length, 8);
  const daFile = tappaDaTraccia(punti, { mezzo: 'bici', nome: 'Barra e Vatersay' });
  const daKomoot = tappaDaTraccia(punti.map(p => ({ ...p })), { mezzo: 'bici', nome: 'Barra e Vatersay' });
  assert.deepEqual(daFile, daKomoot);
  assert.ok(daFile.distance_km > 0.7, 'misurati ' + daFile.distance_km + ' km');
  // Il dislivello grezzo e' 103 m; misurati ne restano 80, perche' la
  // lisciatura lavora su cinquecento metri e questa traccia e' lunga ottocento:
  // i capi ci rimettono. Su un giro vero di decine di chilometri l'effetto non
  // si vede; su una passeggiata di un chilometro il dislivello esce un po'
  // basso, ed e' il prezzo da pagare per non gonfiarlo di due o tre volte.
  assert.ok(daFile.salita_m >= 75, 'misurati ' + daFile.salita_m + ' m');
});

test('il GPX dice nome e sport quando li ha', () => {
  const xml = readFileSync(new URL('fixtures/giro.gpx', import.meta.url), 'utf8');
  const i = intestazioneGpx(xml);
  assert.equal(i.nome, 'Barra e Vatersay');
  assert.equal(mezzoDelloSport(i.sport), 'bici');
});

test('un GPX che non dice lo sport non lo fa indovinare', () => {
  const xml = readFileSync(new URL('fixtures/senza-quote.gpx', import.meta.url), 'utf8');
  const i = intestazioneGpx(xml);
  assert.equal(i.nome, 'Camminata senza quote');
  assert.equal(mezzoDelloSport(i.sport), null, 'il mezzo viene indovinato dal nulla');
});

test('un GPX senza quote da una tappa senza dislivello, non con zero', () => {
  const punti = puntiGpx(readFileSync(new URL('fixtures/senza-quote.gpx', import.meta.url), 'utf8'));
  const t = tappaDaTraccia(punti, { mezzo: 'piedi', nome: 'Camminata' });
  assert.equal(t.salita_m, null);
  assert.ok(t.distance_km > 0);
});

test('un file che non e un GPX non da nessun punto', () => {
  assert.deepEqual(puntiGpx('questo non e un gpx'), []);
  assert.deepEqual(puntiGpx(''), []);
  assert.deepEqual(puntiGpx(null), []);
  // E quindi nessuna tappa, invece di una tappa vuota.
  assert.equal(tappaDaTraccia(puntiGpx('ciao'), { mezzo: 'bici' }), null);
});

// L'elenco degli allenamenti legge gli stessi file con `parseGpx`, la cui
// traccia e' assottigliata a cinquecento punti: va bene per disegnare, non per
// misurare. Le due letture restano separate.
test('la lettura degli allenamenti non e stata toccata', () => {
  const src = readFileSync(new URL('../src/lib/gpx.js', import.meta.url), 'utf8');
  assert.match(src, /samplePoints\(pts\.map/);
  assert.match(src, /export function parseGpx/);
});

test('la rotta del GPX non indovina il mezzo e misura la traccia', () => {
  const rotta = readFileSync(new URL('../src/routes/pianifica.js', import.meta.url), 'utf8');
  const i = rotta.indexOf("router.post('/trips/:id/giro-gpx'");
  assert.notEqual(i, -1, 'non c\u2019e\u2019 nessuna rotta per caricare un GPX');
  const corpo = rotta.slice(i, i + 2600);
  assert.ok(corpo.includes('tappaDaTraccia'), 'la tappa non nasce dalla traccia');
  assert.ok(corpo.includes('puntiGpx'), 'legge la traccia assottigliata degli allenamenti');
  // Chi carica sceglie il mezzo; se non lo dice si guarda il file; se nemmeno
  // il file lo dice, si chiede invece di indovinare.
  assert.ok(/A_MUSCOLI\.has\(String\(req\.body\?\.mezzo/.test(corpo), 'il mezzo scelto da chi carica non viene guardato');
  assert.ok(corpo.includes('mezzoDelloSport'), 'lo sport dichiarato nel file non viene guardato');
  assert.ok(/if \(!mezzo\)[\s\S]{0,200}status\(400\)/.test(corpo), 'senza mezzo la tappa si crea lo stesso, indovinando');
  // Il file non tocca il disco: una traccia caricata non serve a nessuno dopo
  // trenta secondi.
  assert.ok(corpo.includes('memoryStorage') || rotta.includes('memoryStorage'),
    'il GPX viene salvato su disco');
  assert.ok(corpo.includes('salita_m') && corpo.includes('pendenza_max'),
    'il dislivello misurato non viene scritto');
  assert.ok(corpo.includes('da_confermare'), 'la tappa caricata non nasce da confermare');
  // Un GPX non dichiara il dislivello: quello che diciamo l'abbiamo contato noi.
  assert.ok(corpo.includes('m misurati'),
    'il messaggio non dice che quel dislivello l\u2019abbiamo misurato noi');
});

// Una rotta che nessuna pagina chiama non serve a niente: il tasto per caricare
// un GPX sta accanto alla cassetta, che e' il posto dove si butta dentro tutto
// il resto.
test('la pagina ha il tasto per caricare un giro', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /id="giro-gpx"[^>]*accept="\.gpx/, 'non c\u2019e\u2019 nessun campo per scegliere un GPX');
  assert.match(app, /\/giro-gpx`, \{ method: 'POST', body: fd \}/, 'il file non viene mandato alla rotta');
  // Il mezzo si chiede solo quando il file non lo dice, e non rispondere vuol
  // dire lasciar perdere: nessun mezzo viene scelto al posto di chi tace.
  assert.match(app, /function chiediIlMezzo/, 'non si puo\u2019 dire che mezzo era');
  assert.match(app, /if \(!mezzo\) \{ esito\.textContent = 'Lasciato stare/,
    'chiudendo senza rispondere il giro entra lo stesso, con un mezzo indovinato');
});

// ---- Da dove viene il dislivello ----
//
// Komoot il dislivello lo **dichiara**, e il suo numero e' la somma delle sue
// quote: su Berneray→Harris fa 553 m, che e' esattamente quello che komoot
// mostra. Rimisurarlo da noi, sulle stesse quote gia' lavorate da loro, da' una
// stima peggiore della stessa cosa: 387 m, cioe' 5,3 m per chilometro su una
// strada di Harris, che non sta in piedi.
//
// Quindi: **quando la fonte dichiara una salita, si riporta la sua**, e si dice
// che e' sua. Il nostro numero serve per un GPX che non dichiara niente, e si
// dice che e' nostro. Mettere il nostro come verita' e quello di komoot fra
// parentesi come se fosse il dubbio era il contrario di questo.
test('se la fonte dichiara la salita, si riporta la sua', () => {
  const punti = puntiGpx(readFileSync(new URL('fixtures/giro.gpx', import.meta.url), 'utf8'));
  const t = tappaDaTraccia(punti, { mezzo: 'bici', nome: 'Giro', salita_dichiarata_m: 553 });
  assert.equal(t.salita_m, 553);
  assert.equal(t.salita_fonte, 'dichiarata');
});

test('senza una salita dichiarata si misura, e si dice che e nostra', () => {
  const punti = puntiGpx(readFileSync(new URL('fixtures/giro.gpx', import.meta.url), 'utf8'));
  const t = tappaDaTraccia(punti, { mezzo: 'bici', nome: 'Giro' });
  assert.ok(t.salita_m > 0);
  assert.equal(t.salita_fonte, 'misurata');
});

test('senza quote e senza dichiarazione non c e nessuna fonte', () => {
  const punti = puntiGpx(readFileSync(new URL('fixtures/senza-quote.gpx', import.meta.url), 'utf8'));
  const t = tappaDaTraccia(punti, { mezzo: 'piedi', nome: 'Camminata' });
  assert.equal(t.salita_m, null);
  assert.equal(t.salita_fonte, null);
});

// Una salita dichiarata senza senso non si riporta per il solo fatto di essere
// stata dichiarata: si torna a misurare.
test('una salita dichiarata assurda non si beve', () => {
  const punti = puntiGpx(readFileSync(new URL('fixtures/giro.gpx', import.meta.url), 'utf8'));
  for (const assurda of [-10, 'tanta', NaN, 99999]) {
    const t = tappaDaTraccia(punti, { mezzo: 'bici', nome: 'Giro', salita_dichiarata_m: assurda });
    assert.equal(t.salita_fonte, 'misurata', String(assurda));
  }
});

// Il filtro tarato: il rumore di un metro su e uno giu' resta zero, ma una
// strada che rotola davvero non viene appiattita a un terzo.
test('il filtro non appiattisce una strada che rotola', () => {
  const vere = JSON.parse(readFileSync(new URL('fixtures/komoot-coordinate.json', import.meta.url), 'utf8'));
  const punti = (vere.items || vere).map(x => ({ lat: x.lat, lon: x.lng, alt: x.alt }));
  const t = tappaDaTraccia(punti, { mezzo: 'bici', nome: 'E4' });
  // Komoot ne dichiara 553 sulla traccia intera; qui i punti sono uno su venti,
  // quindi il numero e' piu' basso, ma deve restare dello stesso ordine e non
  // crollare a un terzo come faceva con la soglia di tre metri.
  assert.ok(t.salita_m >= 150, 'misurati solo ' + t.salita_m + ' m: il filtro mangia salita vera');
});

test('la provenienza arriva fino al database e alla pagina', () => {
  const db = readFileSync(new URL('../src/lib/db.js', import.meta.url), 'utf8');
  assert.match(db, /ADD COLUMN IF NOT EXISTS salita_fonte TEXT/, 'la colonna non esiste');
  const rotta = readFileSync(new URL('../src/routes/pianifica.js', import.meta.url), 'utf8');
  // Due inserimenti - komoot e GPX - e tutti e due devono scriverla, se no
  // la pagina direbbe «misurato» di un numero che non abbiamo misurato.
  assert.equal((rotta.match(/t\.salita_fonte/g) || []).length, 2,
    'uno dei due inserimenti non scrive la provenienza');
  assert.match(rotta, /salita_dichiarata_m: tour\.salita_dichiarata_m/,
    'la salita dichiarata da komoot non arriva alla tappa');
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /DA_CHI\[l\.salita_fonte\]/, 'la pagina non dice da dove viene il dislivello');
});

// Un GPX senza orari - cioe' un percorso disegnato invece che registrato, che
// e' il caso piu' comune di tutti - non ha durata. La colonna `duration_min`
// pero' e' NOT NULL, e passarle un null esplicito faceva **500 con l'errore di
// Postgres in faccia al proprietario**.
test('un GPX senza orari entra lo stesso, senza durata inventata', () => {
  const rotta = readFileSync(new URL('../src/routes/pianifica.js', import.meta.url), 'utf8');
  // I due inserimenti dei giri importati - komoot e GPX - sono i soli che
  // possano avere una durata che non si sa. `inMappa`, che scrive le tappe di
  // una strada calcolata, una durata ce l'ha sempre.
  assert.equal((rotta.match(/t\.duration_min \?\? 0/g) || []).length, 2,
    'tutti e due gli inserimenti dei giri devono reggere una durata che non si sa');
  for (const chiave of ["router.post('/trips/:id/giro-gpx'", 'async function giroDaKomoot']) {
    const i = rotta.indexOf(chiave);
    assert.notEqual(i, -1, chiave);
    const corpo = rotta.slice(i, i + 2600);
    assert.ok(!/t\.duration_min(?!\s*\?\?)/.test(corpo),
      chiave + ': passa duration_min cosi\u2019 com\u2019e\u2019, e un null fa 500');
  }
});

// E uno zero scritto in quella colonna non va letto come «zero minuti»: la
// riga diceva «0m di cammino» di una camminata che e' durata quel che e'
// durata e che nessuno ha cronometrato.
test('una durata che non si sa non si scrive come zero minuti', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  // `capiTratta` compare in piu' punti: qui serve la riga dell'itinerario,
  // quella che porta i chilometri in grassetto.
  const i = app.indexOf('${esc(capiTratta(l))}</b></div><div class="nowrap">');
  assert.notEqual(i, -1, 'la riga dell\u2019itinerario non si trova piu\u2019');
  const riga = app.slice(i, i + 420);
  assert.ok(riga.includes('l.duration_min > 0'),
    'la riga della tappa scrive «0m» di una durata che non si conosce');
});

// ---- Modificare un giro non deve portargli via la traccia ----
//
// `PUT /legs/:id` rifa' il tragitto di ogni tappa non in camper quando arrivano
// gli orari - e il modulo di modifica li manda **sempre**, anche vuoti. Per una
// tappa in traghetto va bene: la sua riga e' una linea fra due porti e si puo'
// rifare. Per un giro importato no: **la sua riga e' la traccia vera**, e
// rifarla la sostituisce con un segmento di due punti coi chilometri in linea
// d'aria. Su un anello i due capi coincidono, quindi la distanza in linea
// d'aria e' zero: il giro sparisce dalla mappa e la riga resta a dire
// «0 km · 553 m dichiarati». E' la direzione rassicurante dell'errore: una
// tappa che sembra ancora a posto e non e' piu' vera.
test('un giro importato non si lascia rifare il tragitto', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf("if (m.mezzo !== 'camper') {");
  assert.notEqual(i, -1);
  const ramo = src.slice(i, i + 900);
  assert.ok(/tracciaSua|aMuscoli/.test(ramo),
    'il ramo che rifa\u2019 il tragitto non distingue un giro importato da un traghetto');
});

test('una traccia vera si riconosce e non si sostituisce con due punti', () => {
  const src = sorgente('src/routes/trips.js');
  const { tracciaSua } = esegui(src, ['tracciaSua'], {
    A_MUSCOLI: new Set(['bici', 'piedi']),
    mezzoValido: m => ['bici', 'piedi', 'camper', 'traghetto'].includes(m) ? m : 'camper',
  });
  const linea = JSON.stringify([[57, -7], [57.1, -7], [57.2, -7], [57.3, -7]]);
  // Un giro con la sua traccia: intoccabile.
  assert.equal(tracciaSua({ mezzo: 'bici', geometry: linea }), true);
  assert.equal(tracciaSua({ mezzo: 'piedi', geometry: JSON.parse(linea) }), true);
  // Un traghetto ha una linea fra due porti: quella si rifa' come sempre.
  assert.equal(tracciaSua({ mezzo: 'traghetto', geometry: linea }), false);
  // Un giro senza traccia non ha niente da proteggere.
  assert.equal(tracciaSua({ mezzo: 'bici', geometry: JSON.stringify([[57, -7], [58, -7]]) }), false);
  assert.equal(tracciaSua({ mezzo: 'bici', geometry: null }), false);
  // Una geometria illeggibile non deve far esplodere il salvataggio.
  assert.equal(tracciaSua({ mezzo: 'bici', geometry: 'questa non e json' }), false);
});

// ---- Una traccia piu' corta della finestra di lisciatura non si misura ----
//
// `aPasso` campiona ogni cento metri e `liscia` media su cinque campioni: su
// una traccia di centocinquanta metri i campioni sono tre, la media li
// appiattisce tutti allo stesso valore e la salita esce **zero**. Non e' una
// stima bassa, e' uno zero: e `0` in quest'app vuol dire «misurato piatto» -
// Howmore ha davvero dieci metri - mentre qui non abbiamo misurato niente.
// Sotto la finestra di lisciatura il metodo non sa rispondere, e lo dice.
test('una traccia troppo corta da null, non zero', () => {
  const salita = (metri, dislivello) => {
    const n = 30, passo = metri / (n - 1);
    const punti = Array.from({ length: n }, (_, i) => ({
      lat: 57 + i * passo / 111320, lon: -7, alt: 100 + i / (n - 1) * dislivello,
    }));
    return tappaDaTraccia(punti, { mezzo: 'piedi', nome: 'Raccordo' });
  };
  for (const metri of [55, 150, 250, 400]) {
    const t = salita(metri, 50);
    assert.equal(t.salita_m, null, metri + ' m: salita ' + t.salita_m + ' invece di null');
    assert.equal(t.pendenza_max, null, metri + ' m: pendenza ' + t.pendenza_max);
    assert.equal(t.salita_fonte, null, metri + ' m: fonte ' + t.salita_fonte);
    // I chilometri invece si misurano benissimo anche su cento metri.
    assert.ok(t.distance_km >= 0, metri + ' m');
  }
  // Appena la traccia e' abbastanza lunga, il dislivello torna.
  const lunga = salita(3000, 150);
  assert.ok(lunga.salita_m > 50, 'su tre chilometri misura ' + lunga.salita_m + ' m');
  assert.equal(lunga.salita_fonte, 'misurata');
});

// Su una traccia troppo corta anche una salita dichiarata resta fuori: senza
// un misurato con cui confrontarla non si puo' dire se e' credibile. Ma il
// giro entra lo stesso, coi suoi chilometri.
test('su una traccia corta una dichiarazione non si beve al buio', () => {
  const punti = Array.from({ length: 10 }, (_, i) => ({ lat: 57 + i * 0.0001, lon: -7, alt: 100 + i }));
  const t = tappaDaTraccia(punti, { mezzo: 'piedi', nome: 'Due passi', salita_dichiarata_m: 900 });
  assert.equal(t.salita_m, null);
  assert.ok(t.distance_km >= 0);
});

// ---- La riga da disegnare non e' la riga da misurare ----
//
// I chilometri si misurano sui punti veri: assottigliare prima taglia gli
// angoli e toglie strada. Ma quella stessa geometria e' anche quella che parte
// verso il browser **a ogni apertura del viaggio**, e un GPX registrato a un
// punto al secondo su quattro ore fa quattordicimila coppie. Si misura sul
// pieno e si salva l'assottigliato, che e' quello che gia' si fa per gli
// allenamenti.
test('la traccia si misura sul pieno e si salva assottigliata', () => {
  // Un giro lungo, fitto: mille punti su una decina di chilometri.
  const n = 1000;
  const punti = Array.from({ length: n }, (_, i) => ({
    lat: 57 + i * 0.0001, lon: -7 + Math.sin(i / 40) * 0.0004, alt: 100 + Math.sin(i / 30) * 60,
  }));
  const t = tappaDaTraccia(punti, { mezzo: 'bici', nome: 'Giro lungo' });

  // La misura resta quella dei punti veri.
  const pieno = tappaDaTraccia(punti, { mezzo: 'bici', nome: 'x' });
  assert.equal(t.distance_km, pieno.distance_km);
  assert.ok(t.salita_m > 0);

  // Ma la riga salvata e' assottigliata, e i capi restano i capi.
  assert.ok(t.geometry.length <= 501, 'salvati ' + t.geometry.length + ' punti');
  assert.ok(t.geometry.length > 100, 'assottigliata troppo: ' + t.geometry.length);
  assert.equal(t.geometry[0][0], +punti[0].lat.toFixed(5));
  assert.equal(t.geometry[t.geometry.length - 1][0], +punti[n - 1].lat.toFixed(5));

  // Le coordinate non portano quindici decimali: il quinto vale gia' un metro,
  // e gli altri dieci sono peso che viaggia e non si vede.
  for (const [la, lo] of t.geometry) {
    assert.ok(String(la).split('.')[1]?.length <= 5 || !String(la).includes('.'), 'lat ' + la);
    assert.ok(String(lo).split('.')[1]?.length <= 5 || !String(lo).includes('.'), 'lon ' + lo);
  }
});

test('una traccia corta non si assottiglia affatto', () => {
  const punti = Array.from({ length: 80 }, (_, i) => ({ lat: 57 + i * 0.0002, lon: -7, alt: 100 + i }));
  const t = tappaDaTraccia(punti, { mezzo: 'piedi', nome: 'Sentiero' });
  assert.equal(t.geometry.length, 80);
});
