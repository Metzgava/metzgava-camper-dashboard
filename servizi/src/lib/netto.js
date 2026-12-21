// Il netto del camper: mi sto riempiendo o svuotando?
//
// Prove: test/netto-camper.test.js. Disegno:
// docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// E' la domanda per cui si apre l'app in piazzola, e **non** e' il netto
// della sola Bluetti: quella puo' caricare allegramente mentre le Ective si
// svuotano, e un quadrante che dicesse «carica» in quel momento sarebbe un
// quadrante che tranquillizza a sproposito -- la direzione dell'errore che
// in questo progetto costa di piu'.
//
// **La regola.** Entrate da fuori meno consumi del camper. Un travaso fra le
// due riserve non e' ne' l'una ne' l'altro cosa: e' energia che cambia
// scatola. Contarlo da tutte e due le parti farebbe dire «circa zero»
// mentre nel passaggio se ne perde un quinto, e quel quinto sparirebbe
// dentro il numero piu' grande della pagina.
//
// Per questo la 220 che entra nelle Ective **non si somma alle entrate**:
// passa dalla Bluetti, dov'e' gia' stata contata quando e' entrata. E per
// questo i watt dispersi nel caricatore **si contano fra i consumi**: sono
// usciti dalle riserve e non tornano.
import { scomposizione } from './travaso.js';

const N = v => (v == null || Number.isNaN(Number(v)) ? null : Number(v));

/**
 * I watt netti del camper intero. Positivi: si riempie. Negativi: si spende.
 *
 * `ectiveDalla220W` e' il **ramo dedotto** delle Ective, quel che arriva
 * loro dal caricatore -- non il totale che entra nel pacco. Sommare sole e
 * alternatore li' dentro farebbe attribuire al caricatore corrente che nel
 * caricatore non e' mai passata.
 *
 * `null` appena manca un pezzo: su un «non so» non si somma. Un netto
 * sbagliato per difetto di un addendo e' peggio di un trattino, perche' il
 * trattino si vede.
 */
export function nettoCamper({ soleW, motoreW, bluettiReteW, bluettiContinuaW,
                              bluettiUscitaAcW, bluettiUscitaDcW,
                              ectiveDalla220W, consumiCamperW } = {}) {
  const sole = N(soleW), motore = N(motoreW);
  const rete = N(bluettiReteW), continua = N(bluettiContinuaW);
  const ac = N(bluettiUscitaAcW), dc = N(bluettiUscitaDcW);
  const consumi = N(consumiCamperW);
  if ([sole, motore, rete, continua, ac, dc, consumi].some(v => v == null)) return null;

  const entrate = sole + motore + rete + continua;

  // Dalla presa della Bluetti esce roba che va in due posti diversi: nel
  // caricatore delle Ective (travaso) e nei carichi del camper (consumo).
  // Finche' non esce niente non c'e' niente da separare: **zero, non ignoto**.
  let aiConsumi = 0, dispersi = 0;
  if (ac > 0) {
    const s = scomposizione(ac, N(ectiveDalla220W));
    // Esce corrente ma non si sa quanta ne arrivi nelle Ective: la parte che
    // va ai carichi non e' calcolabile, e il netto con lei.
    if (!s || s.consumi == null) return null;
    aiConsumi = s.consumi;
    dispersi = s.dispersi;
  }

  const uscite = consumi + dc + aiConsumi + dispersi;
  const watt = entrate - uscite;
  const r = n => Math.round(n);
  return {
    watt,
    base: 'dedotto',
    perche: `${r(entrate)} W entrano da fuori, ${r(uscite)} W li consuma il camper`
      + (dispersi > 0 ? ` (${r(dispersi)} W persi nel caricatore)` : ''),
  };
}
