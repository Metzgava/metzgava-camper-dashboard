// Il ripiego della Bluetti è per campo, e la fonte si dichiara.
//
// Piano: docs/superpowers/plans/2026-11-28-bluetti-via-bluetooth.md
// Disegno: docs/superpowers/specs/2026-11-28-bluetti-via-bluetooth-design.md
//
// Il 02/12/2026 la Bluetti erogava **1207 W** — lo dicevano la sua app e i
// suoi registri — e la pagina non mostrava niente, perché quel numero lo
// legge dal cloud di Bluetti e il cloud non manda `ACLoadAllTotalPower` per
// questo apparecchio. Questo file è la riparazione.
//
// **Il cloud resta primario**, perché sa cose che il Bluetooth non sa: i rami
// della 220 e del 12 V, i comandi, la modalità. Il Bluetooth entra quando il
// cloud tace, serve vecchio, o — come oggi — non manda un campo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scegliFonte, ETA_MASSIMA_BT_MINUTI } from '../src/lib/bluetti-bt.js';

// Il cloud manda **rami**, non totali: fotovoltaico e rete da una parte,
// alternata e continua dall'altra. I due rami ci sono sempre tutti e due,
// perche' e' cosi' che risponde quando risponde.
const cloud = (campi, minuti = 0) => ({
  carica: 57, fotovoltaico_w: 0, rete_w: 0, uscita_ac_w: null, uscita_dc_w: 0,
  ...campi, vecchia: minuti > 0, minuti,
});
const bt = (campi, minuti = 1) => ({
  bt_carica: 69, bt_entra_w: 0, bt_esce_w: 1207, ...campi, minuti,
});

test('col cloud fresco e completo comanda il cloud, e si dice', () => {
  const s = scegliFonte(cloud({ uscita_ac_w: 300 }), bt(), 0);
  assert.equal(s.fonte, 'cloud');
  assert.equal(s.esce_w, 300);
  assert.match(s.perche, /cloud/i);
});

test('il campo che il cloud non manda lo riempie il Bluetooth', () => {
  // **Il caso del 02/12.** Il cloud risponde, manda la carica, e di
  // `ACLoadAllTotalPower` non sa niente. Prima qui non compariva nulla.
  const s = scegliFonte(cloud({ uscita_ac_w: null }), bt({ bt_esce_w: 1207 }), 0);
  assert.equal(s.esce_w, 1207);
  assert.equal(s.fonte_esce, 'bluetooth');
  assert.match(s.perche, /Bluetooth/i);
});

test('il ripiego è per campo: la carica resta quella del cloud', () => {
  // Non si cambia fonte a tutta la scheda per un campo mancante: il cloud
  // sulla carica è fresco e va benissimo.
  const s = scegliFonte(cloud({ carica: 57, uscita_ac_w: null }), bt({ bt_carica: 69 }), 0);
  assert.equal(s.carica, 57);
  assert.equal(s.fonte_carica, 'cloud');
  assert.equal(s.esce_w, 1207);
});

test('col cloud vecchio entra il Bluetooth', () => {
  const s = scegliFonte(cloud({ uscita_ac_w: 300 }, 40), bt({}, 1), 0);
  assert.equal(s.esce_w, 1207);
  assert.equal(s.fonte_esce, 'bluetooth');
});

test('un Bluetooth più vecchio del cloud non lo sostituisce', () => {
  // Il passo a riposo è dieci minuti e gli zeri del cloud si sopprimono a
  // cinque: una lettura Bluetooth può legittimamente essere **più vecchia**
  // di quella che sostituirebbe. Allora non la sostituisce.
  const s = scegliFonte(cloud({ uscita_ac_w: 300 }, 5), bt({}, 20), 0);
  assert.equal(s.esce_w, 300);
  assert.equal(s.fonte_esce, 'cloud');
});

test('oltre la sua età massima il Bluetooth non vale più niente', () => {
  const s = scegliFonte(cloud({ uscita_ac_w: null }), bt({}, ETA_MASSIMA_BT_MINUTI + 5), 0);
  assert.equal(s.esce_w, null);
  assert.notEqual(s.fonte_esce, 'bluetooth');
});

test('uno zero vecchio non si mostra come zero, qualunque sia la fonte', () => {
  // La regola del cloud vale identica per il Bluetooth: uno zero vecchio
  // **non è un valore vecchio, è un'affermazione vecchia**. Un numero grosso
  // con un'età accanto si capisce; uno zero no, perché non sembra una
  // misura, sembra la normalità.
  const s = scegliFonte(null, bt({ bt_esce_w: 0 }, 9), 0);
  assert.equal(s.esce_w, null, 'mostra uno zero di nove minuti fa come «non esce niente»');
});

test('ma uno zero fresco è uno zero, e si mostra', () => {
  const s = scegliFonte(null, bt({ bt_esce_w: 0 }, 1), 0);
  assert.equal(s.esce_w, 0);
});

