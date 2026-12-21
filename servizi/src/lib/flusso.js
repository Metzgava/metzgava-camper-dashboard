// Cosa carica le batterie: da quali fonti, quanta corrente, e come va
// disegnato ciascun ramo.
//
// Disegno: docs/superpowers/specs/2026-11-19-flusso-carica-ective-design.md
//
// I numeri non si calcolano qui: arrivano da `conti.js`, che li produce a ogni
// apertura della pagina. Qui si decide soltanto **come si vedono**: quale ramo
// e' attivo, quanto spesso, quanto veloce.
//
// Perche' il conto sta in un file del server e non in `public/app.js`: li' non
// girano prove, e questa e' logica che va tenuta ferma. Un ramo a zero watt che
// si anima direbbe che sta entrando corrente quando non entra. E il ramo
// dedotto che perde il suo bollino direbbe misurato quel che e' una
// sottrazione.

// Lo spessore del ramo, in pixel, e il tempo di un giro dei puntini.
//
// La scala e' sul **totale che entra**, non su una scala assoluta di watt: il
// 19/11/2026 i pannelli davano sei watt sotto la pioggia, e su una scala
// assoluta sarebbero stati un filo immobile. Erano sei watt su sette: quasi
// tutto quel che entrava, e si devono vedere.
import { SOGLIA_W as SOGLIA_TRAVASO_W, SOGLIA_RETE_W, scomposizione } from './travaso.js';

export const SPESSORE = { min: 2, max: 8 };
export const SECONDI = { lento: 3, veloce: 0.8 };

// L'ordine conta: e' l'ordine in cui compaiono in pagina, dall'alto. Il sole
// per primo perche' e' quello che c'e' sempre; la 220 per ultima perche' e'
// quella dedotta.
const FONTI = [
  { id: 'sole', nome: 'Sole', icona: '☀️', campo: 'sole_w', certezza: 'misurato' },
  { id: 'motore', nome: 'Alternatore', icona: '\u{1F501}', campo: 'motore_w', certezza: 'misurato' },
  // Non si misura: e' il totale meno gli altri due. Potrebbe venire da una
  // terza fonte che non vediamo, e la figura non deve dire il contrario.
  { id: 'rete', nome: 'Dalla 220', icona: '\u{1F50C}', campo: 'rete_w', certezza: 'dedotto' },
];

// Sotto questa potenza e' rumore, non un flusso. Non e' inventata qui: sta in
// `app.js` come `VERSO_W`, con la sua ragione -- un apparecchio acceso che non
// fa niente consuma qualche watt, e non e' una scarica. Un ramo che si muove
// per il rumore direbbe che sta succedendo qualcosa quando non succede niente.
//
// Vale per la Bluetti, che dichiara i suoi watt anche da ferma. Non per le
// Ective, dove la corrente in ingresso e' gia' il fatto che interessa.
export const SOGLIA_W = 5;

// Il riferimento dello spessore del ramo in uscita, in watt.
//
// In entrata la scala e' **relativa**: ogni ramo si misura sul totale del
// proprio lato, e sei watt dal sole sotto la pioggia si vedono perche' erano
// quasi tutto quel che entrava. In uscita quella scala non si puo' usare: il
// ramo e' uno solo, la sua quota sul proprio lato e' sempre uno, e trenta watt
// si disegnerebbero identici a trecento -- cioe' la figura perderebbe
// esattamente la differenza che interessa guardare.
//
// Quindi qui la scala e' assoluta, e questo numero e' il suo riferimento: un
// tondo scelto perche' il campo normale si legga bene -- il camper fermo in
// sosta, qualche decina di watt, resta un filo sottile; tutto accesso insieme,
// frigo e Truma e pompa e Starlink, arriva vicino al massimo. Non e' un limite
// e non e' una misura: e' una **scelta di disegno**, e sopra questa soglia il
// tratto non cresce piu' mentre il numero scritto accanto continua a dire la
// verita'.
export const RIFERIMENTO_USCITA_W = 300;

