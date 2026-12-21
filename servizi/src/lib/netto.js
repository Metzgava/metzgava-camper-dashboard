// Il camper si sta riempiendo o si sta svuotando?
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// E' la domanda per cui si apre l'app in piazzola, e non e' il netto della
// sola Bluetti: quella puo' caricare mentre le Ective si svuotano.
//
// **Si somma il netto delle due riserve.** Il camper e' due serbatoi: quel
// che e' dentro il camper e' quel che sta nelle Ective piu' quel che sta
// nella Bluetti, e come cambia nel tempo e' la somma di come cambiano loro.
// Nessuna fonte da elencare, nessun consumo da dedurre: sei numeri, tutti
// letti da un apparecchio.
//
// **Il travaso si cancella da se'**, ed e' il punto: quando la Bluetti carica
// le Ective, quel che esce da una entra nell'altra e la somma non lo conta
// ne' come entrata ne' come consumo. Resta solo quel che si perde per
// strada -- che e' un consumo vero, e deve restare.
//
// Il disegno diceva di non farla cosi', per paura che il travaso facesse
// sembrare il netto zero. **Non lo fa**: quel che esce e quel che arriva non
// sono lo stesso numero, e la differenza e' proprio la perdita. Il conto
// scritto come diceva il disegno era giusto ma muto: dipendeva dai consumi
// dedotti, che non si sanno ogni volta che le Ective caricano dalla 220, e
// dalla somma delle fonti positive, che non si sa di notte. Il 21/12/2026 il
// quadrante diceva «non si sa» in tutte le situazioni in cui si apre
// davvero l'app -- e dava la colpa a letture che invece c'erano.
//
// Prove: test/netto-camper.test.js (la formula) e test/netto-camper-vero.test.js
// (il quadrante, partendo dall'archivio: e' li' che un conto giusto puo'
// restare muto).

// Quando non c'e' niente di meglio. Il valore vero sta nei dati fissi
// dell'Impianto, misurato, e il chiamante lo passa.
export const RENDIMENTO_INVERTER = 0.87;

const N = v => (v == null || Number.isNaN(Number(v)) ? null : Number(v));
const r = n => Math.round(n);
const seg = n => (n > 0 ? `+${r(n)}` : `${r(n)}`);

/**
 * Il netto del camper intero, in watt. Positivo: si riempie.
 *
 * `paccoNettoW` e' il netto delle Ective col segno della pagina -- positivo
 * quando entra nel pacco -- cioe' `-u.netto` dei conti.
 *
 * I watt in alternata della Bluetti sono quelli **alla presa**, gia' dopo
 * l'inverter: dalle celle ne esce di piu'. E' la stessa convenzione che
 * `travaso.js` dichiara, e che li' si corregge nello stesso modo. Non
 * correggerla qui farebbe sparire ~190 W con la Truma accesa, e li farebbe
 * sparire nel verso che tranquillizza.
 */
export function nettoCamper({ paccoNettoW = null,
                              bluettiReteW = null, bluettiContinuaW = null,
                              bluettiUscitaAcW = null, bluettiUscitaDcW = null,
                              rendimentoInverter = RENDIMENTO_INVERTER } = {}) {
  const pacco = N(paccoNettoW);
  const rete = N(bluettiReteW), continua = N(bluettiContinuaW);
  const ac = N(bluettiUscitaAcW), dc = N(bluettiUscitaDcW);
  // Si dice **quale** riserva manca: dare la colpa a tutte e due quando una
  // sola tace manda a cercare il guasto dalla parte sbagliata.
  const senza = [];
  if (pacco == null) senza.push('letture delle Ective');
  if ([rete, continua, ac, dc].some(v => v == null)) senza.push('letture della Bluetti');
  if (senza.length) return { watt: null, mancano: senza };

  const r_ = Number(rendimentoInverter) > 0 ? Number(rendimentoInverter) : RENDIMENTO_INVERTER;
  const dalleCelle = ac > 0 ? ac / r_ : 0;
  const bluetti = rete + continua - dalleCelle - dc;
  const watt = pacco + bluetti;

  return {
    watt,
    // Con l'inverter acceso un pezzo del conto e' il suo rendimento, che e'
    // una misura di ieri applicata a oggi: non e' piu' tutto misurato.
    base: ac > 0 ? 'stima' : 'misurato',
    perche: `pacco ${seg(pacco)} W, Bluetti ${seg(bluetti)} W`
      + (ac > 0 ? ` (dei ${r(ac)} W alla presa, dalle celle ne escono ${r(dalleCelle)})` : ''),
  };
}
