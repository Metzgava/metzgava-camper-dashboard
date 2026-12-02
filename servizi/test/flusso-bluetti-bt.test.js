// La figura della Bluetti quando i rami del cloud non ci sono.
//
// **Il buco trovato il 02/12/2026 a sera**, rispondendo alla domanda «perche'
// non vedevo uscire nessun watt». La scheda aveva imparato il ripiego per
// campo (`lib/bluetti-bt.js`): quando il cloud non manda un numero, lo riempie
// la scatoletta via Bluetooth, e si dichiara. **La figura no.**
//
// `ramiDellaBluetti` prendeva soltanto l'apparecchio del cloud e leggeva i suoi
// rami `uscita_ac_w` / `uscita_dc_w` -- cioe' precisamente i campi che per
// questo apparecchio il cloud non manda mai. Quindi la Bluetti erogava 1207 W,
// la scheda sopra lo diceva, e il disegno sotto restava fermo con due rami
// tratteggiati.
//
// La riparazione non puo' essere mettere il totale del Bluetooth dentro il ramo
// in alternata: sarebbe la stessa bugia di `bluetti-bt.js`, in forma di
// disegno. Un totale non e' un ramo. Quando i rami non si sanno e il totale si
// sa, **il lato diventa un ramo solo**, che dice di essere il totale e da dove
// viene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ramiDellaBluetti, SOGLIA_W, RIFERIMENTO_BLUETTI_W } from '../src/lib/flusso.js';

// Il cloud come risponde davvero per questo apparecchio: la carica si', i rami
// dell'uscita no.
const cloud = (x = {}) => ({
  carica: 73, fotovoltaico_w: 0, rete_w: 0, uscita_ac_w: 0, uscita_dc_w: 0, ...x,
});
// Quel che torna `scegliFonte`: i tre numeri con la fonte di ciascuno.
const fonte = (x = {}) => ({
  carica: 73, fonte_carica: 'cloud',
  entra_w: 0, fonte_entra: 'cloud',
  esce_w: 0, fonte_esce: 'cloud',
  ...x,
});

test('il lato che il cloud non sa diventa un ramo solo, col totale', () => {
  // **Il caso del 02/12.** `uscita_ac_w` assente, la scatoletta sa che escono
  // 1207 W.
  const f = ramiDellaBluetti(cloud({ uscita_ac_w: null }),
                             fonte({ esce_w: 1207, fonte_esce: 'bluetooth' }));
  assert.deepEqual(f.uscita.rami.map(r => r.id), ['totale']);
  assert.equal(f.uscita.rami[0].watt, 1207);
  assert.equal(f.uscita.rami[0].attivo, true, 'il ramo non si muove');
  assert.equal(f.uscita.rami[0].fonte, 'bluetooth', 'non dice da dove viene');
});

test('il totale non si spaccia per il ramo in alternata', () => {
  // La prova gemella di quella in `bluetti-bt-ripiego.test.js`. `uscita_ac_w`
  // e' il solo ramo in alternata; il totale comprende anche il 12 V. Metterlo
  // li' direbbe che dalla presa a 220 escono 1207 W, e non lo sappiamo.
  const f = ramiDellaBluetti(cloud({ uscita_ac_w: null }),
                             fonte({ esce_w: 1207, fonte_esce: 'bluetooth' }));
  assert.equal(f.uscita.rami.find(r => r.id === 'ac'), undefined,
    'il totale del Bluetooth e’ finito nel ramo in alternata');
  assert.equal(f.uscita.rami.find(r => r.id === 'dc'), undefined);
});

test('il ripiego e’ per lato: l’entrata del cloud resta com’e’', () => {
  // Non si butta via un lato che il cloud sa bene per un lato che non sa.
  const f = ramiDellaBluetti(cloud({ rete_w: 1200, uscita_ac_w: null }),
                             fonte({ entra_w: 1200, esce_w: 1207, fonte_esce: 'bluetooth' }));
  assert.deepEqual(f.entrata.rami.map(r => r.id), ['fotovoltaico', 'rete']);
  assert.deepEqual(f.uscita.rami.map(r => r.id), ['totale']);
});

test('col cloud completo i due rami restano due, anche se il Bluetooth c’e’', () => {
  const f = ramiDellaBluetti(cloud({ uscita_ac_w: 300, uscita_dc_w: 50 }),
                             fonte({ esce_w: 350 }));
  assert.deepEqual(f.uscita.rami.map(r => r.id), ['ac', 'dc']);
  assert.equal(f.uscita.rami[0].watt, 300);
});