// Le due soglie che decidono se il pacco si puo' chiamare **pieno**.
//
// Disegno: docs/superpowers/specs/2026-11-21-potenza-netta-ective-design.md
//
// Servono tutte e due, e la seconda e' quella che il primo disegno aveva
// mancato. Il 21/11/2026 la pagina scriveva «sono gia' cariche» con i
// quadranti al 95 % e 98 %: la carica, da sola, era la soglia che mancava. Ma
// con la sola carica il conto non sarebbe scattato mai, perche' **un pacco
// davvero pieno non legge zero**: a riposo il proprietario ha misurato -0,29 A
// il 16/11/2026, cioe' circa 3,8 W che escono. Chiedere «esce esattamente
// zero» vuol dire non chiamare mai pieno niente.
//
// `CARICA_PIENA_PCT`: il proprietario ha letto 95 e 98 e non le ha chiamate
// piene. Una LiFePO4 in mantenimento sta sopra il 99 %.
//
// `USCITA_FERMA_W`: sopra i 3,8 W misurati a riposo, e sotto qualunque
// apparecchio vero -- Starlink da solo ne prende diciotto. **Non e'
// `SOGLIA_W`**: quella decide se *animare* un ramo, e qui sopra c'e' scritto
// che per le Ective non vale. Questa decide quale *frase* dire, e sono due
// mestieri diversi.
//
// E non nasconde niente: i watt in uscita restano scritti tali e quali
// accanto al loro ramo. E' solo la parola «piene» che tollera i quattro watt
// del riposo.
export const CARICA_PIENA_PCT = 99;
export const USCITA_FERMA_W = 6;

// Le stesse di `travaso.js`, e per le stesse ragioni gia' scritte li'. Qui si
// ripetono i nomi e non i numeri: una soglia che vive in due posti con due
// valori diversi e' il modo di far dire a due parti della pagina cose
// contrarie sullo stesso istante.
// `export ... from` rigira il nome a chi importa ma **non** lo porta nello
// scope di questo file: dentro `origineDella220` le soglie erano indefinite, e
// le prove lo hanno preso subito. Si importa e si riesporta.
export { SOGLIA_TRAVASO_W, SOGLIA_RETE_W };

const fra = (v, min, max) => Math.min(max, Math.max(min, v));

// Chi sta facendo la 220 che carica le Ective.
//
// Il ramo si chiamava «Dalla 220» e taceva su chi quella 220 la facesse, e
// sono due situazioni opposte. Dalla **colonnina**: energia che arriva da
// fuori, non costa niente al camper, e intanto si carica anche la Bluetti.
// Dalla **Bluetti**: non e' energia nuova, e' energia spostata da una batteria
// all'altra, e per strada se ne perde un quinto fra inverter e caricatore.
//
// La regola non e' nuova: e' quella di `travaso.js`, «eroga e non riceve», con
// le sue soglie gia' motivate -- sotto i 150 W l'uscita 220 non e' un
// apparecchio che lavora, sopra i 50 W in ingresso c'e' la rete e la corrente
// la paga la colonnina.
//
// Su una lettura vecchia non si attribuisce niente. Il 19/11/2026 una lettura
// di sei minuti fa, messa accanto a watt freschi, aveva gia' prodotto un
// «esce 0, arriva 201»: battezzare la sorgente su un dato vecchio sarebbe lo
// stesso errore, travestito meglio.
function origineDella220(b) {
  if (!b || b.vecchia) return null;
  const rete = numero(b.rete_w) ?? 0;
  const esce = numero(b.uscita_ac_w) ?? 0;
  if (rete >= SOGLIA_RETE_W) return 'colonnina';
  if (esce >= SOGLIA_TRAVASO_W) return 'bluetti';
  return null;
}

const NOME_220 = {
  colonnina: 'Dalla colonnina',
  bluetti: 'Dalla Bluetti',
};

// Come si vede un ramo che porta `watt` su un totale di `totale`. La scala e'
// sempre sul totale del **proprio lato**: trecento watt in uscita e dieci in
// entrata, con una scala sola, farebbero dell'entrata un filo invisibile --
// mentre quei dieci watt sono tutto quel che entra.
function aspetto(watt, totale, soglia = 0) {
  const arrotonda = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;
  const attivo = watt > soglia && totale > 0;
  const quota = attivo ? fra(watt / totale, 0, 1) : 0;
  return {
    attivo,
    spessore: attivo
      ? arrotonda(SPESSORE.min + (SPESSORE.max - SPESSORE.min) * quota)
      : SPESSORE.min,
    secondi: attivo
      ? arrotonda(SECONDI.lento - (SECONDI.lento - SECONDI.veloce) * quota, 2)
      : null,
  };
}

