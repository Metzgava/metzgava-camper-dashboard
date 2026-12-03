// Dove va quel che esce dalla Bluetti: alle Ective, ai consumi del camper, o
// disperso in calore nel caricatore.
//
// **Chiesto dal proprietario il 03/12/2026**, guardando 478 W uscire dalla
// Bluetti: «puoi separare quanto va alle Ective e quanto consuma il camper».
// Il lato uscita mostrava un numero solo, e quel numero sono due cose diverse
// messe insieme -- energia spostata da una batteria all'altra, che si
// ritrovera', ed energia consumata, che e' spesa.
//
// I due lati della figura rispondono a due domande diverse. In entrata: **da
// dove viene**. In uscita, fin qui: **da quale presa esce** (220 V, 12 V), che
// e' quasi sempre una sola e non dice niente. Adesso, quando si puo' sapere:
// **dove va a finire**.
//
// Il conto non e' nuovo: e' `scomposizione` di `travaso.js`, la stessa che
// scrive la riga sotto la figura delle Ective, con le stesse soglie e lo
// stesso rifiuto di scomporre quando il conto non torna.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ramiDellaBluetti } from '../src/lib/flusso.js';

// La Bluetti che erogherebbe 447 W dalla sua batteria: niente in ingresso,
// quindi nessuna colonnina attaccata.
const fonte = { carica: 65, entra_w: 0, esce_w: 447, fonte_entra: 'bt', fonte_esce: 'bt' };
const uscita = (f = fonte, opz = { nelleEctiveW: 199 }) =>
  ramiDellaBluetti(null, f, opz).uscita;
const ids = l => l.rami.map(r => r.id);

test('col travaso in corso il lato uscita si apre in tre rami per destinazione', () => {
  assert.deepEqual(ids(uscita()), ['ective', 'camper', 'dispersi']);
});

test('i numeri: il caso del proprietario', () => {
  // 199 nelle Ective, il caricatore ne tira 227 e ne disperde 28, il resto
  // della presa -- 220 W -- lo stanno prendendo i carichi del camper.
  const w = Object.fromEntries(uscita().rami.map(r => [r.id, Math.round(r.watt)]));
  assert.deepEqual(w, { ective: 199, camper: 220, dispersi: 28 });
});

test('i tre rami sommano esattamente quel che esce', () => {
  // Chi guarda deve poter controllare il conto a occhio: tre numeri e un
  // totale che combacia, o la figura si smentisce da sola.
  const l = uscita();
  assert.equal(Math.round(l.rami.reduce((s, r) => s + r.watt, 0)), 447);
  assert.equal(Math.round(l.totale), 447);
});

test('ogni ramo dichiara quanto e’ certo', () => {
  // Nessuno dei tre e' misurato, e la figura non deve far credere il
  // contrario: due sono sottrazioni, il terzo viene da un rendimento di targa.
  const c = Object.fromEntries(uscita().rami.map(r => [r.id, r.certezza]));
  assert.deepEqual(c, { ective: 'dedotto', camper: 'dedotto', dispersi: 'stima' });
});

// ---------------------------------------------------------------------------
// Quando non si scompone: resta il ramo unico di prima
// ---------------------------------------------------------------------------

const unRamoSolo = l => assert.deepEqual(ids(l), ['totale'],
  'ha scomposto dove non poteva');

test('senza sapere quanto entra nelle Ective non si scompone', () => {
  // E' il numero misurato da cui parte tutto il conto. Senza, «consumi» e
  // «dispersi» sarebbero due invenzioni.
  unRamoSolo(uscita(fonte, { nelleEctiveW: null }));
  unRamoSolo(uscita(fonte, {}));
});

test('con la colonnina attaccata non si scompone', () => {
  // Con la rete in ingresso la 220 la fa la colonnina, e quei watt possono
  // non passare dal caricatore del camper: dire «dispersi nel caricatore»
  // sarebbe raccontare una catena che non esiste. E' la stessa regola di
  // `origineDella220`, con la stessa soglia.
  unRamoSolo(uscita({ ...fonte, entra_w: 1198 }));
});

test('senza sapere cosa entra non si scompone', () => {
  // Non sapere se c'e' la colonnina non e' sapere che non c'e'.
  unRamoSolo(uscita({ ...fonte, entra_w: null }));
});

test('sotto la soglia del travaso non si scompone', () => {
  // Trenta watt alla presa non sono un caricatore che lavora: e' una spia o
  // un telefono sotto carica, e non passano dal caricatore delle servizio.
  unRamoSolo(uscita({ ...fonte, esce_w: 30 }));
});

test('se nelle Ective entra piu’ di quanto possa arrivare, non si scompone', () => {
  // Il caricatore dovrebbe tirare dalla presa piu' di quanto ne esce. Succede
  // col rendimento vero migliore di quello di targa, o con una terza fonte che
  // carica insieme: «consumi: -20 W» farebbe dubitare di tutta la pagina.
  unRamoSolo(uscita(fonte, { nelleEctiveW: 440 }));
});

