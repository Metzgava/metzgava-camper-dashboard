import { Router } from 'express';
import multer from 'multer';
import { q } from '../lib/db.js';
import { wrap, num, haversineKm } from '../lib/util.js';
import { A_MUSCOLI } from '../lib/mezzi.js';
import { costiVariante } from '../lib/budget.js';
import { budgetDi, percorsiDi } from '../lib/preventivo.js';
import { proposteDi } from './proposte.js';
import { percorsiConTappe, sannoEvitareIPedaggi, route, geocode, poisAlongRoute, linkPark4night, numeroPark4night, linkPark4nightPosto, percorsoVicinoAiKm, percorsoPerIPunti, puntiDichiarati } from '../lib/geo.js';
import { readCarlockFile, mergeTrips, addressCandidates, shortName, nomeTappa } from '../lib/carlock.js';
import { creaRubinetto, comeIlFile, comePunti } from '../lib/carlock-api.js';
import { finestraDaChiedere, oltreLoStorico, mesiDiStorico, segnoDopo } from '../lib/carlock-finestra.js';
import { leggiTracciati, assegna, cuci, quantoSbagliava, copreLaTappa, lunghezzaKm,
         periodoDelViaggio, dentroIlPeriodo, resoconto, capiDaRimettere } from '../lib/tracciati.js';
import { campiDaSalvare } from '../lib/viaggio-salva.js';
import { tappaScelta, numeriDellaTappa, puntiDaUsare, pedaggiDaUsare, pedaggiDichiarati, pedaggiNonTornano, laTappaHaDetto, daRidisegnare, ordineDelleTappe, kmVeri, gasolioAncoraPreventivo } from '../lib/tappe.js';
import { puntiDaLinkMaps, seguiLinkBreve } from '../lib/maps.js';
import { categoriaNuova } from '../lib/categorie.js';
import { VALUTE, valutaValida, cambioPerSpesa } from '../lib/cambi.js';
import { requireAuth } from './auth.js';
import { materialiDi } from './materiali.js';
import { meteoDelGiorno } from '../lib/meteo.js';
import { SOLO_TAPPE_MATURE, SOLO_SPESE_MATURE, dataDellaSpesa, SOLO_TAPPE_SCELTE } from '../lib/viaggi-maturi.js';

export const router = Router();
router.use(requireAuth);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// I viaggi sono condivisi tra tutti gli utenti autorizzati (equipaggio del camper)

async function getSettings() {
  const rows = (await q('SELECT key,value FROM settings')).rows;
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

// Una tappa non si fa per forza in camper: il traghetto, l'aereo e il treno
// hanno un biglietto invece del gasolio, e i loro chilometri non si guidano.
// La categoria della spesa e' quella del mezzo, cosi' nei riepiloghi il
// traghetto sta col traghetto e non in un calderone.
export const MEZZI = {
  camper: { nome: 'In camper', icona: '\ud83d\ude90' },
  traghetto: { nome: 'Traghetto', icona: '\u26f4\ufe0f', categoria: 'traghetto' },
  aereo: { nome: 'Aereo', icona: '\u2708\ufe0f', categoria: 'aereo' },
  treno: { nome: 'Treno', icona: '\ud83d\ude86', categoria: 'treno' },
  bus: { nome: 'Bus', icona: '\ud83d\ude8c', categoria: 'bus' },
  // Bici e piedi non hanno un biglietto, quindi non hanno una categoria di
  // spesa: un giro non si paga, e un giro che generasse una spesa
  // automatica da zero euro sarebbe una riga che non vuol dire niente.
  bici: { nome: 'In bici', icona: '\ud83d\udeb2' },
  piedi: { nome: 'A piedi', icona: '\ud83e\udd7e' },
};
const mezzoValido = m => Object.prototype.hasOwnProperty.call(MEZZI, String(m || '')) ? String(m) : 'camper';
const testoCorto = (v, n) => { const t = String(v ?? '').trim(); return t ? t.slice(0, n) : null; };
// Quello che si sa del viaggio altrui: chi lo fa, con che numero, a che ora,
// quanto costa, a quali condizioni e con quale sconto
const datiMezzo = b => ({
  mezzo: mezzoValido(b?.mezzo),
  compagnia: testoCorto(b?.compagnia, 120),
  codice: testoCorto(b?.codice, 60),
  tariffa: b?.tariffa === '' || b?.tariffa == null ? null : num(b.tariffa),
  tariffa_currency: valutaValida(b?.tariffa_currency),
  condizioni: testoCorto(b?.condizioni, 2000),
  sconto: testoCorto(b?.sconto, 300),
  start_time: oraValida(b?.start_time),
  end_time: oraValida(b?.end_time),
});
const inCamper = l => mezzoValido(l?.mezzo) === 'camper';
const aMuscoli = l => A_MUSCOLI.has(mezzoValido(l?.mezzo));

// Un numero che puo' mancare: `undefined` vuol dire che la casella non e'
// arrivata affatto e il valore di prima resta; una casella vuota vuol dire
// «non lo so», cioe' `null`, e cancella quello che c'era.
//
// Il vuoto va riconosciuto **prima** di convertirlo: `Number('')` fa `0` ed e'
// finito, quindi una casella lasciata in bianco, passata diritta a `num`,
// diventerebbe uno zero che sembra misurato. E uno zero misurato esiste
// davvero - Howmore ha 10 metri di dislivello - percio' i due casi non si
// possono confondere: dopo non si distinguono piu'.
//
// `num(v, NaN)` invece di `num(v)` perche' `num` torna zero su quello che non
// e' un numero: «tanta» diventerebbe un dislivello di zero metri.
const numeroAmmesso = (v, corrente, intero) => {
  if (v === undefined) return corrente ?? null;
  if (v === null || String(v).trim() === '') return null;
  const n = num(v, NaN);
  // Un dislivello o una pendenza negativi sono una misura sbagliata, non un
  // numero: meglio dire «non lo so» che scrivere qualcosa che non esiste.
  if (!Number.isFinite(n) || n < 0) return null;
  return intero ? Math.round(n) : n;
};
// Quanto si sale e quanto e' ripida la peggiore salita: i due numeri con cui
// un giro in bici o a piedi si giudica, al posto di litri e pedaggi.
// Da dove viene il dislivello, dopo una modifica.
//
// Se il proprietario lo corregge a mano, quel numero non e' piu' ne' misurato
// da noi ne' dichiarato da komoot: e' suo. Lasciare la provenienza com'era
// farebbe dire alla pagina «600 m dichiarati» di una cifra che komoot non ha
// mai detto - attribuire a qualcun altro un numero scritto in casa e'
// esattamente il contrario di quello per cui questa colonna esiste.
//
// Non si inventa una terza etichetta: senza provenienza la pagina scrive il
// numero e basta, senza dire chi l'ha contato.
const fonteDopoLaMano = (b, cur) => b?.salita_m === undefined ? (cur?.salita_fonte ?? null) : null;

const numeriAltimetrici = (b, cur) => ({
  salita_m: numeroAmmesso(b?.salita_m, cur?.salita_m, true),
  pendenza_max: numeroAmmesso(b?.pendenza_max, cur?.pendenza_max, false),
});

// Il biglietto di una tappa fatta con un mezzo altrui: compagnia, numero e
// tariffa diventano una spesa del viaggio, come il gasolio per il camper.
// Condizioni e sconti restano sulla tappa: servono a chi parte, non ai conti.
async function syncTariffaSpesa(legId) {
  const leg = (await q('SELECT l.*, t.status AS trip_status, t.start_date AS trip_start FROM legs l JOIN trips t ON t.id=l.trip_id WHERE l.id=$1', [legId])).rows[0];
  if (!leg) return;
  const categoria = MEZZI[mezzoValido(leg.mezzo)].categoria;
  const ex = (await q(`SELECT * FROM expenses WHERE leg_id=$1 AND auto=true AND category NOT IN ('gasolio','pedaggi')`, [legId])).rows[0];
  const importo = num(leg.tariffa);
  // Messa da parte, la tappa esce dai conti con tutto quello che le appartiene:
  // altrimenti due traghetti messi a confronto per lo stesso giorno darebbero
  // un chilometraggio di uno e una spesa di tutti e due. La salvaguardia e'
  // quella del gasolio: un importo corretto a mano e' stato pagato davvero.
  if (!categoria || !tappaScelta(leg) || leg.senza_tariffa || !(importo > 0)) {
    if (ex && !ex.edited) await q('DELETE FROM expenses WHERE id=$1', [ex.id]);
    return;
  }
  const dove = `${leg.from_name.split(',')[0]} \u2192 ${leg.to_name.split(',')[0]}`;
  const chi = [leg.compagnia, leg.codice].filter(Boolean).join(' ') || MEZZI[mezzoValido(leg.mezzo)].nome;
  const c = await cambioPerSpesa({ currency: leg.tariffa_currency, date: leg.date, cambioViaggio: await cambioDelViaggio(leg.trip_id) });
  const meta = { mezzo: mezzoValido(leg.mezzo), compagnia: leg.compagnia || undefined, codice: leg.codice || undefined, cambio_da: c.fonte || undefined, cambio_da_data: c.data || undefined };
  if (!ex) {
    await q(`INSERT INTO expenses(trip_id,leg_id,date,category,description,amount,currency,rate,auto,meta)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,true,$9)`,
      [leg.trip_id, legId, dataDellaSpesa(leg, { start_date: leg.trip_start, status: leg.trip_status }), categoria, `${chi} \u00b7 ${dove}`, importo, c.currency, c.rate ?? 1, meta]);
  } else if (!ex.edited) {
    await q(`UPDATE expenses SET category=$2, description=$3, amount=$4, currency=$5, rate=$6, meta=$7, date=COALESCE($8,date) WHERE id=$1`,
      [ex.id, categoria, `${chi} \u00b7 ${dove}`, importo, c.currency, c.rate ?? 1, meta, leg.date]);
  }
}

// Il cambio che il proprietario ha messo su questo viaggio, da passare a
// cambioPerSpesa. Vuoto vuol dire che i conti restano quelli della BCE.
const cambioDelViaggio = async tripId => {
  const t = (await q('SELECT cambio_mio, cambio_mio_valuta, cambio_mio_data FROM trips WHERE id=$1', [tripId])).rows[0];
  return t ? { valuta: t.cambio_mio_valuta, cambio: t.cambio_mio, data: t.cambio_mio_data } : null;
};

// Ricalcola la spesa gasolio automatica di una tappa (se non modificata a mano)
async function syncFuelExpense(legId) {
  const leg = (await q('SELECT l.*, t.fuel_price AS trip_fuel_price, t.km_per_liter, t.status AS trip_status, t.start_date AS trip_start FROM legs l JOIN trips t ON t.id=l.trip_id WHERE l.id=$1', [legId])).rows[0];
  if (!leg) return;
  // Una tappa messa da parte non ha chilometri che contano, e quindi non ha
  // gasolio: la stima se ne va con loro. Quella corretta a mano resta, perche'
  // li' dentro c'e' un importo speso davvero che nessuno ha chiesto di buttare.
  if (!tappaScelta(leg)) {
    await q(`DELETE FROM expenses WHERE leg_id=$1 AND category='gasolio' AND auto=true AND NOT edited`, [legId]);
    return;
  }
  // Un traghetto non consuma il gasolio del camper: se la tappa cambia mezzo,
  // la stima che c'era se ne va con lui
  if (!inCamper(leg)) {
    await q(`DELETE FROM expenses WHERE leg_id=$1 AND category='gasolio' AND auto=true AND NOT edited`, [legId]);
    return;
  }
  // Finche' la tappa e' da fare e i chilometri sono quelli previsti dal
  // navigatore, il gasolio non e' una spesa: sta nel preventivo, dove il conto
  // si rifa' da se' se cambiano i chilometri. Qui dentro ci finisce quando
  // CarLock ha registrato il tragitto, quando il tracciato vero e' stato
  // caricato a mano, o quando il giorno della tappa e' passato.
  //
  // E la spesa che c'era se ne va: il 22 dicembre 2026 un viaggio di maggio
  // 2027 diceva 974 euro di gasolio gia' speso, e smettere di crearle non
  // toglie le ventisei gia' scritte. Non si tocca quella corretta a mano,
  // perche' li' dentro c'e' un importo vero che nessuno ha chiesto di buttare.
  if (gasolioAncoraPreventivo(leg, leg.trip_status, new Date())) {
    await q(`DELETE FROM expenses WHERE leg_id=$1 AND category='gasolio' AND auto=true AND NOT edited`, [legId]);
    return;
  }
  if (leg.senza_gasolio) return;              // spesa cancellata a mano: non torna
  const s = await getSettings();
  const price = num(leg.fuel_price) || num(leg.trip_fuel_price) || num(s.vehicle?.fuel_price, 1.75);
  const kml = num(leg.km_per_liter, 10) || 10;
  const liters = num(leg.distance_km) / kml;
  const amount = +(liters * price).toFixed(2);
  const meta = { km: num(leg.distance_km), km_per_liter: kml, liters: +liters.toFixed(2), price };
  const desc = `Gasolio ${leg.from_name.split(',')[0]} → ${leg.to_name.split(',')[0]} (${num(leg.distance_km)} km, ${liters.toFixed(1)} l × ${price} €/l)`;
  const ex = (await q(`SELECT * FROM expenses WHERE leg_id=$1 AND category='gasolio' AND auto=true`, [legId])).rows[0];
  if (!ex) await q('INSERT INTO expenses(trip_id,leg_id,date,category,description,amount,auto,meta) VALUES($1,$2,$3,$4,$5,$6,true,$7)',
    [leg.trip_id, legId, dataDellaSpesa(leg, { start_date: leg.trip_start, status: leg.trip_status }), 'gasolio', desc, amount, meta]);
  else if (!ex.edited) await q('UPDATE expenses SET amount=$2,description=$3,meta=$4,date=COALESCE($5,date) WHERE id=$1', [ex.id, amount, desc, meta, leg.date]);
}

// Il pedaggio di una tappa sta accanto al gasolio, non dentro. Sono due costi
// di natura diversa - i litri si contano, l'autostrada si stima a tariffa
// chilometrica - e sommati in un numero solo non dicevano piu' quale dei due
// pesa. Il costo della tappa resta la somma dei due.
export async function syncTollExpense(legId) {
  const leg = (await q('SELECT l.*, t.status AS trip_status, t.start_date AS trip_start FROM legs l JOIN trips t ON t.id=l.trip_id WHERE l.id=$1', [legId])).rows[0];
  if (!leg) return;
  const ex = (await q(`SELECT * FROM expenses WHERE leg_id=$1 AND category='pedaggi' AND auto=true`, [legId])).rows[0];
  const km = num(leg.pedaggio_km);
  // Senza autostrada non c'e' pedaggio da stimare: la stima di prima se ne va,
  // tranne quando dentro c'e' un importo scritto a mano
  if (!inCamper(leg) || !tappaScelta(leg) || leg.senza_pedaggio || !(km > 0)) {
    if (ex && !ex.edited) await q('DELETE FROM expenses WHERE id=$1', [ex.id]);
    return;
  }
  const s = await getSettings();
  const tariffa = num(s.vehicle?.toll_per_km, 0.09);
  const amount = +(km * tariffa).toFixed(2);
  const meta = { pedaggio_km: km, toll_per_km: tariffa, stimato: true };
  const desc = `Pedaggi ${leg.from_name.split(',')[0]} \u2192 ${leg.to_name.split(',')[0]} (${km} km di autostrada \u00d7 ${tariffa} \u20ac/km, stima)`;
  if (!ex) await q(`INSERT INTO expenses(trip_id,leg_id,date,category,description,amount,auto,meta)
      VALUES($1,$2,$3,'pedaggi',$4,$5,true,$6)`, [leg.trip_id, legId, dataDellaSpesa(leg, { start_date: leg.trip_start, status: leg.trip_status }), desc, amount, meta]);
  else if (!ex.edited) await q('UPDATE expenses SET amount=$2,description=$3,meta=$4,date=COALESCE($5,date) WHERE id=$1', [ex.id, amount, desc, meta, leg.date]);
}

// I costi che una tappa si calcola da sola: gasolio e pedaggio, sempre insieme
export const costiTappa = async legId => { await syncFuelExpense(legId); await syncTollExpense(legId); await syncTariffaSpesa(legId); };

// Un costo scritto a mano sulla tappa prende il posto di quello calcolato: la
// spesa resta automatica ma «modificata», cosi' nessun ricalcolo la tocca piu'
// e il totale del viaggio la somma come tutte le altre. Il campo svuotato
// rimette in moto il calcolo.
async function costoAMano(legId, categoria, valore) {
  if (valore === undefined) return;
  const leg = (await q('SELECT l.*, t.status AS trip_status, t.start_date AS trip_start FROM legs l JOIN trips t ON t.id=l.trip_id WHERE l.id=$1', [legId])).rows[0];
  if (!leg) return;
  const ex = (await q('SELECT * FROM expenses WHERE leg_id=$1 AND category=$2 AND auto=true', [legId, categoria])).rows[0];
  if (valore === null || String(valore).trim() === '') {
    if (ex?.edited) {
      await q('UPDATE expenses SET edited=false WHERE id=$1', [ex.id]);
      await (categoria === 'pedaggi' ? syncTollExpense(legId) : syncFuelExpense(legId));
    }
    return;
  }
  const importo = +num(valore).toFixed(2);
  // La descrizione va riscritta insieme all'importo: lasciare «19,3 l x 1,80
  // \u20ac/l» accanto a una cifra decisa a mano raccontava un conto che non torna
  const dove = `${leg.from_name.split(',')[0]} \u2192 ${leg.to_name.split(',')[0]}`;
  const descr = categoria === 'pedaggi'
    ? `Pedaggi ${dove}${num(leg.pedaggio_km) > 0 ? ` (${num(leg.pedaggio_km)} km di autostrada)` : ''} \u00b7 importo tuo`
    : `Gasolio ${dove} (${num(leg.distance_km)} km) \u00b7 importo tuo`;
  if (ex) await q('UPDATE expenses SET amount=$2, description=$3, edited=true WHERE id=$1', [ex.id, importo, descr]);
  else await q(`INSERT INTO expenses(trip_id,leg_id,date,category,description,amount,auto,edited)
      VALUES($1,$2,$3,$4,$5,$6,true,true)`,
    [leg.trip_id, legId, dataDellaSpesa(leg, { start_date: leg.trip_start, status: leg.trip_status }), categoria, descr, importo]);
}

// Quanto e' durata una tappa dall'uscita al ritorno, orari alla mano. Vale solo
// quando gli orari ci sono: sulle tappe previste non esiste un «in strada».
const minutiInStrada = l => {
  const m = t => { const x = String(t || '').match(/^(\d{1,2}):(\d{2})/); return x ? +x[1] * 60 + +x[2] : null; };
  const a = m(l.start_time), b = m(l.end_time);
  if (a == null || b == null) return null;
  return b >= a ? b - a : b + 1440 - a;
};

// I conti che si ricavano dalle sole tappe, senza toccare il database: quanto
// si e' guidato, quanto si e' viaggiato col biglietto di qualcun altro, e
// quanto si e' andati a muscoli. Sta fuori da `tripTotals` perche' le somme si
// possono provare una per una, le quattro interrogazioni no.
//
// Tre secchi, non due. Gli altri mezzi sono quelli col **biglietto**: hanno una
// compagnia, un codice, una tariffa. Bici e piedi non hanno niente di tutto
// questo, e messi li' direbbero che una traversata per Oban e quaranta
// chilometri a Vatersay sono la stessa cosa. Fuori dai km totali, fuori dai
// pedaggi, fuori dalle ore di guida: un giro in bici non sposta il camper.
const contiDelleTappe = (tappe) => {
  const guidate = tappe.filter(inCamper);
  const muscoli = tappe.filter(aMuscoli);
  const altre = tappe.filter(l => !inCamper(l) && !aMuscoli(l));
  const somma = (xs, c) => xs.reduce((a, l) => a + (+l[c] || 0), 0);
  const minuti = xs => xs.reduce((a, l) => a + (l.duration_min || 0), 0);
  const perMezzo = xs => {
    const o = {};
    for (const l of xs) {
      const k = mezzoValido(l.mezzo);
      const p = o[k] ||= { n: 0, km: 0, minuti: 0, salita_m: null, salita_ignota: 0 };
      p.n++; p.km += +l.distance_km || 0; p.minuti += l.duration_min || 0;
      // Il dislivello si somma solo dove c'e'. `null` non e' zero: un giro non
      // misurato lascia il totale a «non lo so» finche' non ne arriva uno
      // misurato, e intanto si conta quanti mancano.
      if (l.salita_m == null) p.salita_ignota++;
      else p.salita_m = (p.salita_m || 0) + (+l.salita_m || 0);
    }
    for (const k of Object.keys(o)) o[k].km = +o[k].km.toFixed(1);
    return o;
  };
  const km = somma(guidate, 'distance_km');
  const kmAltri = somma(altre, 'distance_km');
  // Un dislivello che non e' stato misurato e' `null`, e sommato come zero
  // direbbe che il viaggio sale meno di quanto sale. Si sommano solo i
  // misurati, e si dice quanti mancano: uno zero misurato - Howmore ha 10
  // metri - e' una misura, non un buco.
  const misurate = muscoli.filter(l => l.salita_m != null);
  return {
    km: +km.toFixed(1),
    minutes: minuti(guidate),
    legs: tappe.length,
    // Le sole tappe guidate. `km` qui sopra conta solo il camper, e il numero
    // che gli sta accanto nella scheda deve contare le stesse cose: «449 km in
    // camper, 3 tappe» con due tappe in camper e un giro in bici e' il numero
    // grande smentito da quello piccolo.
    legs_guidate: guidate.length,
    minuti_strada: guidate.reduce((a, l) => a + (minutiInStrada(l) ?? l.duration_min ?? 0), 0),
    tappe_con_soste: tappe.filter(l => String(l.external_id || '').includes('+') && (minutiInStrada(l) ?? 0) <= (l.duration_min || 0)).length,
    // I chilometri di autostrada escono dal camper e dagli altri mezzi: un
    // pedaggio scritto su un giro in bici e' un dato sbagliato, non un costo.
    pedaggio_km: +somma([...guidate, ...altre], 'pedaggio_km').toFixed(1),
    km_totali: +(km + kmAltri).toFixed(1),
    altri_mezzi: altre.length ? { n: altre.length, km: +kmAltri.toFixed(1), per_mezzo: perMezzo(altre) } : null,
    a_muscoli: muscoli.length ? {
      n: muscoli.length,
      km: +somma(muscoli, 'distance_km').toFixed(1),
      minuti: minuti(muscoli),
      salita_m: misurate.length ? somma(misurate, 'salita_m') : null,
      salita_ignota: muscoli.length - misurate.length,
      per_mezzo: perMezzo(muscoli),
    } : null,
  };
};

async function tripTotals(tripId) {
  const byCat = (await q('SELECT category, sum(amount * rate)::float AS total, count(*)::int AS n FROM expenses WHERE trip_id=$1 GROUP BY category ORDER BY total DESC', [tripId])).rows;
  // Le ore di guida sono la somma delle durate delle tappe. Il tempo in strada
  // e' un'altra cosa: fra la partenza e l'arrivo di una tappa che unisce piu'
  // tragitti ci sono anche le soste, e quelle non si guidano.
  // Una tappa messa da parte non fa i conti: resta scritta e visibile, ma i
  // suoi chilometri non sono chilometri del viaggio.
  const tappe = (await q(`SELECT distance_km, duration_min, start_time, end_time, external_id, pedaggio_km, mezzo, salita_m
    FROM legs WHERE trip_id=$1 AND ${SOLO_TAPPE_SCELTE}`, [tripId])).rows;
  // I chilometri di un traghetto o di un aereo non sono chilometri di camper, e
  // le sue ore non sono ore di guida: si contano a parte, altrimenti un volo
  // farebbe credere di aver guidato per tutta Europa
  const conti = contiDelleTappe(tappe);
  const fuel = (await q(`SELECT coalesce(sum((meta->>'liters')::float),0) AS liters FROM expenses WHERE trip_id=$1 AND category='gasolio' AND auto=true`, [tripId])).rows[0];
  const total = byCat.reduce((a, b) => a + b.total, 0);
  // Il costo al km e' quello di muovere il camper: gasolio e pedaggi, sui
  // chilometri guidati. Dentro al totale del viaggio ci sono anche i campeggi,
  // i ristoranti e i biglietti dei traghetti: sono spese della vacanza, non
  // della strada, e messe al chilometro direbbero un numero che non serve a
  // niente - cambierebbe a seconda di quanto si e' mangiato.
  const spesaStrada = byCat.filter(c => c.category === 'gasolio' || c.category === 'pedaggi')
    .reduce((a, b) => a + b.total, 0);
  return { total: +total.toFixed(2), by_category: byCat, ...conti,
    liters: +(+fuel.liters).toFixed(1),
    costo_strada: +spesaStrada.toFixed(2),
    // Un viaggio di soli giri a piedi non ha chilometri guidati: il costo al
    // chilometro non esiste, e non e' zero.
    cost_per_km: conti.km ? +(spesaStrada / conti.km).toFixed(3) : null };
}

// ---- impostazioni veicolo ----
// Impronta di cio' che esiste: la pagina la richiede ogni tanto e si ridisegna
// solo quando e' cambiata qualcosa, invece di rifare tutto a vuoto o di aspettare
// che sia l'utente a ricaricare. Sono conteggi su tabelle piccole: costa nulla.
// Casa non e' un posto dove si cerca dove dormire: le soste intorno a casa non
// servono a nessuno. Il nome e' modificabile, cosi' vale anche se traslocate.
const CASA_PREDEFINITA = 'Susegana';
const nomeCasa = s => String(s?.casa || CASA_PREDEFINITA).trim();
const eCasa = (nome, casa) => !!nome && !!casa && String(nome).toLowerCase().includes(casa.toLowerCase());

router.put('/settings/casa', wrap(async (req, res) => {
  const casa = String(req.body?.casa || '').trim().slice(0, 80) || CASA_PREDEFINITA;
  await q(`INSERT INTO settings(key,value) VALUES('casa',$1) ON CONFLICT(key) DO UPDATE SET value=$1`, [JSON.stringify(casa)]);
  res.json({ casa });
}));

router.get('/valute', wrap(async (req, res) => res.json(VALUTE)));

// Che tempo faceva in quel posto quel giorno: lo chiede la riproduzione, per
// la sosta che compare e per l'allenamento che finisce
router.get('/meteo', wrap(async (req, res) => {
  const m = await meteoDelGiorno(req.query.lat, req.query.lon, req.query.giorno);
  if (!m) return res.status(404).json({ error: 'Niente meteo per quel giorno' });
  res.json(m);
}));

// Il cambio di una valuta a una data: serve alla pagina per mostrare quanto fa
// in euro mentre si scrive, prima di salvare
router.get('/cambio', wrap(async (req, res) => {
  // Col viaggio, risponde col cambio che verra' davvero salvato: senza, la
  // pagina mostrava l'euro della BCE e poi ne salvava un altro.
  const tuo = num(req.query.trip, 0) || null ? await cambioDelViaggio(num(req.query.trip, 0) || null) : null;
  const c = await cambioPerSpesa({ currency: req.query.valuta, date: req.query.data, cambioViaggio: tuo });
  if (c.rate == null) return res.status(502).json({ error: c.avviso });
  res.json({ valuta: c.currency, cambio: c.rate, fonte: c.fonte });
}));

router.get('/stato', wrap(async (req, res) => {
  const r = (await q(`SELECT
      (SELECT count(*) FROM workouts)::int AS allenamenti,
      (SELECT count(*) FROM weights)::int AS pesate,
      (SELECT count(*) FROM trips)::int AS viaggi,
      (SELECT count(*) FROM legs)::int AS tappe,
      (SELECT count(*) FROM expenses)::int AS spese,
      (SELECT count(*) FROM photos)::int AS foto,
      (SELECT max(started_at) FROM workouts) AS ultimo_allenamento`)).rows[0];
  res.json(r);
}));

router.get('/settings', wrap(async (req, res) => res.json(await getSettings())));
router.put('/settings/vehicle', wrap(async (req, res) => {
  const cur = (await getSettings()).vehicle || {};
  const v = { ...cur, length_m: num(req.body.length_m, cur.length_m || 6), km_per_liter: num(req.body.km_per_liter, 10) || 10,
    fuel_price: num(req.body.fuel_price, cur.fuel_price || 1.75),
    // **L'altezza non casca su nessun numero.** Le altre misure hanno un
    // valore di partenza ragionevole; questa no, perche' un'altezza
    // sbagliata non costa di piu': ti manda sotto una sbarra. Finche'
    // nessuno l'ha misurata resta vuota, e vuota si vede.
    //
    // E qui `num` da solo non basta: **`Number('')` fa zero, che e' un
    // numero finito**, quindi una casella svuotata salverebbe un camper
    // alto zero metri - che passa sotto qualsiasi sbarra del mondo. Il
    // vuoto va riconosciuto prima, e vuol dire «non lo so»: `null`.
    height_m: req.body.height_m === '' || req.body.height_m === null ? null
      : num(req.body.height_m, cur.height_m ?? null),
    // Tariffa autostradale al chilometro: un camper in Italia sta in classe B,
    // intorno ai nove centesimi. E' una stima, e resta modificabile
    toll_per_km: num(req.body.toll_per_km, cur.toll_per_km ?? 0.09) };
  await q(`INSERT INTO settings(key,value) VALUES('vehicle',$1) ON CONFLICT(key) DO UPDATE SET value=$1`, [v]);
  res.json(v);
}));

// Una tipologia di spesa nuova, scritta da lui.
//
// Dal corpo arrivano **un nome e un simbolo**, non una chiave: la chiave la
// costruisce `categoriaNuova`, che e' anche il posto dove si decide che una
// categoria del programma non si puo' ribattezzare. Qui non si decide niente,
// si salva.
router.put('/settings/categorie', wrap(async (req, res) => {
  const s = await getSettings();
  const r = categoriaNuova(req.body?.nome, req.body?.simbolo, s);
  if (!r.chiave) return res.status(400).json({
    error: 'Il nome non va bene: serve almeno una lettera o un numero' });
  if (r.gia) return res.status(409).json({
    error: `«${String(req.body?.nome).trim()}» c’e’ già fra le tipologie di spesa`, chiave: r.chiave });
  // Le due insieme: una chiave nell'elenco senza il suo nome comparirebbe
  // grezza in ogni grafico.
  await q(`INSERT INTO settings(key,value) VALUES('categories',$1::jsonb)
    ON CONFLICT(key) DO UPDATE SET value=$1::jsonb`, [JSON.stringify(r.elenco)]);
  await q(`INSERT INTO settings(key,value) VALUES('categorie_mie',$1::jsonb)
    ON CONFLICT(key) DO UPDATE SET value=$1::jsonb`, [JSON.stringify(r.mie)]);
  console.log(`spese: tipologia nuova «${r.mie[r.chiave][1]}» (${r.chiave})`);
  res.json({ ok: true, chiave: r.chiave, categories: r.elenco, categorie_mie: r.mie });
}));

// ---- geocoding & anteprima percorso ----
router.get('/geocode', wrap(async (req, res) => res.json(await geocode(String(req.query.q || '')))));
router.post('/route/preview', wrap(async (req, res) => {
  const { from, to } = req.body; res.json(await route(from, to));
}));

// Le varianti di percorso fra partenza, soste intermedie e arrivo, con il costo
// del gasolio gia' stimato: e' il numero su cui si decide quale strada fare.
router.post('/route/opzioni', wrap(async (req, res) => {
  const punti = (req.body?.punti || []).filter(p => p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon))
    .map(p => ({ name: String(p.name || '').slice(0, 200), lat: +p.lat, lon: +p.lon }));
  if (punti.length < 2) return res.status(400).json({ error: 'Servono almeno partenza e arrivo' });
  if (punti.length > 12) return res.status(400).json({ error: 'Troppe tappe: al massimo dodici punti' });
  const s = await getSettings();
  const kmL = num(req.body?.km_per_liter, s.vehicle?.km_per_liter || 10) || 10;
  const prezzo = num(req.body?.fuel_price, s.vehicle?.fuel_price || 1.75);
  const tariffa = num(req.body?.toll_per_km, s.vehicle?.toll_per_km ?? 0.09);
  const mezzo = mezzoValido(req.body?.mezzo);
  const varianti = (await percorsiConTappe(punti)).map(v => ({
    ...v,
    ...costiVariante(v, { kmL, prezzo, tariffa, mezzo }),
  }));
  res.json({ varianti, km_per_liter: kmL, fuel_price: prezzo, toll_per_km: tariffa, pedaggi_evitabili: sannoEvitareIPedaggi() });
}));