// I due lati della Bluetti: cosa le entra e cosa le esce.
//
// Rispetto alle Ective cambia una cosa, ed e' importante: **tutti e quattro i
// numeri sono misurati**, arrivano dal loro cloud cosi' come sono. Nessun ramo
// dedotto, nessun bollino di stima -- la figura non deve aggiungere incertezza
// dove non ce n'e'.
//
// **Il ramo in continua prende il nome dal cablaggio.** Il Charger del motore
// entra da quella porta, la stessa a cui si attaccherebbero dei pannelli: se
// i pannelli li' non ci sono, quel che entra e' il Charger e si puo' dire con
// un nome. Chi lo sa e' solo chi ha montato i cavi, e lo dichiara nei dati
// fissi dell'Impianto (`pannelli_su_bluetti`).
//
// **Solo un «no» dichiarato fa dire «Charger».** Un dato che manca non e' un
// no: chiamarlo Charger affermerebbe un cablaggio che nessuno ha dichiarato,
// che e' lo stesso errore al contrario.
export function ramiEntrataBluetti(pannelliSuBluetti) {
  const soloCharger = pannelliSuBluetti === 0 || pannelliSuBluetti === false;
  return [
    soloCharger
      ? { id: 'fotovoltaico', nome: 'Dal Charger', icona: '\u2699\uFE0F', campo: 'fotovoltaico_w' }
      : { id: 'fotovoltaico', nome: 'Sole o Charger', icona: '\u2600\uFE0F', campo: 'fotovoltaico_w' },
    { id: 'rete', nome: 'Dalla rete', icona: '\u{1F50C}', campo: 'rete_w' },
  ];
}

const BLUETTI = {
  entrata: ramiEntrataBluetti(null),
  uscita: [
    { id: 'ac', nome: '220 V', icona: '\u{1F50C}', campo: 'uscita_ac_w' },
    { id: 'dc', nome: '12 V', icona: '\u{1F50B}', campo: 'uscita_dc_w' },
  ],
};

// Il ramo unico: quando di un lato non si sanno i rami ma si sa il totale.
//
// Non ha un'icona di ramo perche' non e' un ramo: e' la somma. Il nome lo dice,
// e la pagina gli scrive accanto da dove viene.
const RAMO_TOTALE = { id: 'totale', nome: 'Totale', icona: '\u26A1' };

// I tre rami del lato uscita quando si sa **dove va** quel che esce: alle
// Ective, ai consumi del camper, disperso in calore nel caricatore.
//
// **Chiesto dal proprietario il 03/12/2026**, guardando 478 W uscire dalla
// Bluetti: «puoi separare quanto va alle Ective e quanto consuma il camper».
// Sono due cose opposte messe in un numero solo -- energia spostata da una
// batteria all'altra, che si ritrovera', ed energia spesa.
//
// L'ordine: i due che vengono da una sottrazione prima, la stima per ultima.
// E' la stessa regola di `FONTI`, dove la 220 sta in fondo perche' e' dedotta.
//
// Nessuno dei tre e' misurato, e ognuno lo dichiara. `nelle_ective` e' il
// ramo della 220 della figura delle Ective, che e' il totale meno il sole
// meno l'alternatore; `consumi` e' una seconda sottrazione; `dispersi` viene
// da un rendimento di targa.
const DESTINI = [
  { id: 'ective', nome: 'Alle Ective', icona: '\u{1F50B}', campo: 'nelle_ective', certezza: 'dedotto' },
  { id: 'camper', nome: 'Consumi', icona: '\u{1F3E0}', campo: 'consumi', certezza: 'dedotto' },
  { id: 'dispersi', nome: 'Dispersi', icona: '\u2668\uFE0F', campo: 'dispersi', certezza: 'stima' },
];

// I nomi sono corti perche' stanno in un'etichetta di dieci pixel accanto al
// ramo, con **sessantasei pixel** di riquadro a disposizione: misurato sulla
// pagina vera il 03/12/2026, «Consumi camper» ne prendeva 81 e arrivava a un
// pixel dal bordo, «Dispersi nel caricatore» usciva del tutto. «Consumi» e'
// anche il nome che porta gia' il ramo in uscita della figura delle Ective. Il nome per intero, e il
// metodo con cui ognuno e' stato ricavato, li dice la frase sotto la figura --
// che e' anche il posto giusto, perche' nessuno dei tre e' misurato.

