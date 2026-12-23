// Il calendario del viaggio: un giorno per cella, il colore dalla fatica.
//
// Disegno: docs/superpowers/specs/2026-12-23-la-pagina-del-viaggio-design.md
//
// `giorniDelViaggio` e' il conto che sta sotto al calendario e sotto al popup
// di ogni giorno. Tutto quel che la pagina mostra di un giorno passa da qui, e
// quindi ogni cosa che sbaglia qui la pagina la mostra convinta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { giorniDelViaggio } = esegui(app,
  ['MEZZI', 'mezzoDi', 'A_MUSCOLI', 'aMuscoli', 'fasciaKm', 'dataDelGiornoViaggio', 'giornoDelViaggio', 'giorniDelViaggio']);

const viaggio = (extra = {}) => ({ id: 1, start_date: '2027-05-08', ...extra });
const tappa = (giorno, km, extra = {}) =>
  ({ giorno, distance_km: km, mezzo: 'camper', scelta: true, position: 1, ...extra });
const sosta = (giorno, name, extra = {}) =>
  ({ giorno, name, alternativa: false, lat: 1, lon: 1, ...extra });

// --- i chilometri del colore ----------------------------------------------

// Il colore dice quanto si **guida**, non quanto ci si sposta. Un giorno di
// traghetto non e' un giorno di guida: il camper sta fermo in stiva, e
// tingerlo di scuro direbbe che si e' faticato.
test('il colore conta solo i chilometri in camper', () => {
  const g = giorniDelViaggio(viaggio(), [
    tappa(1, 98),
    tappa(1, 43, { mezzo: 'traghetto', compagnia: 'CalMac' }),
  ], []);
  assert.equal(g[0].km, 98);
  assert.deepEqual(g[0].altri, ['traghetto']);
});

// I chilometri a muscoli stanno a parte e non entrano nei chilometri del
// colore: 60 km in bici sono una giornata intera, ma il camper e' rimasto
// fermo, e la cella deve dire «fermo» col suo segno della bici accanto.
test('i chilometri a muscoli stanno a parte', () => {
  const g = giorniDelViaggio(viaggio(), [
    tappa(2, 60, { mezzo: 'bici' }),
    tappa(2, 8, { mezzo: 'piedi' }),
  ], []);
  assert.equal(g[1].km, 0);
  assert.equal(Math.round(g[1].muscoli), 68);
  assert.deepEqual(g[1].altri, []);
});

// Un giorno senza nessuna tratta e' un giorno in cui il camper non si e'
// mosso: **zero, non «non lo so»**. Lo zero si conosce, ed e' il giorno di
// riposo che la fascia piu' bassa deve mostrare.
test('un giorno senza tratte vale zero, non ignoto', () => {
  const g = giorniDelViaggio(viaggio(), [], []);
  assert.equal(g[0].km, 0);
  assert.equal(g[0].fascia, 0);
});

// Le tappe messe da parte restano scritte ma non contano: e' la regola di
// tutto il progetto, e il colore della cella non fa eccezione. Nel popup si
// vedono lo stesso, marcate, perche' dicono che per quel giorno si sta ancora
// decidendo.
test('una tappa messa da parte non tinge la cella, ma resta nel popup', () => {
  const g = giorniDelViaggio(viaggio(), [
    tappa(1, 40),
    tappa(1, 600, { scelta: false }),
  ], []);
  assert.equal(g[0].km, 40);
  assert.equal(g[0].fascia, 1);
  assert.equal(g[0].tratte.length, 2, 'il popup non vede piu\u2019 la tappa messa da parte');
  assert.equal(g[0].tratte.filter(t => t.scelta === false).length, 1);
});

// --- il posto per la notte ------------------------------------------------

test('una sosta alternativa non e’ un posto scelto', () => {
  const g = giorniDelViaggio(viaggio(), [], [
    sosta(3, 'g3 riserva', { alternativa: true }),
    sosta(3, 'g3 altra riserva', { alternativa: true }),
  ]);
  assert.equal(g[2].dove, null);
  assert.equal(g[2].riserve, 2);
  assert.equal(g[2].serveLetto, true, 'tre riserve e nessuna scelta: il letto manca davvero');
});

test('una sosta scelta e’ il posto dove si dorme', () => {
  const g = giorniDelViaggio(viaggio(), [], [sosta(3, 'Glen Coe')]);
  assert.equal(g[2].dove, 'Glen Coe');
  assert.equal(g[2].serveLetto, false);
});

// **L'ultimo giorno si torna a casa.** Chiedere «dove dormi stanotte» il
// giorno del rientro e' un allarme falso, e un allarme falso ripetuto e' un
// allarme che si smette di leggere - il gemello dell'errore che rassicura.
test('l’ultimo giorno non chiede un posto per la notte', () => {
  const g = giorniDelViaggio(viaggio(), [tappa(4, 520)], []);
  assert.equal(g.length, 4, 'il viaggio dura fino all\u2019ultimo giorno che ha qualcosa');
  assert.equal(g[3].serveLetto, false, 'l\u2019ultimo giorno chiede un letto che non serve');
  assert.equal(g[2].serveLetto, true, 'il penultimo invece lo chiede');
});

