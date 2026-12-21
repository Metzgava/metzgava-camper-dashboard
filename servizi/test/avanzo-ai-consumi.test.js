// Il di più delle fonti: quel che producono e nel pacco non entra.
//
// Chiesto dal proprietario il 21/12/2026, coi pannelli a 14 W e la figura che
// non mostrava niente. Quei watt non sparivano: andavano ai consumi del
// camper sullo stesso 12 V, e la figura li lasciava cadere nel vuoto.
//
// **Quale fonte, non si misura.** Sul 12 V la corrente si mescola: sapere che
// avanzano 14 W non dice da quale apparecchio vengano. Quando a produrre e'
// una sola fonte la risposta e' ovvia ed e' sua; quando sono due, il ramo
// prende il nome del mucchio. Dire «dal sole» a motore acceso attribuirebbe
// al sole watt che potrebbero essere dell'alternatore.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ramiDellaCarica, FERMA_DOPO_MINUTI } from '../src/lib/flusso.js';

const carica = (fonti, extra = {}) =>
  ramiDellaCarica(fonti, { letture: true, consumo: 40, ...extra });

test('il sole che produce senza caricare va ai consumi', () => {
  // Il caso del proprietario: 14 W dai pannelli, niente nel pacco.
  const f = carica({ valore: 0, sole_w: 14, motore_w: 0, rete_w: 0 });
  assert.ok(f.ai_consumi, 'il ramo verso i consumi non c’è');
  assert.equal(Math.round(f.ai_consumi.watt), 14);
  assert.equal(f.ai_consumi.attivo, true);
});

test('con una fonte sola il ramo porta il suo nome', () => {
  const f = carica({ valore: 0, sole_w: 14, motore_w: 0, rete_w: 0 });
  assert.match(f.ai_consumi.nome, /sole/i);
  assert.equal(f.ai_consumi.da, 'sole', 'il ramo non parte dalla riga del sole');
});

test('con due fonti il ramo non attribuisce l’avanzo a una delle due', () => {
  // 210 dal sole e 90 dall’alternatore, 100 nel pacco: ne avanzano 200. Quali
  // dei due, non si misura.
  const f = carica({ valore: 100, sole_w: 210, motore_w: 90, rete_w: 0 });
  assert.equal(Math.round(f.ai_consumi.watt), 200);
  assert.doesNotMatch(f.ai_consumi.nome, /sole|alternatore/i);
  assert.equal(f.ai_consumi.da, null, 'il ramo parte da una fonte sola che non si sa quale sia');
});

test('quando tutto quel che producono entra nel pacco, il ramo non c’è', () => {
  const f = carica({ valore: 210, sole_w: 210, motore_w: 0, rete_w: 0 });
  assert.equal(f.ai_consumi, null);
});

test('qualche watt di scarto fra apparecchi diversi non è un ramo', () => {
  // Il totale si misura sulle batterie, le parti su apparecchi diversi, e i
  // tre istanti non coincidono: due watt di differenza sono rumore, non una
  // corrente che va da qualche parte. E' la stessa soglia della Bluetti.
  const f = carica({ valore: 208, sole_w: 210, motore_w: 0, rete_w: 0 });
  assert.equal(f.ai_consumi, null);
});

test('a figura ferma il ramo non scorre', () => {
  // Un disegno in movimento su letture vecchie mente meglio di un numero
  // fermo: vale per questo ramo come per tutti gli altri.
  const f = carica({ valore: 0, sole_w: 14, motore_w: 0, rete_w: 0 },
    { minuti: FERMA_DOPO_MINUTI + 1 });
  assert.equal(f.ai_consumi.attivo, false);
  assert.equal(f.ai_consumi.secondi, null);
  assert.equal(Math.round(f.ai_consumi.watt), 14, 'il numero era vero, solo di prima');
});

test('senza sapere quanto entra nel pacco non si inventa un avanzo', () => {
  // `valore` nullo vuol dire «non so quanto entra», e una sottrazione da un
  // ignoto non fa un numero.
  const f = ramiDellaCarica({ valore: null, sole_w: 14, motore_w: 0, rete_w: null },
    { letture: true, consumo: 40 });
  assert.equal(f.ai_consumi, null);
});

test('il ramo si misura sulla stessa scala di quello in uscita', () => {
  // Arrivano allo stesso nodo e si leggono l'uno contro l'altro: se uno
  // usasse una scala relativa, quattordici watt si disegnerebbero piu' grossi
  // di novantadue. Visto succedere il 21/12/2026.
  const poco = carica({ valore: 0, sole_w: 14, motore_w: 0, rete_w: 0 });
  const tanto = carica({ valore: 0, sole_w: 280, motore_w: 0, rete_w: 0 });
  assert.ok(poco.ai_consumi.spessore < tanto.ai_consumi.spessore / 2,
    `quattordici watt (${poco.ai_consumi.spessore}px) e duecentottanta `
    + `(${tanto.ai_consumi.spessore}px) si disegnano quasi uguali`);
  assert.ok(poco.ai_consumi.spessore < 3.5,
    `quattordici watt sono un ramo da ${poco.ai_consumi.spessore}px`);
});
