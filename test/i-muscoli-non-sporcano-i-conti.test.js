// L'anti-obiettivo di tutto questo lavoro: **un giro in bici che sporca i conti
import { readFileSync } from 'node:fs';
// del camper**. Non e' un guasto che si vede. Il totale resta plausibile - 4222
// invece di 4182 chilometri - e semplicemente non e' piu' vero. Nessuno se ne
// accorge, e fra due anni quel numero e' il ricordo del viaggio.
//
// Gli altri mezzi hanno gia' il loro secchio, ma e' il secchio dei **biglietti**:
// traghetto, treno, aereo, bus hanno una compagnia, un codice e una tariffa. Una
// bici non ha niente di tutto questo. Metterla li' dentro vorrebbe dire dire che
// 40 chilometri a Vatersay e una traversata per Oban sono la stessa cosa.
//
// Queste prove girano sulla parte pura di `tripTotals`, quella che dai dati
// delle tappe ricava i conti: le somme si possono provare, le quattro
// interrogazioni al database no.
import test from 'node:test';
import assert from 'node:assert/strict';
import { costiVariante } from '../src/lib/budget.js';
import { sorgente, esegui } from './sorgente.js';

const server = sorgente('src/routes/trips.js');
const { A_MUSCOLI } = esegui(sorgente('src/lib/mezzi.js'), ['A_MUSCOLI']);
const { contiDelleTappe } = esegui(server,
  ['MEZZI', 'mezzoValido', 'inCamper', 'aMuscoli', 'minutiInStrada', 'contiDelleTappe'],
  { A_MUSCOLI });

// Una tappa come la legge il database: solo i campi che i conti guardano.
const tappa = (km, mezzo, extra = {}) =>
  ({ distance_km: km, duration_min: 60, mezzo, pedaggio_km: null, external_id: null,
     start_time: null, end_time: null, salita_m: null, pendenza_max: null, ...extra });

test('i km in bici non entrano nei km totali', () => {
  const c = contiDelleTappe([tappa(4182, 'camper'), tappa(40, 'bici')]);
  assert.equal(c.km, 4182);
  assert.equal(c.km_totali, 4182);
});

test('e nemmeno nel secchio dei biglietti', () => {
  const c = contiDelleTappe([tappa(4182, 'camper'), tappa(40, 'bici'), tappa(90, 'traghetto')]);
  assert.equal(c.altri_mezzi.km, 90);
  assert.equal(c.altri_mezzi.n, 1);
  assert.equal(c.altri_mezzi.per_mezzo.bici, undefined);
  assert.equal(c.a_muscoli.km, 40);
  assert.equal(c.a_muscoli.n, 1);
  // Il traghetto sta nel suo, e i km totali sono camper piu' biglietti.
  assert.equal(c.km_totali, 4272);
});

test('bici e piedi stanno insieme ma distinti', () => {
  const c = contiDelleTappe([tappa(40, 'bici'), tappa(12, 'piedi'), tappa(25, 'bici')]);
  assert.equal(c.a_muscoli.n, 3);
  assert.equal(c.a_muscoli.km, 77);
  assert.equal(c.a_muscoli.per_mezzo.bici.n, 2);
  assert.equal(c.a_muscoli.per_mezzo.bici.km, 65);
  assert.equal(c.a_muscoli.per_mezzo.piedi.km, 12);
});

test('una tratta a muscoli non porta pedaggi', () => {
  const c = contiDelleTappe([
    tappa(300, 'camper', { pedaggio_km: 120 }),
    // Un pedaggio scritto su un giro in bici e' un dato sbagliato: non deve
    // entrare nel totale dell'autostrada solo perche' qualcuno l'ha battuto.
    tappa(40, 'bici', { pedaggio_km: 999 }),
  ]);
  assert.equal(c.pedaggio_km, 120);
});