// ---- viaggi ----
// Un allenamento appartiene al viaggio nelle cui date ricade. Il confronto usa
// l'ora italiana: un'attivita' di tarda sera non deve finire nel giorno dopo.
const NEL_PERIODO = `t.start_date IS NOT NULL
  AND (w.started_at AT TIME ZONE 'Europe/Rome')::date >= t.start_date
  AND ((t.end_date IS NOT NULL AND (w.started_at AT TIME ZONE 'Europe/Rome')::date <= t.end_date)
       OR (t.end_date IS NULL AND t.status = 'open'))`;

// Aggancia al viaggio gli allenamenti ancora liberi che cadono nel suo periodo.
// Restano esclusi quelli con un viaggio gia' assegnato e quelli che l'utente ha
// deciso a mano, compreso chi ha scelto di lasciarli senza viaggio.
// Una sosta scritta a mano, senza sceglierla dall'elenco, resta senza
// coordinate: non si disegna sulla mappa, e le foto che le appartengono non
// sanno dove mettersi - finiscono dove si era quel giorno, che a volte e' il
// paese sbagliato. Il nome pero' c'e': si prova a cercarlo, poche per volta.
const PAROLE_DI_SERVIZIO = /\b(are[ae]|sost[ae]|camper|service|camping|campeggi\w*|parcheggi\w*|parking|infratto|piazzale|p\.?zza)\b/gi;
const candidatiSosta = nome => {
  const pulito = String(nome || '').replace(/\s+/g, ' ').trim();
  const spoglio = pulito.replace(PAROLE_DI_SERVIZIO, ' ').replace(/\s{2,}/g, ' ').trim();
  return [...new Set([pulito, spoglio])].filter(x => x.length > 2);
};

export async function completaCoordinateSoste(quante = 20) {
  // Una sosta nata dalla lavagna resta dov'e': se chi l'ha proposta non sapeva
  // ancora dove fosse - «quel posto di cui parlava Anna» - indovinarlo vuol
  // dire piantare un puntino in un posto verosimile e sbagliato, e quel
  // puntino poi fa da tappa al giro. Meglio senza che finto.
  const senza = (await q(`SELECT id, name FROM stops s WHERE (s.lat IS NULL OR s.lon IS NULL)
    AND coalesce(s.name,'') <> ''
    AND NOT EXISTS (SELECT 1 FROM proposte p WHERE p.stop_id = s.id)
    ORDER BY s.id DESC LIMIT $1`, [quante])).rows;
  if (!senza.length) return 0;
  let trovate = 0;
  for (const s of senza) {
    let r = [];
    // «area sosta venaria reale» non lo trova nessun geocoder: le parole che
    // dicono che posto e' - area, sosta, camping, parcheggio - non sono un
    // indirizzo. Si prova com'e' scritto, e poi con quello che resta togliendole.
    for (const tentativo of candidatiSosta(s.name)) {
      try { r = await geocode(tentativo); } catch { /* il geocoder non risponde: si riprova al prossimo avvio */ }
      if (r?.length) break;
      await new Promise(x => setTimeout(x, 800));
    }
    if (r?.length) {
      await q('UPDATE stops SET lat=$2, lon=$3 WHERE id=$1', [s.id, r[0].lat, r[0].lon]);
      trovate++;
    }
    await new Promise(x => setTimeout(x, 1200));
  }
  console.log(`soste senza posizione: ${trovate} ritrovate su ${senza.length}`);
  return trovate;
}

export async function agganciaAllenamenti() {
  const r = await q(`UPDATE workouts w SET trip_id = (
      SELECT t.id FROM trips t WHERE ${NEL_PERIODO}
      ORDER BY (t.status = 'open') DESC, t.start_date DESC LIMIT 1)
    WHERE w.trip_id IS NULL AND NOT w.trip_manual AND EXISTS (SELECT 1 FROM trips t WHERE ${NEL_PERIODO})`);
  if (r.rowCount) console.log(`agganciati ${r.rowCount} allenamenti ai viaggi corrispondenti`);
  return r.rowCount;
}