// Il totale di un lato, **solo se lo sappiamo davvero**.
//
// `lato()` somma i rami, e un ramo ignoto vale zero in quella somma: un lato
// tutto tratteggiato torna `totale: 0`. Leggerlo come uno zero qui vorrebbe
// dire prendere «non so se c'e' la colonnina» per «la colonnina non c'e'», e
// scomporre su un'ipotesi.
const noto = l => (l.rami.some(r => r.ignoto) ? null : numero(l.totale));

// Tre interi che sommano **esattamente** `totale`, col metodo del resto piu'
// grande: si arrotonda per difetto, e il resto va a chi aveva la virgola piu'
// alta.
//
// **Visto sulla pagina vera il 03/12/2026**: 199 + 219 + 28 = 446, sotto una
// frase che prometteva 447. Ogni numero era arrotondato per conto suo e il
// resto si perdeva per strada. Non e' un pelo: l'unico modo che ha chi guarda
// di controllare questa scomposizione e' sommare i tre numeri che vede, e qui
// nessuno dei tre e' misurato -- quel controllo e' tutta la fiducia che la
// figura si merita.
//
// Si arrotonda **qui** e non in pagina perche' qui girano le prove, ed e' lo
// stesso principio per cui i conti di questa figura non stanno in `app.js`.
function interiCheSommano(valori, totale) {
  const giu = valori.map(v => Math.floor(v));
  let resto = Math.round(totale) - giu.reduce((a, b) => a + b, 0);
  const perVirgola = valori
    .map((v, i) => [v - Math.floor(v), i])
    .sort((a, b) => b[0] - a[0]);
  for (const [, i] of perVirgola) {
    if (resto <= 0) break;
    giu[i] += 1;
    resto -= 1;
  }
  return giu;
}

/**
 * Il lato uscita scomposto per destinazione, o `null` se non si puo'.
 *
 * Quattro condizioni, e ognuna e' una regola che esiste gia' altrove:
 *
 * - **esce almeno `SOGLIA_TRAVASO_W`**: sotto, alla presa non c'e' un
 *   caricatore che lavora ma una spia o un telefono, e quei watt non passano
 *   dal caricatore delle servizio.
 * - **non entra niente dalla rete**: con la colonnina attaccata la 220 la fa
 *   lei, e quei watt possono non passare dal caricatore del camper. E' la
 *   regola di `origineDella220`, con la stessa soglia.
 * - **si sa quanto entra nelle Ective**: e' il numero da cui parte tutto il
 *   conto.
 * - **il conto torna**: `scomposizione` si rifiuta di produrre un consumo
 *   negativo, e qui un rifiuto vale «non scompongo».
 *
 * E una quinta, che non e' una soglia ma un'eta'. Il conto mette insieme due
 * misure di due apparecchi diversi: quel che esce dalla Bluetti, fresco, e
 * quel che entra nelle Ective. Oltre `FERMA_DOPO_MINUTI` la seconda non
 * racconta piu' lo stesso istante, e «consumi camper» diventerebbe la
 * differenza fra due momenti lontani. Non sapere l'eta' non e' «vecchio»:
 * `null` non autorizza a rifiutare piu' di quanto autorizzi ad affermare.
 */
function latoPerDestinazione(uscitaPresa, entrata, nelleEctiveW, minutiEctive) {
  const esce = noto(uscitaPresa), entra = noto(entrata), nelle = numero(nelleEctiveW);
  if (esce == null || entra == null || nelle == null) return null;
  if (minutiEctive != null && minutiEctive > FERMA_DOPO_MINUTI) return null;
  if (esce < SOGLIA_TRAVASO_W || entra >= SOGLIA_RETE_W) return null;
  const s = scomposizione(esce, nelle);
  if (!s || !s.torna) return null;
  const watt = interiCheSommano(DESTINI.map(d => s[d.campo]), esce);
  return lato(DESTINI.map(({ campo, ...f }, i) => ({ ...f, watt: watt[i] })));
}

function lato(letti) {
  const totale = letti.reduce((s, r) => s + (r.watt > 0 ? r.watt : 0), 0);
  return {
    totale,
    rami: letti.map(r => r.watt == null
      ? { ...r, ignoto: true, attivo: false, spessore: SPESSORE.min, secondi: null }
      : { ...r, ...aspetto(r.watt, totale, SOGLIA_W) }),
  };
}