test('quando sono vecchi tutti e due si mostra il più fresco, con la sua età', () => {
  const s = scegliFonte(cloud({ uscita_ac_w: 300 }, 20), bt({}, 8), 0);
  assert.equal(s.fonte_esce, 'bluetooth');
  assert.equal(s.eta_minuti, 8);
});

test('senza nessuna delle due non si inventa niente', () => {
  const s = scegliFonte(null, null, 0);
  assert.equal(s.fonte, 'nessuna');
  assert.equal(s.carica, null);
  assert.equal(s.esce_w, null);
});

test('una scatoletta vecchia che manda solo «esce» non fa sommare un undefined', () => {
  // Una versione precedente dell'agente può mandare meno grandezze. Quel che
  // non c'è deve restare `null`, non diventare zero: zero è
  // un'affermazione.
  const s = scegliFonte(null, { bt_esce_w: 100, minuti: 1 }, 0);
  assert.equal(s.entra_w, null);
  assert.notEqual(s.entra_w, 0);
  assert.equal(s.esce_w, 100);
});

test('il passaggio di fonte si dichiara, non si fa di nascosto', () => {
  // Un numero senza provenienza su una pagina che ne ha due è il guasto del
  // 21/11 che torna: il quadrante fermo al 100% mentre la Bluetti erogava
  // 400 W, e un conto fatto fra due istanti diversi.
  assert.match(scegliFonte(cloud({ uscita_ac_w: null }), bt(), 0).perche, /Bluetooth/i);
  assert.match(scegliFonte(cloud({ uscita_ac_w: 300 }), bt(), 0).perche, /cloud/i);
});

test('il totale del Bluetooth non si spaccia per il ramo in alternata', () => {
  // **La prova più importante del file.** `bt_esce_w` è il totale che esce;
  // `uscita_ac_w` è il solo ramo in alternata. Metterlo dove è atteso il
  // ramo gonfierebbe `catena` di tutto il 12 V, con un bollino «stima» che
  // nasconde l'errore invece di mostrarlo.
  const s = scegliFonte(cloud({ uscita_ac_w: null }), bt(), 0);
  assert.equal(s.uscita_ac_w ?? null, null,
    'il totale del Bluetooth è finito dove è atteso il ramo in alternata');
});

test('la fonte viaggia in cima alla risposta, dove la pagina la cerca', () => {
  // **Trovato guardando, non dalle prove.** L'avevo messa dentro l'oggetto
  // annidato di `flusso`, e la pagina — che legge `dati.bluetti_fonte` — non
  // la trovava: 432 prove verdi e il riquadro «Esce» ancora vuoto. Le chiavi
  // di primo livello della risposta stanno a quattro spazi, quelle annidate
  // a sei.
  const rotta = readFileSync(new URL('../src/routes/stato.js', import.meta.url), 'utf8');
  assert.match(rotta, /^ {4}bluetti_fonte:/m,
    'bluetti_fonte non e’ una chiave di primo livello: la pagina non la vede');
});

// ---------------------------------------------------------------------------
// Il totale contro il ramo: il verso opposto dello stesso errore
// ---------------------------------------------------------------------------
//
// La revisione del 02/12 l'ha trovato. Stavo attento a che `bt_esce_w` (il
// totale) non finisse dove è atteso `uscita_ac_w` (il solo ramo in
// alternata) — e intanto facevo l'errore specchiato: mettevo il **ramo del
// cloud** dove la scheda mostra il **totale**.

test('col cloud, «Entra» è il totale e non il solo ramo della rete', () => {
  // Sole 300 W, colonnina staccata: la scheda mostrava «Entra 0 W» con
  // «☀️ 300 W» scritto due righe sotto. Uno zero su un cloud sano, senza
  // età e senza badge: si legge come «non entra niente».
  const s = scegliFonte({ carica: 57, fotovoltaico_w: 300, rete_w: 0,
                          uscita_ac_w: 0, uscita_dc_w: 50, minuti: 0 },
                        null, 0);
  assert.equal(s.entra_w, 300, 'mostra il ramo della rete invece del totale');
  assert.equal(s.esce_w, 50, 'mostra il ramo in alternata invece del totale');
});

test('un ramo che manca non fa un totale: il Bluetooth prende il posto', () => {
  // Il caso del 02/12 non deve tornare: `uscita_ac_w` assente e
  // `uscita_dc_w` a 24 non fanno «escono 24 W» mentre ne escono 1207.
  const s = scegliFonte({ carica: 57, uscita_ac_w: null, uscita_dc_w: 24, minuti: 0 },
                        { bt_esce_w: 1207, minuti: 1 }, 0);
  assert.equal(s.esce_w, 1207);
  assert.equal(s.fonte_esce, 'bluetooth');
});

test('il totale del cloud si somma solo se ci sono tutti e due i rami', () => {
  // Un ramo noto e l'altro no non fanno una somma: farebbero un totale piu'
  // piccolo del vero, che e' il verso che tranquillizza.
  const s = scegliFonte({ carica: 57, fotovoltaico_w: 300, rete_w: null, minuti: 0 },
                        null, 0);
  assert.equal(s.entra_w, null);
});