router.get('/trips', wrap(async (req, res) => { res.json(await elencoViaggi()); }));
export async function elencoViaggi() {
  const trips = (await q(`SELECT t.*, u.name AS owner,
      (SELECT coalesce(sum(distance_km) FILTER (WHERE mezzo='camper'),0)::float FROM legs
        WHERE trip_id=t.id AND ${SOLO_TAPPE_SCELTE}) AS km,
      (SELECT coalesce(sum(distance_km) FILTER (WHERE mezzo<>'camper'),0)::float FROM legs
        WHERE trip_id=t.id AND ${SOLO_TAPPE_SCELTE}) AS km_altri,
      -- Quanto e' costato muoversi: il resto e' spesa della vacanza, non della strada
      (SELECT coalesce(sum(amount * rate),0)::float FROM expenses WHERE trip_id=t.id AND category IN ('gasolio','pedaggi')) AS strada,
      (SELECT coalesce(sum(amount * rate),0)::float FROM expenses WHERE trip_id=t.id) AS total,
      -- Gli stessi tre numeri, contando le sole righe mature: quello che si e'
      -- gia' guidato e gia' pagato. I riquadri di «I tuoi viaggi» usano questi,
      -- le schede dei viaggi quelli interi -- dentro un viaggio l'itinerario e'
      -- l'itinerario, e dire quanto sara' lungo e' il suo mestiere.
      (SELECT coalesce(sum(distance_km) FILTER (WHERE mezzo='camper'),0)::float FROM legs
        WHERE trip_id=t.id AND ${SOLO_TAPPE_SCELTE} AND ${SOLO_TAPPE_MATURE}) AS km_maturi,
      (SELECT coalesce(sum(amount * rate),0)::float FROM expenses
        WHERE trip_id=t.id AND ${SOLO_SPESE_MATURE}) AS total_maturo,
      (SELECT coalesce(sum(amount * rate),0)::float FROM expenses
        WHERE trip_id=t.id AND category IN ('gasolio','pedaggi') AND ${SOLO_SPESE_MATURE}) AS strada_matura,
      -- Di quelli rimasti fuori, i chilometri che non aspettano un giorno che
      -- arriva: aspettano che qualcuno dica quale. Una tappa senza data non
      -- maturera' mai da sola, e dirle «entra il giorno suo» sarebbe una
      -- promessa che nessuno mantiene. Dentro un viaggio concluso invece e'
      -- gia' matura -- il viaggio e' finito, quei chilometri si sono fatti --
      -- e infatti non e' rimasta fuori da niente.
      (SELECT coalesce(sum(distance_km) FILTER (WHERE mezzo='camper'),0)::float FROM legs
        WHERE trip_id=t.id AND ${SOLO_TAPPE_SCELTE} AND date IS NULL
          AND NOT EXISTS (SELECT 1 FROM trips ct WHERE ct.id=t.id AND ct.status='closed')) AS km_senza_data,
      (SELECT count(*)::int FROM legs WHERE trip_id=t.id) AS n_legs,
      (SELECT count(*)::int FROM photos WHERE trip_id=t.id) AS n_photos,
      (SELECT count(*)::int FROM workouts WHERE trip_id=t.id AND meta->'copiato_da' IS NULL) AS n_workouts,
      -- La copertina della scheda: quella scelta, e finche' non si sceglie la
      -- prima foto del viaggio, per data di scatto
      coalesce(
        (SELECT filename FROM photos WHERE id = t.cover_photo_id AND trip_id = t.id),
        (SELECT filename FROM photos WHERE trip_id=t.id AND coalesce(mime,'') NOT LIKE 'video/%' ORDER BY taken_at NULLS LAST, id LIMIT 1)) AS cover,
      coalesce(
        (SELECT crop FROM photos WHERE id = t.cover_photo_id AND trip_id = t.id),
        (SELECT crop FROM photos WHERE trip_id=t.id AND coalesce(mime,'') NOT LIKE 'video/%' ORDER BY taken_at NULLS LAST, id LIMIT 1)) AS cover_crop,
      -- Serve alla scheda per aprire l'inquadratura senza passare dalle foto
      coalesce(
        (SELECT id FROM photos WHERE id = t.cover_photo_id AND trip_id = t.id),
        (SELECT id FROM photos WHERE trip_id=t.id AND coalesce(mime,'') NOT LIKE 'video/%' ORDER BY taken_at NULLS LAST, id LIMIT 1)) AS cover_id
    FROM trips t JOIN users u ON u.id=t.user_id ORDER BY t.status='open' DESC, coalesce(t.start_date, t.created_at::date) DESC, t.id DESC`)).rows;
  // Mete e forma dell'itinerario per la scheda. Si prendono i soli estremi delle
  // tappe, non le geometrie: quelle di CarLock pesano quanto tutto il resto e
  // qui basta il profilo del viaggio, non il tracciato metro per metro.
  const tappe = (await q('SELECT trip_id, from_name, from_lat, from_lon, to_name, to_lat, to_lon, duration_min, start_time, end_time FROM legs ORDER BY trip_id, position, id')).rows;
  const perViaggio = new Map();
  for (const l of tappe) {
    if (!perViaggio.has(l.trip_id)) perViaggio.set(l.trip_id, { mete: [], rotta: [], minuti_guida: 0, minuti_strada: 0 });
    const v = perViaggio.get(l.trip_id);
    for (const [nome, lat, lon] of [[l.from_name, l.from_lat, l.from_lon], [l.to_name, l.to_lat, l.to_lon]]) {
      const breve = String(nome || '').split(',')[0].trim();
      if (breve && breve !== v.mete[v.mete.length - 1]) v.mete.push(breve);
      if (lat != null && lon != null) v.rotta.push([lat, lon]);
    }
    v.minuti_guida += l.duration_min || 0;
    v.minuti_strada += minutiInStrada(l) ?? l.duration_min ?? 0;
  }
  return trips.map(t => ({ ...t, ...(perViaggio.get(t.id) || { mete: [], rotta: [], minuti_guida: 0, minuti_strada: 0 }) }));
}
router.post('/trips', wrap(async (req, res) => {
  const s = await getSettings();
  const b = req.body || {};
  // Un viaggio puo' nascere gia' «in costruzione»: lo si prepara per mesi prima
  // di partire, e intanto non e' ne' in corso ne' concluso
  const stato = ['bozza', 'open'].includes(b.stato) ? b.stato : 'open';
  const row = (await q('INSERT INTO trips(user_id,title,start_date,end_date,fuel_price,km_per_liter,notes,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
    [req.user.id, String(b.title || 'Nuovo viaggio').trim(), b.start_date || null, b.end_date || null, b.fuel_price ? num(b.fuel_price) : null, num(b.km_per_liter, s.vehicle?.km_per_liter || 10) || 10, b.notes || null, stato])).rows[0];
  // Se il viaggio nasce da un percorso gia' scelto, le tappe si creano subito:
  // le tratte arrivano calcolate da /route/opzioni e non si ricalcola nulla
  const tratte = Array.isArray(b.percorso?.tratte) ? b.percorso.tratte : [];
  let pos = 0;
  for (const t of tratte) {
    if (!t?.from?.lat || !t?.to?.lat) continue;
    const leg = (await q(`INSERT INTO legs(trip_id,position,date,from_name,from_lat,from_lon,to_name,to_lat,to_lon,distance_km,duration_min,geometry,pedaggio_km)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id, geometry`,
      [row.id, ++pos, t.date || null, t.from.name || 'Partenza', t.from.lat, t.from.lon, t.to.name || 'Arrivo', t.to.lat, t.to.lon,
        num(t.distance_km), Math.round(num(t.duration_min)), JSON.stringify(t.geometry || null),
        t.pedaggio_km != null ? num(t.pedaggio_km) : null])).rows[0];
    await costiTappa(leg.id);
    cercaSosteArrivo(leg.id, t.to.name, t.to.lat, t.to.lon).catch(e => console.warn('soste all\u2019arrivo:', e.message));
  }
  // Il pedaggio stimato nasce come spesa automatica, come il gasolio, ma tappa
  // per tappa: lo crea costiTappa qui sopra, dai chilometri di autostrada di
  // ciascun tratto. Quando arriva il conto vero basta modificarlo, e quella
  // tappa non viene piu' ricalcolata.
  if (tratte.length) console.log(`viaggio ${row.id}: create ${pos} tappe dal percorso \u00ab${b.percorso?.nome || '?'}\u00bb`);
  await agganciaAllenamenti();
  res.json({ ...row, tappe_create: pos });
}));
router.get('/trips/:id', wrap(async (req, res) => {
  const d = await datiViaggio(req.params.id);
  if (!d) return res.status(404).json({ error: 'Viaggio non trovato' });
  res.json(d);
}));
export async function datiViaggio(id) {
  const trip = (await q('SELECT t.*, u.name AS owner FROM trips t JOIN users u ON u.id=t.user_id WHERE t.id=$1', [id])).rows[0];
  if (!trip) return null;
  const legs = (await q('SELECT * FROM legs WHERE trip_id=$1 ORDER BY position, id', [trip.id])).rows;
  const expenses = (await q('SELECT * FROM expenses WHERE trip_id=$1 ORDER BY date DESC, id DESC', [trip.id])).rows;
  const photos = (await q('SELECT id,leg_id,stop_id,filename,caption,taken_at,lat,lon,user_id,crop,mime,luogo FROM photos WHERE trip_id=$1 ORDER BY coalesce(taken_at,created_at)', [trip.id])).rows;
  // Le copie fatte su un altro atleta rappresentano la stessa uscita gia' elencata:
  // contarle o mostrarle qui raddoppierebbe attivita' e chilometri del viaggio
  const workouts = (await q(`SELECT w.*, u.name AS athlete FROM workouts w JOIN users u ON u.id=w.user_id
    WHERE w.trip_id=$1 AND w.meta->'copiato_da' IS NULL ORDER BY started_at DESC`, [trip.id])).rows;
  // Di una sosta interessa anche se il suo costo e' gia' fra le spese: e' quello
  // che distingue «costa dieci euro» da «dieci euro nel totale del viaggio»
  const soste = (await q(`SELECT s.*, EXISTS (SELECT 1 FROM expenses e WHERE e.stop_id = s.id) AS in_spese
    FROM stops s WHERE s.trip_id=$1 ORDER BY s.from_date NULLS LAST, s.id`, [trip.id])).rows;
  const giornate = (await q(`SELECT to_char(data,'YYYY-MM-DD') AS data, note, stelle FROM giornate
    WHERE trip_id=$1 ORDER BY data`, [trip.id])).rows;
  // La lavagna arriva insieme a tutto il resto, cosi' la pagina si disegna in
  // una volta sola. Di ogni proposta serve sapere chi l'ha messa e cosa ne
  // pensano gli altri: senza quello e' un elenco di posti, non una discussione.
  const proposte = await proposteDi(trip.id);
  // Il preventivo e le strade possibili vivevano solo nel carico della
  // pianificazione. La pagina del viaggio mostra il preventivo accanto alle
  // spese vere, e le varianti di una strada dentro il popup del giorno: senza
  // questi due, la tendina delle spese direbbe «nessuna» su un viaggio con
  // otto voci dentro, e il popup non avrebbe niente da mostrare.
  const budget = await budgetDi(trip, proposte);
  const percorsi = await percorsiDi(trip.id);
  return { trip, legs, expenses, photos, workouts, soste, giornate, proposte, budget, percorsi,
    // Quanti mesi di storico da' il piano di CarLock: serve al cartello del
    // rubinetto per decidere **senza chiamare nessuno** se comparire. Senza
    // rubinetto configurato, o se il veicolo non si e' potuto leggere, vale 3:
    // nel dubbio si chiede meno, non si inventa.
    carlock_mesi_storico: mesiStoricoDelConto(),
    materiali: await materialiDi(trip.id), totals: await tripTotals(trip.id) };
}

// Una giornata di viaggio: cosa si e' fatto e quanto e' valsa. Vuota di tutte
// e due le cose, la riga se ne va: un diario non tiene le pagine bianche.
router.put('/trips/:id/giornate/:data', wrap(async (req, res) => {
  const data = String(req.params.data).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return res.status(400).json({ error: 'Data non valida' });
  const note = String(req.body?.note || '').trim().slice(0, 4000) || null;
  const grezze = req.body?.stelle;
  const stelle = grezze == null || grezze === '' ? null : Math.min(5, Math.max(0, Math.round(num(grezze)))) || null;
  if (!note && !stelle) {
    await q('DELETE FROM giornate WHERE trip_id=$1 AND data=$2', [req.params.id, data]);
    return res.json({ data, note: null, stelle: null });
  }
  const r = (await q(`INSERT INTO giornate(trip_id, data, note, stelle) VALUES($1,$2,$3,$4)
    ON CONFLICT (trip_id, data) DO UPDATE SET note=EXCLUDED.note, stelle=EXCLUDED.stelle, updated_at=now()
    RETURNING to_char(data,'YYYY-MM-DD') AS data, note, stelle`, [req.params.id, data, note, stelle])).rows[0];
  res.json(r);
}));
router.put('/trips/:id', wrap(async (req, res) => {
  const b = req.body || {};
  // Si salva un pezzo per volta: il tasto del titolo manda solo il titolo,
  // quello delle date solo le date. Una chiave che non arriva vuol dire «non
  // la sto cambiando» - scriverla comunque cancellava il cambio, il prezzo del
  // gasolio e le note a chi aveva solo corretto il nome del viaggio.
  const ora = (await q('SELECT * FROM trips WHERE id=$1', [req.params.id])).rows[0];
  if (!ora) return res.status(404).json({ error: 'Questo viaggio non c\u2019e\u2019' });
  const c = campiDaSalvare(b, ora);
  const row = (await q(`UPDATE trips SET title=coalesce($2,title), start_date=$3, end_date=$4, fuel_price=$5, km_per_liter=coalesce($6,km_per_liter), notes=$7,
      cambio_mio=$8, cambio_mio_valuta=$9, cambio_mio_data=$10 WHERE id=$1 RETURNING *`,
    [req.params.id, c.title, c.start_date, c.end_date, c.fuel_price, c.km_per_liter, c.notes,
      c.cambio_mio, c.cambio_mio_valuta, c.cambio_mio_data])).rows[0];
  // il prezzo del gasolio o il cambio sono cambiati: ricalcola le spese
  // automatiche non modificate, come si fa gia' col gasolio
  for (const l of (await q('SELECT id FROM legs WHERE trip_id=$1', [row.id])).rows) await costiTappa(l.id);
  // Le soste no: il loro cambio e' congelato accanto al costo, come vuole la
  // regola di cambi.js - una nota in corone di luglio resta quello che e'
  // costata a luglio. Chi vuole rifarne una la riapre e la salva.
  await agganciaAllenamenti();
  res.json(row);
}));
// Un viaggio si pensa prima di farlo: finche' e' in costruzione sta nella sua
// sezione, con dentro il materiale con cui lo si prepara. Diventa «in corso»
// quando si parte, e concluso quando si torna.
const STATI = ['bozza', 'open', 'closed'];
router.post('/trips/:id/stato', wrap(async (req, res) => {
  const stato = STATI.includes(req.body?.stato) ? req.body.stato : null;
  if (!stato) return res.status(400).json({ error: 'Stato non valido' });
  const row = (await q(`UPDATE trips SET status=$2,
      closed_at = CASE WHEN $2='closed' THEN coalesce(closed_at, now()) ELSE NULL END,
      end_date = CASE WHEN $2='closed' THEN coalesce(end_date, CURRENT_DATE) ELSE end_date END
    WHERE id=$1 RETURNING *`, [req.params.id, stato])).rows[0];
  if (!row) return res.status(404).json({ error: 'Viaggio non trovato' });
  await agganciaAllenamenti();
  res.json({ trip: row, totals: await tripTotals(row.id) });
}));

router.post('/trips/:id/close', wrap(async (req, res) => {
  const reopen = req.body?.reopen === true;
  const row = (await q(`UPDATE trips SET status=$2, closed_at=$3, end_date=coalesce(end_date, CURRENT_DATE) WHERE id=$1 RETURNING *`,
    [req.params.id, reopen ? 'open' : 'closed', reopen ? null : new Date()])).rows[0];
  res.json({ trip: row, totals: await tripTotals(row.id) });
}));
router.delete('/trips/:id', wrap(async (req, res) => {
  const t = (await q('SELECT user_id FROM trips WHERE id=$1', [req.params.id])).rows[0];
  if (!t) return res.status(404).json({ error: 'Non trovato' });
  if (t.user_id !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'Solo chi ha creato il viaggio (o l\'admin) può eliminarlo' });
  await q('DELETE FROM trips WHERE id=$1', [req.params.id]); res.json({ ok: true });
}));

// ---- tappe ----
// Cerca i posti dove fermarsi intorno all'arrivo di una tappa e li salva. E' la
// stessa cosa che fa il pulsante, e gira da sola quando la tappa nasce o cambia
// destinazione: cosi' quando la si apre il risultato e' gia' li'.
const RAGGIO_SOSTE = 5000;
async function cercaSosteArrivo(legId, nome, lat, lon) {
  const casa = nomeCasa(await getSettings());
  if (eCasa(nome, casa)) {
    await q('UPDATE legs SET pois=$2 WHERE id=$1', [legId, { stops: [], raggio: RAGGIO_SOSTE, casa: true, cercato_il: new Date().toISOString() }]);
    return;
  }
  const p = await poisAlongRoute([[lat, lon]], RAGGIO_SOSTE);
  await q('UPDATE legs SET pois=$2 WHERE id=$1', [legId, {
    ...p, raggio: RAGGIO_SOSTE, cercato_il: p.warning ? null : new Date().toISOString(),
    stops: (p.stops || []).map(x => ({ ...x, park4night: linkPark4night(x.lat, x.lon) })),
  }]);
}

// Quante tappe di un viaggio hanno gia' le soste all'arrivo, e quante sono in
// tutto. Due numeri, niente di piu': la pagina li chiede mentre aspetta, e si
// rifa' solo quando il primo e' cresciuto. Prima si rifaceva ogni dodici
// secondi alla cieca, e chi stava leggendo tornava in cima.
router.get('/trips/:id/soste-pronte', wrap(async (req, res) => {
  const r = (await q(`SELECT count(*) FILTER (WHERE pois IS NOT NULL)::int AS pronte,
      count(*)::int AS tappe FROM legs WHERE trip_id=$1`, [req.params.id])).rows[0];
  res.json(r);
}));

// Cerca le soste all'arrivo sulle tappe che non le hanno. Serve perche' la
// ricerca automatica parte solo quando una tappa nasce o cambia destinazione:
// un viaggio pianificato giorno per giorno puo' restare con tutte le tappe
// senza soste, e nessuno andava mai a cercargliele.
//
// Una alla volta, con tre secondi di pausa: il servizio che le trova e'
// pubblico e gratuito, e trentadue richieste in fila non si fanno. La rotta
// risponde subito quante ne ha avviate e il lavoro continua dietro: chi
// aspetta in pagina se ne accorge dal conteggio che cresce.
router.post('/trips/:id/soste-arrivo', wrap(async (req, res) => {
  // In che ordine cercarle non conta -- arrivano tutte -- e l'ordine delle
  // tappe si decide in un posto solo, `rimettiInOrdine`, non qui.
  const da = (await q(`SELECT id, to_name, to_lat, to_lon FROM legs
    WHERE trip_id=$1 AND pois IS NULL AND to_lat IS NOT NULL AND to_lon IS NOT NULL
    ORDER BY id`, [req.params.id])).rows;
  (async () => {
    for (const l of da) {
      try { await cercaSosteArrivo(l.id, l.to_name, l.to_lat, l.to_lon); }
      catch (e) { console.warn('soste all\u2019arrivo:', e.message); }
      await new Promise(r => setTimeout(r, 3000));
    }
  })();
  res.json({ avviate: da.length });
}));

// ---------- dove ci fermiamo ----------
// I luoghi lungo il percorso arrivano da OpenStreetMap in un raggio che si
// sceglie; per ciascuno si da' l'indirizzo che apre park4night centrato li',
// perche' le recensioni e le foto stanno la' e non si importano.
router.get('/trips/:id/vicinanze', wrap(async (req, res) => {
  const raggio = Math.min(Math.max(1000, Number(req.query.raggio) || 5000), 50000);
  const legs = (await q('SELECT id, mezzo, to_name, to_lat, to_lon FROM legs WHERE trip_id=$1 ORDER BY position, id', [req.params.id])).rows;
  if (!legs.length) return res.json({ raggio, luoghi: [], avviso: 'Il viaggio non ha ancora tappe' });
  // Le destinazioni, non la strada: ci si ferma dove si arriva. Casa esclusa,
  // che di aree sosta non ne serve.
  const casa = nomeCasa(await getSettings());
  // Dove finisce una pedalata o una camminata il camper non ci arriva: si
  // riparte da dove lo si e' lasciato. Cercare un'area sosta in cima a un giro
  // in bici vuol dire proporre un posto dove il camper non puo' andare.
  const mete = legs.filter(l => !aMuscoli(l) && !eCasa(l.to_name, casa) && l.to_lat != null)
    .map(l => [l.to_lat, l.to_lon]);
  if (!mete.length) return res.json({ raggio, luoghi: [], avviso: `Le tappe arrivano tutte a ${casa}: non c\u2019e\u2019 niente da cercare` });
  const r = await poisAlongRoute(mete, raggio);
  const luoghi = (r.stops || []).map(p => ({ ...p, park4night: linkPark4night(p.lat, p.lon) }));
  res.json({ raggio, luoghi, avviso: r.warning || null });
}));

router.get('/trips/:id/soste', wrap(async (req, res) => {
  res.json((await q('SELECT * FROM stops WHERE trip_id=$1 ORDER BY from_date NULLS LAST, id', [req.params.id])).rows);
}));

// Un'ora deve esistere davvero: 25:99 passava il controllo sulla forma
// I tipi di sosta. «altro» porta con se' il nome scritto a mano, gli altri no:
// se si cambia tipo, l'etichetta libera se ne va con lui.
// «da_vedere» e' un punto d'interesse, non un posto dove si dorme: senza
// averlo qui il server rispondeva 200 e salvava «area sosta», cioe' diceva di
// aver salvato una cosa diversa da quella che gli era stata chiesta.
const TIPI_SOSTA = ['sosta', 'infratto', 'area_sosta', 'camping', 'appartamento', 'da_vedere', 'altro'];
const tipoSosta = v => TIPI_SOSTA.includes(String(v || '')) ? String(v) : 'area_sosta';