// Un lato della Bluetti, con il ripiego della scatoletta.
//
// La domanda non e' «il cloud ha i suoi rami», e' **da dove viene il totale di
// questo lato**. Se viene dal cloud, i suoi rami sono esattamente quelli che lo
// compongono. Se viene dalla scatoletta, i rami del cloud non c'entrano piu'
// niente -- e disegnarli comunque metterebbe sulla stessa schermata due
// risposte diverse alla stessa domanda.
//
// Il 02/12/2026 a sera: il cloud mandava `fotovoltaico_w: 0` e `rete_w: 0`,
// completi e freschi, mentre entravano 1198 W dalla colonnina. Un lato
// completo bastava a farli disegnare, e la figura avrebbe scritto «0 W» e
// «0 W» sotto una scheda che aveva gia' corretto il totale a 1198.
//
// Tre esiti, in quest'ordine:
//
// 1. **Il totale del lato viene dal cloud** (o non c'e' nessuna fonte scelta,
//    e allora valgono i rami del cloud) -> due rami, scala relativa sul
//    proprio lato.
// 2. **Il totale lo sa qualcun altro** -> un ramo solo, che dichiara di
//    essere il totale e da dove viene. Mai il totale dentro uno dei due rami:
//    `uscita_ac_w` e' la sola alternata, il totale comprende anche il 12 V, e
//    scriverlo li' direbbe una cosa che non sappiamo.
// 3. **Non lo sa nessuno** -> i rami ignoti di prima, tratteggiati. Un ramo
//    ignoto dice «non lo so» e non autorizza nessuna affermazione.
function latoBluetti(elenco, b, totale, fonteTotale, conFonte) {
  const vuoti = () => elenco.map(({ campo, ...f }) => ({ ...f, watt: null }));
  const letti = b ? elenco.map(({ campo, ...f }) => ({ ...f, watt: numero(b[campo]) })) : null;
  const daCloud = conFonte ? fonteTotale === 'cloud' : letti && letti.every(r => r.watt != null);
  if (daCloud && letti) return lato(letti);

  const t = numero(totale);
  if (t == null) return lato(letti || vuoti());
  return {
    totale: t > 0 ? t : 0,
    rami: [{ ...RAMO_TOTALE, fonte: fonteTotale ?? null, watt: t,
             ...aspetto(t, RIFERIMENTO_BLUETTI_W, SOGLIA_W) }],
  };
}

/**
 * La figura della Bluetti: due ingressi, lei al centro, due uscite.
 *
 * `b` e' l'apparecchio del cloud, `fonte` quel che torna `scegliFonte` in
 * `lib/bluetti-bt.js`: i tre numeri con la fonte di ciascuno.
 *
 * **Quando `fonte` c'e', e' lei l'autorita'**, carica compresa. Il 21/11/2026
 * il quadrante segnava 100% mentre la Bluetti erogava 400 W, perche' un pezzo
 * della pagina leggeva una fonte e un pezzo un'altra. I quattro valori di
 * questa figura devono venire dallo stesso posto da cui li prende la scheda
 * sopra, o la pagina torna a fare conti fra due istanti diversi.
 */
export function ramiDellaBluetti(b, fonte = null,
                                 { nelleEctiveW = null, minutiEctive = null,
                                   pannelliSuBluetti = null } = {}) {
  const carica = fonte ? numero(fonte.carica) : numero(b?.carica);
  const entra = numero(fonte?.entra_w);
  const esce = numero(fonte?.esce_w);
  // Senza cloud **e** senza un numero dalla scatoletta non c'e' niente da
  // disegnare. Prima bastava l'assenza del cloud, e la figura spariva dalla
  // pagina mentre la scatoletta leggeva la Bluetti ogni due minuti: lo stesso
  // buco di 04eeb93, un piano sotto.
  if (!b && carica == null && entra == null && esce == null) return null;
  // I due lati come li si vedrebbe comunque, e **da quelli** si prova la
  // scomposizione: cosi' il conto per destinazione parte esattamente dai
  // numeri che la figura mostra, e non da una seconda strada che potrebbe
  // dire altro. E' la stessa ragione per cui la carica viene da `fonte`.
  const entrata = latoBluetti(ramiEntrataBluetti(pannelliSuBluetti), b, entra, fonte?.fonte_entra, !!fonte);
  const allaPresa = latoBluetti(BLUETTI.uscita, b, esce, fonte?.fonte_esce, !!fonte);
  const perDestinazione = latoPerDestinazione(allaPresa, entrata, nelleEctiveW, minutiEctive);
  return {
    carica,
    entrata,
    // Quando si sa dove va, il lato uscita risponde a quella domanda: «da
    // quale presa esce» e' quasi sempre una sola, e non dice niente.
    uscita: perDestinazione
      ? { ...perDestinazione, fonte: allaPresa.rami[0]?.fonte ?? null, destinazione: true }
      : allaPresa,
  };
}