// **La notte in nave.** Il traghetto che parte la sera e arriva il mattino
// dopo porta il letto con se'. Il segno e' che l'ora di arrivo e' precedente
// a quella di partenza: vuol dire che ha scavalcato la mezzanotte.
test('la notte in nave non chiede un posto a terra', () => {
  const g = giorniDelViaggio(viaggio(), [
    tappa(2, 420, { mezzo: 'traghetto', start_time: '17:30', end_time: '09:15' }),
    tappa(3, 80),
  ], []);
  assert.equal(g[1].serveLetto, false, 'si dorme in nave, non serve un posto a terra');
  assert.equal(g[1].inNave, true);
});

test('un traghetto che arriva in giornata il letto lo chiede', () => {
  const g = giorniDelViaggio(viaggio(), [
    tappa(2, 43, { mezzo: 'traghetto', start_time: '09:30', end_time: '11:10' }),
    tappa(3, 80),
  ], []);
  assert.equal(g[1].serveLetto, true);
  assert.equal(g[1].inNave, false);
});

// --- le date --------------------------------------------------------------

test('il giorno porta con se’ la sua data, contata dalla partenza', () => {
  const g = giorniDelViaggio(viaggio(), [tappa(3, 10)], []);
  assert.equal(g[0].data, '2027-05-08');
  assert.equal(g[2].data, '2027-05-10');
});

// Un viaggio puo' non avere ancora una data di partenza: e' uno stato normale
// e voluto. I giorni ci sono lo stesso, numerati, e la data e' `null` - non
// una data inventata, che diventa vera appena qualcuno la legge.
test('senza partenza i giorni ci sono lo stesso, senza data', () => {
  const g = giorniDelViaggio(viaggio({ start_date: null }), [tappa(2, 100)], []);
  assert.equal(g.length, 2);
  assert.equal(g[0].data, null);
  assert.equal(g[1].km, 100);
  assert.equal(g[1].fascia, 2);
});

// --- i casi che fanno cadere i conti --------------------------------------

test('un viaggio senza niente da’ comunque un giorno, non una pagina vuota', () => {
  const g = giorniDelViaggio(viaggio(), [], []);
  assert.equal(g.length, 1);
  assert.equal(g[0].n, 1);
});

// Una sosta senza coordinate non fa saltare niente: il giorno c'e', il nome
// c'e', e solo la mappa non ha dove metterla.
test('una sosta senza coordinate non fa saltare il calendario', () => {
  const g = giorniDelViaggio(viaggio(), [], [sosta(2, 'Un posto', { lat: null, lon: null })]);
  assert.equal(g[1].dove, 'Un posto');
  assert.equal(g[1].serveLetto, false);
});

// Le tappe e le soste senza numero di giorno non hanno una cella dove stare:
// non devono sparire dentro il giorno 1, che sarebbe dire una cosa falsa.
test('quel che non ha un giorno non finisce nel primo', () => {
  const g = giorniDelViaggio(viaggio(), [tappa(null, 300), tappa(1, 50)], []);
  assert.equal(g[0].km, 50, 'una tappa senza giorno e\u2019 finita nel giorno 1');
});

// --- il disegno -----------------------------------------------------------