test('senza cloud, la figura si disegna col solo Bluetooth', () => {
  // Prima tornava `null` e la figura **spariva dalla pagina**: lo stesso buco
  // di 04eeb93, un piano sotto. Senza cloud collegato i tre numeri li ha la
  // scatoletta, e sono quelli che servono.
  const f = ramiDellaBluetti(null, fonte({ carica: 99, fonte_carica: 'bluetooth',
                                           esce_w: 1207, fonte_esce: 'bluetooth',
                                           entra_w: 0, fonte_entra: 'bluetooth' }));
  assert.ok(f, 'senza cloud la figura non c’e’');
  assert.equal(f.carica, 99);
  assert.deepEqual(f.uscita.rami.map(r => r.id), ['totale']);
  assert.equal(f.uscita.rami[0].watt, 1207);
  assert.equal(f.uscita.rami[0].attivo, true);
});

test('senza cloud e senza Bluetooth non c’e’ niente da disegnare', () => {
  assert.equal(ramiDellaBluetti(null, null), null);
  assert.equal(ramiDellaBluetti(null, fonte({ carica: null, entra_w: null, esce_w: null })), null);
});

test('la carica viene dalla fonte scelta, non dal cloud a prescindere', () => {
  // Il guasto del 21/11 in miniatura: il quadrante del cloud fermo accanto a
  // numeri della scatoletta. I quattro valori della figura devono venire
  // dallo stesso posto da cui li prende la scheda sopra.
  const f = ramiDellaBluetti(cloud({ carica: 73 }), fonte({ carica: 41, fonte_carica: 'bluetooth' }));
  assert.equal(f.carica, 41);
});

test('la scala del ramo unico e’ assoluta, non sul proprio lato', () => {
  // Un ramo solo ha sempre quota uno sul proprio lato: con la scala relativa
  // trecento watt e milleduecento si disegnerebbero identici, cioe' la figura
  // perderebbe proprio la differenza che interessa. E' la stessa ragione di
  // `RIFERIMENTO_USCITA_W` nella figura delle Ective.
  const sottile = ramiDellaBluetti(cloud({ uscita_ac_w: null }),
                                   fonte({ esce_w: 300, fonte_esce: 'bluetooth' }));
  const grosso = ramiDellaBluetti(cloud({ uscita_ac_w: null }),
                                  fonte({ esce_w: RIFERIMENTO_BLUETTI_W, fonte_esce: 'bluetooth' }));
  assert.ok(grosso.uscita.rami[0].spessore > sottile.uscita.rami[0].spessore,
    `milleduecento watt disegnati come trecento: ${grosso.uscita.rami[0].spessore}`);
});

test('un totale sotto soglia e’ rumore, non un ramo che si muove', () => {
  // La Bluetti accesa e ferma dichiara qualche watt. Vale per il totale come
  // per i rami.
  const f = ramiDellaBluetti(cloud({ uscita_ac_w: null }),
                             fonte({ esce_w: SOGLIA_W - 1, fonte_esce: 'bluetooth' }));
  assert.equal(f.uscita.rami[0].attivo, false);
  assert.equal(f.uscita.rami[0].watt, SOGLIA_W - 1, 'il numero si scrive comunque');
});

test('uno zero fresco dal Bluetooth e’ uno zero SPENTO, non un ignoto', () => {
  // `bluetti-bt.js` ha gia' tolto gli zeri vecchi prima di arrivare qui:
  // uno zero che arriva e' uno zero che sappiamo.
  const f = ramiDellaBluetti(cloud({ uscita_ac_w: null }),
                             fonte({ esce_w: 0, fonte_esce: 'bluetooth' }));
  assert.equal(f.uscita.rami[0].watt, 0);
  assert.equal(f.uscita.rami[0].attivo, false);
  assert.notEqual(f.uscita.rami[0].ignoto, true, 'uno zero conosciuto e’ diventato un «non so»');
});

test('se non lo sa nessuno dei due, i rami restano IGNOTI', () => {
  // Il caso che la figura sapeva gia' fare, e che non deve perdere: due rami
  // tratteggiati dicono «non lo so», e non autorizzano nessuna affermazione.
  const f = ramiDellaBluetti(cloud({ uscita_ac_w: null, uscita_dc_w: null }),
                             fonte({ esce_w: null, fonte_esce: null }));
  assert.deepEqual(f.uscita.rami.map(r => r.id), ['ac', 'dc']);
  for (const r of f.uscita.rami) assert.equal(r.ignoto, true);
});

test('senza fonte la figura resta quella di prima', () => {
  // Chi chiama senza il secondo argomento -- e le prove vecchie -- devono
  // vedere il comportamento di sempre.
  const f = ramiDellaBluetti(cloud({ rete_w: 300, uscita_ac_w: 250 }));
  assert.deepEqual(f.entrata.rami.map(r => r.id), ['fotovoltaico', 'rete']);
  assert.deepEqual(f.uscita.rami.map(r => r.id), ['ac', 'dc']);
  assert.equal(f.carica, 73);
});

