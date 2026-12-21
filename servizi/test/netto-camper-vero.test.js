// Il netto del camper **con i conti veri**, non con i numeri dati a mano.
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// `netto-camper.test.js` prova la formula. Questa prova il **quadrante**: si
// parte dall'archivio e si guarda che cosa esce da `tuttiIConti`, perche' e'
// li' che un conto giusto puo' restare muto. La formula puo' essere
// impeccabile e il quadrante dire «non si sa» tutte le sere.
//
// Le situazioni sono quelle in cui si apre davvero l'app: in piazzola, al
// buio, col motore spento. Se il terzo quadrante non parla li', non parla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archivio } from './aiuto/archivio-finto.js';

const { tuttiIConti } = await import('../src/lib/conti.js');
const { dimenticaIlRiposo } = await import('../src/lib/consumo.js');

const IMPIANTO = [
  { chiave: 'bluetti_wh', valore: 2764, unita: 'Wh', nota: '', misurato: true },
  { chiave: 'ective_v', valore: 12.8, unita: 'V', nota: '', misurato: true },
  { chiave: 'pannelli_su_bluetti', valore: 0, unita: 'sì/no', nota: '', misurato: false },
];

// Due batterie che leggono perfettamente: `ampere` positivo = entra nel pacco.
const pacco = ampere => ['NWJ1', 'NWJ2'].map(b => ({
  apparecchio: b, quando: new Date(),
  dati: { volt: 13.1, ampere, carica: 60, capacita_ah: 95,
          celle_mv: [3275, 3276, 3274, 3275], watt: 13.1 * ampere },
}));

const sole = w => ({ apparecchio: 'SOLE', quando: new Date(), dati: { watt_pv: w } });
const orion = a => ({ apparecchio: 'ORION', quando: new Date(), dati: { ampere: a } });

const conti = async (righe, bluetti) => {
  dimenticaIlRiposo();
  archivio([['FROM impianto', IMPIANTO], ['FROM istantanee', righe], ['FROM misure', []]]);
  return tuttiIConti({ apparecchi: [{ sn: 'EL300', nome: 'Elite 300', carica: 60, ...bluetti }] });
};

// Tutti gli apparecchi leggono. Il quadrante **deve** dare un numero: se non
// lo da', il motivo che scrive («mancano le letture») e' falso.
const SITUAZIONI = [
  // 8,8 A per batteria a 13,1 V fanno ~230 W nel pacco, mentre dalla presa
  // della Bluetti ne escono 300: la differenza e' quel che si perde fra
  // l'inverter e il caricatore, e deve restare un consumo.
  ['travaso: la Bluetti carica le Ective',
    [...pacco(8.8), sole(0), orion(0)],
    { rete_w: 0, fotovoltaico_w: 0, uscita_ac_w: 300, uscita_dc_w: 0 }],
  ['colonnina attaccata, Ective in carica',
    [...pacco(9.5), sole(0), orion(0)],
    { rete_w: 600, fotovoltaico_w: 0, uscita_ac_w: 250, uscita_dc_w: 0 }],
  ['notte in sosta, Ective che si scaricano',
    [...pacco(-6), sole(0), orion(0)],
    { rete_w: 0, fotovoltaico_w: 0, uscita_ac_w: 0, uscita_dc_w: 0 }],
  ['in marcia col sole',
    [...pacco(20), sole(210), orion(30)],
    { rete_w: 0, fotovoltaico_w: 700, uscita_ac_w: 0, uscita_dc_w: 0 }],
];

for (const [nome, righe, bluetti] of SITUAZIONI) {
  test(`il netto del camper si sa: ${nome}`, async () => {
    const c = await conti(righe, bluetti);
    assert.ok(c.netto_camper.valore != null,
      `il quadrante dice «non si sa» mentre tutti gli apparecchi leggono.\n`
      + `  motivo scritto in pagina: ${JSON.stringify(c.netto_camper.mancano)}`);
  });
}

test('durante un travaso il netto non dice «circa zero»', async () => {
  // Review Focus 5. Il travaso e' interno: 230 W entrano nel pacco mentre 300
  // escono dalla Bluetti. Non e' ne' un'entrata ne' un consumo -- ma i ~70 W
  // che il caricatore e l'inverter si mangiano **sono** un consumo, e il
  // camper si sta svuotando di quelli.
  const c = await conti([...pacco(8.8), sole(0), orion(0)],
    { rete_w: 0, fotovoltaico_w: 0, uscita_ac_w: 300, uscita_dc_w: 0 });
  assert.ok(c.netto_camper.valore < -10,
    `il travaso sembra gratis: netto = ${c.netto_camper.valore} W`);
});

test('quando il netto non si sa, si dice **quale** riserva tace', async () => {
  // Dare la colpa a tutte e due quando ne tace una manda a cercare il guasto
  // dalla parte sbagliata. Qui la Bluetti non e' collegata.
  const c = await conti([...pacco(-6), sole(0), orion(0)], {});
  assert.equal(c.netto_camper.valore, null);
  assert.deepEqual(c.netto_camper.mancano, ['letture della Bluetti']);
  assert.match(c.netto_camper.perche, /Bluetti/);
  assert.doesNotMatch(c.netto_camper.perche, /Ective/);
});