const oraValida = v => {
  const m = String(v || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return `${String(+m[1]).padStart(2, '0')}:${m[2]}`;
};
// Il collegamento di una sosta: il numero di park4night porta alla scheda del
// posto ed e' il piu' preciso che ci sia; dopo viene l'indirizzo scritto a mano,
// e per ultima la ricerca intorno alle coordinate. La scheda di un posto non si
// conserva mai da sola: se il numero se ne va, se ne va con lui, altrimenti
// resterebbe a puntare a un posto che non e' piu' quello.
const linkSosta = d => linkPark4nightPosto(d.p4n_id)
  || (d.link && !/park4night\.com\/[a-z]{2}\/place\//i.test(d.link) ? d.link : null)
  || (d.lat != null && d.lon != null ? linkPark4night(d.lat, d.lon) : null);

const datiSosta = b => ({
  name: String(b?.name || '').trim().slice(0, 200),
  lat: b?.lat != null && b.lat !== '' ? num(b.lat) : null,
  lon: b?.lon != null && b.lon !== '' ? num(b.lon) : null,
  kind: tipoSosta(b?.kind),
  kind_label: tipoSosta(b?.kind) === 'altro' ? (String(b?.kind_label || '').trim().slice(0, 60) || null) : null,
  from_date: b?.from_date || null,
  to_date: b?.to_date || null,
  arrival_time: oraValida(b?.arrival_time),
  departure_time: oraValida(b?.departure_time),
  // Le stelle si tolgono rimettendo zero: vuoto vuol dire «non l'ho giudicata»
  stars: b?.stars === '' || b?.stars == null ? null : Math.min(5, Math.max(0, Math.round(num(b.stars)))) || null,
  cost: b?.cost === '' || b?.cost == null ? null : num(b.cost),
  currency: valutaValida(b?.currency),
  notes: b?.notes || null,
  motivo: String(b?.motivo || '').trim().slice(0, 120) || null,
  fatto: String(b?.fatto || '').trim().slice(0, 2000) || null,
  p4n_id: numeroPark4night(b?.p4n_id),
  link: String(b?.link || '').trim().slice(0, 500) || null,
  source: b?.source === 'osm' ? 'osm' : 'manuale',
  // Il posto scelto per quella notte, oppure una riserva vicina tenuta da
  // parte: la seconda sta chiusa dietro la prima, e il filmato non ci si ferma
  alternativa: !!b?.alternativa,
  // Vuota: decide il programma. La validazione sta in categoriaDellaSosta,
  // che ha sotto mano l'elenco vero delle tipologie.
  categoria_spesa: String(b?.categoria_spesa || '').trim().slice(0, 60) || null,
});

router.post('/trips/:id/soste', wrap(async (req, res) => {
  const d = datiSosta(req.body);
  if (!d.name) return res.status(400).json({ error: 'Serve il nome del posto' });
  if (d.to_date && d.from_date && d.to_date < d.from_date) return res.status(400).json({ error: 'La data di fine viene prima di quella di inizio' });
  const link = linkSosta(d);
  d.categoria_spesa = categoriaSostaValida(d.categoria_spesa, (await getSettings()).categories);
  const c = await cambioPerSpesa({ currency: d.currency, rate: req.body?.rate, date: d.from_date, cambioViaggio: await cambioDelViaggio(req.params.id) });
  const r = (await q(`INSERT INTO stops(trip_id,leg_id,name,lat,lon,kind,kind_label,from_date,to_date,arrival_time,departure_time,stars,cost,currency,rate,notes,link,source,p4n_id,motivo,fatto,alternativa,categoria_spesa)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING *`,
    [req.params.id, req.body?.leg_id || null, d.name, d.lat, d.lon, d.kind, d.kind_label, d.from_date, d.to_date,
      d.arrival_time, d.departure_time, d.stars, d.cost, c.currency, c.rate ?? 1, d.notes, link, d.source, d.p4n_id, d.motivo, d.fatto, d.alternativa, d.categoria_spesa])).rows[0];
  await syncSostaSpesa(r.id);
  res.json(r);
}));

router.put('/soste/:id', wrap(async (req, res) => {
  const cur = (await q('SELECT * FROM stops WHERE id=$1', [req.params.id])).rows[0];
  if (!cur) return res.status(404).json({ error: 'Sosta non trovata' });
  const d = datiSosta({ ...cur, ...req.body });
  if (d.to_date && d.from_date && d.to_date < d.from_date) return res.status(400).json({ error: 'La data di fine viene prima di quella di inizio' });
  // Solo quando la scelta arriva adesso: lasciata com'era, resta com'era, anche
  // se quella tipologia dalle impostazioni e' sparita.
  if ('categoria_spesa' in (req.body || {})) d.categoria_spesa = categoriaSostaValida(d.categoria_spesa, (await getSettings()).categories);
  const rifare = d.currency !== cur.currency || String(d.from_date || '') !== String(cur.from_date || '').slice(0, 10);
  const c = rifare ? await cambioPerSpesa({ currency: d.currency, rate: req.body?.rate, date: d.from_date, cambioViaggio: await cambioDelViaggio(cur.trip_id) }) : { currency: cur.currency, rate: cur.rate };
  const r = (await q(`UPDATE stops SET name=$2, lat=$3, lon=$4, kind=$5, kind_label=$6, from_date=$7, to_date=$8,
      arrival_time=$9, departure_time=$10, stars=$11, cost=$12, currency=$13, rate=$14, notes=$15, link=$16, p4n_id=$17, motivo=$18, fatto=$19, alternativa=$20, categoria_spesa=$21 WHERE id=$1 RETURNING *`,
    [cur.id, d.name, d.lat, d.lon, d.kind, d.kind_label, d.from_date, d.to_date, d.arrival_time, d.departure_time, d.stars, d.cost,
      c.currency, c.rate ?? 1, d.notes, linkSosta(d), d.p4n_id, d.motivo, d.fatto, d.alternativa, d.categoria_spesa])).rows[0];
  await syncSostaSpesa(r.id);
  res.json(r);
}));

// Il costo di una sosta e' una spesa del viaggio: lo si scrive una volta sola,
// dove si e' dormito, e fra le spese compare da se'. Cambiando il costo o i
// giorni, la spesa segue; togliendo il costo, se ne va.
const CATEGORIA_SOSTA = { camping: 'campeggio', appartamento: 'altro', da_vedere: 'visite' };
// Una categoria scelta sulla scheda vale se esiste davvero; se non esiste
// torna `null`, cioe' «decidi tu».
//
// Il controllo si fa **quando arriva dal modulo**, non ogni volta che si legge
// la sosta: l'elenco delle tipologie puo' cambiare, e rivalidarla a ogni
// lettura farebbe cambiare categoria da sola a una spesa gia' scritta. Si
// confronta con l'elenco delle impostazioni, mai con uno scritto qui dentro:
// le tipologie si possono aggiungere, e un elenco fisso direbbe di no a una
// appena creata.
const categoriaSostaValida = (scelta, categorieConosciute) => {
  const sua = String(scelta || '').trim();
  const note = Array.isArray(categorieConosciute) ? categorieConosciute : [];
  return sua && note.includes(sua) ? sua : null;
};

// In che tipo di spesa va il costo di una sosta: quella che ha scelto lui, se
// l'ha scelta, se no quella che decide il programma dal tipo di sosta -- come
// ha sempre fatto.
const categoriaDellaSosta = sosta =>
  String(sosta?.categoria_spesa || '').trim() || CATEGORIA_SOSTA[sosta?.kind] || 'area_sosta';
async function syncSostaSpesa(stopId) {
  const s = (await q('SELECT * FROM stops WHERE id=$1', [stopId])).rows[0];
  if (!s) return;
  const ex = (await q('SELECT * FROM expenses WHERE stop_id=$1 AND auto=true', [stopId])).rows[0];
  // Senza costo, o con la spesa tolta a mano, non c'e' niente da tenere: sparisce
  // solo quella automatica intatta, perche' in una corretta a mano c'e' un
  // importo vero che nessuno ha chiesto di buttare
  if (!(num(s.cost) > 0) || s.senza_spesa) {
    if (ex && !ex.edited) await q('DELETE FROM expenses WHERE id=$1', [ex.id]);
    return;
  }
  const categoria = categoriaDellaSosta(s);
  const notti = (s.from_date && s.to_date) ? Math.max(0, Math.round((new Date(s.to_date) - new Date(s.from_date)) / 86400000)) : 0;
  const desc = `${s.name}${notti ? ` (${notti} ${notti === 1 ? 'notte' : 'notti'})` : ''}`;
  // Il posto della spesa lo sa gia': e' la sosta stessa
  if (!ex) await q(`INSERT INTO expenses(trip_id,stop_id,date,category,description,place,amount,currency,rate,auto)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,true)`,
    [s.trip_id, s.id, s.from_date || new Date(), categoria, desc, s.name, s.cost, s.currency, s.rate]);
  else if (!ex.edited) await q(`UPDATE expenses SET trip_id=$2, date=$3, category=$4, description=$5, place=$9, amount=$6, currency=$7, rate=$8 WHERE id=$1`,
    [ex.id, s.trip_id, s.from_date || ex.date, categoria, desc, s.cost, s.currency, s.rate, s.name]);
}

// Resta per compatibilita': ora la spesa nasce da sola, questo la rifa' se era
// stata tolta a mano
router.post('/soste/:id/spesa', wrap(async (req, res) => {
  const s = (await q('SELECT * FROM stops WHERE id=$1', [req.params.id])).rows[0];
  if (!s) return res.status(404).json({ error: 'Sosta non trovata' });
  if (!(num(s.cost) > 0)) return res.status(400).json({ error: 'Questa sosta non ha un costo' });
  await q('UPDATE stops SET senza_spesa=false WHERE id=$1', [s.id]);
  await syncSostaSpesa(s.id);
  res.json((await q('SELECT * FROM expenses WHERE stop_id=$1 AND auto=true', [s.id])).rows[0] || { ok: true });
}));

// La sosta cancellata si porta via la sua spesa, come la tappa il suo gasolio.
// Quella corretta a mano resta: e' un importo speso davvero.
router.delete('/soste/:id', wrap(async (req, res) => {
  const tolte = (await q('DELETE FROM expenses WHERE stop_id=$1 AND auto=true AND edited=false RETURNING id', [req.params.id])).rowCount;
  const tenute = (await q('SELECT count(*)::int n FROM expenses WHERE stop_id=$1', [req.params.id])).rows[0].n;
  await q('DELETE FROM stops WHERE id=$1', [req.params.id]);
  res.json({ ok: true, spese_tolte: tolte, spese_tenute: tenute });
}));

// Una strada scelta fra quelle proposte arriva gia' calcolata: distanza, durata
// e disegno. Si accetta solo se ha tutt'e tre le cose, altrimenti si ricalcola.
const sceltoDaFuori = p => (p && Array.isArray(p.geometry) && p.geometry.length > 1 && num(p.distance_km) > 0)
  ? { distance_km: num(p.distance_km), duration_min: Math.round(num(p.duration_min)), geometry: p.geometry,
      pedaggio_km: p.pedaggio_km != null ? num(p.pedaggio_km) : null,
      warning: p.stimato ? 'Distanza stimata: il servizio dei percorsi non ha risposto' : null }
  : null;

// Il tragitto di una tappa. In camper lo calcola la strada; con gli altri mezzi
// no: una rotta e un volo le statali non le seguono, e disegnare l'autostrada
// sotto un aereo sarebbe un racconto falso. Resta la linea fra i due punti, e i
// chilometri sono quelli in linea d'aria quando nessuno li dichiara.
// **Questa tappa ha una traccia sua, importata, che non si rifa'.**
//
// La riga di un traghetto e' una linea fra due porti: rifarla non toglie
// niente. La riga di un giro in bici o a piedi **e' la traccia vera**, quella
// che qualcuno ha percorso e che komoot o un GPX ci hanno consegnato:
// sostituirla con un segmento fra i due capi butta via la strada vera e i
// chilometri con lei. Su un anello i due capi coincidono, quindi i chilometri
// in linea d'aria sono **zero**, e la tappa resta li' a dire «0 km e 553 m di
// dislivello»: sembra ancora a posto e non e' piu' vera.
//
// Due punti soli non sono una traccia: sono gia' il segmento che si rifarebbe.
function tracciaSua(tappa) {
  if (!A_MUSCOLI.has(mezzoValido(tappa?.mezzo))) return false;
  const g = tappa?.geometry;
  if (!g) return false;
  let punti = g;
  if (typeof g === 'string') {
    // Una geometria illeggibile non deve far esplodere un salvataggio: non e'
    // una traccia da proteggere, e basta dirlo.
    try { punti = JSON.parse(g); } catch { return false; }
  }
  return Array.isArray(punti) && punti.length > 2;
}

async function tragittoTappa(mezzo, from, to, b) {
  if (mezzoValido(mezzo) !== 'camper') {
    const km = num(b?.distance_km) > 0 ? num(b.distance_km)
      : +haversineKm([+from.lat, +from.lon], [+to.lat, +to.lon]).toFixed(1);
    const oreDichiarate = minutiInStrada({ start_time: oraValida(b?.start_time), end_time: oraValida(b?.end_time) });
    return { distance_km: km, geometry: [[+from.lat, +from.lon], [+to.lat, +to.lon]], pedaggio_km: null,
      duration_min: oreDichiarate ?? (num(b?.duration_min) > 0 ? Math.round(num(b.duration_min)) : null) };
  }
  return sceltoDaFuori(b?.percorso) || await route(from, to);
}

// Il ritaglio di una foto: quale parte si vede quando fa da copertina. Il file
// non si tocca - resta quello intero, che si apre ingrandendo - e il ritaglio
// si disfa rimandandolo vuoto.
router.post('/photos/:id/ritaglio', wrap(async (req, res) => {
  const b = req.body || {};
  const frazione = (v, min, pre) => Math.min(1, Math.max(min, +num(v, pre).toFixed(4)));
  // Il rettangolo sta dentro la foto: quello che sborda si riporta dentro, cosi'
  // nessun conto strano arriva fino al disegno della copertina
  let crop = null;
  if (b.w != null && b.h != null) {
    const w = frazione(b.w, 0.05, 1), h = frazione(b.h, 0.05, 1);
    crop = { x: frazione(b.x, 0, 0) > 1 - w ? +(1 - w).toFixed(4) : frazione(b.x, 0, 0),
      y: frazione(b.y, 0, 0) > 1 - h ? +(1 - h).toFixed(4) : frazione(b.y, 0, 0), w, h };
  }
  const r = (await q('UPDATE photos SET crop=$2 WHERE id=$1 RETURNING id, crop', [req.params.id, crop ? JSON.stringify(crop) : null])).rows[0];
  if (!r) return res.status(404).json({ error: 'Foto non trovata' });
  res.json(r);
}));

// La foto di copertina si sceglie. Rimandando la stessa, si torna alla prima
// caricata: e' la scelta che si disfa, non una seconda decisione da prendere.
router.post('/trips/:id/copertina', wrap(async (req, res) => {
  const idFoto = req.body?.photo_id ? +req.body.photo_id : null;
  if (idFoto) {
    const sua = (await q('SELECT 1 FROM photos WHERE id=$1 AND trip_id=$2', [idFoto, req.params.id])).rowCount;
    if (!sua) return res.status(400).json({ error: 'Quella foto non e\u2019 di questo viaggio' });
  }
  const t = (await q('UPDATE trips SET cover_photo_id = CASE WHEN cover_photo_id IS NOT DISTINCT FROM $2 THEN NULL ELSE $2 END WHERE id=$1 RETURNING cover_photo_id',
    [req.params.id, idFoto])).rows[0];
  if (!t) return res.status(404).json({ error: 'Viaggio non trovato' });
  res.json({ ok: true, cover_photo_id: t.cover_photo_id });
}));

router.post('/trips/:id/legs', wrap(async (req, res) => {
  const b = req.body || {};
  const from = b.from, to = b.to;
  if (!from?.lat || !to?.lat) return res.status(400).json({ error: 'Partenza e arrivo obbligatori' });
  // Se chi chiama ha gia' scelto una strada fra quelle proposte, si prende
  // quella: ricalcolarla darebbe la piu' rapida, cioe' proprio quella scartata
  const m = datiMezzo(b);
  const r = await tragittoTappa(m.mezzo, from, to, b);
  const pos = (await q('SELECT coalesce(max(position),0)+1 AS p FROM legs WHERE trip_id=$1', [req.params.id])).rows[0].p;
  const leg = (await q(`INSERT INTO legs(trip_id,position,date,from_name,from_lat,from_lon,to_name,to_lat,to_lon,distance_km,duration_min,fuel_price,geometry,notes,pedaggio_km,
      mezzo,compagnia,codice,tariffa,tariffa_currency,condizioni,sconto,start_time,end_time)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24) RETURNING *`,
    [req.params.id, pos, b.date || null, from.name, from.lat, from.lon, to.name, to.lat, to.lon, r.distance_km, r.duration_min, b.fuel_price ? num(b.fuel_price) : null, JSON.stringify(r.geometry), b.notes || null,
      r.pedaggio_km != null ? num(r.pedaggio_km) : null,
      m.mezzo, m.compagnia, m.codice, m.tariffa, m.tariffa_currency, m.condizioni, m.sconto, m.start_time, m.end_time])).rows[0];
  await costiTappa(leg.id);
  // POI in background: non blocca la risposta
  cercaSosteArrivo(leg.id, to.name, to.lat, to.lon).catch(e => console.warn('soste all\u2019arrivo:', e.message));
  res.json({ ...leg, routing_warning: r.warning || null });
}));
router.put('/legs/:id', wrap(async (req, res) => {
  const b = req.body || {};
  const cur = (await q('SELECT * FROM legs WHERE id=$1', [req.params.id])).rows[0];
  if (!cur) return res.status(404).json({ error: 'Tappa non trovata' });
  const m = datiMezzo({ ...cur, ...b });
  let geo = { distance_km: b.distance_km != null ? num(b.distance_km) : cur.distance_km, duration_min: cur.duration_min, geometry: cur.geometry };
  // **Se la riga e' stata davvero ricalcolata.** `geo` c'e' sempre -- di
  // partenza contiene la riga di prima, rimessa dentro -- quindi la presenza
  // di un oggetto non dice niente. Solo i tre rami qui sotto sostituiscono il
  // disegno, e il bollino della traccia vera dipende da loro.
  let rigaRifatta = false;
  const scelto = sceltoDaFuori(b.percorso);
  const changedPts = b.from?.lat && b.to?.lat && (b.from.lat !== cur.from_lat || b.from.lon !== cur.from_lon || b.to.lat !== cur.to_lat || b.to.lon !== cur.to_lon);
  // Cambiato il mezzo, il disegno va rifatto: la strada per il camper, la linea
  // dritta per chi vola o naviga
  const cambiaMezzo = m.mezzo !== mezzoValido(cur.mezzo);
  if (m.mezzo !== 'camper') {
    // Un giro con la sua traccia non si rifa'. Il modulo di modifica manda
    // sempre gli orari, anche vuoti, quindi senza questa guardia bastava
    // aprire «Modifica» e salvare per perdere la traccia e azzerare i
    // chilometri di un anello.
    if (!tracciaSua(cur)
      && (cambiaMezzo || changedPts || b.distance_km != null || b.start_time !== undefined || b.end_time !== undefined)) {
      // Cambiando mezzo i chilometri di prima non valgono piu': quelli di strada
      // non sono quelli in linea d'aria. Si ricontano, a meno che non arrivino
      // scritti adesso
      geo = await tragittoTappa(m.mezzo, b.from || { lat: cur.from_lat, lon: cur.from_lon }, b.to || { lat: cur.to_lat, lon: cur.to_lon },
        { ...b, distance_km: b.distance_km ?? (cambiaMezzo ? null : cur.distance_km), start_time: m.start_time, end_time: m.end_time });
      rigaRifatta = true;
    }
  // Scegliere una strada cambia **il disegno**. Su una tappa CarLock i
  // chilometri e la durata restano quelli del tracker: fino al 21/11/2026
  // bastavano due tocchi in «Modifica» per sostituirli con quelli della
  // variante, e con loro se ne andavano il gasolio e i totali del viaggio.
  // La regola sta in `numeriDellaTappa`, dove girano le prove.
  } else if (scelto) {
    // **Una strada scelta nel riquadro e' calcolata fra i DUE SOLI CAPI**: il
    // client chiede `/route/opzioni` con partenza e arrivo, e di punti
    // dichiarati non sa niente. Applicarla cosi' butterebbe via la strada per
    // Vidor mentre la riga della tappa continua a dire «passando per Vidor,
    // come hai detto tu» -- cioe' la domanda da cui e' nato tutto questo, con
    // sopra una frase che da' torto a chi la fa.
    //
    // Trovato in revisione il 21/11/2026: le rotte che ridisegnano erano
    // quattro, non tre, e questa e' la piu' battuta.
    //
    // **E non solo i luoghi.** La revisione del 22/11/2026: la guardia
    // guardava solo quelli, quindi una tappa con «niente autostrada» e nessun
    // luogo finiva qui sotto e si prendeva la strada scelta nel riquadro --
    // l'autostrada disegnata sopra un «no», senza che niente lo dicesse. La
    // prova che doveva accorgersi di una quarta via contava le chiamate ai
    // percorsi, e questo ramo non ne fa nessuna: assegna una geometria
    // calcolata altrove. Era cieca proprio dove serviva.
    geo = laTappaHaDetto(cur)
      ? await stradaDellaTappa(cur, { lat: cur.from_lat, lon: cur.from_lon },
          { lat: cur.to_lat, lon: cur.to_lon }, num(cur.distance_km), num(cur.duration_min))
      : scelto;
    rigaRifatta = true;
  }
  // Qui invece si ricalcola e basta: se i due capi si sono spostati, i
  // chilometri del tracker descrivono un'altra tappa e tenerli sarebbe
  // peggio che rifarli.
  else if (changedPts || cambiaMezzo) {
    // Anche qui si passa dai punti dichiarati: spostare un capo o tornare al
    // camper non cancella quel che il proprietario ha detto di aver fatto.
    const r = await stradaDellaTappa({ ...cur, mezzo: m.mezzo },
      b.from || { lat: cur.from_lat, lon: cur.from_lon },
      b.to || { lat: cur.to_lat, lon: cur.to_lon },
      // **Niente chilometri di riferimento quando i capi si sono spostati**:
      // quelli di prima descrivono un'altra tappa, e sceglierci sopra
      // significherebbe restare attaccati alla strada vecchia. Senza, si
      // prende la piu' rapida, come faceva `route()` prima.
      changedPts ? null : num(cur.distance_km),
      changedPts ? null : num(cur.duration_min));
    geo = r;
    rigaRifatta = true;
  }
  // **La misura del tracker si protegge qui, in un punto solo.**
  //
  // Prima stava dentro il ramo della strada scelta, e la revisione del
  // 21/11/2026 ha trovato che gli altri due rami la cancellavano lo stesso:
  // bastava mettere «Traghetto» sulla tendina e rimettere «Camper» per
  // sostituire i 187 chilometri veri con una linea d'aria -- mentre la riga
  // continuava a dire «Chilometri e orari veri dal tracker».
  //
  // Qui ci passano tutti i rami, e l'unico caso in cui i numeri si rifanno e'
  // quello in cui i capi si sono spostati: li' la misura era di un'altra
  // tappa.
  geo = numeriDellaTappa(cur, geo, { capiSpostati: !!changedPts, scrittoAMano: b.distance_km != null, rigaRifatta });

  // I chilometri di autostrada: quelli scritti a mano comandano, poi quelli
  // della strada appena scelta, altrimenti restano quelli che c'erano
  const pedKm = b.pedaggio_km !== undefined
    ? (String(b.pedaggio_km).trim() === '' ? null : num(b.pedaggio_km))
    : (scelto ? (scelto.pedaggio_km != null ? num(scelto.pedaggio_km) : null) : (changedPts ? null : cur.pedaggio_km));
  const alt = numeriAltimetrici(b, cur);
  const fonte = fonteDopoLaMano(b, cur);
  const leg = (await q(`UPDATE legs SET date=$2, from_name=$3, from_lat=$4, from_lon=$5, to_name=$6, to_lat=$7, to_lon=$8, distance_km=$9, duration_min=$10, fuel_price=$11, geometry=$12, notes=$13, position=coalesce($14,position), senza_gasolio=$15, pedaggio_km=$16, senza_pedaggio=$17,
      mezzo=$18, compagnia=$19, codice=$20, tariffa=$21, tariffa_currency=$22, condizioni=$23, sconto=$24, start_time=$25, end_time=$26, senza_tariffa=$27,
      tracciato_vero=$28, scarto_ricostruzione_km=$29, salita_m=$30, pendenza_max=$31, salita_fonte=$32 WHERE id=$1 RETURNING *`,
    [cur.id, b.date ?? cur.date, b.from?.name ?? cur.from_name, b.from?.lat ?? cur.from_lat, b.from?.lon ?? cur.from_lon, b.to?.name ?? cur.to_name, b.to?.lat ?? cur.to_lat, b.to?.lon ?? cur.to_lon,
      geo.distance_km, geo.duration_min, b.fuel_price != null && b.fuel_price !== '' ? num(b.fuel_price) : null, JSON.stringify(geo.geometry), b.notes ?? cur.notes, b.position,
      b.senza_gasolio != null ? !!b.senza_gasolio : cur.senza_gasolio, pedKm,
      b.senza_pedaggio != null ? !!b.senza_pedaggio : cur.senza_pedaggio,
      m.mezzo, m.compagnia, m.codice, m.tariffa, m.tariffa_currency, m.condizioni, m.sconto, m.start_time, m.end_time,
      b.senza_tariffa != null ? !!b.senza_tariffa : cur.senza_tariffa,
      // Il bollino della traccia vera e il suo scarto escono da
      // `numeriDellaTappa`, che sa se la riga e' stata sostituita o
      // rimessa com'era. Qui non si decide niente: si scrive.
      geo.tracciato_vero, geo.scarto_ricostruzione_km, alt.salita_m, alt.pendenza_max, fonte])).rows[0];
  await costiTappa(leg.id);
  // I costi scritti a mano vengono dopo il ricalcolo: sono loro a dover restare
  await costoAMano(leg.id, 'gasolio', b.costo_gasolio);
  await costoAMano(leg.id, 'pedaggi', b.costo_pedaggio);
  if (changedPts) cercaSosteArrivo(leg.id, leg.to_name, leg.to_lat, leg.to_lon).catch(e => console.warn('soste all\u2019arrivo:', e.message));
  res.json(leg);
}));
// L'ordine delle tappe si cambia a mano: il giorno non basta a dire cosa viene
// prima, e due tappe nella stessa giornata le mette in fila solo chi le ha
// fatte. Si scambia con la vicina, che e' l'unico movimento che serve davvero.
// Ridisegna la riga di una tappa scegliendo, fra le strade possibili, quella che
// misura quanto i chilometri veri. Serve alle tappe importate prima, quando si
// prendeva sempre la piu' rapida e sulla mappa compariva l'autostrada anche se
// si era passati per la statale.
// La strada di una tappa, passando dai punti dichiarati quando ce ne sono.
//
// Sta in un posto solo perche' la usano tutte le strade che ridisegnano --
// «Ridisegna», il salvataggio della tappa, «Porta nella tappa». Se ognuna
// avesse la sua, la prima che se ne dimentica cancella in silenzio l'unica
// informazione che viene da chi c'era.
async function stradaDellaTappa(l, from, to, kmVeri, minutiVeri) {
  const punti = puntiDaUsare(l);
  // L'autostrada dichiarata viaggia con la tappa come i luoghi, e si legge
  // qui per lo stesso motivo: una regola che vive in quattro posti si
  // dimentica un posto alla volta.
  const pedaggi = pedaggiDaUsare(l);
  return punti.length
    ? percorsoPerIPunti(from, punti, to, kmVeri, minutiVeri, { pedaggi })
    : percorsoVicinoAiKm(from, to, kmVeri, minutiVeri, { pedaggi });
}

// I punti per cui si e' passati davvero: «ci siamo passati per...».
//
// Disegno: docs/superpowers/specs/2026-11-21-strada-ricostruita-design.md
//
// CarLock misura quanto, non per dove. Fra le strade possibili il programma
// prende quella che misura quanto i chilometri veri, ma i candidati sono due
// al massimo e la strada fatta puo' non essere nessuna delle due. Questa e'
// l'unica informazione che viene da chi ha guidato, e qui si prende.
//
// **I chilometri e la durata non si toccano.** Sono quel che il tracker
// misura, e sono la base del gasolio e dei totali del viaggio. Cambia il
// disegno, e con lui i chilometri di autostrada, che dipendono dalla strada.
router.post('/legs/:id/via', wrap(async (req, res) => {
  const l = (await q('SELECT * FROM legs WHERE id=$1', [req.params.id])).rows[0];
  if (!l) return res.status(404).json({ error: 'Tappa non trovata' });
  const nomi = Array.isArray(req.body?.nomi) ? req.body.nomi
    : String(req.body?.nomi ?? '').split(/[,;\n]/);
  // **Niente `addressCandidates` qui.** E' l'euristica per le stringhe che
  // genera CarLock, e come ultima rete accorcia il nome di una o due parole:
  // su un indirizzo macchina e' quel che serve, su un nome battuto a mano e'
  // una trappola. «Santo Stefano di Cadore» non trovato diventa «Santo
  // Stefano», che esiste in mezza Italia, e il primo risultato si prende senza
  // controlli -- con `non_trovati` vuoto, quindi senza che nessuno avvisi.
  // Qui il nome si cerca com'e' scritto, e se non si trova lo si dice.
  const puliti = (Array.isArray(nomi) ? nomi : []).map(x => String(x ?? '').trim()).filter(Boolean);
  const { punti, non_trovati, troppi } = await puntiDichiarati(nomi);
  // L'autostrada: il campo **assente** non e' una dichiarazione vuota. I
  // luoghi si correggono anche senza ridire ogni volta se si e' pagato un
  // casello, e azzerare quel che era stato detto perche' non e' stato ripetuto
  // sarebbe perdere l'unica informazione che viene da chi c'era.
  const ridichiara = req.body?.pedaggi !== undefined;
  const pedaggi = pedaggiDichiarati(ridichiara ? req.body.pedaggi : l.pedaggi_dichiarati);
  await q('UPDATE legs SET via=$2, pedaggi_dichiarati=$3 WHERE id=$1',
    [l.id, punti.length ? JSON.stringify(punti) : null, pedaggi]);

  // Il disegno si rifa' solo se ha senso: per il traghetto e l'aereo i punti
  // si ignorano, perche' una rotta e un volo le statali non le seguono.
  let ridisegnata = false, stimata = false, pedaggi_avviso = null, pedaggio_km = null;
  const buoni = punti.filter(p => p.lat != null && p.lon != null);
  // **Non si ridisegna se non si e' trovato niente.** Trovato in revisione:
  // scrivendo «Vidorr» per sbaglio, nessun punto si trovava e la riga veniva
  // comunque rifatta sulla variante piu' vicina ai chilometri -- buttando via
  // una strada che magari era stata scelta a mano. Senza punti nuovi non c'e'
  // niente da applicare: si tiene quel che c'e'.
  //
  // Il campo svuotato e' un'altra cosa: li' si e' deciso di togliere i punti,
  // e la riga torna quella diretta.
  //
  // Ridire l'autostrada e' a sua volta qualcosa da applicare -- ma solo se la
  // risposta **cambia**: il riquadro manda sempre quel campo, quindi guardare
  // se e' arrivato faceva rifare da zero una riga costruita a mano ogni volta
  // che un nome veniva battuto male. La regola sta in `daRidisegnare`, dove
  // girano le prove.
  const daRifare = daRidisegnare({ buoni: buoni.length, puliti: puliti.length,
    prima: pedaggiDichiarati(l.pedaggi_dichiarati), adesso: pedaggi });
  if (daRifare && mezzoValido(l.mezzo) === 'camper' && l.from_lat != null && l.to_lat != null) {
    try {
      const scelto = await stradaDellaTappa({ ...l, via: punti, pedaggi_dichiarati: pedaggi },
        { lat: l.from_lat, lon: l.from_lon }, { lat: l.to_lat, lon: l.to_lon },
        num(l.distance_km), num(l.duration_min));
      // La riga calcolata prende il posto del tracciato: il bollino della
      // traccia vera e il suo scarto se ne vanno con la riga che
      // descrivevano.
      await q('UPDATE legs SET geometry=$2, pedaggio_km=$3, tracciato_vero=false, scarto_ricostruzione_km=null WHERE id=$1',
        [l.id, JSON.stringify(scelto.geometry), scelto.pedaggio_km ?? null]);
      // I chilometri a pedaggio appena scritti rifanno la stima del pedaggio
      // della tappa -- **zero compreso**: con una strada senza pedaggi la
      // stima se ne va e il totale del viaggio scende di conseguenza. Un
      // importo battuto a mano al casello resta dov'e'.
      await costiTappa(l.id);
      ridisegnata = true;
      pedaggio_km = scelto.pedaggio_km ?? null;
      // Il controllo di quel che e' uscito contro quel che e' stato
      // dichiarato. `senza_pedaggi_mancata` vale piu' di `pedaggio_km`: quando
      // la strada senza pedaggi non si e' ottenuta, quel numero puo' essere
      // sconosciuto, e leggerlo come «nessun pedaggio» sarebbe l'autostrada
      // disegnata in silenzio -- cioe' il difetto che questo lavoro chiude.
      pedaggi_avviso = pedaggiNonTornano(
        pedaggiDaUsare({ ...l, pedaggi_dichiarati: pedaggi }), scelto.pedaggio_km,
        { sannoEvitare: sannoEvitareIPedaggi() && !scelto.senza_pedaggi_mancata });
      // `route()` non lancia quasi mai: quando i percorsi non rispondono
      // torna una **stima in linea d'aria**. Chi guarda deve saperlo, come
      // glielo dice gia' la creazione di una tappa.
      if (scelto.source === 'stima' || scelto.stimato) stimata = true;
    } catch (e) {
      // Una riga vecchia e' meglio di nessuna riga: se i percorsi non
      // rispondono, i punti restano salvati e si ridisegna un'altra volta.
      console.warn(`tappa ${l.id}: punti salvati ma non ridisegnata:`, String(e.message).slice(0, 160));
    }
  }
  res.json({ ok: true, via: punti, non_trovati, troppi, ridisegnata, stimata,
    pedaggi, pedaggio_km, pedaggi_avviso });
}));

router.post('/legs/:id/ridisegna', wrap(async (req, res) => {
  const l = (await q('SELECT * FROM legs WHERE id=$1', [req.params.id])).rows[0];
  if (!l) return res.status(404).json({ error: 'Tappa non trovata' });
  if (l.from_lat == null || l.to_lat == null) return res.status(400).json({ error: 'La tappa non ha i due punti' });
  const scelto = await stradaDellaTappa(l,
    { name: l.from_name, lat: l.from_lat, lon: l.from_lon },
    { name: l.to_name, lat: l.to_lat, lon: l.to_lon },
    num(l.distance_km), num(l.duration_min));
  // Vedi sopra: si ridisegna, quindi il tracciato vero non c'e' piu'.
  await q('UPDATE legs SET geometry=$2, pedaggio_km=$3, tracciato_vero=false, scarto_ricostruzione_km=null WHERE id=$1',
    [l.id, JSON.stringify(scelto.geometry), scelto.pedaggio_km ?? null]);
  await costiTappa(l.id);
  console.log(`tappa ${l.id}: ridisegnata su «${scelto.nome}», ${scelto.distance_km} km contro ${l.distance_km} veri`);
  res.json({ ok: true, nome: scelto.nome, km_disegnati: scelto.distance_km, km_veri: +l.distance_km,
    scarto_km: scelto.scarto_km ?? null, confrontate: !!scelto.scelta_per_km });
}));

// La nota di una tappa, da sola: le soste lungo la strada - il pranzo, il
// rifornimento, la deviazione per il borgo - si scrivono anche dopo averla
// caricata, senza passare dal modulo intero che rifa' percorso e costi.
router.put('/legs/:id/nota', wrap(async (req, res) => {
  const nota = String(req.body?.notes ?? '').trim().slice(0, 500) || null;
  const r = (await q('UPDATE legs SET notes=$2 WHERE id=$1 RETURNING id, notes', [req.params.id, nota])).rows[0];
  if (!r) return res.status(404).json({ error: 'Tappa non trovata' });
  res.json(r);
}));

router.post('/legs/:id/sposta', wrap(async (req, res) => {
  const cur = (await q('SELECT id, trip_id, position FROM legs WHERE id=$1', [req.params.id])).rows[0];
  if (!cur) return res.status(404).json({ error: 'Tappa non trovata' });
  // Le posizioni in archivio possono essere pari, ripetute o con dei buchi: qui
  // si guarda l'ordine con cui le tappe compaiono, che e' quello che si vede
  const ordine = (await q('SELECT id FROM legs WHERE trip_id=$1 ORDER BY position, id', [cur.trip_id])).rows.map(r => r.id);
  const i = ordine.indexOf(cur.id);
  const j = String(req.body?.verso) === 'su' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ordine.length) return res.json({ ok: true, spostata: false });
  [ordine[i], ordine[j]] = [ordine[j], ordine[i]];
  for (let k = 0; k < ordine.length; k++) await q('UPDATE legs SET position=$2 WHERE id=$1', [ordine[k], k + 1]);
  res.json({ ok: true, spostata: true, ordine });
}));

router.post('/legs/:id/pois', wrap(async (req, res) => {
  const cur = (await q('SELECT to_name, to_lat, to_lon FROM legs WHERE id=$1', [req.params.id])).rows[0];
  if (!cur) return res.status(404).json({ error: 'Tappa non trovata' });
  // Cinque chilometri dall'arrivo: piu' in la' non e' piu' "dove siamo arrivati",
  // e' un altro posto. Si puo' allargare dalla finestra quando serve.
  const raggio = Math.min(Math.max(1000, Number(req.query.raggio) || 5000), 50000);
  // Solo intorno all'arrivo, non lungo tutta la strada: e' li' che ci si ferma,
  // e una richiesta con un centro solo il servizio la serve sempre
  const casa = nomeCasa(await getSettings());
  if (eCasa(cur.to_name, casa)) {
    const vuoto = { stops: [], raggio, casa: true };
    await q('UPDATE legs SET pois=$2 WHERE id=$1', [req.params.id, vuoto]);
    return res.json(vuoto);
  }
  const p = await poisAlongRoute([[cur.to_lat, cur.to_lon]], raggio);
  // Si segna quando la ricerca e' andata a buon fine: «nessuna sosta qui intorno»
  // e' una risposta, e non va ripetuta a ogni apertura come se fosse un vuoto
  const conLink = { ...p, raggio, cercato_il: p.warning ? null : new Date().toISOString(),
    stops: (p.stops || []).map(x => ({ ...x, park4night: linkPark4night(x.lat, x.lon) })) };
  await q('UPDATE legs SET pois=$2 WHERE id=$1', [req.params.id, conLink]);
  res.json(conLink);
}));
// La spesa del gasolio e' della tappa: se la tappa se ne va, se ne va con lei,
// altrimenti resta nel totale del viaggio senza piu' niente che la spieghi.
// Quella corretta a mano no: li' dentro c'e' un importo vero, speso davvero, e
// si stacca dalla tappa invece di sparire.
router.delete('/legs/:id', wrap(async (req, res) => {
  const tolte = (await q("DELETE FROM expenses WHERE leg_id=$1 AND auto=true AND edited=false RETURNING id", [req.params.id])).rowCount;
  const tenute = (await q("SELECT count(*)::int n FROM expenses WHERE leg_id=$1", [req.params.id])).rows[0].n;
  await q('DELETE FROM legs WHERE id=$1', [req.params.id]);
  res.json({ ok: true, spese_tolte: tolte, spese_tenute: tenute });
}));

// ---- suddivisione di un viaggio in viaggi "casa → casa" ----
const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const fmtD = d => { const [y, m, g] = String(d).slice(0, 10).split('-'); return `${+g} ${MESI[+m - 1]}`; };
const townOf = name => String(name || '').split(',')[0].trim();
const isHome = (name, home) => !!home && String(name || '').toLowerCase().includes(home.toLowerCase());

export async function splitTripByHome(tripId, home, userId) {
  const orig = (await q('SELECT * FROM trips WHERE id=$1', [tripId])).rows[0];
  if (!orig) throw Object.assign(new Error('Viaggio non trovato'), { status: 404 });
  // Le tappe in ordine di data: la stessa regola del tasto «in ordine di
  // data», non una copia scritta in SQL che un giorno dira' un'altra cosa.
  const righe = (await q('SELECT * FROM legs WHERE trip_id=$1', [tripId])).rows;
  const perId = new Map(righe.map(l => [l.id, l]));
  const legs = ordineDelleTappe(righe).map(id => perId.get(id));
  if (legs.length < 2) return { created: [], kept: orig };
  // gruppi: un gruppo si chiude quando una tappa arriva a casa
  const groups = []; let cur = [];
  for (const l of legs) {
    if (cur.length && isHome(l.from_name, home) && !isHome(cur[cur.length - 1].to_name, home) && cur.every(x => !isHome(x.from_name, home))) { groups.push(cur); cur = []; }
    cur.push(l);
    if (isHome(l.to_name, home)) { groups.push(cur); cur = []; }
  }
  if (cur.length) groups.push(cur);
  if (groups.length < 2) return { created: [], kept: orig, reason: 'nessun rientro a casa trovato nelle tappe' };
  const created = [];
  for (const g of groups) {
    const towns = [...new Set(g.map(l => townOf(l.to_name)).filter(t => !isHome(t, home)))];
    const dest = towns.length > 3 ? `${towns[0]} … ${towns[towns.length - 1]}` : towns.join(' · ');
    const d1 = g[0].date, d2 = g[g.length - 1].date;
    const title = `${fmtD(d1)}${d2 !== d1 ? '–' + fmtD(d2) : ''} ${String(d2).slice(0, 4)} · ${dest || 'giro'}`;
    const t = (await q('INSERT INTO trips(user_id,title,start_date,end_date,status,fuel_price,km_per_liter,closed_at,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
      [userId || orig.user_id, title, d1, d2, orig.status, orig.fuel_price, orig.km_per_liter, orig.status === 'closed' ? new Date() : null, orig.notes])).rows[0];
    const ids = g.map(l => l.id);
    for (let i = 0; i < ids.length; i++) await q('UPDATE legs SET trip_id=$2, position=$3 WHERE id=$1', [ids[i], t.id, i + 1]);
    await q('UPDATE expenses SET trip_id=$2 WHERE leg_id = ANY($1)', [ids, t.id]);
    await q('UPDATE photos SET trip_id=$2 WHERE leg_id = ANY($1)', [ids, t.id]);
    // spese e foto senza tappa: per data
    await q('UPDATE expenses SET trip_id=$2 WHERE trip_id=$1 AND leg_id IS NULL AND date BETWEEN $3 AND $4', [tripId, t.id, d1, d2]);
    await q('UPDATE photos SET trip_id=$2 WHERE trip_id=$1 AND leg_id IS NULL AND taken_at::date BETWEEN $3 AND $4', [tripId, t.id, d1, d2]);
    await q('UPDATE workouts SET trip_id=$2 WHERE trip_id=$1 AND started_at::date BETWEEN $3 AND $4', [tripId, t.id, d1, d2]);
    created.push({ ...t, legs: g.length, km: +g.reduce((a, l) => a + num(l.distance_km), 0).toFixed(1) });
  }
  const left = (await q('SELECT (SELECT count(*) FROM legs WHERE trip_id=$1)+(SELECT count(*) FROM expenses WHERE trip_id=$1)+(SELECT count(*) FROM photos WHERE trip_id=$1) AS n', [tripId])).rows[0].n;
  let kept = orig;
  if (+left === 0) { await q('DELETE FROM trips WHERE id=$1', [tripId]); kept = null; }
  return { created, kept };
}

router.post('/trips/:id/split', wrap(async (req, res) => {
  const home = String(req.body?.home || 'Susegana').trim();
  const r = await splitTripByHome(+req.params.id, home, req.user.id);
  res.json({ home, ...r });
}));

// ---- percorsi presi da Google Maps ----
// Si incolla il collegamento di un itinerario e se ne cavano i punti. I nomi
// vengono poi cercati dal nostro geocoder: Google i suoi non li presta.
router.post('/maps/percorso', wrap(async (req, res) => {
  const link = String(req.body?.url || '').trim();
  if (!link) return res.status(400).json({ error: 'Incolla il collegamento di Google Maps' });
  let disteso = link;
  try { disteso = await seguiLinkBreve(link); }
  catch (e) { console.warn('maps: collegamento breve non seguito:', e.message); }
  const grezzi = puntiDaLinkMaps(disteso);
  if (!grezzi.length) return res.status(400).json({
    error: 'In questo collegamento non ci sono tappe. Su Google Maps apri le indicazioni (Percorso), poi Condividi \u2192 Copia link.' });

  const punti = [], nonTrovati = [];
  for (const g of grezzi) {
    if (g.lat != null) { punti.push(g); continue; }
    let trovato = null;
    try { trovato = (await geocode(g.name))[0]; } catch (e) { console.warn('maps: geocoder', e.message); }
    if (trovato) punti.push({ name: trovato.name, lat: trovato.lat, lon: trovato.lon, cercato: g.name });
    else nonTrovati.push(g.name);
    await new Promise(r => setTimeout(r, 250));   // i geocoder gratuiti non si martellano
  }
  res.json({ punti, non_trovati: nonTrovati, link: disteso });
}));

// Gli indirizzi di CarLock cercati uno per uno, con la cache: lo stesso posto
// ricorre in ogni tragitto della giornata
async function geocodaCarlock(indirizzo, cache = new Map()) {
  if (cache.has(indirizzo)) return cache.get(indirizzo);
  let trovato = null;
  for (const c of addressCandidates(indirizzo)) {
    try {
      const r = await geocode(c);
      if (r.length) { trovato = { name: nomeTappa(indirizzo), lat: r[0].lat, lon: r[0].lon }; break; }
    } catch { }
    await new Promise(r => setTimeout(r, 250));
  }
  cache.set(indirizzo, trovato);
  return trovato;
}

// Il percorso vero di una tappa sola. Un viaggio puo' essere gia' a posto e
// avere una tappa sbagliata: qui si porta dentro il tragitto davvero percorso
// senza toccare le altre. Con ?preview=1 si guarda soltanto.
router.post('/legs/:id/carlock', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File CarLock mancante' });
  const leg = (await q('SELECT * FROM legs WHERE id=$1', [req.params.id])).rows[0];
  if (!leg) return res.status(404).json({ error: 'Tappa non trovata' });
  let righe;
  try { righe = readCarlockFile(req.file.buffer, req.file.originalname); }
  catch (e) { return res.status(400).json({ error: 'File non leggibile: ' + e.message }); }
  if (!righe.length) return res.status(400).json({ error: 'Nessun tragitto nel file' });

  // Intorno al giorno della tappa: il file copre mesi, e la tappa e' una
  const giorni = Math.min(Math.max(0, num(req.body.giorni, 1)), 30);
  const perno = leg.date || righe[0].date;
  const dentro = (d, g) => Math.abs((new Date(d) - new Date(g)) / 86400000) <= giorni;
  const vicine = leg.date ? righe.filter(r => dentro(r.date, perno)) : righe;
  const candidate = mergeTrips(vicine.length ? vicine : righe, num(req.body.merge_gap_min, 30));

  if (req.query.preview) {
    return res.json({
      giorno: leg.date, giorni, nel_file: righe.length,
      tratte: candidate.map(l => ({ external_id: l.external_id, date: l.date, start: l.start, end: l.end,
        from: shortName(l.from), to: shortName(l.to), km: l.km, duration_min: l.duration_min, merged: l.merged || 1 })),
    });
  }

  const volute = String(req.body.scelte || '').split('\n').map(x => x.trim()).filter(Boolean);
  const scelte = candidate.filter(c => volute.includes(c.external_id));
  if (!scelte.length) return res.status(400).json({ error: 'Nessun tragitto scelto' });

  // Piu' tragitti scelti diventano una tappa sola: si parte dal primo e si
  // arriva all'ultimo, e i chilometri sono la somma di quelli veri
  const primo = scelte[0], ultimo = scelte[scelte.length - 1];
  const cache = new Map();
  const da = await geocodaCarlock(primo.from, cache), a = await geocodaCarlock(ultimo.to, cache);
  if (!da || !a) return res.status(422).json({ error: `Indirizzo non riconosciuto: ${!da ? primo.from : ultimo.to}` });
  const km = +scelte.reduce((t, x) => t + x.km, 0).toFixed(1);
  const minuti = scelte.reduce((t, x) => t + x.duration_min, 0);
  // La strada da disegnare e' quella che misura quanto il contachilometri, e
  // che si poteva fare nel tempo che ci e' voluto
  let geometry = [[da.lat, da.lon], [a.lat, a.lon]], pedaggioKm = null;
  // Se la tappa ha gia' dei punti dichiarati, la strada nuova passa da li':
  // portarci dentro un tragitto del tracker non e' una ragione per dimenticare
  // quel che ha detto chi c'era.
  try { const str = await stradaDellaTappa(leg, da, a, km, minuti); geometry = str.geometry; pedaggioKm = str.pedaggio_km ?? null; } catch { }
  const id_esterno = scelte.map(x => x.external_id).join('+');
  let aggiornata;
  try {
    aggiornata = (await q(`UPDATE legs SET date=$2, from_name=$3, from_lat=$4, from_lon=$5, to_name=$6, to_lat=$7, to_lon=$8,
        distance_km=$9, duration_min=$10, geometry=$11, start_time=$12, end_time=$13, source='carlock', external_id=$14,
        notes=coalesce(nullif($15,''), notes), pedaggio_km=$16,
        tracciato_vero=false, scarto_ricostruzione_km=null
      WHERE id=$1 RETURNING *`,
      [leg.id, primo.date, da.name, da.lat, da.lon, a.name, a.lat, a.lon, km, minuti, JSON.stringify(geometry),
        primo.start, ultimo.end, id_esterno,
        `CarLock ${primo.start}\u2013${ultimo.end}` + (scelte.length > 1 ? ` (${scelte.length} tratte unite)` : ''), pedaggioKm])).rows[0];
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Questo tragitto e\u2019 gia\u2019 su un\u2019altra tappa del viaggio' });
    throw e;
  }
  await costiTappa(leg.id);
  console.log(`tappa ${leg.id}: percorso reale da CarLock, ${km} km da ${scelte.length} tratte`);
  res.json({ ok: true, leg: aggiornata, tratte: scelte.length, km });
}));