// Review Focus 2: un viaggio di soli giri. `cost_per_km` divide per i
// chilometri guidati, che qui sono zero.
test('un viaggio di soli giri a piedi non divide per zero', () => {
  const c = contiDelleTappe([tappa(12, 'piedi'), tappa(8, 'piedi')]);
  assert.equal(c.km, 0);
  assert.equal(c.km_totali, 0);
  assert.equal(c.altri_mezzi, null);
  assert.equal(c.a_muscoli.km, 20);
  // Nessuna ora di guida: non si e' guidato.
  assert.equal(c.minutes, 0);
});

test('senza giri il secchio non esiste, invece di esistere vuoto', () => {
  const c = contiDelleTappe([tappa(4182, 'camper')]);
  assert.equal(c.a_muscoli, null);
});

// Il dislivello di un giro non misurato e' `null`, e sommato come zero direbbe
// che il viaggio sale meno di quanto sale: la direzione rassicurante.
test('il dislivello non misurato non si somma come zero', () => {
  const c = contiDelleTappe([
    tappa(72, 'bici', { salita_m: 425 }),
    tappa(40, 'bici', { salita_m: null }),
  ]);
  assert.equal(c.a_muscoli.salita_m, 425);
  assert.equal(c.a_muscoli.salita_ignota, 1);
});

test('se nessun giro e misurato il dislivello e «non lo so», non zero', () => {
  const c = contiDelleTappe([tappa(40, 'bici')]);
  assert.equal(c.a_muscoli.salita_m, null);
  assert.equal(c.a_muscoli.salita_ignota, 1);
});

// Howmore: 10 metri misurati davvero. Zero misurato non e' «non misurato».
test('uno zero misurato conta come misura', () => {
  const c = contiDelleTappe([tappa(41, 'bici', { salita_m: 0 })]);
  assert.equal(c.a_muscoli.salita_m, 0);
  assert.equal(c.a_muscoli.salita_ignota, 0);
});

// `contaVarianti` calcolava litri e gasolio per ogni variante senza guardare il
// mezzo, in due copie identiche - una in pianifica.js e una in trips.js. Non
// sporcava nessun totale, ma raccontava una cosa falsa a chi leggeva la scheda:
// la stessa bugia tranquilla dei chilometri sommati, detta in piccolo.
test('una variante a muscoli non racconta litri e gasolio', () => {
  const v = { distance_km: 100, pedaggio_km: 40 };
  const conti = { kmL: 10, prezzo: 2.25, tariffa: 0.09 };
  for (const mezzo of ['bici', 'piedi']) {
    const c = costiVariante(v, { ...conti, mezzo });
    // `null` dice «non esiste», non «zero»: una bici non consuma zero litri di
    // gasolio, non ne consuma affatto.
    assert.equal(c.litri, null);
    assert.equal(c.gasolio, null);
    assert.equal(c.pedaggio, null);
  }
});

test('per il camper i conti restano quelli di prima', () => {
  const c = costiVariante({ distance_km: 100, pedaggio_km: 40 },
    { kmL: 10, prezzo: 2.25, tariffa: 0.09, mezzo: 'camper' });
  assert.equal(c.litri, 10);
  assert.equal(c.gasolio, 22.5);
  assert.equal(c.pedaggio, 3.6);
});

test('senza mezzo si continua a contare come un camper', () => {
  const c = costiVariante({ distance_km: 100, pedaggio_km: null }, { kmL: 10, prezzo: 2, tariffa: 0.09 });
  assert.equal(c.litri, 10);
  // Dei pedaggi si conoscono i chilometri, non la tariffa: senza chilometri il
  // costo non c'e', e non e' zero.
  assert.equal(c.pedaggio, null);
});

