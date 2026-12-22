// Sulla mappa del viaggio c'era un solo strato per tutto quello che non e'
// camper, e si chiamava «altri»: dentro ci stavano il traghetto, l'aereo, il
// treno e il bus, con un colore solo e una voce di legenda che concatenava i
// loro nomi. Mettere li' dentro anche la bici vorrebbe dire che una traversata
// per Oban e quaranta chilometri a Vatersay si accendono e si spengono insieme.
//
// Non lo sono: il traghetto e' un biglietto, il giro e' una pedalata. E fra
// loro due nemmeno bici e piedi sono la stessa cosa, percio' ognuno prende il
// suo strato e si puo' guardare da solo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { stratoDi } = esegui(app,
  ['MEZZI', 'mezzoDi', 'inCamper', 'A_MUSCOLI', 'aMuscoli', 'stratoDi']);

test('la bici ha il suo strato, non quello dei biglietti', () => {
  assert.equal(stratoDi({ mezzo: 'bici' }), 'bici');
  assert.equal(stratoDi({ mezzo: 'piedi' }), 'piedi');
  assert.equal(stratoDi({ mezzo: 'traghetto' }), 'altri');
  assert.equal(stratoDi({ mezzo: 'aereo' }), 'altri');
  assert.equal(stratoDi({ mezzo: 'camper' }), 'camper');
});

test('un mezzo che non esiste finisce col camper, come dappertutto', () => {
  assert.equal(stratoDi({ mezzo: 'monopattino' }), 'camper');
  assert.equal(stratoDi({}), 'camper');
});

test('bici e piedi si accendono uno per volta', () => {
  assert.notEqual(stratoDi({ mezzo: 'bici' }), stratoDi({ mezzo: 'piedi' }));
});

test('la legenda ha una voce per ciascuno, non una sola concatenata', () => {
  // La voce del traghetto resta una sola e concatena i nomi dei mezzi col
  // biglietto; quelle dei giri sono una per mezzo, generate dall'elenco. La
  // prova chiede che l'elenco ci sia, che la voce porti lo strato del mezzo, e
  // che la vecchia voce unica adesso escluda chi va a muscoli.
  assert.match(app, /\['bici', 'piedi'\]\.filter\(m => legs\.some/,
    'la legenda non genera una voce per ogni mezzo a muscoli');
  assert.match(app, /data-strato="\$\{m\}"/,
    'la voce della legenda non porta lo strato del suo mezzo');
  assert.match(app, /data-strato="altri"[\s\S]{0,200}!inCamper\(l\) && !aMuscoli\(l\)/,
    'la voce degli altri mezzi si tira ancora dentro i giri');
  // Lo strato che la legenda accende deve essere quello su cui la riga e'
  // disegnata: `stratoDi` torna il nome del mezzo, e la voce scrive quel nome.
  for (const m of ['bici', 'piedi']) assert.equal(stratoDi({ mezzo: m }), m);
});

// Un colore solo per bici e piedi li renderebbe distinguibili sulla mappa solo
// aprendo il riquadro: la legenda direbbe due cose e il disegno una.
test('hanno un colore per ciascuno, diverso dal camper e dai biglietti', () => {
  const colore = n => (app.match(new RegExp('const ' + n + " = '(#[0-9a-fA-F]{6})'")) || [])[1];
  const bici = colore('COLORE_BICI'), piedi = colore('COLORE_PIEDI');
  const camper = colore('COLORE_CAMPER'), altri = colore('COLORE_ALTRI_MEZZI');
  for (const [nome, c] of [['bici', bici], ['piedi', piedi]]) assert.ok(c, 'manca il colore di ' + nome);
  assert.equal(new Set([bici, piedi, camper, altri]).size, 4, 'due di questi colori sono lo stesso');
});

// Il disegno di una riga vuol dire una cosa sola su questa mappa: il tratteggio
// e' gia' occupato per le tracce degli atleti, per il traghetto e l'aereo, per
// le strade fuori mappa e per la strada ricostruita. Un significato in piu' che
// riusasse un tratto gia' preso non spiegherebbe niente.
test('il tratto di un giro non e nessuno di quelli gia presi', () => {
  const nostro = app.match(/const TRATTO_A_MUSCOLI = '([^']+)'/);
  assert.ok(nostro, 'manca TRATTO_A_MUSCOLI');
  const daDashArray = [...app.matchAll(/dashArray: '([^']+)'/g)].map(m => m[1]);
  const daTratti = [...app.matchAll(/\['([\d ]+)', '(?:dashed|dotted)'\]/g)].map(m => m[1]);
  const ricostruito = app.match(/const TRATTO_RICOSTRUITO = '([^']+)'/);
  const altri = [...daDashArray, ...daTratti, ricostruito[1]].filter(t => t !== nostro[1]);
  assert.ok(altri.length >= 5, 'trovati solo ' + altri.length + ' tratti da confrontare');
  for (const t of altri) assert.notEqual(nostro[1], t, 'il tratto ' + nostro[1] + ' e gia usato per altro');
});