// ---- import CarLock (CSV/XLSX esportato da my.carlock.co) ----
// Anteprima: POST /trips/:id/import/carlock?preview=1  -> elenco tratte senza salvare
// Import:    POST /trips/:id/import/carlock            -> crea le tappe con i km reali
// I tracciati veri: la riga della mappa smette di essere una ricostruzione.
//
// Disegno: docs/superpowers/specs/2026-11-24-tracciati-veri-design.md
//
// **Si guardano solo i giorni di questo viaggio.** Fuori da quelli si lascia
// perdere: cosi' un tragitto di agosto non puo' finire su una tappa di
// novembre, e quando i dati arriveranno dall'interfaccia di CarLock si chiede
// solo il periodo che serve.
//
// Non si toccano chilometri, durata, orari ne' i capi. I capi in particolare:
// la traccia saprebbe dire dove si e' partiti al metro, ma sulle tappe non
// esiste un segno di «corretto a mano», quindi non si distingue un capo del
// geocoder da uno sistemato di persona. Se la traccia comincia lontano, lo si
// **dice** -- e la decisione resta sua.
const LONTANO_M = 200;

router.post('/trips/:id/tracciati', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File dei tracciati mancante' });
  const trip = (await q('SELECT * FROM trips WHERE id=$1', [req.params.id])).rows[0];
  if (!trip) return res.status(404).json({ error: 'Viaggio non trovato' });
  const tappe = (await q('SELECT * FROM legs WHERE trip_id=$1 ORDER BY position, id', [trip.id])).rows;

  // Il periodo e il filtro stanno in `tracciati.js`, dove si provano sui
  // valori: qui era una riga in mezzo al resto, e la prova che la guardava
  // passava anche cancellandola.
  const periodo = periodoDelViaggio(trip, tappe);

  const tutti = leggiTracciati(req.file.buffer.toString('utf8'));
  // **Un file che non si e' saputo leggere non e' un file senza tragitti.**
  // Senza questo, sbagliando export -- quello normale invece di quello delle
  // posizioni -- la risposta era `ok` con tutti zero, e la pagina dava la
  // colpa ai giorni del viaggio: tre spiegazioni, tutte false, per «non ho
  // capito il tuo file».
  if (!tutti.length) return res.status(400).json({
    error: 'Nessun tragitto nel file. Serve l\u2019export delle posizioni di CarLock, '
      + 'con le colonne trip, trip_start, trip_end, time, latitude, longitude.' });
  const dentro = tutti.filter(x => dentroIlPeriodo(x, periodo));
  const fuori_periodo = tutti.length - dentro.length;

  const { perTappa, fuori } = assegna(dentro, tappe);
  const capi_lontani = [];
  for (const tappa of tappe) {
    const suoi = perTappa.get(tappa.id);
    if (!suoi?.length) continue;
    const riga = cuci(suoi);
    if (!riga.length) continue;
    const vecchia = Array.isArray(tappa.geometry) ? tappa.geometry : null;
    const scarto = tappa.tracciato_vero ? tappa.scarto_ricostruzione_km : quantoSbagliava(vecchia, riga);
    await q('UPDATE legs SET geometry=$2, tracciato_vero=true, scarto_ricostruzione_km=$3 WHERE id=$1',
      [tappa.id, JSON.stringify(riga), scarto]);
    // I capi restano dove sono: si dice soltanto quanto dista la traccia.
    const dista = (p, lat, lon) => (p == null || lat == null ? null
      : Math.round(haversineKm([p[0], p[1]], [Number(lat), Number(lon)]) * 1000));
    const m = Math.max(dista(riga[0], tappa.from_lat, tappa.from_lon) ?? 0,
                       dista(riga[riga.length - 1], tappa.to_lat, tappa.to_lon) ?? 0);
    if (m > LONTANO_M) capi_lontani.push({ tappa: tappa.id, nome: `${String(tappa.from_name || '?').split(',')[0]} \u2192 ${String(tappa.to_name || '?').split(',')[0]}`, metri: m });
  }
  // I secchi li conta `resoconto`, che li fa tornare col numero delle tappe:
  // una tappa in nessun secchio e' una tappa di cui non si dice niente.
  const conti = resoconto(tappe, perTappa);
  console.log(`viaggio ${trip.id}: tracciati veri su ${conti.attaccati} tappe, ${conti.senza_traccia} senza, ${fuori.length} tragitti non agganciati`);
  res.json({ ok: true, ...conti, fuori_periodo, non_agganciati: fuori.length, capi_lontani });
}));