// Il filmato di un mezzo chiude con la scheda di **quel** mezzo: per dirne il
// dislivello serve il dislivello suo, non quello di tutti i giri messi insieme.
test('il dislivello si conta anche mezzo per mezzo', () => {
  const c = contiDelleTappe([
    tappa(72, 'bici', { salita_m: 425 }),
    tappa(25, 'bici', { salita_m: 55 }),
    tappa(12, 'piedi', { salita_m: null }),
  ]);
  assert.equal(c.a_muscoli.per_mezzo.bici.salita_m, 480);
  assert.equal(c.a_muscoli.per_mezzo.bici.salita_ignota, 0);
  // Nessun giro a piedi misurato: «non lo so», non zero.
  assert.equal(c.a_muscoli.per_mezzo.piedi.salita_m, null);
  assert.equal(c.a_muscoli.per_mezzo.piedi.salita_ignota, 1);
});

test('uno zero misurato non diventa «non lo so» nemmeno per mezzo', () => {
  const c = contiDelleTappe([tappa(41, 'bici', { salita_m: 0 })]);
  assert.equal(c.a_muscoli.per_mezzo.bici.salita_m, 0);
  assert.equal(c.a_muscoli.per_mezzo.bici.salita_ignota, 0);
});

// La scheda «Distanza in camper» mostra i km del camper e, sotto, il numero di
// tappe. Se quel numero conta anche i giri in bici, dice «449 km · 3 tappe»
// quando in camper le tappe sono due: il numero grande e' giusto e quello
// piccolo lo smentisce.
test('il conteggio sotto i km del camper conta solo le tappe in camper', () => {
  const conti = contiDelleTappe([
    { mezzo: 'camper', distance_km: 200, duration_min: 180 },
    { mezzo: 'camper', distance_km: 249, duration_min: 192 },
    { mezzo: 'bici', distance_km: 73, duration_min: 300 },
    { mezzo: 'traghetto', distance_km: 50, duration_min: 60 },
  ]);
  assert.equal(conti.km, 449, 'i km del camper non devono muoversi');
  assert.equal(conti.legs_guidate, 2, 'il conteggio accanto ai km del camper conta altro');
  // `legs` resta il totale di tutte le tappe: lo legge chi mostra l'elenco.
  assert.equal(conti.legs, 4);
});

test('la scheda dei km in camper usa il conteggio delle sole guidate', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const i = app.indexOf('Distanza in camper');
  const scheda = app.slice(i, i + 300);
  assert.ok(scheda.includes('totals.legs_guidate'),
    'sotto i km del camper c\u2019e\u2019 ancora il conteggio di tutte le tappe');
});

// Dove finisce una pedalata il camper non ci arriva: si riparte da dove lo si
// e' lasciato. Cercare un'area sosta in cima a un giro in bici vuol dire
// proporre al proprietario un posto dove il camper non puo' andare.
test('le aree sosta non si cercano in cima a un giro in bici', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf("router.get('/trips/:id/vicinanze'");
  assert.notEqual(i, -1);
  const corpo = src.slice(i, i + 1400);
  assert.ok(corpo.includes('!aMuscoli(l)'),
    'le destinazioni dei giri a muscoli finiscono fra i posti dove parcheggiare il camper');
  // Senza il mezzo nella SELECT il filtro non puo' funzionare.
  assert.match(corpo, /SELECT id, mezzo, to_name/, 'la query non legge il mezzo');
});

// La pagina delle statistiche stampa `km_tutti - km` come «km con altri
// mezzi», accanto ai km in camper. «Altri mezzi» vuol dire quelli su cui ci si
// fa portare - traghetti, voli - e una pedalata li' dentro mette quaranta
// chilometri di fatica nello stesso secchio di una traversata per Oban. E' lo
// stesso anti-obiettivo del viaggio, in un'altra pagina.
test('nelle statistiche i km a muscoli hanno il loro secchio', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf('AS km_tutti');
  assert.notEqual(i, -1);
  const query = src.slice(Math.max(0, i - 500), i + 300);
  assert.ok(query.includes("NOT IN ('bici','piedi')"),
    'i km a muscoli finiscono ancora fra gli «altri mezzi»');
  assert.ok(query.includes('AS km_muscoli'), 'i km a muscoli non si contano da nessuna parte');
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('km a muscoli'), 'la pagina non mostra i km a muscoli');
});