test('la cella scrive i chilometri, non si affida al solo colore', () => {
  const i = app.indexOf('function calendarioDelViaggio');
  assert.notEqual(i, -1, 'manca calendarioDelViaggio');
  const corpo = app.slice(i, app.indexOf('\n}', i));
  assert.match(corpo, /fascia-\$\{/, 'la cella non prende la classe della sua fascia');
  assert.match(corpo, /km/, 'la cella non scrive i chilometri: resta solo il colore');
});

test('il calendario si disegna solo quando c’e’ una data di partenza', () => {
  const i = app.indexOf('function calendarioDelViaggio');
  const corpo = app.slice(i, app.indexOf('\n}', i));
  assert.match(corpo, /start_date/,
    'senza data di partenza il calendario inventerebbe i giorni della settimana');
});

test('sette colonne, una per giorno della settimana', () => {
  const css = sorgente('public/style.css');
  const i = css.indexOf('.calendario');
  assert.notEqual(i, -1, 'manca la classe .calendario');
  assert.match(css.slice(i, i + 300), /repeat\(7,/, 'la griglia non ha sette colonne');
});

// --- quando comandano le date vere ----------------------------------------

// **Fissata la partenza, comandano le date.** Un viaggio finito, o uno a cui la
// partenza e' stata fissata, ha tappe con la data vera e non col numero del
// giorno: `fissa-partenza` scrive le date e lascia i numeri dove sono. Senza
// tradurre la data in numero, il calendario di un viaggio di cinque giorni
// mostra una cella sola - misurato sul viaggio 1 in locale.
test('una tappa con la data vera trova la sua cella', () => {
  const g = giorniDelViaggio(viaggio(), [
    { date: '2027-05-10', distance_km: 120, mezzo: 'camper', scelta: true },
  ], []);
  assert.equal(g.length, 3, 'la tappa del terzo giorno non allunga il viaggio');
  assert.equal(g[2].km, 120, 'la tappa con la data non e\u2019 finita nel suo giorno');
  assert.equal(g[0].km, 0);
});

test('una sosta con la data vera trova la sua cella', () => {
  const g = giorniDelViaggio(viaggio(), [], [
    { from_date: '2027-05-09', name: 'Glen Coe', alternativa: false },
  ]);
  assert.equal(g[1].dove, 'Glen Coe');
});

// Il numero del giorno, quando c'e', vince sulla data: e' quello che il
// proprietario ha scritto a mano mentre pianificava.
test('il numero scritto a mano vince sulla data', () => {
  const g = giorniDelViaggio(viaggio(), [
    { giorno: 2, date: '2027-05-20', distance_km: 50, mezzo: 'camper', scelta: true },
  ], []);
  assert.equal(g.length, 2, 'ha seguito la data invece del numero');
  assert.equal(g[1].km, 50);
});

// Una data fuori dal viaggio - prima della partenza - non deve inventare
// giorni a ritroso ne' finire nel giorno 1 come se fosse della partenza.
test('una data prima della partenza non finisce nel primo giorno', () => {
  const g = giorniDelViaggio(viaggio(), [
    { date: '2027-05-01', distance_km: 300, mezzo: 'camper', scelta: true },
  ], []);
  assert.equal(g[0].km, 0, 'una data precedente la partenza e\u2019 finita nel giorno 1');
});

// Un giorno dentro il viaggio c'e' anche se non ha niente dentro: sparire
// vorrebbe dire che quel giorno non esiste, mentre esiste e non si e' ancora
// deciso cosa farne. Misurato sul viaggio 1 in locale: dura cinque giorni, le
// tappe arrivano al quarto, e il calendario ne mostrava quattro.
test('il calendario arriva alla fine del viaggio, non all’ultima tappa', () => {
  const g = giorniDelViaggio(viaggio({ end_date: '2027-05-12' }), [tappa(2, 100)], []);
  assert.equal(g.length, 5, 'il calendario si ferma all\u2019ultima tappa invece che alla fine');
  assert.equal(g[4].km, 0);
  assert.equal(g[4].data, '2027-05-12');
});

test('una fine prima dell’inizio non accorcia il viaggio sotto i suoi giorni', () => {
  const g = giorniDelViaggio(viaggio({ end_date: '2027-05-01' }), [tappa(3, 100)], []);
  assert.equal(g.length, 3, 'una data di fine storta ha mangiato dei giorni');
});

// **Un viaggio concluso non chiede dove si dorme.** Il viaggio e' finito: la
// domanda non ha piu' risposta e non serve a niente. Misurato sul viaggio 1 in
// locale, che mostrava due avvisi su cinque giorni di un viaggio del 2026.
test('un viaggio concluso non chiede un posto per la notte', () => {
  const g = giorniDelViaggio(viaggio({ status: 'closed' }), [tappa(2, 100)], []);
  assert.deepEqual(g.map(x => x.serveLetto), [false, false],
    'un viaggio gia\u2019 fatto chiede ancora dove dormire');
});

test('un viaggio in corso lo chiede ancora', () => {
  const g = giorniDelViaggio(viaggio({ status: 'open' }), [tappa(2, 100)], []);
  assert.equal(g[0].serveLetto, true);
});

// --- la fascia «da collocare» ---------------------------------------------

// Una cosa che il calendario ha gia' messo in una cella **non e' da
// collocare**. Visto sulla pagina vera: le tappe del viaggio 1 hanno la data e
// non il numero del giorno, quindi comparivano nel calendario e insieme nella
// fascia che dice «queste non hanno ancora un giorno». La stessa tappa in due
// posti, e uno dei due diceva il falso.
test('quel che il calendario ha gia’ collocato non e’ da collocare', () => {
  const { senzaGiorno } = esegui(app, ['giornoDelViaggio', 'senzaGiorno']);
  const t = { id: 1, start_date: '2027-05-08' };
  const conData = { date: '2027-05-10', distance_km: 120 };
  const senza = { distance_km: 50 };
  const r = senzaGiorno(t, [conData, senza], []);
  assert.equal(r.tappe.length, 1, 'una tappa con la data risulta ancora da collocare');
  assert.equal(r.tappe[0].distance_km, 50);
});

test('senza data di partenza, una tappa con la data resta da collocare', () => {
  const { senzaGiorno } = esegui(app, ['giornoDelViaggio', 'senzaGiorno']);
  const r = senzaGiorno({ id: 1, start_date: null }, [{ date: '2027-05-10' }], []);
  assert.equal(r.tappe.length, 1,
    'senza partenza la data non si puo\u2019 tradurre: la tappa non ha una cella');
});