test('la scomposizione non tocca il resto della figura', () => {
  const con = ramiDellaBluetti(null, fonte, { nelleEctiveW: 199 });
  const senza = ramiDellaBluetti(null, fonte);
  assert.equal(con.carica, senza.carica);
  assert.deepEqual(con.entrata, senza.entrata);
  assert.equal(Math.round(con.uscita.totale), Math.round(senza.uscita.totale));
});

test('su letture delle Ective vecchie non si scompone', () => {
  // La scomposizione mette insieme due misure di due apparecchi diversi:
  // quel che esce dalla Bluetti, fresco, e quel che entra nelle Ective. Se la
  // seconda e' di mezz'ora fa, i consumi del camper sarebbero la differenza
  // fra due istanti lontani -- e il 19/11/2026 una lettura di sei minuti
  // messa accanto a watt freschi aveva gia' prodotto un «esce 0, arriva 201».
  unRamoSolo(uscita(fonte, { nelleEctiveW: 199, minutiEctive: 31 }));
});

test('non sapere l’eta’ delle letture non e’ «vecchio»', () => {
  // Stessa regola del resto della figura: `null` non autorizza a rifiutare
  // piu' di quanto autorizzi ad affermare.
  assert.deepEqual(ids(uscita(fonte, { nelleEctiveW: 199, minutiEctive: null })),
    ['ective', 'camper', 'dispersi']);
  assert.deepEqual(ids(uscita(fonte, { nelleEctiveW: 199, minutiEctive: 29 })),
    ['ective', 'camper', 'dispersi']);
});

// ---------------------------------------------------------------------------
// Il collegamento: senza questo, in pagina non si scompone mai
// ---------------------------------------------------------------------------

test('la rotta passa alla figura quanto entra nelle Ective, e l’eta’ di quel numero', () => {
  // Il conto sta qui dentro e le prove girano qui, ma il numero arriva da
  // `conti.js` attraverso la rotta. Il 02/12/2026 un'intera serata e' andata
  // via su un ramo che non si animava perche' alla figura non arrivava quel
  // che le serviva: la prova del collegamento vale piu' di quanto costa.
  const rotta = readFileSync(new URL('../src/routes/stato.js', import.meta.url), 'utf8');
  const chiamata = rotta.match(/ramiDellaBluetti\([\s\S]{0,600}?\n {4}\)/);
  assert.ok(chiamata, 'non trovo la chiamata a ramiDellaBluetti nella rotta');
  assert.match(chiamata[0], /nelleEctiveW:/, 'la figura non riceve quanto entra nelle Ective');
  assert.match(chiamata[0], /minutiEctive:/, 'la figura non riceve l’eta’ di quel numero');
});

// ---------------------------------------------------------------------------
// Il conto deve tornare **a occhio**, cioe' sui numeri scritti
// ---------------------------------------------------------------------------

test('i tre numeri scritti sommano il totale scritto, senza resti', () => {
  // Visto sulla pagina vera il 03/12/2026: 199 + 219 + 28 = 446, sotto una
  // frase che promette «sommano esattamente quel che esce» di 447. Ogni
  // numero era arrotondato per conto suo, e il resto si perdeva per strada.
  //
  // Non e' un pelo: l'unico modo che ha chi guarda di controllare questa
  // scomposizione e' sommare i tre numeri che vede. Se non torna, la figura
  // si smentisce da sola -- e qui dentro nessuno dei tre e' misurato, quindi
  // quel controllo e' tutta la fiducia che la pagina si merita.
  //
  // 199,12 W nelle Ective sono il caso vero: due batterie a 13,1 V e 7,6 A.
  const l = uscita(fonte, { nelleEctiveW: 199.12 });
  const somma = l.rami.reduce((s, r) => s + r.watt, 0);
  assert.equal(somma, Math.round(l.totale), `i tre fanno ${somma}, il totale dice ${l.totale}`);
  assert.deepEqual(l.rami.map(r => r.watt), l.rami.map(r => Math.round(r.watt)),
    'un numero con la virgola si arrotonda in pagina, e il conto non torna piu’');
});

test('il totale della scomposizione resta quel che esce davvero', () => {
  // Far tornare il conto non autorizza a spostare il totale: resta quel che
  // la Bluetti dice di erogare, arrotondato al watt.
  assert.equal(uscita(fonte, { nelleEctiveW: 199.12 }).totale, 447);
});

test('i nomi dei rami stanno nell’etichetta', () => {
  // L'etichetta ha sessantasei pixel di riquadro, a dieci pixel di carattere:
  // undici lettere stanno, quattordici no. Misurato sulla pagina vera il
  // 03/12/2026, dove «Consumi camper» arrivava a un pixel dal bordo e
  // «Dispersi nel caricatore» usciva del tutto. Il nome per intero lo dice la
  // frase sotto la figura, che ha tutta la riga per se'.
  for (const r of uscita().rami) {
    assert.ok(r.nome.length <= 11, `«${r.nome}» e’ troppo lungo per l’etichetta`);
  }
});