// `null` quando non si sa, e non zero: prima regola del progetto. `Number(null)`
// fa 0, quindi il controllo va fatto prima della conversione.
function numero(v) {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// `letture` dice se le Ective si stanno leggendo, ed e' necessario perche' il
// totale non basta a distinguere i due casi.
//
// `sommaPos` in conti.js torna **null**, non zero, quando nessun valore e'
// positivo: a camper fermo con le batterie piene il totale e' null esattamente
// come quando le Ective non si leggono affatto. La prima stesura guardava solo
// il totale, e il 19/11/2026 la figura spariva nello stato piu' comune della
// giornata -- confondendo «non entra niente» con «non so niente», che e'
// proprio la distinzione che il resto del progetto tiene separata dappertutto.
// Oltre questa eta' la figura non si anima piu'. Mezz'ora, come per i
// termometri: col passo a due minuti sono quindici letture perse, e uno o due
// giri saltati sono normali.
export const FERMA_DOPO_MINUTI = 30;

export function ramiDellaCarica(fonti, { letture = false, bluetti = null,
                                         minuti = null, consumo = null,
                                         carica = null } = {}) {
  // Un disegno che si muove su dati vecchi mente meglio di un numero fermo: i
  // puntini che scorrono dicono «sta entrando corrente **adesso**» con piu'
  // forza di quanta ne abbia uno zero immobile. Quindi oltre la mezz'ora i
  // rami restano fermi, e i numeri restano scritti -- erano veri, solo di
  // prima: e' l'eta' che va detta, non il valore che va nascosto.
  //
  // Non sapere l'eta' non vuol dire «vecchio»: si continua come prima, o una
  // chiamata che si dimentica di passarla spegnerebbe la figura per sempre.
  const misurato = numero(fonti?.valore);
  // Senza letture delle Ective non c'e' niente da disegnare, e la pagina
  // mostra la spiegazione di cosa manca -- e' il `manca()` di conti.js.
  if (misurato == null && !letture) return null;
  const totale = misurato == null ? 0 : misurato;

  const rami = FONTI.map(({ campo, ...f }) => {
    const watt = numero(fonti[campo]);
    if (watt == null) {
      // Non e' un ramo a zero: e' un ramo di cui non si sa niente. Si disegna
      // diverso e senza numero.
      return { ...f, watt: null, ignoto: true, attivo: false,
        spessore: SPESSORE.min, secondi: null };
    }
    // Una corrente negativa non e' una carica: le batterie si stanno
    // scaricando, il verso e' l'altro, e questa figura mostra solo quel che
    // entra.
    const attivo = watt > 0 && totale > 0;
    // La somma delle parti puo' superare il totale: il totale si misura sulle
    // batterie, le parti su apparecchi diversi, e i tre istanti non
    // coincidono. Senza il limite ne uscirebbe un ramo da trenta pixel.
    const quota = attivo ? fra(watt / totale, 0, 1) : 0;
    const arrotonda = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;
    return {
      ...f,
      watt,
      attivo,
      spessore: attivo
        ? arrotonda(SPESSORE.min + (SPESSORE.max - SPESSORE.min) * quota)
        : SPESSORE.min,
      secondi: attivo
        ? arrotonda(SECONDI.lento - (SECONDI.lento - SECONDI.veloce) * quota, 2)
        : null,
      // Di cosa e' fatto il buco fra «escono 447 W» e «ne entrano 199»: una
      // parte si disperde in calore nel caricatore, il resto lo stanno
      // consumando il frigo e le luci -- e quelli stanno lavorando, non
      // sprecando.
      //
      // **Solo durante un travaso riconosciuto.** Senza, la 220 potrebbe
      // alimentare un bollitore: quei watt non passano dal caricatore, e dire
      // «56 dispersi» sarebbe inventare una catena che non esiste.
      ...(f.id === 'rete' && bluetti?.travaso && attivo
        ? (() => {
            const s = scomposizione(bluetti.uscita_ac_w, watt);
            return s ? { scomposizione: s } : {};
          })()
        : {}),
    };
  });

  // Una fonte che produce mentre nelle batterie non entra niente: quella
  // corrente non sparisce, va ai consumi del camper. Il numero della fonte
  // resta scritto, il ramo no -- e la pagina puo' dire dove sta andando,
  // invece di lasciare un sei watt senza spiegazione accanto a uno zero.
  //
  // **Ma non basta sapere che va altrove: bisogna sapere perche'.** Fino al
  // 21/11/2026 questo era un booleano e la pagina ne ricavava una frase sola,
  // «sono gia' cariche». Sono due situazioni opposte:
  //
  //   - il pacco e' **pieno** e il caricatore si fa da parte: tutto bene, quei
  //     watt vanno ai consumi e non servivano alle batterie;
  //   - il pacco **si sta scaricando** e le fonti non bastano a coprire i
  //     consumi: il sole paga una parte e il resto lo pagano le batterie, che
  //     si svuotano.
  //
  // Dire la prima mentre succede la seconda e' un errore nel verso ottimista.
  const produce = rami.some(r => (r.watt ?? 0) > 0);
  const nonEntra = totale <= 0;
  const spiegazione = !produce || !nonEntra ? null
    : carica == null || consumo == null ? 'non_so'
      : carica >= CARICA_PIENA_PCT && consumo < USCITA_FERMA_W ? 'piene'
        : 'scarica';

  // Il ramo della 220 dice da dove viene, quando si puo' sapere. La
  // **quantita'** resta una sottrazione: sapere da dove viene non la rende
  // misurata, e il bollino della stima resta.
  const ferma = minuti != null && minuti > FERMA_DOPO_MINUTI;
  if (ferma) {
    for (const r of rami) {
      r.attivo = false;
      r.spessore = SPESSORE.min;
      r.secondi = null;
    }
  }

  const origine = origineDella220(bluetti);
  for (const r of rami) {
    if (r.id !== 'rete') continue;
    r.origine = origine;
    if (origine) r.nome = NOME_220[origine];
    if (origine === 'bluetti') r.travaso = true;
  }

  // L'altro lato della figura: quanto esce dal pacco verso i consumi del
  // camper. **Un ramo solo e senza nome**, perche' si misura il pacco e non i
  // circuiti: i nomi -- frigo, Truma, pompa, luci, Starlink -- arrivano qui
  // dentro soltanto dopo la serata di taratura, misurati uno per volta.
  //
  // Nessuna soglia di rumore, al contrario della Bluetti: a camper fermo il
  // consumo non e' zero, la scatoletta stessa pesa qualche watt, e quel peso e'
  // una misura vera che il progetto calcola altrove (`costo_scatoletta`).
  // Mascherarla sotto una soglia la nasconderebbe.
  const uscita = { totale: consumo == null ? 0 : consumo, rami: [
    consumo == null
      // Non e' un ramo a zero: e' un ramo di cui non si sa niente. Uno zero
      // qui direbbe «non esce niente» mentre invece non lo sappiamo.
      ? { id: 'consumi', nome: 'Consumi camper', icona: '\u{1F3E0}', watt: null,
          ignoto: true, attivo: false, spessore: SPESSORE.min, secondi: null }
      : { id: 'consumi', nome: 'Consumi camper', icona: '\u{1F3E0}', watt: consumo,
          ...aspetto(consumo, RIFERIMENTO_USCITA_W) },
  ] };

  // La regola del fermo vale nei due versi: oltre la mezz'ora i puntini non
  // scorrono piu' da nessuna parte, e i numeri restano scritti con la loro
  // eta'. Un disegno in movimento su dati vecchi mente meglio di un numero
  // fermo, e questo e' vero anche di quel che esce.
  if (ferma) {
    for (const r of uscita.rami) {
      r.attivo = false;
      r.spessore = SPESSORE.min;
      r.secondi = null;
    }
  }

  // Lo stato si da' **anche a figura ferma**, al contrario del vecchio
  // `altrove` che si spegneva: con quello, una pagina ferma ricadeva su
  // «nessuna fonte sta caricando», che e' un'affermazione al presente su
  // letture di un'ora prima. Lo stato dice cos'era; il campo `ferma`, accanto,
  // dice a chi scrive la frase che non la deve mettere al presente.
  // ---- il di piu' delle fonti ----
  //
  // Quel che le fonti danno e nel pacco non entra **non sparisce**: va ai
  // consumi del camper, sullo stesso 12 V. Fino al 21/12/2026 la figura lo
  // lasciava cadere nel vuoto -- quattordici watt dai pannelli scritti
  // accanto a uno zero, senza una linea che dicesse dove andavano -- e il
  // proprietario ha chiesto di disegnarla.
  //
  // **Quale fonte, non si misura.** Sul 12 V la corrente si mescola: sapere
  // che avanzano quattordici watt non dice da quale apparecchio vengano.
  // Quando a produrre e' una fonte sola la risposta e' ovvia ed e' sua, e il
  // ramo parte dalla sua riga; quando sono due, il ramo prende il nome del
  // mucchio e parte dalla colonna. Dire \u00abdal sole\u00bb a motore acceso
  // attribuirebbe al sole watt che potrebbero essere dell'alternatore.
  //
  // Il ramo della 220 resta fuori dal conto: e' lui stesso una differenza
  // (totale meno sole meno alternatore), e per costruzione vale zero proprio
  // quando c'e' un avanzo. Sommarlo sarebbe contare due volte la stessa
  // sottrazione.
  const produttori = rami.filter(r => r.id !== 'rete' && (r.watt ?? 0) > 0);
  const produzione = produttori.reduce((t, r) => t + r.watt, 0);
  // Da un ignoto non si sottrae: `misurato` nullo vuol dire che non si sa
  // quanto entra nel pacco, e un avanzo calcolato di li' sarebbe inventato.
  //
  // La soglia c'e' e serve: questo e' lo scarto fra numeri letti da
  // apparecchi diversi in istanti diversi -- la stessa fragilita' che il
  // ramo della 220 dichiara col suo bollino -- e due watt di differenza sono
  // rumore, non una corrente che va da qualche parte.
  const avanzo = misurato == null ? null : produzione - totale;
  const ai_consumi = avanzo == null || avanzo <= SOGLIA_W ? null : (() => {
    const unico = produttori.length === 1 ? produttori[0] : null;
    return {
      watt: avanzo,
      nome: unico ? `Dal ${unico.id === 'sole' ? 'sole' : 'l\u2019alternatore'}`
        : 'Il di piu\u2019 delle fonti',
      da: unico ? unico.id : null,
      // La certezza e' quella di una sottrazione, come il ramo della 220.
      certezza: 'dedotto',
      // **Scala assoluta, come il ramo in uscita.** Questo ramo e' sempre
      // solo sul suo percorso, quindi la sua quota su un totale sarebbe
      // sempre uno: con la scala relativa quattordici watt si disegnavano
      // come il ramo piu' grosso della figura, accanto a novantadue che ne
      // uscivano sottili. E' la stessa ragione per cui l'uscita usa
      // `RIFERIMENTO_USCITA_W`, e si usa lo stesso riferimento: i due rami
      // arrivano allo stesso nodo e vanno letti l'uno contro l'altro.
      ...(ferma
        ? { attivo: false, spessore: SPESSORE.min, secondi: null }
        : aspetto(avanzo, RIFERIMENTO_USCITA_W)),
    };
  })();

  const fuori = { totale, rami, uscita, spiegazione, ai_consumi };
  if (ferma) fuori.ferma = true;
  return fuori;
}

// Il riferimento dello spessore quando un lato della Bluetti si disegna con un
// **ramo solo**, cioe' quando il cloud non manda i suoi rami e il totale lo sa
// la scatoletta. Un ramo solo ha sempre quota uno sul proprio lato, quindi la
// scala relativa non puo' funzionare: serve una scala assoluta, come
// `RIFERIMENTO_USCITA_W` per le Ective.
//
// Il numero: la Bluetti si muove fra qualche decina di watt a vuoto e i 1733 W
// misurati della Truma in EL2. Millecinquecento tiene dentro il campo che si
// guarda davvero -- la colonnina che carica a ~1200 W resta un ramo grosso, la
// Truma in EL1 a 889 W sta a meta', e qualche decina di watt resta un filo. Non
// e' un limite e non e' una misura: e' una **scelta di disegno**.
export const RIFERIMENTO_BLUETTI_W = 1500;