// ---------------------------------------------------------------------------
// Il rubinetto: i tragitti chiesti a CarLock, invece che letti da un file
// ---------------------------------------------------------------------------
//
// Disegno: docs/superpowers/specs/2026-11-24-rubinetto-carlock-design.md
//
// Due rotte, non tre: le strade vere arrivano col tocco che crea le tappe,
// quindi non serve una rotta a parte. Il tasto dei tracciati col file resta
// dov'e': serve ancora per i viaggi vecchi, importati prima del rubinetto.
//
// **Un servizio non acceso non e' un guasto**: senza credenziali si risponde
// 501, che vuol dire «questo non e' configurato», e non 500.
//
// **Si crea alla prima richiesta, non al caricamento del modulo.** Gli
// `import` di un modulo ESM si valutano **prima** delle sue istruzioni: questo
// file viene importato da `server.js`, quindi un rubinetto costruito qui in
// cima leggerebbe `process.env` prima che `server.js` abbia letto `.env`. Il
// 24/11/2026 e' successo esattamente questo -- credenziali al loro posto e la
// rotta che rispondeva «non configurato» -- e l'ha trovato la prova sulla
// pagina vera, non le prove scritte. Pigro, l'ordine non conta piu'.
let _rubinetto = null;
const rubinetto = () => (_rubinetto ||= creaRubinetto({
  email: process.env.CARLOCK_EMAIL,
  password: process.env.CARLOCK_PASSWORD,
  uuid: process.env.CARLOCK_VEHICLE_UUID || null,
}));
const MIN_KM_RUBINETTO = 3, UNISCI_MIN = 30;

// Quanti mesi di storico da' il piano del conto.
//
// Lo chiede **una volta per processo** e poi se lo tiene (ci pensa il
// rubinetto, che il veicolo lo legge una volta sola). Non e' il «chiedere a
// orologio» che il disegno vieta: quel paletto riguarda i dati dei tragitti,
// chiesti in continuazione, non una riga di impostazioni del conto. E
// l'alternativa -- mettere 3 fisso -- farebbe tacere il cartello su viaggi che
// si possono ancora chiedere, che e' lo sbaglio che la prima versione del
// disegno faceva.
//
// Se CarLock non risponde si torna 3 e non si alza la voce: il cartello sara'
// piu' prudente del necessario, e la pagina del viaggio non si accorge di
// niente.
// **Non chiama nessuno, nemmeno in sottofondo.** Questo numero finisce nella
// pagina di ogni viaggio e decide soltanto se un cartello compare.
//
// La prima versione lo chiedeva con un `await`, e la pagina restava appesa a
// un servizio non documentato. La seconda scaldava la cache in sottofondo, e
// la revisione finale ha smontato anche quella, per due ragioni che non
// avevo visto:
//
//   - **`veicolo()` ricorda solo il successo.** Con le credenziali scadute
//     era un accesso **per ogni apertura di pagina**: la grandinata che il
//     commento in cima a `carlock-api.js` racconta di aver gia' visto con la
//     Bluetti, 805 rinnovi di fila;
//   - **`datiViaggio` lo chiama anche il percorso dei link condivisi**, che
//     non e' autenticato. Un ospite che apriva un link innescava un accesso
//     al conto CarLock del proprietario.
//
// Adesso si legge **solo quel che si sa gia'**. Chi lo sa e' l'avvio del
// server, che lo chiede una volta (vedi `scaldaCarlock` in `server.js`): una
// riga di impostazioni del conto, una volta per processo, mai su richiesta di
// nessuno.
//
// Zero quando il rubinetto e' spento, cosi' il cartello non compare: la
// pagina non puo' saperlo da se'. Tre -- il piano piu' piccolo -- quando il
// rubinetto c'e' ma il veicolo non si e' ancora letto: li' il cartello e'
// piu' prudente del necessario, e si puo' chiedere davvero.
function mesiStoricoDelConto() {
  const r = rubinetto();
  if (!r.configurato) return mesiDiStorico(null, { configurato: false });
  const noto = r.veicoloNoto();
  return noto ? mesiDiStorico(noto.subscription_tier) : 3;
}