test('spessore e velocita’ del ramo unico restano nei limiti', () => {
  for (const w of [1e9, -500, Infinity, 0]) {
    const f = ramiDellaBluetti(cloud({ uscita_ac_w: null }),
                               fonte({ esce_w: w, fonte_esce: 'bluetooth' }));
    const r = f.uscita.rami[0];
    assert.ok(r.spessore >= 2 && r.spessore <= 8, `spessore ${r.spessore} per ${w}`);
    if (r.secondi != null) assert.ok(r.secondi >= 0.8 && r.secondi <= 3, `secondi ${r.secondi}`);
  }
});

// ---------------------------------------------------------------------------
// In pagina
// ---------------------------------------------------------------------------

test('la rotta passa alla figura la fonte scelta, non il solo cloud', () => {
  // Trovato guardando, non dalle prove: la riparazione in `flusso.js` non
  // serve a niente se la rotta continua a passare soltanto l'apparecchio del
  // cloud. Era `ramiDellaBluetti((bluetti?.apparecchi || [])[0])`.
  const rotta = readFileSync(new URL('../src/routes/stato.js', import.meta.url), 'utf8');
  assert.match(rotta, /ramiDellaBluetti\([\s\S]{0,120}?fonteBluetti/,
    'la figura riceve ancora soltanto il cloud');
});

test('una colonna con un ramo solo si disegna al centro', () => {
  // Con `CY(i) = 30 + i*52` fisso, un ramo solo finiva in alto e la curva
  // scendeva di sbieco verso il centro: sembrava un ramo mancante accanto a
  // un ramo che non c'era. La y va calcolata sul numero dei rami.
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /const CY = \(n, quanti\)/,
    'la y dei rami della Bluetti non dipende da quanti sono');
});

test('in pagina il ramo unico dichiara di essere letto dalla scatoletta', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /r\.fonte === 'bluetooth'/, 'la figura non legge la fonte del ramo');
});

test('la frase sotto la figura distingue «cloud scollegato» da «campo mancante»', () => {
  // Due cause diverse e due rimedi diversi: col cloud scollegato il tasto per
  // rimediare e' li' sotto, col campo mancante non c'e' niente da fare.
  // Dire «il cloud non manda i rami» mentre il cloud non e' collegato manda a
  // cercare un guasto dove non c'e'.
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /non manda i due rami separati per questo apparecchio/);
  assert.match(app, /senza il cloud di Bluetti collegato i due rami separati non ci sono/);
  assert.match(app, /dati\.bluetti\?\.collegato\s*\n?\s*\? 'il cloud di Bluetti non manda/);
});

// ---------------------------------------------------------------------------
// Lo zero smentito, nella figura
// ---------------------------------------------------------------------------
//
// Il 02/12 a sera il cloud mandava i due rami dell'entrata **completi e a
// zero** mentre entravano 1198 W. Un lato completo bastava a far disegnare i
// due rami, quindi la figura avrebbe mostrato «0 W» e «0 W» anche dopo che la
// scheda sopra aveva gia' corretto il totale a 1198: due risposte diverse alla
// stessa domanda, sulla stessa schermata.
//
// La regola giusta non e' «i rami ci sono tutti», e' **da dove viene il totale
// di questo lato**. Se viene dal cloud, i suoi rami sono quelli che lo
// compongono. Se viene dalla scatoletta, i rami del cloud non c'entrano piu'
// niente: quel lato e' un totale.

test('se il totale del lato viene dalla scatoletta, i rami del cloud non si disegnano', () => {
  const f = ramiDellaBluetti(cloud({ fotovoltaico_w: 0, rete_w: 0 }),
                             fonte({ entra_w: 1198, fonte_entra: 'bluetooth' }));
  assert.deepEqual(f.entrata.rami.map(r => r.id), ['totale']);
  assert.equal(f.entrata.rami[0].watt, 1198);
  assert.equal(f.entrata.rami[0].attivo, true);
});

test('e l’altro lato, che viene dal cloud, resta a due rami', () => {
  const f = ramiDellaBluetti(cloud({ fotovoltaico_w: 0, rete_w: 0,
                                     uscita_ac_w: 300, uscita_dc_w: 20 }),
                             fonte({ entra_w: 1198, fonte_entra: 'bluetooth',
                                     esce_w: 320, fonte_esce: 'cloud' }));
  assert.deepEqual(f.entrata.rami.map(r => r.id), ['totale']);
  assert.deepEqual(f.uscita.rami.map(r => r.id), ['ac', 'dc']);
  assert.equal(f.uscita.rami[0].watt, 300);
});

test('la figura non puo’ dire «non entra niente» quando la scheda dice 1198 W', () => {
  // La prova che chiude il caso: nessun ramo della figura puo' restare a zero
  // mentre il totale scelto per quel lato e' millecento e passa watt.
  const f = ramiDellaBluetti(cloud({ fotovoltaico_w: 0, rete_w: 0 }),
                             fonte({ entra_w: 1198, fonte_entra: 'bluetooth' }));
  assert.ok(f.entrata.rami.some(r => r.attivo),
    'la figura e’ ferma mentre entrano 1198 W');
});