// Chi disegna e chi calcola i confini della mappa devono dire lo stesso strato:
// una riga disegnata su uno strato e segnata su un altro sparirebbe quando si
// spegne quello sbagliato.
test('disegno e confini usano la stessa funzione', () => {
  assert.doesNotMatch(app, /segna\((?:suGomma|inCamper\(l\)) \? 'camper' : 'altri'/,
    'i confini della mappa decidono lo strato per conto loro');
  assert.match(app, /segna\(stratoDi\(l\)/, 'i confini non passano da stratoDi');
  assert.match(app, /strato\(stratoDi\(l\)\)/, 'il disegno non passa da stratoDi');
});

// La mappa della pianificazione - quella del «giro», con dentro tutte le tappe
// che fanno il totale - disegnava **ogni** tappa col colore del camper, mezzo o
// non mezzo. Un giro in bici ci compariva come un pezzo di strada percorsa in
// camper: la direzione rassicurante dell'errore, disegnata.
test('tutte e due le mappe disegnano il mezzo, non solo una', () => {
  const stile = (app.match(/stileTratta\(/g) || []).length;
  assert.ok(stile >= 3, 'il disegno di una tratta non e deciso in un posto solo (' + stile + ' usi)');
});

test('lo stile di un giro e il suo, non quello del camper', () => {
  const { stileTratta, COLORE_BICI, COLORE_PIEDI, COLORE_CAMPER, TRATTO_A_MUSCOLI } = esegui(app,
    ['MEZZI', 'mezzoDi', 'inCamper', 'A_MUSCOLI', 'aMuscoli', 'daCarlock', 'stradaDedotta',
     'COLORE_CAMPER', 'COLORE_ALTRI_MEZZI', 'COLORE_BICI', 'COLORE_PIEDI', 'COLORE_MEZZO',
     'TRATTO_RICOSTRUITO', 'TRATTO_A_MUSCOLI', 'tappaScelta',
     'COLORE_MESSA_DA_PARTE', 'TRATTO_MESSA_DA_PARTE', 'stileTratta']);
  assert.equal(stileTratta({ mezzo: 'bici' }).color, COLORE_BICI);
  assert.equal(stileTratta({ mezzo: 'piedi' }).color, COLORE_PIEDI);
  assert.equal(stileTratta({ mezzo: 'bici' }).dashArray, TRATTO_A_MUSCOLI);
  assert.equal(stileTratta({ mezzo: 'camper' }).color, COLORE_CAMPER);
  assert.equal(stileTratta({ mezzo: 'camper' }).dashArray, undefined);
});

// Un giro in bici non consuma gasolio e non paga pedaggi: un costo di tratta
// calcolato sui suoi chilometri sarebbe un numero inventato.
test('un giro non ha un costo di gasolio', () => {
  const { costoTratta } = esegui(app,
    ['MEZZI', 'mezzoDi', 'inCamper', 'A_MUSCOLI', 'aMuscoli', 'costoTratta'], { settings: {} });
  assert.equal(costoTratta({ distance_km: 40, mezzo: 'bici' }, {}), null);
  assert.equal(costoTratta({ distance_km: 12, mezzo: 'piedi' }, {}), null);
  // Per il camper il conto resta quello di prima.
  const c = costoTratta({ distance_km: 100, pedaggio_km: null, mezzo: 'camper' }, { km_per_liter: 10, fuel_price: 2 });
  assert.equal(c.gasolio, 20);
});