/**
 * Legge il veicolo una volta, all'avvio. Un guasto qui non e' un guasto: il
 * cartello resta prudente e si riprova al prossimo riavvio.
 */
export async function scaldaCarlock() {
  if (!rubinetto().configurato) return console.log('CarLock: rubinetto spento (manca CARLOCK_EMAIL)');
  try {
    const v = await rubinetto().veicolo();
    console.log(`CarLock: veicolo letto, piano ${v.subscription_tier}, fuso ${v.time_zone_id}`);
  } catch (e) {
    console.warn('CarLock: veicolo non letto, il cartello restera\u2019 prudente:', String(e.message).slice(0, 140));
  }
}

const nonConfigurato = res =>
  res.status(501).json({ error: 'Il rubinetto di CarLock non e’ configurato: '
    + 'mancano CARLOCK_EMAIL e CARLOCK_PASSWORD. I tasti col file funzionano comunque.' });

// Il veicolo serve due volte -- il fuso al traduttore, il piano alla finestra
// -- e si legge una volta sola per processo (ci pensa il rubinetto).
async function periodoDelRubinetto(trip, tappe) {
  const v = await rubinetto().veicolo();
  const fuso = v.time_zone_id || 'Europe/Rome';
  const mesiStorico = mesiDiStorico(v.subscription_tier);
  const opz = { adesso: Date.now(), mesiStorico, fuso };
  return { v, fuso, mesiStorico,
           finestra: finestraDaChiedere(trip, tappe, opz),
           oltre: oltreLoStorico(trip, tappe, opz) };
}

// I tragitti del periodo, gia' tradotti, uniti e setacciati. Lo usano tutte
// e due le rotte: la seconda **rilegge** invece di fidarsi del browser.
async function tragittiDelViaggio(trip, tappe, finestra, fuso) {
  const grezzi = await rubinetto().tragittiDelPeriodo(null, finestra.da, finestra.a);
  const tradotti = comeIlFile(grezzi, fuso);
  const uniti = mergeTrips(tradotti, UNISCI_MIN);
  const corti = uniti.filter(t => t.km < MIN_KM_RUBINETTO).length;
  const gia = new Set(tappe.map(l => l.external_id).filter(Boolean));
  return {
    totale: grezzi.length,
    corti,
    lunghi: uniti.filter(t => t.km >= MIN_KM_RUBINETTO),
    // **I corti si elencano**, con la spunta spenta. Il disegno li disegnava
    // cosi' («sotto i 3 km»), e il piano aveva deciso di scartarli
    // contandoli: ma allora un giro breve che fa parte del viaggio -- il
    // traghetto raggiunto in cinque chilometri -- non si poteva importare in
    // nessun modo. Spenti, non nascosti: la scelta resta sua.
    corti_elenco: uniti.filter(t => t.km != null && t.km < MIN_KM_RUBINETTO),
    senza_misura: uniti.filter(t => t.km == null).length,
    uniti: uniti.length,
    gia,
  };
}

// Le tappe previste che il tocco sostituirebbe, e si fanno vedere **prima**.
//
// Quelle senza identificativo del tracker, e **solo in camper**. Trovato
// guardando il riquadro il 24/11/2026: fra le previste compariva «Livorno ->
// Olbia in traghetto», con la spunta gia' messa. CarLock non sostituira' mai
// una rotta in traghetto -- il tracker viaggia sopra la nave, e quel tragitto
// non e' una strada -- quindi offrirla voleva dire mettere a un tocco di
// distanza la cancellazione di un pezzo vero del viaggio. E' la stessa regola
// che vale in tutto il resto del programma.
// Il segno: fin dove si e' guardato. Lo scrive **chi guarda**, cosi' avanza
// anche a mani vuote e un giorno di sosta non si ripropone per sempre.
const segnaGuardato = (id, finestra) =>
  q('UPDATE trips SET carlock_chiesto_fino_a=$2 WHERE id=$1', [id, segnoDopo(finestra)]);

const previsteDi = tappe => tappe
  .filter(l => !l.external_id && mezzoValido(l.mezzo) === 'camper')
  .map(l => ({
  id: l.id,
  nome: `${String(l.from_name || '?').split(',')[0]} → ${String(l.to_name || '?').split(',')[0]}`,
  km: l.distance_km == null ? null : +l.distance_km,
}));

router.get('/trips/:id/carlock/tragitti', wrap(async (req, res) => {
  if (!rubinetto().configurato) return nonConfigurato(res);
  const trip = (await q('SELECT * FROM trips WHERE id=$1', [req.params.id])).rows[0];
  if (!trip) return res.status(404).json({ error: 'Viaggio non trovato' });
  const tappe = (await q('SELECT * FROM legs WHERE trip_id=$1 ORDER BY position, id', [trip.id])).rows;

  let p;
  try { p = await periodoDelRubinetto(trip, tappe); }
  catch (e) { return res.status(502).json({ error: String(e.message).slice(0, 200) }); }

  // Niente da chiedere: e **perche'** non c'e' niente. «Oltre lo storico» non
  // e' «non ancora accaduto», e dirlo e' diverso dal non comparire.
  if (!p.finestra) return res.json({ ok: true, tragitti: [], totale: 0, corti: 0, doppioni: 0,
    previste: previsteDi(tappe), oltre_lo_storico: p.oltre, mesi_storico: p.mesiStorico });


  let d;
  try { d = await tragittiDelViaggio(trip, tappe, p.finestra, p.fuso); }
  catch (e) { return res.status(502).json({ error: String(e.message).slice(0, 200) }); }

  // **Il segno lo scrive chi guarda, non chi crea.** Prima lo scriveva solo la
  // rotta che crea le tappe, e quella si rifiuta se non hai scelto niente:
  // un giorno di sosta riproponeva lo stesso cartello per sempre, e un viaggio
  // importato dal file -- che non passa mai da quella rotta -- pure. Avanza
  // anche a mani vuote, ed e' il punto.
  await segnaGuardato(trip.id, p.finestra);

  res.json({
    ok: true,
    // Due conti su due basi diverse messi vicini invitavano una sottrazione
    // che non torna: `totale` erano i tragitti grezzi, `corti` quelli dopo le
    // unioni. Adesso si dice anche quanti sono dopo le unioni.
    totale: d.totale,
    uniti: d.uniti,
    corti: d.corti,
    senza_misura: d.senza_misura,
    doppioni: d.lunghi.filter(t => d.gia.has(t.external_id)).length,
    oltre_lo_storico: false,
    mesi_storico: p.mesiStorico,
    previste: previsteDi(tappe),
    tragitti: [...d.lunghi, ...d.corti_elenco].sort((x, y) =>
      (x.date + x.start).localeCompare(y.date + y.start)).map(t => ({
      corto: t.km != null && t.km < MIN_KM_RUBINETTO,
      uuid: t.uuid, date: t.date, start: t.start, end: t.end,
      from: shortName(t.from), to: shortName(t.to), km: t.km,
      duration_min: t.duration_min, merged: t.merged || 1,
      gia_presente: d.gia.has(t.external_id),
    })),
  });
}));

router.post('/trips/:id/carlock/tappe', wrap(async (req, res) => {
  if (!rubinetto().configurato) return nonConfigurato(res);
  const trip = (await q('SELECT * FROM trips WHERE id=$1', [req.params.id])).rows[0];
  if (!trip) return res.status(404).json({ error: 'Viaggio non trovato' });
  const tappe = (await q('SELECT * FROM legs WHERE trip_id=$1 ORDER BY position, id', [trip.id])).rows;

  // **Dal browser arrivano solo delle scelte, non dei numeri.** Chilometri e
  // orari diventano gasolio, pedaggi e totali del viaggio: una pagina che li
  // rimanda indietro e' una pagina che li puo' cambiare. Qui si rilegge tutto
  // dal rubinetto, e dal corpo si prendono soltanto gli identificativi.
  const scelti = new Set((Array.isArray(req.body?.uuid) ? req.body.uuid : [])
    .map(x => String(x)).filter(Boolean));
  const daTogliere = (Array.isArray(req.body?.togli) ? req.body.togli : [])
    .map(x => parseInt(x, 10)).filter(Number.isInteger);
  if (!scelti.size) return res.status(400).json({ error: 'Nessun tragitto scelto' });

  const p = await periodoDelRubinetto(trip, tappe);
  if (!p.finestra) return res.status(409).json({ error: 'Per questi giorni non c’e’ piu’ niente da chiedere' });
  const d = await tragittiDelViaggio(trip, tappe, p.finestra, p.fuso);
  const volute = d.lunghi.filter(t => scelti.has(String(t.uuid)));
  if (!volute.length) return res.status(409).json({ error: 'I tragitti scelti non sono piu’ fra quelli di questi giorni' });

  const cache = new Map(); const failed = []; const errors = new Map();
  async function geo(addr, capo = null) {
    if (capo?.lat != null && capo?.lon != null)
      return { name: nomeTappa(addr), lat: +capo.lat, lon: +capo.lon };
    if (cache.has(addr)) return cache.get(addr);
    let hit = null;
    for (const c of addressCandidates(addr)) {
      try { const r = await geocode(c); if (r.length) { hit = { name: nomeTappa(addr), lat: r[0].lat, lon: r[0].lon }; break; } }
      catch (e) { errors.set(String(e.message).slice(0, 160), 1); }
      await new Promise(r2 => setTimeout(r2, 250));
    }
    if (!hit) failed.push(addr);
    cache.set(addr, hit);
    return hit;
  }

  let pos = (await q('SELECT coalesce(max(position),0) AS p FROM legs WHERE trip_id=$1', [trip.id])).rows[0].p;
  let create = 0, gia_presenti = 0, senza_punti = 0, traccia_parziale = 0, non_create = 0;
  const capi_lontani = [], capi_rimessi = [];
  for (const t of volute) {
    const da = await geo(t.from, { lat: t.da_lat, lon: t.da_lon });
    const a = await geo(t.to, { lat: t.a_lat, lon: t.a_lon });
    // Il capo non si e' geocodificato: qui la tappa non nasce affatto, ed e'
    // una ragione diversa da «la traccia manca».
    if (!da || !a) { non_create++; continue; }

    // **La traccia vera, e la ricostruzione solo se quella manca.** Calcolare
    // la strada ricostruita quando sta arrivando quella percorsa sarebbe
    // lavoro buttato, sostituito due secondi dopo -- e lascerebbe uno scarto
    // misurato contro una riga che nessuno ha mai visto.
    let riga = null;
    // Un tragitto unito e' piu' tragitti di CarLock: i punti si prendono da
    // tutti e si cuciono, come fa il caricamento del file dei tracciati.
    const suoiUuid = String(t.uuid || '').split('+').filter(Boolean);
    try {
      const pezzi = [];
      for (const u of suoiUuid) pezzi.push(comePunti(await rubinetto().puntiDelTragitto(u), p.fuso));
      riga = cuci(pezzi.filter(x => x.punti.length));
    } catch (e) {
      // Un tragitto che inciampa non porta giu' il tocco: quella tappa nasce
      // con la strada ricostruita, dichiarata tale.
      console.warn(`viaggio ${trip.id}: punti non arrivati per un tragitto:`, String(e.message).slice(0, 120));
      riga = null;
    }

    // **E la traccia deve coprire la tappa.** Una riga che misura una frazione
    // dei chilometri del tracker non e' la strada della tappa: e' un pezzo, e
    // chiamarla «vera» e' l'errore nel verso rassicurante -- si disegna
    // pulita e nessuno la mette in dubbio. Trovato sulla pagina vera il
    // 24/11/2026, su una tappa di 192 km nata con 8 km di riga.
    let parziale = false;
    if (riga?.length && !copreLaTappa(riga, t.km)) {
      console.warn(`viaggio ${trip.id}: traccia di ${Math.round(lunghezzaKm(riga))} km su una tappa di ${t.km}: non la chiamo vera`);
      riga = null; parziale = true;
    }
    // **La strada si calcola sempre, e serve a due cose diverse.**
    //
    // I **chilometri a pedaggio** servono comunque: `syncTollExpense` ne ha
    // bisogno, e senza, una tappa di 184 km di autostrada dal rubinetto
    // costava ~15 euro meno della stessa tappa importata dal file -- in
    // silenzio, nei totali del viaggio. Il non-obiettivo del disegno e'
    // «**rifare** i pedaggi quando si attacca una traccia»; qui non erano mai
    // stati fatti, che e' un'altra cosa, e sono soldi.
    //
    // Il **disegno** invece serve solo se la traccia manca: quello buono e'
    // la traccia, e questo si butta.
    //
    // Si passa da `stradaDellaTappa` come tutte le altre rotte, anche se qui
    // la tappa non esiste ancora e non ha niente da rispettare: una prova
    // conta le chiamate dirette ai percorsi, e tenerle tre invece di quattro
    // vuol dire che il giorno in cui questa rotta nascera' con dei luoghi
    // dichiarati li rispettera' da se'. La guardia del 21/11/2026 regge
    // perche' nessuno la allarga.
    let strada = null;
    try {
      strada = await stradaDellaTappa({ mezzo: 'camper', via: null, pedaggi_dichiarati: null },
        da, a, t.km, t.duration_min);
    } catch { }
    const pedaggioKm = strada?.pedaggio_km ?? null;

    if (!riga?.length) {
      // Due ragioni diverse, e la pagina ne diceva una sola: i punti non
      // arrivati, o arrivati e troppo pochi per essere la strada.
      if (parziale) traccia_parziale++; else senza_punti++;
    }
    const geometry = riga?.length ? riga
      : (strada?.geometry || [[da.lat, da.lon], [a.lat, a.lon]]);

    const leg = (await q(`INSERT INTO legs(trip_id,position,date,from_name,from_lat,from_lon,to_name,to_lat,to_lon,
        distance_km,duration_min,geometry,notes,source,external_id,start_time,end_time,pedaggio_km,
        tracciato_vero,scarto_ricostruzione_km)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'carlock',$14,$15,$16,$17,$18,NULL)
      ON CONFLICT (trip_id, external_id) WHERE external_id IS NOT NULL DO NOTHING RETURNING *`,
      [trip.id, ++pos, t.date, da.name, da.lat, da.lon, a.name, a.lat, a.lon, t.km, t.duration_min,
        JSON.stringify(geometry),
        `CarLock ${t.start}–${t.end}` + (t.merged > 1 ? ` (${t.merged} tratte unite)` : ''),
        t.external_id, t.start, t.end, pedaggioKm, !!riga?.length])).rows[0];
    // `DO NOTHING` non torna niente quando il tragitto era gia' una tappa:
    // «c'era gia'» e «creata» sono due cose diverse, e si contano separate.
    if (!leg) {
      gia_presenti++;
      // **I punti appena letti non si buttano.** Prima si usciva e via: una
      // tappa importata dal file restava «ricostruita» per sempre, e il
      // rubinetto non poteva piu' sistemarla pur avendo la traccia in mano.
      // Si scrive solo il disegno, e solo se non ne aveva gia' uno vero.
      if (riga?.length) {
        // Lo scarto qui si **misura**: e' il caso in cui una ricostruzione
        // viene sostituita dalla traccia, cioe' l'unico in cui quel numero
        // vuol dire qualcosa. `quantoSbagliava` torna `null` da se' quando la
        // riga vecchia era una linea d'aria di due punti, che non e' una
        // ricostruzione.
        const vecchia = (await q(
          `SELECT geometry, from_lat, from_lon, to_lat, to_lon
           FROM legs WHERE trip_id=$1 AND external_id=$2 AND NOT tracciato_vero`,
          [trip.id, t.external_id])).rows[0];
        // **E i capi seguono la riga.** Una tappa importata dal file ha i capi
        // geocodificati dall'indirizzo, cioe' indovinati: il 27/12/2026 un
        // indirizzo d'arrivo e' finito nel centro del paese, 9,1 km dal punto
        // dove il camper era davvero. Sostituire la riga e lasciare
        // li' la pallina peggiora le cose: adesso la linea e' misurata, e il
        // capo la smentisce. Chi viene dal tracker non si muove -- coincide
        // col primo punto -- quindi questa regola tocca solo gli indovinati.
        const capi = vecchia && capiDaRimettere(
          { from: { lat: vecchia.from_lat, lon: vecchia.from_lon },
            to: { lat: vecchia.to_lat, lon: vecchia.to_lon } }, riga);
        if (vecchia) await q(`UPDATE legs SET geometry=$3, tracciato_vero=true,
            scarto_ricostruzione_km=$4, from_lat=$5, from_lon=$6, to_lat=$7, to_lon=$8
          WHERE trip_id=$1 AND external_id=$2 AND NOT tracciato_vero`,
          [trip.id, t.external_id, JSON.stringify(riga),
           quantoSbagliava(Array.isArray(vecchia.geometry) ? vecchia.geometry : null, riga),
           capi.from?.lat ?? vecchia.from_lat, capi.from?.lon ?? vecchia.from_lon,
           capi.to?.lat ?? vecchia.to_lat, capi.to?.lon ?? vecchia.to_lon]);
        // Detto, non fatto di nascosto: e' un dato che lui ha gia' visto in
        // pagina, e vederselo cambiare senza una parola e' come un errore.
        if (capi && (capi.from || capi.to)) capi_rimessi.push({
          nome: `${shortName(t.from)} → ${shortName(t.to)}`,
          metri: Math.max(capi.from?.metri || 0, capi.to?.metri || 0) });
      }
      continue;
    }
    create++;
    await costiTappa(leg.id);

    // I capi restano dove sono: si dice soltanto quanto dista la traccia.
    if (riga?.length) {
      const dista = (pt, lat, lon) => (pt == null || lat == null ? null
        : Math.round(haversineKm([pt[0], pt[1]], [Number(lat), Number(lon)]) * 1000));
      const m = Math.max(dista(riga[0], da.lat, da.lon) ?? 0,
                         dista(riga[riga.length - 1], a.lat, a.lon) ?? 0);
      if (m > LONTANO_M) capi_lontani.push({ nome: `${shortName(t.from)} → ${shortName(t.to)}`, metri: m });
    }
  }

  // **Le previste se ne vanno DOPO**, col loro gasolio stimato. Prima stavano
  // sopra il giro che crea, e niente era in una transazione: un errore
  // sull'inserimento -- 500, toast generico -- e le tappe previste erano
  // andate senza che nascesse niente al loro posto. Cancellare per ultimo
  // non e' una transazione, ma e' il verso in cui un guasto non distrugge
  // niente.
  //
  // E si toglie **solo quel che e' stato spuntato**: togliendo la spunta, la
  // prevista resta, e allora e' una sua scelta. Prima la spesa, poi la tappa,
  // o la spesa resta orfana e il totale conta due volte lo stesso viaggio.
  let togliute = 0;
  if (daTogliere.length && create) {
    const previste = (await q(
      'SELECT id FROM legs WHERE trip_id=$1 AND external_id IS NULL AND id = ANY($2::int[])',
      [trip.id, daTogliere])).rows.map(r => r.id);
    if (previste.length) {
      await q(`DELETE FROM expenses WHERE trip_id=$1 AND leg_id = ANY($2::int[])
        AND category='gasolio' AND auto=true AND NOT edited`, [trip.id, previste]);
      await q('DELETE FROM legs WHERE id = ANY($1::int[])', [previste]);
      togliute = previste.length;
    }
  }

  // Le tappe nuove si accodano a `max(position)`: toccando al terzo giorno di
  // un viaggio di dieci finirebbero **dopo** le previste dei giorni
  // successivi. L'import da file lo rimette in ordine, questo no.
  await rimettiInOrdine(trip.id).catch(e => console.warn('ordine non rimesso:', e.message));

  // **Il segno avanza, anche se non si e' trovato niente.** Un giorno di sosta
  // altrimenti riproporrebbe lo stesso cartello per sempre.
  await q('UPDATE trips SET carlock_chiesto_fino_a=$2 WHERE id=$1', [trip.id, segnoDopo(p.finestra)]);

  console.log(`viaggio ${trip.id}: dal rubinetto ${create} tappe nuove, ${gia_presenti} c’erano gia’, ${togliute} previste togliute`);
  res.json({ ok: true, create, gia_presenti, senza_punti, traccia_parziale, non_create,
             togliute, capi_lontani, capi_rimessi });
}));

