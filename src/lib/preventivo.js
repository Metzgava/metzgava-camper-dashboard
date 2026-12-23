// **Il preventivo di un viaggio, e le strade che lo compongono.**
//
// Stavano dentro le rotte della pianificazione, che sono state le prime ad
// averne bisogno. Da qui li usa anche il carico di un viaggio: la pagina del
// viaggio mostra il preventivo accanto alle spese vere, e senza queste il
// riquadro direbbe «nessuna» su un viaggio che ha otto voci dentro.
//
// Non stanno in un modulo di rotte per non farli importare da un altro modulo
// di rotte: `pianifica.js` gia' importa da `trips.js`, e l'importazione
// contraria avrebbe chiuso un anello.
import { q } from './db.js';
import { num } from './util.js';
import { SOLO_TAPPE_SCELTE } from './viaggi-maturi.js';
import { gasolioPrevisto, campeggiPrevisti, pedaggiPrevisti } from './budget.js';

export async function comeVaIlCamper(trip) {
  const s = (await q(`SELECT value FROM settings WHERE key='vehicle'`)).rows[0]?.value || {};
  return {
    kmPerLitro: num(trip?.km_per_liter) || num(s.km_per_liter, 10) || null,
    prezzoLitro: num(trip?.fuel_price) || num(s.fuel_price) || null,
    tariffaPedaggio: num(s.toll_per_km, 0.09),
  };
}

export async function budgetDi(trip, proposte) {
  const aMano = (await q('SELECT * FROM budget WHERE trip_id=$1 ORDER BY posizione, id', [trip.id])).rows;
  const km = +(await q(`SELECT coalesce(sum(distance_km) FILTER (WHERE mezzo='camper'),0)::float AS km
    FROM legs WHERE trip_id=$1 AND ${SOLO_TAPPE_SCELTE}`, [trip.id])).rows[0].km;
  // Il prezzo del gasolio: quello del viaggio, se c'e', se no quello generale
  const impostazioni = (await q(`SELECT value FROM settings WHERE key='vehicle'`)).rows[0];
  const prezzoLitro = num(trip.fuel_price) || num(impostazioni?.value?.fuel_price) || null;

  const calcolate = [];
  const gasolio = gasolioPrevisto({ km, kmPerLitro: trip.km_per_liter, prezzoLitro });
  calcolate.push(gasolio
    ? { categoria: 'gasolio', importo: gasolio.importo, nota: gasolio.conto, calcolata: true }
    : { categoria: 'gasolio', importo: null, calcolata: true,
        nota: !km ? 'Appena ci sono le tappe, il gasolio si conta da sé' : 'Manca il prezzo del gasolio o il consumo del camper' });

  // I pedaggi: il calcolatore dava i chilometri di autostrada di ogni tappa e
  // nessuno li contava. Se nessuna tappa lo dice, la voce manca - non vale
  // zero, che vorrebbe dire «autostrada gratis».
  const ped = (await q(`SELECT coalesce(sum(pedaggio_km),0)::float AS km,
      count(*) FILTER (WHERE pedaggio_km IS NOT NULL)::int AS dette,
      count(*)::int AS tutte
    FROM legs WHERE trip_id=$1 AND coalesce(mezzo,'camper')='camper'`, [trip.id])).rows[0];
  const { tariffaPedaggio } = await comeVaIlCamper(trip);
  const pedaggi = ped.dette ? pedaggiPrevisti({ kmPedaggio: ped.km, tariffa: tariffaPedaggio }) : null;
  calcolate.push(pedaggi
    ? { categoria: 'pedaggi', importo: pedaggi.importo, calcolata: true,
        nota: pedaggi.conto + (ped.dette < ped.tutte ? ` \u2014 ${ped.tutte - ped.dette} tapp${ped.tutte - ped.dette === 1 ? 'a' : 'e'} non lo dice` : '') }
    : { categoria: 'pedaggi', importo: null, calcolata: true,
        nota: !ped.tutte ? 'Appena ci sono le tappe si contano anche i pedaggi'
          : 'Nessuna tappa dice i suoi chilometri di autostrada: premi \ud83d\udd04 su una strada per farli contare' });

  const prezzi = proposte.filter(p => p.stato === 'scelto' && p.prezzo != null).map(p => +p.prezzo);
  const campeggi = campeggiPrevisti({ prezzi, notti: trip.notti_previste });
  calcolate.push(campeggi
    ? { categoria: 'campeggio', importo: campeggi.importo, nota: campeggi.conto, calcolata: true }
    : { categoria: 'campeggio', importo: null, calcolata: true,
        nota: !prezzi.length ? 'Scegli un posto col suo prezzo e il conto si fa da sé' : 'Dimmi quante notti e lo conto' });

  const voci = [...calcolate, ...aMano.map(v => ({ ...v, importo: v.importo == null ? null : +v.importo }))];
  const totale = voci.reduce((a, v) => a + (v.importo || 0), 0);
  // Quello che si è speso davvero, per il confronto. Non si somma: è l'altra
  // colonna, ed è il numero che a fine viaggio dice di quanto si era sbagliato.
  const speso = +(await q('SELECT coalesce(sum(amount * rate),0)::float AS t FROM expenses WHERE trip_id=$1', [trip.id])).rows[0].t;
  return { voci, totale: Math.round(totale * 100) / 100, speso };
}

export const percorsiDi = async tripId => (await q(`SELECT p.*, u.name AS chi,
    EXISTS(SELECT 1 FROM legs l WHERE l.percorso_id = p.id) AS in_mappa,
    (SELECT count(*) FROM legs l WHERE l.percorso_id = p.id)::int AS quante_tappe
  FROM percorsi p LEFT JOIN users u ON u.id = p.user_id
  WHERE p.trip_id=$1 ORDER BY p.id`, [tripId])).rows;
