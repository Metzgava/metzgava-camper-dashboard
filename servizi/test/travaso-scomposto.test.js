// Il travaso scomposto in tre: dispersi, consumati, immagazzinati.
//
// Disegno: docs/superpowers/specs/2026-11-23-travaso-scomposto-design.md
//
// Il proprietario, guardando l'animazione: «se escono 447 W dalla Bluetti ne
// entrano solo il 45%, cioe' 199». La figura mostrava i due capi e lasciava il
// buco in mezzo senza dire di cosa fosse fatto. Ed e' fatto di **due** cose
// diverse: quel che si disperde in calore e non torna piu', e quel che si
// consuma -- il frigo, lo Starlink -- che sta facendo il suo lavoro.
// Chiamarle insieme «perdite» farebbe sembrare spreco anche il secondo.
//
// `uscita_ac_w` sono i watt **alla presa**, gia' dopo l'inverter: lo dice
// `travasoInCorso`, che per risalire alla batteria interna divide per il
// rendimento dell'inverter. Quindi qui si applica **solo** quello del
// caricatore, e i tre numeri sommano esattamente il misurato -- cosi' chi
// guarda puo' controllare il conto a occhio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scomposizione, RENDIMENTO_CARICATORE } from '../src/lib/travaso.js';

test('i tre pezzi sommano esattamente quel che e’ stato misurato', () => {
  const s = scomposizione(447, 199);
  assert.equal(Math.round(s.dispersi + s.consumi + s.nelle_ective), 447);
});

test('il caso del proprietario, 23/11/2026', () => {
  // I numeri corretti: il caricatore, per metterne 199 nelle batterie, ne
  // tira 199 / 0,875 = 227, e ne disperde 28. Il resto della presa,
  // 447 - 227 = 220, lo stanno prendendo i carichi del camper.
  const s = scomposizione(447, 199);
  assert.equal(Math.round(s.dispersi), 28);       // 199 / 0,875 - 199
  assert.equal(Math.round(s.nelle_ective), 199);
  assert.equal(Math.round(s.consumi), 220);       // 447 - 199 / 0,875
  assert.equal(s.torna, true);
});

test('i dispersi sono quelli del caricatore, non di tutta la presa', () => {
  // **Il guasto del 03/12/2026.** Il conto moltiplicava i watt alla presa per
  // il rendimento del caricatore e chiamava «dispersi» tutto il resto: cosi'
  // addebitava al caricatore anche le perdite di corrente che nel caricatore
  // non e' mai passata. Il frigo e lo Starlink non scaldano il caricatore.
  //
  // Si vede meglio al limite: con la 220 che alimenta **solo** carichi del
  // camper e niente nelle batterie, il caricatore non lavora e non puo'
  // disperdere niente.
  const s = scomposizione(400, 0);
  assert.equal(Math.round(s.dispersi), 0,
    'il caricatore disperde senza caricare niente');
  assert.equal(Math.round(s.consumi), 400);
});

test('senza consumi, tutto quel che arriva finisce nelle batterie', () => {
  const s = scomposizione(400, 400 * RENDIMENTO_CARICATORE);
  assert.ok(Math.abs(s.consumi) < 0.5, `restano ${s.consumi} W di consumi fantasma`);
});

test('se nelle batterie entra piu’ di quanto puo’ arrivare, non si inventa un negativo', () => {
  // Succede quando il rendimento vero e' migliore di quello di targa, o
  // quando una terza fonte sta caricando insieme alla 220. «Consumi: -20 W»
  // e' un'assurdita' che farebbe dubitare di tutto il resto della pagina.
  const s = scomposizione(200, 190);              // 200 x 0,875 = 175 < 190
  assert.equal(s.torna, false);
  assert.equal(s.consumi, null, 'ha mostrato un consumo negativo');
});

test('un consumo che non si sa non e’ un consumo zero', () => {
  // `null` vuol dire «non so»; `0` direbbe «ho guardato e non si consuma
  // niente», che e' un'altra affermazione.
  assert.equal(scomposizione(200, 190).consumi, null);
  assert.notEqual(scomposizione(200, 190).consumi, 0);
});

test('senza numeri non si scompone niente', () => {
  assert.equal(scomposizione(null, 199), null);
  assert.equal(scomposizione(447, null), null);
  assert.equal(scomposizione(0, 0), null, 'una presa spenta non ha niente da scomporre');
});

test('i dispersi dipendono da quanto passa nel caricatore, non da quanto esce dalla presa', () => {
  // Sono una proprieta' del caricatore, e l'altra meta' del ragionamento e'
  // che allora dipendono da quanto **il caricatore** porta: a parita' di watt
  // nelle batterie restano gli stessi, qualunque cosa d'altro tiri corrente
  // dalla stessa presa.
  assert.equal(scomposizione(447, 199).dispersi, scomposizione(300, 199).dispersi);
  assert.notEqual(scomposizione(447, 199).dispersi, scomposizione(447, 50).dispersi);
});