router.post('/trips/:id/import/carlock', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File CarLock mancante' });
  const isNew = req.params.id === 'new'; // anteprima senza viaggio (import in un viaggio nuovo)
  const trip = isNew ? { id: null, start_date: null, end_date: null } : (await q('SELECT * FROM trips WHERE id=$1', [req.params.id])).rows[0];
  if (!trip) return res.status(404).json({ error: 'Viaggio non trovato' });
  if (isNew && !req.query.preview) return res.status(400).json({ error: 'Crea prima il viaggio' });
  const minKm = num(req.body.min_km, 3), gapMin = num(req.body.merge_gap_min, 30), onlyDates = req.body.only_trip_dates !== 'false';
  // Con «sostituisci» le tappe previste lasciano il posto a quelle davvero
  // percorse: si tolgono solo quelle pianificate, riconoscibili perche' non
  // hanno un identificativo CarLock, e con loro il gasolio che era stimato.
  // Si possono indicare una per una: un viaggio puo' essere gia' a posto in
  // gran parte, e sbagliato in una tratta sola.
  const quali = String(req.body.sostituisci_ids || '').split(',').map(x => parseInt(x, 10)).filter(Number.isInteger);
  const sostituisci = !isNew && !req.query.preview && (req.body.sostituisci === 'true' || req.body.sostituisci === true || quali.length > 0);
  let rows;
  try { rows = readCarlockFile(req.file.buffer, req.file.originalname); } catch (e) { return res.status(400).json({ error: 'File non leggibile: ' + e.message }); }
  if (!rows.length) return res.status(400).json({ error: 'Nessun tragitto trovato nel file (colonne attese: Data, Orario di inizio, Orario di fine, Posizione di inizio, Posizione di fine, Distanza, Durata)' });
  const total = rows.length;
  if (onlyDates && (trip.start_date || trip.end_date)) rows = rows.filter(r => (!trip.start_date || r.date >= trip.start_date) && (!trip.end_date || r.date <= trip.end_date));
  const outOfRange = total - rows.length;
  let legsToAdd = mergeTrips(rows, gapMin);
  const short = legsToAdd.filter(l => l.km < minKm).length;
  legsToAdd = legsToAdd.filter(l => l.km >= minKm);
  const existing = new Set(isNew ? [] : (await q('SELECT external_id FROM legs WHERE trip_id=$1 AND external_id IS NOT NULL', [trip.id])).rows.map(r => r.external_id));
  const dupes = legsToAdd.filter(l => existing.has(l.external_id)).length;
  legsToAdd = legsToAdd.filter(l => !existing.has(l.external_id));
  const summary = { total, out_of_range: outOfRange, short, duplicates: dupes, to_import: legsToAdd.length, km: +legsToAdd.reduce((a, b) => a + b.km, 0).toFixed(1),
    first_date: legsToAdd[0]?.date || null, last_date: legsToAdd[legsToAdd.length - 1]?.date || null };
  if (req.query.preview) return res.json({ ...summary, legs: legsToAdd.map(l => ({ date: l.date, start: l.start, end: l.end, from: shortName(l.from), to: shortName(l.to), km: l.km, duration_min: l.duration_min, merged: l.merged || 1 })) });

  let sostituite = 0;
  // Si sostituisce solo se c'e' davvero qualcosa da mettere al posto: con un file
  // che non porta nessuna tratta, le tappe previste sparirebbero per niente
  if (sostituisci && legsToAdd.length) {
    // Prima il gasolio stimato di quelle tappe, poi le tappe: al contrario la
    // spesa resterebbe orfana e il totale conterebbe due volte lo stesso viaggio
    const previste = (await q(`SELECT id FROM legs WHERE trip_id=$1 AND external_id IS NULL
      ${quali.length ? 'AND id = ANY($2::int[])' : ''}`, quali.length ? [trip.id, quali] : [trip.id])).rows.map(r => r.id);
    sostituite = previste.length;
    if (previste.length) {
      const spese = await q(`DELETE FROM expenses WHERE trip_id=$1 AND leg_id = ANY($2::int[]) AND category='gasolio' AND auto=true AND NOT edited`,
        [trip.id, previste]);
      await q('DELETE FROM legs WHERE id = ANY($1::int[])', [previste]);
      console.log(`viaggio ${trip.id}: tolte ${previste.length} tappe previste e ${spese.rowCount} stime di gasolio, al loro posto il percorso reale`);
    }
  }

  // geocoding con cache per indirizzo
  const cache = new Map();
  const failed = [], errors = new Map();
  async function geo(addr, capo = null) {
    // **Le coordinate che arrivano col tragitto comandano.** Dal file non
    // arrivano e si geocodifica come sempre; dal rubinetto di CarLock si', e
    // allora questo giro si salta per intero: e' il punto debole noto --
    // l'indirizzo non riconosciuto, i tentativi con 250 ms di pausa l'uno,
    // tutti gli accorgimenti per i nomi stranieri che CarLock scrive
    // incollando insediamento e comune.
    if (capo?.lat != null && capo?.lon != null)
      return { name: nomeTappa(addr), lat: +capo.lat, lon: +capo.lon };
    if (cache.has(addr)) return cache.get(addr);
    let hit = null;
    for (const c of addressCandidates(addr)) {
      try {
        const r = await geocode(c);
        if (r.length) { hit = { name: nomeTappa(addr), lat: r[0].lat, lon: r[0].lon }; break; }
      } catch (e) { errors.set(String(e.message).slice(0, 160), (errors.get(String(e.message).slice(0, 160)) || 0) + 1); }
      await new Promise(r => setTimeout(r, 250)); // non martellare i geocoder gratuiti
    }
    if (!hit) { failed.push(addr); console.warn('CarLock: indirizzo non geocodificato:', addr); }
    cache.set(addr, hit);
    return hit;
  }
  let pos = (await q('SELECT coalesce(max(position),0) AS p FROM legs WHERE trip_id=$1', [trip.id])).rows[0].p;
  const created = [];
  for (const l of legsToAdd) {
    const from = await geo(l.from), to = await geo(l.to);
    if (!from || !to) continue;
    let geometry = [[from.lat, from.lon], [to.lat, to.lon]], pedaggioKm = null;
    try { const str = await percorsoVicinoAiKm(from, to, l.km, l.duration_min); geometry = str.geometry; pedaggioKm = str.pedaggio_km ?? null; } catch { }
    const leg = (await q(`INSERT INTO legs(trip_id,position,date,from_name,from_lat,from_lon,to_name,to_lat,to_lon,distance_km,duration_min,geometry,notes,source,external_id,start_time,end_time,pedaggio_km)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'carlock',$14,$15,$16,$17) ON CONFLICT (trip_id, external_id) WHERE external_id IS NOT NULL DO NOTHING RETURNING *`,
      [trip.id, ++pos, l.date, from.name, from.lat, from.lon, to.name, to.lat, to.lon, l.km, l.duration_min, JSON.stringify(geometry),
        `CarLock ${l.start}\u2013${l.end}` + (l.merged > 1 ? ` (${l.merged} tratte unite)` : ''), l.external_id, l.start, l.end, pedaggioKm])).rows[0];
    if (leg) { await costiTappa(leg.id); created.push(leg); }
  }
  // riordina le tappe per data/ora e cerca i POI in background, uno alla volta
  await rimettiInOrdine(trip.id);
  (async () => { for (const leg of created) { try { await cercaSosteArrivo(leg.id, leg.to_name, leg.to_lat, leg.to_lon); } catch { } await new Promise(r => setTimeout(r, 3000)); } })();
  if (errors.size) console.warn('CarLock: errori geocoder', Object.fromEntries(errors));
  let split = null;
  if (req.body.split_home && created.length) split = await splitTripByHome(trip.id, String(req.body.split_home).trim(), req.user.id);
  // **Il file non porta il percorso**, e chi ha appena importato non ha modo
  // di saperlo: la pagina glielo dice, e per dirlo deve sapere se il
  // collegamento diretto e' acceso -- li' le strade vere ci sono.
  res.json({ ...summary, rubinetto: rubinetto().configurato, imported: created.length, sostituite, geocode_failed: [...new Set(failed)], geocode_errors: [...errors.keys()], split, totals: split?.kept === null ? null : await tripTotals(trip.id) });
}));

// Rimette le tappe di un viaggio in fila per data e ora. La regola sta in
// `ordineDelleTappe`, dove girano le prove: qui si applica e basta.
//
// Torna quante tappe si sono davvero mosse. Zero e' una risposta -- vuol dire
// che erano gia' in ordine -- e merita di essere detta, invece di lasciar
// credere che non sia successo niente.
async function rimettiInOrdine(tripId) {
  const tappe = (await q('SELECT id, date, start_time, position FROM legs WHERE trip_id=$1', [tripId])).rows;
  const ordine = ordineDelleTappe(tappe);
  const dovEra = new Map(tappe.map(x => [x.id, Number(x.position)]));
  let spostate = 0;
  for (let i = 0; i < ordine.length; i++) {
    if (dovEra.get(ordine[i]) === i + 1) continue;
    await q('UPDATE legs SET position=$2 WHERE id=$1', [ordine[i], i + 1]);
    spostate++;
  }
  return { spostate, tappe: ordine.length };
}

// Il tasto che lo chiede. L'ordine di una tappa e' un numero a parte e non si
// ricalcola quando si corregge una data: per questo una tappa puo' avere la
// data giusta e comparire lo stesso nel momento sbagliato dentro «Rivedi il
// percorso».
router.post('/trips/:id/riordina', wrap(async (req, res) => {
  const t = (await q('SELECT id FROM trips WHERE id=$1', [req.params.id])).rows[0];
  if (!t) return res.status(404).json({ error: 'Viaggio non trovato' });
  const r = await rimettiInOrdine(t.id);
  console.log(`viaggio ${t.id}: rimesse in ordine di data, ${r.spostate} tappe su ${r.tappe} si sono mosse`);
  res.json({ ok: true, ...r });
}));

// ---- spese ----
router.post('/trips/:id/expenses', wrap(async (req, res) => {
  const b = req.body || {};
  if (!b.category || b.amount == null) return res.status(400).json({ error: 'Categoria e importo obbligatori' });
  // L'importo resta nella valuta in cui e' stato speso; accanto si congela il
  // cambio del giorno, ed e' quello a fare i totali
  const c = await cambioPerSpesa({ currency: b.currency, rate: b.rate, date: b.date, cambioViaggio: await cambioDelViaggio(req.params.id) });
  if (c.rate == null) return res.status(502).json({ error: c.avviso });
  const row = (await q(`INSERT INTO expenses(trip_id,leg_id,date,category,description,place,amount,currency,rate,auto,edited,meta)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,false,true,$10) RETURNING *`,
    [req.params.id, b.leg_id || null, b.date || new Date(), b.category, b.description || null,
      (b.place || '').trim() || null, num(b.amount), c.currency, c.rate, { cambio_da: c.fonte || undefined, cambio_da_data: c.data || undefined }])).rows[0];
  res.json(row);
}));
router.put('/expenses/:id', wrap(async (req, res) => {
  const b = req.body || {};
  const cur = (await q('SELECT * FROM expenses WHERE id=$1', [req.params.id])).rows[0];
  if (!cur) return res.status(404).json({ error: 'Spesa non trovata' });
  // Il cambio si rifa' solo se cambia la valuta o la data: altrimenti resta
  // quello con cui la spesa e' nata
  const valuta = b.currency ? valutaValida(b.currency) : cur.currency;
  const data = b.date || cur.date;
  const rifare = valuta !== cur.currency || String(data).slice(0, 10) !== String(cur.date).slice(0, 10) || b.rate != null;
  const c = rifare ? await cambioPerSpesa({ currency: valuta, rate: b.rate, date: data, cambioViaggio: await cambioDelViaggio(cur.trip_id) }) : { currency: cur.currency, rate: cur.rate };
  if (c.rate == null) return res.status(502).json({ error: c.avviso });
  const row = (await q(`UPDATE expenses SET date=coalesce($2,date), category=coalesce($3,category), description=coalesce($4,description),
      place=$8, amount=coalesce($5,amount), currency=$6, rate=$7, edited=true,
      meta = CASE WHEN $9::jsonb IS NULL THEN meta ELSE coalesce(meta,'{}'::jsonb) || $9::jsonb END WHERE id=$1 RETURNING *`,
    [req.params.id, b.date || null, b.category || null, b.description ?? null, b.amount != null ? num(b.amount) : null, c.currency, c.rate,
      b.place !== undefined ? ((b.place || '').trim() || null) : cur.place,
      rifare ? JSON.stringify({ cambio_da: c.fonte || null, cambio_da_data: c.data || null }) : null])).rows[0];
  res.json(row);
}));
// Ripristina il calcolo automatico di una spesa gasolio modificata
router.post('/expenses/:id/reset', wrap(async (req, res) => {
  const ex = (await q('UPDATE expenses SET edited=false WHERE id=$1 AND auto=true RETURNING leg_id', [req.params.id])).rows[0];
  if (ex?.leg_id) await costiTappa(ex.leg_id);
  res.json((await q('SELECT * FROM expenses WHERE id=$1', [req.params.id])).rows[0]);
}));
// Qualsiasi spesa si puo' togliere, anche quella calcolata da sola. E quando e'
// il gasolio di una tappa, la tappa se ne ricorda: senza, il primo ritocco alla
// tappa la farebbe ricomparire, e cancellarla sarebbe una fatica senza fine.
router.delete('/expenses/:id', wrap(async (req, res) => {
  const ex = (await q('DELETE FROM expenses WHERE id=$1 RETURNING auto, leg_id, stop_id, category', [req.params.id])).rows[0];
  if (!ex) return res.status(404).json({ error: 'Spesa non trovata' });
  const spenta = !!(ex.auto && (ex.leg_id || ex.stop_id));
  if (ex.auto && ex.leg_id) {
    const campo = ex.category === 'pedaggi' ? 'senza_pedaggio' : ex.category === 'gasolio' ? 'senza_gasolio' : 'senza_tariffa';
    await q(`UPDATE legs SET ${campo}=true WHERE id=$1`, [ex.leg_id]);
  }
  if (ex.auto && ex.stop_id) await q('UPDATE stops SET senza_spesa=true WHERE id=$1', [ex.stop_id]);
  res.json({ ok: true, calcolo_spento: spenta, da: ex.stop_id ? 'sosta' : ex.leg_id ? 'tappa' : null });
}));

// ---- riepiloghi per periodo ----
// GET /api/summary?from=2026-01-01&to=2026-12-31&group=day|week|month|year
router.get('/summary', wrap(async (req, res) => {
  const from = req.query.from || '1970-01-01', to = req.query.to || '2999-12-31';
  const group = ['day', 'week', 'month', 'year'].includes(req.query.group) ? req.query.group : 'month';
  // Il nome e' trip_id perche' e' quello che manda la pagina: una correzione
  // del 22/12/2026 l'aveva cambiato in trip e ci aveva infilato un null_id che
  // non esiste, cosi' i riepiloghi rispondevano 500 a ogni richiesta.
  const tripId = req.query.trip_id ? +req.query.trip_id : null;
  const tripCond = tripId ? ' AND trip_id=$3' : '';
  const params = tripId ? [from, to, tripId] : [from, to];
  const periods = (await q(`SELECT to_char(date_trunc('${group}', date), 'YYYY-MM-DD') AS period, category, sum(amount * rate)::float AS total
    FROM expenses WHERE date BETWEEN $1 AND $2${tripCond} GROUP BY 1,2 ORDER BY 1`, params)).rows;
  // «Km in camper» vuol dire in camper: i chilometri di un traghetto o di un
  // volo non si guidano, e sommati qui facevano credere di aver fatto mezza
  // Europa al volante. Le tappe invece si contano tutte: sono tappe lo stesso.
  const km = (await q(`SELECT to_char(date_trunc('${group}', date), 'YYYY-MM-DD') AS period,
      coalesce(sum(distance_km) FILTER (WHERE mezzo='camper'), 0)::float AS km,
      -- km_tutti finisce sulla pagina come «km con altri mezzi», accanto ai
      -- km in camper: sono i mezzi su cui ci si fa portare, traghetti e voli.
      -- Una pedalata li' dentro mette quaranta chilometri di fatica nello
      -- stesso secchio di una traversata per Oban.
      coalesce(sum(distance_km) FILTER (WHERE mezzo IS NULL OR mezzo NOT IN ('bici','piedi')), 0)::float AS km_tutti,
      coalesce(sum(distance_km) FILTER (WHERE mezzo IN ('bici','piedi')), 0)::float AS km_muscoli,
      count(*)::int AS legs
    FROM legs WHERE date BETWEEN $1 AND $2${tripCond}
      -- Anche qui: una tappa messa da parte non conta da nessuna parte. Senza
      -- questa riga lo stesso ottobre valeva 358 km nei riquadri e 476 nella
      -- pagina dei Numeri, e nessuna delle due pagine diceva perche'.
      AND ${SOLO_TAPPE_SCELTE}
      AND ${SOLO_TAPPE_MATURE} GROUP BY 1 ORDER BY 1`, params)).rows;
  // Gli allenamenti si possono restringere a un atleta: con piu' atleti in casa, e
  // con le copie di uno stesso giro su entrambi, sommarli gonfierebbe i totali
  const atleta = req.query.user_id ? +req.query.user_id : null;
  const paramsWo = [...params];
  let condWo = tripId ? ' AND trip_id=$3' : '';
  if (atleta) { paramsWo.push(atleta); condWo += ` AND user_id=$${paramsWo.length}`; }
  const wo = (await q(`SELECT to_char(date_trunc('${group}', started_at), 'YYYY-MM-DD') AS period, count(*)::int AS n, sum(distance_m)::float/1000 AS km, sum(duration_s)::int AS seconds, sum(calories)::int AS calories, avg(hr_avg)::int AS hr_avg
    FROM workouts WHERE started_at BETWEEN $1 AND $2::date + 1${condWo} GROUP BY 1 ORDER BY 1`, paramsWo)).rows;
  const byCat = (await q(`SELECT category, sum(amount * rate)::float AS total FROM expenses WHERE date BETWEEN $1 AND $2${tripCond} GROUP BY 1 ORDER BY 2 DESC`, params)).rows;
  const totals = {
    spent: +byCat.reduce((a, b) => a + b.total, 0).toFixed(2),
    // Quanto e' costato muoversi: gasolio e pedaggi, che divisi per i
    // chilometri in camper danno il costo al km
    strada: +byCat.filter(c => c.category === 'gasolio' || c.category === 'pedaggi')
      .reduce((a, b) => a + b.total, 0).toFixed(2),
    km: +km.reduce((a, b) => a + b.km, 0).toFixed(1),
    km_tutti: +km.reduce((a, b) => a + b.km_tutti, 0).toFixed(1),
    km_muscoli: +km.reduce((a, b) => a + b.km_muscoli, 0).toFixed(1),
    legs: km.reduce((a, b) => a + b.legs, 0),
    trips: (await q(`SELECT count(DISTINCT trip_id)::int AS n FROM expenses WHERE date BETWEEN $1 AND $2${tripCond}`, params)).rows[0].n,
    workouts: wo.reduce((a, b) => a + b.n, 0),
    workout_km: +wo.reduce((a, b) => a + (b.km || 0), 0).toFixed(1),
    calories: wo.reduce((a, b) => a + (b.calories || 0), 0),
  };
  res.json({ from, to, group, totals, by_category: byCat, periods, km, workouts: wo });
}));
