// Camper Servizi, la pagina.
//
// Una regola sopra tutte: **un valore che non c'e' si scrive «—»**. Mai zero.
// Su una carica, zero vuol dire scarica, e un cruscotto che mente su quello
// non serve a niente. Per la stessa ragione ogni conto porta la sua bandierina:
// misurato, stima, incompleto.

import { rifondi } from './rifondi.js';
import { istantanea, scorri } from './scorri.js';
import { comprimiNelTesto, raccogliInFondo, riassuntoAttesi, riassuntoCalcolo,
         riassuntoRegistro } from './note.js';
import { frazioneFlusso } from './quadrante.js';

const $ = (s, d = document) => d.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => (v == null || !Number.isFinite(+v) ? '—' : (+v).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d }));
// Il numero sta in un `<span>` suo, con il valore in cifre accanto: cosi'
// `scorri` sa da dove partire e riscrive solo la cifra, lasciando fuori il
// suffisso. Il suffisso resta fuori dal `<span>` di proposito — animare «340»
// e' informazione, animare « W» e' rumore.
const forse = (v, suffisso = '', d = 0) => (v == null
  ? '<span class="vuoto">—</span>'
  : `<span data-num="${v}" data-num-dec="${d}">${num(v, d)}</span>${suffisso}`);
const ora = s => (s ? new Date(s).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '');

let io = null;
let dati = null;

async function api(percorso, opz = {}) {
  const r = await fetch('/api' + percorso, {
    method: opz.method || 'GET',
    headers: opz.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opz.body ? JSON.stringify(opz.body) : undefined,
  });
  const t = await r.text();
  let d = null;
  try { d = JSON.parse(t); } catch { /* risposta non JSON */ }
  if (!r.ok) { const e = new Error(d?.error || `Errore ${r.status}`); e.stato = r.status; e.dato = d; throw e; }
  return d;
}

function brindello(testo) {
  const b = document.createElement('div');
  b.className = 'brindello';
  b.textContent = testo;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 3200);
}

const sicuro = f => async (...a) => { try { await f(...a); } catch (e) { brindello(e.message || 'Qualcosa non ha funzionato'); } };

// ---------- pezzi ----------

// I nomi veri delle voci dell'impianto. In archivio hanno chiavi tecniche
// perche' le usa il codice; qui si leggono come le direbbe una persona.
const ETICHETTE = {
  bluetti_wh: 'Capacità della Bluetti',
  bluetti_carica_ac_w: 'Carica dalla 220',
  charger_w: 'Potenza del Charger 2',
  ective_ah: 'Capacità delle Ective',
  ective_v: 'Tensione del pacco',
  ective_carica_a: 'Caricabatterie delle Ective',
  rendimento_bluetti_ective: 'Rendimento Bluetti → Ective',
  truma_el1_w: 'Truma elettrica, livello 1',
  truma_el2_w: 'Truma elettrica, livello 2',
  rendimento_inverter_bluetti: 'Rendimento dell’inverter',
  consumo_fermo_w: 'Consumo a camper fermo',
  starlink_w: 'Consumo di Starlink',
  scatoletta_w: 'Consumo della scatoletta',
};
// I carichi misurati in taratura non hanno un'etichetta scritta a mano: la
// chiave la genera la taratura stessa, e qui si rimette in italiano.
const etichetta = c => ETICHETTE[c]
  || (/^carico_.+_a$/.test(c)
    ? c.slice(7, -2).replace(/_/g, ' ').replace(/^./, s => s.toUpperCase()) + ' — consumo'
    : c);

const BOLLI = { misurato: 'misurato', stima: 'stima', incompleto: 'incompleto' };

// L'unita' delle righe a due stati dell'Impianto. **E' una copia** di
// `UNITA_SI_NO` in `src/lib/impianto-fissi.js`: la pagina e' servita al
// browser e non puo' importare da `src/`. Le due copie le tiene insieme una
// prova, in test/impianto-si-no.test.js.
const UNITA_SI_NO = 'sì/no';
const bollo = base => `<span class="bollo ${base}">${BOLLI[base] || base}</span>`;

// Da che parte sta andando la Bluetti: entra piu' di quanto esce, o il
// contrario. La soglia di 5 W toglie il rumore attorno allo zero — un
// apparecchio acceso che non fa niente consuma qualche watt, e non e' una
// scarica.
const VERSO_W = 5;

// Una somma che torna **`null` quando non sa niente**, invece di zero.
//
// Un `b.rete_w || 0` su quattro «non so» da' uno zero, e uno zero in pagina
// afferma: «non sta succedendo niente». Da quando `bluetti.js` toglie gli
// zeri vecchi -- oltre cinque minuti una potenza a zero diventa `null` --
// quella somma rimetteva in pagina esattamente l'affermazione appena togliuta.
//
// Se **almeno uno** dei pezzi si conosce, la somma si fa su quelli: e' un
// numero parziale ma vero, e i pezzi stanno scritti sotto, ciascuno col suo
// `—` o col suo valore.
const somma = (...v) => (v.every(x => x == null)
  ? null
  : v.reduce((s, x) => s + (x || 0), 0));

function versoBluetti(b) {
  if (!b) return null;
  const dentro = somma(b.fotovoltaico_w, b.rete_w);
  const fuori = somma(b.uscita_ac_w, b.uscita_dc_w);
  // Senza nessuno dei quattro numeri non c'e' un verso da dichiarare: la
  // lancetta resta ferma e nera, che qui vuol dire «ferma davvero» -- e
  // dichiarare «carica» o «scarica» su niente sarebbe peggio di tacere.
  if (dentro == null && fuori == null) return null;
  const netto = (dentro || 0) - (fuori || 0);
  return netto > VERSO_W ? 'carica' : netto < -VERSO_W ? 'scarica' : null;
}

// ---------- il manometro ----------
//
// Un quadrante con la lancetta, come quelli veri. Non mostra solo a che punto
// sta: mostra **dove stava** poco fa (la tacca chiara) e quindi se sta salendo
// o scendendo. Un numero da solo non lo dice, e il senso di un manometro e'
// proprio vedere la lancetta muoversi.
//
// E' scritto per essere riusato: le Ective useranno questo stesso pezzo
// quando la scatoletta sara' a bordo. Quelle che ancora non parlano si
// disegnano smorzate, senza lancetta: non fingono uno zero.
const ANG = p => 180 - 1.8 * Math.max(0, Math.min(100, p));          // gradi
const PT = (cx, cy, r, g) => [cx + r * Math.cos(g * Math.PI / 180), cy - r * Math.sin(g * Math.PI / 180)];

// `eta`: quanto e' vecchia questa lettura, se e' vecchia. Va **sul quadrante**,
// non solo in una fascia sopra o in una riga sotto.
//
// Il 19/11/2026 il cloud di Bluetti e' stato in avaria due ore. Il quadrante
// segnava 95% -- vero, ma di novanta minuti prima -- e nell'angolo della
// pagina c'era scritto «dal vivo», che parla per tutta la pagina mentre il
// vivo riguarda solo quel che legge la scatoletta. Il proprietario ha detto:
// «vedo dal vivo ma non puo' essere 95%».
//
// Aveva ragione. Un quadrante e' la cosa piu' convincente che ci sia in una
// pagina: la lancetta, il colore, l'arco. Se quel che mostra e' vecchio, deve
// dirlo **li'**, dove si guarda -- non altrove, dove si legge dopo.
// **Al pieno la tendenza non ha niente da dire.** Chiesto il 31/12/2026: il
// quadrante della Bluetti diceva «ferma, negli ultimi 7 h» mentre in camper
// si caricavano le Ective. La riga era vera -- guarda la percentuale di
// carica, e una batteria al 100% non sale -- ma si legge come «non sta
// succedendo niente» proprio mentre succede qualcosa, e manda a cercare un
// guasto che non c'e'. A mezza carica invece «ferma» e' esattamente la
// notizia che si vuole, e li' non si tocca.
const PIENA_PCT = 99;

function manometro({ pct, nome, tendenza = null, atteso = false, perche = '', carica = null, verso = null, eta = null, compatto = false }) {
  const CX = 118, CY = 112, R = 86;
  // La lunghezza dell'arco da 0 a 100: mezzo giro di raggio R. Serve al
  // tratteggio qui sotto, che e' il modo di far scorrere il livello invece di
  // farlo saltare.
  const LUNGO = Math.PI * R;
  const colore = atteso || pct == null ? 'var(--fioco)'
    : pct <= 20 ? 'var(--rosso)' : pct <= 45 ? 'var(--ambra)' : 'var(--verde)';
  // La parte già consumata, in rosso attenuato.
  //
  // Attenuato e non pieno per una ragione che si vede solo provandolo: sotto
  // il 20 % l'arco della carica è **già** rosso pieno, e se anche il consumato
  // lo fosse l'anello diventerebbe tutto dello stesso colore — proprio nel
  // momento in cui serve leggere quanto resta. Così invece il rosso acceso
  // dice «quel che hai» e il rosso smorzato «quel che hai speso».
  //
  // A carica piena non si disegna: un arco di lunghezza zero in SVG può
  // diventare un cerchio intero, cioè un anello tutto rosso su una batteria
  // carica. Il contrario di quel che deve dire.
  const arco = (da, a, raggio) => {
    const [x1, y1] = PT(CX, CY, raggio, ANG(da));
    const [x2, y2] = PT(CX, CY, raggio, ANG(a));
    return `M${x1.toFixed(1)},${y1.toFixed(1)} A${raggio},${raggio} 0 0 1 ${x2.toFixed(1)},${y2.toFixed(1)}`;
  };
  const tacche = [0, 25, 50, 75, 100].map(v => {
    const [x1, y1] = PT(CX, CY, R + 4, ANG(v));
    const [x2, y2] = PT(CX, CY, R - 9, ANG(v));
    const [tx, ty] = PT(CX, CY, R + 17, ANG(v));
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--bordo)" stroke-width="2"/>
      ${compatto ? '' : `<text x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="var(--fioco)">${v}</text>`}`;
  }).join('');

  // da dove veniva: la tacca chiara, che e' il «progresso»
  const partenza = tendenza && tendenza.da != null && Math.abs(tendenza.a - tendenza.da) >= 1 ? tendenza.da : null;
  const scia = partenza == null ? '' :
    `<path d="${arco(Math.min(partenza, pct), Math.max(partenza, pct), R - 26)}" stroke="${colore}" stroke-opacity=".32" stroke-width="9" fill="none" stroke-linecap="round"/>`;

  // La lancetta dice anche **da che parte sta andando**, con il colore e con un
  // tremolio appena percettibile. Due sensi invece di uno: il colore si legge
  // da fermo e a colpo d'occhio, il movimento si vede con la coda dell'occhio
  // senza guardare. Ferma e nera vuol dire ferma davvero.
  //
  // Il tremolio e' mezzo grado scarso e dura un secondo e mezzo: deve dire
  // «questa si sta muovendo», non chiedere attenzione. Chi ha chiesto meno
  // animazioni al sistema non lo vede affatto.
  // Con una lettura vecchia la lancetta non ha piu' un verso da dichiarare:
  // quel che diceva e' di prima. Si smorza invece di affermare.
  const coloreLancetta = eta ? 'var(--fioco)'
    : verso === 'carica' ? 'var(--verde)' : verso === 'scarica' ? 'var(--ambra)' : 'var(--testo)';
  // La lancetta si disegna **sempre allo zero** e ci si arriva ruotandola.
  //
  // Prima il suo tracciato si ricalcolava a ogni giro: tre punti nuovi, un
  // `path` nuovo, e la lancetta si teletrasportava da una lettura all'altra.
  // Un tracciato che cambia non e' interpolabile; una rotazione si'. Disegnata
  // una volta allo zero — cioe' puntata a sinistra — ogni carica e' quella
  // stessa figura girata di 1,8 gradi per punto, e il CSS ci arriva scorrendo.
  //
  // Due gruppi annidati e non uno: il tremolio di `.lancetta` e' un'animazione
  // su `transform`, e un'animazione vince sullo stile scritto a mano. Messi
  // sullo stesso elemento, la posizione sparirebbe e la lancetta tremerebbe
  // ferma sullo zero. Fuori la posizione, dentro il tremolio.
  let lancetta = '';
  if (!atteso && pct != null) {
    const [nx, ny] = PT(CX, CY, R - 20, ANG(0));
    const [bx1, by1] = PT(CX, CY, 9, ANG(0) + 90);
    const [bx2, by2] = PT(CX, CY, 9, ANG(0) - 90);
    const gradi = (1.8 * Math.max(0, Math.min(100, pct))).toFixed(2);
    lancetta = `<g class="lancetta-quadro" style="transform:rotate(${gradi}deg)">
      <g class="lancetta${verso ? ' muove' : ''}">
      <path d="M${bx1.toFixed(1)},${by1.toFixed(1)} L${nx.toFixed(1)},${ny.toFixed(1)} L${bx2.toFixed(1)},${by2.toFixed(1)} Z" fill="${coloreLancetta}"/>
      <circle cx="${CX}" cy="${CY}" r="7" fill="${coloreLancetta}"/><circle cx="${CX}" cy="${CY}" r="3" fill="var(--carta)"/></g></g>`;
  }

  const riga = eta
    ? `<div class="perche" style="color:var(--ambra);font-weight:600">\u25cb non e&rsquo; di adesso: ${esc(eta)}</div>`
    : atteso
    ? `<div class="perche">${esc(perche)}</div>`
    : !tendenza || tendenza.nota
      ? `<div class="perche">${esc(tendenza?.nota || '')}</div>`
      : tendenza.verso === 'fermo' && pct != null && pct >= PIENA_PCT
        // Che le entri corrente mentre e' gia' piena e' l'unica cosa che
        // questo riquadro non diceva: vuol dire che la corrente passa senza
        // toccare la batteria, ed e' il motivo per cui la percentuale sta
        // ferma anche mentre il camper consuma.
        ? `<div class="perche">piena${carica ? ' \u00b7 le entra corrente' : ''}</div>`
      : tendenza.verso === 'fermo'
        ? `<div class="perche">\u2192 ferma, negli ultimi ${esc(dilloInOre(tendenza.finestra_ore))}</div>`
        : `<div class="sotto" style="font-weight:600;color:${tendenza.verso === 'sale' ? 'var(--verde)' : 'var(--ambra)'}">
             ${tendenza.verso === 'sale' ? '\u2191' : '\u2193'} ${tendenza.ritmo > 0 ? '+' : '\u2212'}${num(Math.abs(tendenza.ritmo), 1)} % all\u2019ora</div>
           <div class="perche">se continua cos\u00ec, ${tendenza.verso === 'sale' ? 'piena' : 'a zero'} fra <b>${esc(dilloInOre(tendenza.ore_alla_meta))}</b> \u00b7 misurato su ${esc(dilloInOre(tendenza.finestra_ore))}</div>`;

  return `<div style="text-align:center">
    <svg viewBox="0 0 236 182" style="width:100%;max-width:240px;height:auto" aria-label="${esc(nome)} ${pct == null ? 'sconosciuta' : Math.round(pct) + ' per cento'}${verso === 'carica' ? ', in carica' : verso === 'scarica' ? ', in scarica' : ''}">
      <path d="${arco(0, 100, R)}" stroke="var(--bordo)" stroke-width="13" fill="none" stroke-linecap="round"/>
      ${carica && !atteso ? `<path d="${arco(0, 100, R)}" stroke="var(--carica)" stroke-width="20" fill="none" stroke-linecap="round" class="alone"/>` : ''}
      ${/* I due archi sono **lo stesso tracciato intero**, scoperto per la parte
            che serve col tratteggio. Prima erano archi corti, ricalcolati a
            ogni lettura: un `d` nuovo non si interpola, quindi il livello
            scattava. Un `stroke-dashoffset` invece scorre, ed e' una sola
            proprieta' animata — su un telefono vecchio non costa niente.

            E sparisce un caso particolare che era una toppa: un arco di
            lunghezza zero in SVG puo' diventare un cerchio intero, cioe' un
            anello tutto rosso su una batteria carica, e per questo il
            consumato non si disegnava sopra il 99,5 %. Col tratteggio il
            tracciato c'e' sempre e a pieno carico e' solo spostato via. */ ''}
      ${pct != null && !atteso ? `
      <path class="arco-consumato" d="${arco(0, 100, R)}" stroke="var(--consumato)" stroke-width="13" fill="none" stroke-linecap="round"
            stroke-dasharray="${LUNGO.toFixed(1)}" stroke-dashoffset="${(-LUNGO * pct / 100).toFixed(1)}"/>
      <path class="arco-carica" d="${arco(0, 100, R)}" stroke="${colore}" stroke-width="13" fill="none" stroke-linecap="round"
            stroke-dasharray="${LUNGO.toFixed(1)}" stroke-dashoffset="${(LUNGO * (1 - pct / 100)).toFixed(1)}"/>` : ''}
      ${tacche}${scia}${lancetta}
      <text x="${CX}" y="${CY + 34}" text-anchor="middle" font-size="${compatto ? 46 : 34}" font-weight="650" fill="var(--testo)"${pct == null ? '' : ` data-num="${Math.round(pct)}"`}>${pct == null ? '\u2014' : Math.round(pct)}</text>
      <text x="${CX}" y="${CY + 48}" text-anchor="middle" font-size="11" fill="var(--fioco)">${pct == null ? '' : 'per cento'}</text>
      ${/* Le tre righe sotto il perno: numero a CY+34, «per cento» a CY+48,
            contatore a CY+62. Il riquadro deve arrivare oltre l'ultima, o
            l'SVG la taglia senza dire niente: e' successo due volte in
            mezz'ora, con «per cento» e poi col contatore. Alzando una riga,
            alzare anche il viewBox qui sopra. */ ''}
    </svg>
    <div style="font-weight:600;margin-top:2px">${esc(nome)}</div>
    ${carica ? '<div class="carica-chip">\u26a1 in carica</div>' : ''}
    ${riga}
  </div>`;
}

function rigaConto(nome, c) {
  if (!c) return '';
  // Una frase lunga non sta nella colonna del numero: la si mette sotto, dove
  // c'e' spazio per leggerla. Nella colonna resta la cifra, che e' quella che
  // si cerca con l'occhio.
  const breve = c.detto && c.detto.length <= 24 ? c.detto : null;
  const lunga = c.detto && !breve ? c.detto : null;
  const valore = breve
    || (c.valore == null ? '<span class="vuoto">—</span>'
      : `${num(c.valore, Math.abs(c.valore) < 10 ? 2 : 0)}${c.unita && c.unita.length <= 3 ? ' ' + esc(c.unita) : ''}`);
  return `<div class="riga">
    <div class="cresci">
      <div>${esc(nome)} ${bollo(c.base)}</div>
      ${lunga ? `<div style="margin-top:4px;font-weight:600">${esc(lunga)}</div>` : ''}
      <div class="perche">${esc(c.perche || '')}${c.mancano?.length ? ` · manca: <b>${c.mancano.map(x => esc(etichetta(x))).join(', ')}</b>` : ''}</div>
    </div>
    <div class="valore">${valore}</div>
  </div>`;
}

// ---------- le stanze ----------

const STANZE = [
  ['#/adesso', '🔆', 'Adesso'],
  ['#/energia', '🧮', 'Energia'],
  ['#/storia', '📈', 'Storia'],
  ['#/comandi', '🎛️', 'Comandi'],
  ['#/impianto', '🔧', 'Impianto'],
];

// Quanto sono vecchi i dati del camper, in testata.
//
// Qui c'era «letto alle HH:MM», e dietro c'era l'istante in cui il **server**
// aveva composto la risposta: diceva quanto fa avevi ricaricato, e sembrava
// dire quanto erano freschi i numeri sotto. Il 28/11/2026 ha ingannato chi ha
// scritto il codice, che lo stava guardando proprio per sapere se la
// scatoletta mandasse ancora dopo un cambio di SIM: diceva 12:43 ed erano le
// 12:43:59.
//
// E' il verso rassicurante, il piu' pericoloso: un numero fresco accanto a
// un'etichetta che suona come l'eta' del dato non lo mette in dubbio nessuno.
//
// Adesso dice da quanto non parla il camper. Tre stati, perche' sono tre cose
// diverse: fresco, vecchio (e **in ambra**, come la riga dentro il riquadro
// delle batterie), oppure non e' mai arrivato niente -- che non e' «zero
// minuti fa».
const VECCHI_DOPO_MINUTI = 10;

function etaInTestata() {
  const m = dati?.dati_eta_minuti;
  if (m == null) {
    return dati ? '<span style="color:var(--ambra)">nessun dato dal camper</span>' : '';
  }
  if (m <= 3) return 'dati di adesso';
  // `dilloInMinuti` il «fa» ce l'ha gia' dentro, in tutti i suoi rami.
  const detto = `dati di ${dilloInMinuti(m)}`;
  return m >= VECCHI_DOPO_MINUTI
    ? `<span style="color:var(--ambra)">${detto}</span>`
    : detto;
}

// Che codice sta girando in camper.
//
// **Il 02/12/2026 questa fascia e' costata cinque ore.** La scatoletta leggeva
// la Bluetti perfettamente con una copia di `agente.py` precedente alla
// correzione che serviva, e la pagina non aveva modo di dirlo: prove verdi,
// commit in produzione, «dati di adesso». Tutto vero, e il camper girava
// codice di sette ore prima.
//
// **Si tace quando va bene**, e in una pagina che vive di eccezioni e' la
// scelta giusta: una riga verde «tutto a posto» a ogni apertura diventa
// arredamento, e l'arredamento non si legge piu'.
//
// Ma **«non ha ancora bussato» e «ha bussato senza dire niente» sono due cose
// diverse**, e solo la prima e' silenzio. La seconda vuol dire che in camper
// gira una versione precedente a questa funzione -- cioe' esattamente il caso
// per cui tutto questo esiste.
function fasciaCodice() {
  const c = dati?.scatoletta_codice;
  if (!c || c.stato === 'allineata' || c.stato === 'non_so') return '';
  const quali = (c.diversi || []).length
    ? ` I file diversi sono <b>${c.diversi.map(esc).join('</b>, <b>')}</b>.`
    : '';
  const detto = c.stato === 'muta'
    ? 'La scatoletta non dichiara che codice sta eseguendo: in camper gira una versione precedente a questo controllo.'
    : `In camper gira codice diverso da quello pubblicato.${quali}`;
  return `<div class="perche" style="margin:0 12px 10px;text-align:center;color:var(--ambra);
      border:1px solid var(--ambra);border-radius:10px;padding:8px 10px">
    <b>Codice indietro.</b> ${detto}
    I numeri che vedi possono mancare o essere vecchi di versione, anche se la pagina dice «dati di adesso».</div>`;
}

// **Perche'** i numeri sono vecchi, quando il camper lo sa.
//
// Il 29/12/2026 alle 17:40:34 il chip Bluetooth del Raspberry e' andato in
// `hardware error 0x00`; il reset del kernel e' andato in timeout e
// l'adattatore e' rimasto spento. Sono spariti insieme i tre termometri, le
// due Ective e i due Victron -- tutto cio' che passa dalla radio -- mentre la
// Bluetti, che si legge dal cloud, restava fresca. La scatoletta lo sapeva e
// lo scriveva nel suo registro ogni due minuti; qui si vedeva soltanto «dati
// di 14 ore fa», e il guasto e' rimasto in piedi un giorno intero.
//
// Un numero vecchio, da solo, sembra sempre un po' colpa del caso: della rete,
// del telefono, di chi guarda. Un numero vecchio **con il motivo scritto
// accanto** e' una cosa da andare a sistemare.
//
// Si tace quando la radio va, come per il codice: una riga verde a ogni
// apertura diventa arredamento, e l'arredamento non si legge piu'. E si tace
// anche quando non si sa -- subito dopo una ripubblicazione, finche' la
// scatoletta non bussa -- perche' «non so» non e' un guasto.
function fasciaRadio() {
  const r = dati?.scatoletta_radio;
  if (!r || r.stato !== 'spenta') return '';
  // Se non bussa piu', anche questa dichiarazione e' vecchia: parla una voce
  // sola, quella di `fasciaMuta`, e dice la cosa piu' grave.
  const muta = etaContatto(dati?.istantanee);
  if (muta !== null && muta >= MUTA_MINUTI) return '';
  const da = r.dal ? ` dalle <b>${esc(oraBreve(r.dal))}</b>` : '';
  // Che abbia provato a riaccenderla da se' non e' un dettaglio tecnico: dice
  // che la strada facile e' gia' stata tentata, e che tocca andare in camper.
  const provato = r.riaccesa === false
    ? ' Ha provato a riaccenderla da s\u00e9 e non ci \u00e8 riuscita: va riavviata la scatoletta.'
    : '';
  return `<div class="perche" style="margin:0 12px 10px;text-align:center;color:var(--ambra);
      border:1px solid var(--ambra);border-radius:10px;padding:8px 10px">
    <b>La radio del camper non risponde${da}.</b> Termometri, Ective e Victron si leggono
    tutti da l\u00ec: i loro numeri qui sotto sono quelli di prima.${provato}</div>`;
}

// **Quando non sappiamo piu' niente.**
//
// Il 31/12/2026 la scatoletta ha perso il Wi-Fi alle 03:04 e l'ha ripreso
// nove ore dopo. Per tutte e nove ha letto come sempre -- 268 pacchi messi da
// parte, uno ogni due minuti -- ma al server non arrivava niente, e questa
// pagina non ha detto una parola: mostrava i numeri delle tre di notte come
// se fossero di adesso. Il proprietario se n'e' accorto da se', vedendoli
// fermi, e ha perso la mattina a cercare il guasto.
//
// Le altre due fasce parlano **solo se la scatoletta bussa**: quella del
// codice confronta le impronte che dichiara, quella della radio legge il
// blocco che manda. Il silenzio totale non lo dichiarava nessuno -- ed e' il
// piu' grosso dei tre, perche' di tutto il resto non sappiamo piu' niente.
//
// La misura e' l'ultima istantanea **arrivata**: il server la timbra con
// l'ora in cui l'ha ricevuta, quindi la sua eta' e' esattamente da quanto
// non bussa. Si guardano solo le righe che manda lei: un valore scritto a
// mano nell'impianto non dice niente sulla sua salute, e farebbe sembrare
// viva una scatoletta morta.
const MUTA_MINUTI = 15;

function etaContatto(istantanee, adesso = Date.now()) {
  let piuRecente = null;
  for (const r of istantanee || []) {
    const fonte = String(r?.fonte || 'scatoletta');
    if (fonte !== 'scatoletta') continue;
    const t = Date.parse(r?.quando);
    if (!Number.isFinite(t)) continue;
    if (piuRecente === null || t > piuRecente) piuRecente = t;
  }
  if (piuRecente === null) return null;
  return Math.round((adesso - piuRecente) / 60_000);
}

// Quanto dura il silenzio, in italiano. Niente decimali: «9 ore» si legge,
// «8,97 ore» si decifra.
function dettoIlSilenzio(minuti) {
  if (minuti < 60) return `${minuti} minuti`;
  const ore = Math.floor(minuti / 60), resto = minuti % 60;
  const dette = ore === 1 ? '1 ora' : `${ore} ore`;
  return resto ? `${dette} e ${resto === 1 ? '1 minuto' : `${resto} minuti`}` : dette;
}

// **Rossa, non ambra.** Le altre due fasce dicono «questo pezzo non va»; questa
// dice «di tutto quello che vedi non rispondo piu'». E si tace sotto il quarto
// d'ora: bussa ogni due minuti ma un giro puo' durarne tre, e un avviso che
// lampeggia per niente insegna a ignorarlo.
function fasciaMuta(adesso = Date.now()) {
  const minuti = etaContatto(dati?.istantanee, adesso);
  if (minuti === null || minuti < MUTA_MINUTI) return '';
  const ultime = (dati.istantanee || [])
    .filter(r => String(r?.fonte || 'scatoletta') === 'scatoletta')
    .map(r => Date.parse(r?.quando)).filter(Number.isFinite);
  const ora = new Date(Math.max(...ultime))
    .toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return `<div class="perche" style="margin:0 12px 10px;text-align:center;color:var(--rosso);
      border:1px solid var(--rosso);border-radius:10px;padding:8px 10px">
    <b>La scatoletta non si fa sentire da ${esc(dettoIlSilenzio(minuti))}.</b>
    L\u2019ultima notizia \u00e8 delle <b>${esc(ora)}</b>: tutti i numeri di questa pagina sono
    fermi l\u00ec, compresa la Bluetti. Se \u00e8 accesa in camper, le manca la rete:
    va riavviata.</div>`;
}

// L'ora di una dichiarazione della scatoletta, breve. Torna la stringa cosi'
// com'e' se non si lascia leggere: meglio una data strana che un orario
// inventato.
function oraBreve(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso)
    : d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}

// Il guscio: barra, testata, avvisi, e dentro la stanza.
//
// **L'avviso del codice sta solo su Adesso.** Nasce dal 02/12/2026 -- in
// camper girava una versione vecchia e la pagina non aveva modo di dirlo:
// cinque ore di caccia a un guasto gia' corretto -- ma ripeterlo in tutte e
// cinque le stanze lo fa diventare arredamento, e l'arredamento non si legge
// piu'. Adesso e' la pagina che si apre per prima, ed e' da li' che si guarda
// il camper.
//
// **L'avviso della radio invece resta dappertutto**, e non e' incoerenza: il
// codice indietro e' un dubbio sui numeri, la radio spenta e' un guasto in
// corso che sta falsando quelli che hai sotto gli occhi **in questo momento**,
// in qualunque stanza tu sia.
function guscio(dentro) {
  const h = location.hash || '#/adesso';
  const voci = STANZE.map(([v, i, n]) =>
    `<a href="${v}" class="${h.startsWith(v) ? 'qui' : ''}"><b>${i}</b>${n}</a>`).join('');
  return `<div class="guscio">
    <nav class="barra">${voci}</nav>
    <div>
      <header class="testata">
        <img src="icona.svg" alt="">
        <h1>Camper Servizi</h1>
        <div class="quando">${etaInTestata()}
          <span id="conto" data-fermo="1" class="conto" style="margin-left:8px"></span><br>
          <button class="btn piccolo" id="rileggi" style="margin-top:4px">↻ rileggi</button></div>
      </header>
      ${fasciaMuta()}
      ${fasciaRadio()}
      ${h.startsWith('#/adesso') ? fasciaCodice() : ''}
      <main id="vista">${dentro}</main>
    </div>
  </div>`;
}

// La Bluetti quando il cloud non risponde affatto: i tre numeri letti dalla
// scatoletta, con scritto da dove vengono.
//
// Non si disegna il quadrante grande: quello vuole la tendenza e i rami, che
// il Bluetooth non sa dare. Meglio tre numeri veri che una figura con dentro
// dei buchi.
function soloBluetooth(f, err) {
  const w = v => (v == null ? '<span class="vuoto">\u2014</span>' : num(v, 0) + ' W');
  return `<div class="scheda">
    <div class="riga" style="padding-top:0"><div class="cresci">
      <div class="cifra">${f.carica == null ? '<span class="vuoto">\u2014</span>' : num(f.carica, 0) + ' %'}</div>
      <div class="perche">Bluetti, letta dalla scatoletta</div></div></div>
    <div class="griglia stretta">
      <div class="scheda"><div class="eti">Entra</div><div class="cifra">${w(f.entra_w)}</div></div>
      <div class="scheda"><div class="eti">Esce</div><div class="cifra">${w(f.esce_w)}</div></div>
    </div>
    <div class="perche" style="margin-top:8px;color:var(--ambra)">${esc(f.perche)}
      Il cloud di Bluetti non risponde, quindi mancano i rami 220 V e 12 V, la
      modalit\u00e0 e i comandi.</div>
    ${err ? `<div class="perche">Il cloud dice: ${esc(err)}</div>` : ''}
  </div>`;
}

// ---------- le ore sotto un quadrante ----------
//
// Delle due ore della Bluetti si prende la **misurata**, perche' e' l'unico
// tipo che esiste anche per le Ective: due numeri letti insieme a colpo
// d'occhio devono essere ricavati allo stesso modo. Quando manca, qui si
// dice **perche'** -- non si ripiega in silenzio sull'altra, che si calcola
// in un altro modo e darebbe un numero diverso senza avvertire.
function oreSotto(c) {
  if (!c) return '<span class="vuoto">\u2014</span>';
  if (c.valore != null) return esc(dilloInOre(c.valore));
  // **Quel che non e' un numero non si veste da numero.** `.ore-sotto` e'
  // verde, grassetto, 15 px: in una colonna da 115 px una frase vestita cosi'
  // sono tre righe dove si cerca una cifra. La classe `vuoto` la smorza.
  if (c.detto) return `<span class="vuoto">${esc(c.detto)}</span>`;
  const senza = (c.mancano || [])[0];
  return `<span class="vuoto">${senza ? `senza ${esc(senza)}` : '\u2014'}</span>`;
}

// ---------- il quadrante del flusso ----------
//
// Lo zero al centro: a sinistra si carica, a destra si spende. E' l'unico dei
// tre che non misura una riserva ma **una direzione**, ed e' la domanda per
// cui si apre l'app. Il fondo scala e la mappatura stanno in quadrante.js,
// con le prove.
//
// Senza netto **non si disegna uno zero**: un quadrante fermo al centro
// direbbe «non sta succedendo niente», che e' un'altra cosa da «non lo so».
function quadranteFlusso({ watt = null, eta = null } = {}) {
  const CX = 118, CY = 112, R = 86;
  const f = frazioneFlusso(watt);
  const pt = (r, g) => [CX + r * Math.cos(g * Math.PI / 180), CY - r * Math.sin(g * Math.PI / 180)];
  const colore = f == null ? 'var(--fioco)' : watt > 0 ? 'var(--verde)' : watt < 0 ? 'var(--ambra)' : 'var(--fioco)';
  const archi = [[0, 0.5, 'var(--ambra)'], [0.5, 1, 'var(--verde)']].map(([da, a, col]) => {
    const [x1, y1] = pt(R, 180 * da), [x2, y2] = pt(R, 180 * a);
    return `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 0 0 ${x2.toFixed(1)},${y2.toFixed(1)}"
      stroke="${col}" stroke-width="13" fill="none" stroke-linecap="round" opacity="0.28"/>`;
  }).join('');
  const [mx, my] = pt(R + 6, 90), [mx2, my2] = pt(R - 11, 90);
  const centro = `<line x1="${mx.toFixed(1)}" y1="${my.toFixed(1)}" x2="${mx2.toFixed(1)}" y2="${my2.toFixed(1)}" stroke="var(--bordo)" stroke-width="3"/>`;
  // **Si disegna ferma e si ruota.** `x1,y1,x2,y2` non sono proprieta' CSS:
  // una `transition` non le interpola, e la lancetta si teletrasporta a ogni
  // giro invece di muoversi. E' lo stesso inciampo che il manometro qui sopra
  // risolve da tempo nello stesso modo. L'angolo e' negativo perche' nell'SVG
  // le y crescono verso il basso: `f = 1` (si carica) deve finire a sinistra.
  const lancetta = f == null ? '' : (() => {
    const [x, y] = pt(R - 18, 0);
    return `<line class="lancetta-quadro" x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"
      style="transform:rotate(${(-180 * f).toFixed(1)}deg)"
      stroke="var(--testo)" stroke-width="4" stroke-linecap="round"/>`;
  })();
  const cifra = f == null ? '\u2014' : `${watt > 0 ? '+' : ''}${Math.round(watt)}`;
  const parola = f == null ? 'non si sa' : watt > 0 ? 'si riempie' : watt < 0 ? 'si spende' : 'ferma';
  return `<div class="quadrante">
    <svg viewBox="0 0 236 182" style="width:100%;display:block">
      ${archi}${centro}${lancetta}
      <circle cx="${CX}" cy="${CY}" r="6" fill="var(--testo)"/>
      <text x="14" y="${CY + 16}" font-size="11" fill="var(--fioco)">carica</text>
      <text x="222" y="${CY + 16}" font-size="11" fill="var(--fioco)" text-anchor="end">spende</text>
      <text x="${CX}" y="${CY + 48}" text-anchor="middle" font-size="40" font-weight="650" fill="${colore}">${cifra}</text>
      <text x="${CX}" y="${CY + 64}" text-anchor="middle" font-size="11" fill="var(--fioco)">${f == null ? '' : 'W netti'}</text>
    </svg>
    <div style="font-weight:600;margin-top:2px">${esc(parola)}</div>
    ${eta ? `<div class="perche" style="color:var(--ambra)">\u00b7 ${esc(eta)}</div>` : ''}
  </div>`;
}

// ---------- la fascia «In carica» ----------
//
// Una riga per ramo vivo, e sotto una riga piccola che dice **come si sa**.
// Le due riserve non sanno le stesse cose, e la fascia non deve far finta di
// si': sulla Bluetti la 220 e la continua le misura lei; sulle Ective il sole
// e l'alternatore li misura chi li fa, ma la 220 e' un **residuo**, ricavato
// per differenza da quel che entra.
//
// Per questo `rete_w` a `null` **non si scrive**. Uno zero direbbe «la 220
// l'abbiamo esclusa», e non l'abbiamo esclusa: la differenza non si puo'
// fare, e un caricatore da 50 W mentre i consumi ne prendono 100 da li' non
// si vede.
//
// Una riserva che non carica tiene la sua riga e lo dice. Una riga che va e
// viene costringe a ricordarsi che cosa c'era.
//
// `soloCharger` viene dal cablaggio dichiarato nei dati fissi: il nome del
// ramo in continua lo decide quello, non questa funzione.
function fasciaInCarica(conti, b, fonte, soloCharger = false) {
  const c = conti || {}, f = fonte || {};
  const ing = c.ingresso || {}, fe = c.fonti_ective || {};
  const W = v => `${Math.round(v)} W`;
  const riga = (icona, nome, watt, come) => `<div class="riga">
      <div class="cresci"><div class="eti">${icona} ${esc(nome)}</div>
        <div class="perche">${come}</div></div>
      <div class="valore">${esc(W(watt))}</div>
    </div>`;
  const muta = (icona, nome, perche) => `<div class="riga">
      <div class="cresci"><div class="eti">${icona} ${esc(nome)}</div>
        <div class="perche">${esc(perche)}</div></div>
      <div class="valore"><span class="vuoto">non sta caricando</span></div>
    </div>`;

  const reteB = ing.rete_w != null ? ing.rete_w : (b?.rete_w ?? null);
  const contB = ing.continua_w != null ? ing.continua_w : (b?.fotovoltaico_w ?? null);
  const piena = c.alla_piena?.detto
    ? ` \u00b7 piena fra ${esc(c.alla_piena.detto)} ${bollo(c.alla_piena.base || 'incompleto')}`
    : '';
  // **«Piena fra» va sulla prima riga Bluetti che esiste**, non su quella
  // della colonnina. `alla_piena` si calcola su rete + continua: appesa alla
  // sola colonnina, in marcia col Charger che carica spariva dalla pagina --
  // e la barra che e' stata tolta la mostrava in tutti e due i casi.
  let daMettere = piena;
  const prendiPiena = () => { const x = daMettere; daMettere = ''; return x; };
  const bluetti = [
    reteB > 0 ? riga('\u{1F50C}', 'Bluetti \u00b7 dalla colonnina', reteB,
      'misurato dalla Bluetti' + prendiPiena()) : '',
    contB > 0 ? riga('\u2699\uFE0F', soloCharger ? 'Bluetti \u00b7 dal Charger' : 'Bluetti \u00b7 in continua', contB,
      (soloCharger ? 'misurato dalla Bluetti \u00b7 alla Bluetti i pannelli non arrivano'
        : 'misurato dalla Bluetti \u00b7 sole o Charger: non li distingue') + prendiPiena()) : '',
  ].filter(Boolean).join('');
  // **Il totale dalla scatoletta, quando i rami non ci sono.** Col cloud muto
  // la scatoletta legge la Bluetti via Bluetooth: il totale lo sa, i rami no.
  // Dire «non si sa che cosa le entri» mentre la pagina mostra quel totale
  // due centimetri sopra e' dichiarare un'ignoranza che non si ha.
  const entraDallaScatoletta = f?.entra_w;
  const bluettiRighe = bluetti || (entraDallaScatoletta > 0
    ? riga('\u{1F50B}', 'Bluetti \u00b7 in tutto', entraDallaScatoletta,
        'dalla scatoletta: il totale s\u00ec, i rami no' + prendiPiena())
    : reteB == null && contB == null
      ? muta('\u{1F50B}', 'Bluetti', 'senza letture non si sa che cosa le entri')
      : muta('\u{1F50B}', 'Bluetti', 'ne\u2019 dalla colonnina ne\u2019 in continua'));

  // **Una fonte che produce non e' una batteria che carica.** `sole_w` e'
  // quanto danno i pannelli; `valore` e' quanto entra davvero nel pacco.
  // Quando il pacco e' pieno, o si sta scaricando, quella corrente va ai
  // consumi del camper: elencarla qui sotto direbbe che le batterie si
  // riempiono mentre si svuotano. Visto dal proprietario il 21/12/2026, coi
  // pannelli a 14 W e l'animazione -- che aveva ragione -- ferma.
  const entraNelPacco = fe.valore > 0;
  const ective = !entraNelPacco ? '' : [
    fe.sole_w > 0 ? riga('\u2600\uFE0F', 'Ective \u00b7 dal sole', fe.sole_w, 'misurato dal SmartSolar') : '',
    fe.motore_w > 0 ? riga('\u2699\uFE0F', 'Ective \u00b7 dall\u2019Orion', fe.motore_w, 'misurato dall\u2019Orion XS') : '',
    // `null` non si scrive: non e' uno zero, e' una differenza che non si fa.
    fe.rete_w > 0 ? riga('\u{1F50C}', 'Ective \u00b7 dalla 220', fe.rete_w,
      'quel che entra meno sole e alternatore <span class="bollo stima">per differenza</span>') : '',
  ].filter(Boolean).join('');
  // Il numero resta scritto anche quando non carica: farlo sparire
  // lascerebbe a chiedersi se i pannelli siano rotti. Si dice che non sta
  // caricando **e** dove stanno andando quei watt.
  const produzione = [fe.sole_w, fe.motore_w].reduce((t, v) => t + (v > 0 ? v : 0), 0);
  const ectiveRighe = ective || (fe.valore == null
    ? muta('\u{1F50B}', 'Ective', 'le batterie parlano solo via Bluetooth: serve la scatoletta')
    : produzione > 0
      ? muta('\u{1F50B}', 'Ective', `le fonti danno ${Math.round(produzione)} W, `
          + 'ma nel pacco non entra niente: vanno ai consumi del camper')
      : muta('\u{1F50B}', 'Ective', 'niente entra nel pacco'));

  return `<div class="scheda">
    <div class="titolo" style="margin:0 0 6px">In carica</div>
    ${bluettiRighe}${ectiveRighe}
    ${fe.avviso ? `<div class="perche" style="color:var(--ambra);margin-top:6px">${esc(fe.avviso)}</div>` : ''}
    <div class="nota" style="margin-top:8px">${soloCharger
      ? `Sulla Bluetti il Charger del motore entra dalla porta della continua, e <b>i pannelli li’ non arrivano</b>:
         quel che entra in continua è il Charger, e qui si chiama col suo nome.`
      : `Sulla Bluetti il Charger del motore entra dalla <b>stessa porta</b> dei pannelli:
         «in continua» sono i due insieme e il numero non li distingue. Dirlo è meglio che indovinare.
         Se alla Bluetti i pannelli non arrivano, dillo nei <b>dati fissi dell’Impianto</b> e qui comparirà il Charger.`}</div>
  </div>`;
}

function vistaAdesso() {
  const b = (dati.bluetti?.apparecchi || [])[0];
  const err = dati.bluetti?.errore;
  const c = dati.conti || {};

  // Da dove viene ciascun numero: il cloud quando c'e' ed e' fresco, la
  // scatoletta quando il cloud tace o **non manda un campo**. Il 02/12/2026
  // il cloud rispondeva, mandava la carica, e di `ACLoadAllTotalPower` non
  // sapeva niente: la Bluetti erogava 1207 W e qui non compariva nulla.
  // Vedi src/lib/bluetti-bt.js.
  const f = dati.bluetti_fonte || {};
  const dentro = f.entra_w != null ? f.entra_w
    : b ? somma(b.fotovoltaico_w, b.rete_w) : null;
  const fuori = f.esce_w != null ? f.esce_w
    : b ? somma(b.uscita_ac_w, b.uscita_dc_w) : null;
  // **La provenienza si scrive sempre**, non solo quando e' insolita: dirla
  // nel caso strano e tacere in quello normale lascia credere che il
  // silenzio voglia dire «cloud». E quando il numero non viene dalla strada
  // solita deve saltare all'occhio, su un telefono, in camper.
  const daBt = q => f[q] === 'bluetooth';
  const comeViene = q => daBt(q)
    ? ' <span style="color:var(--ambra);font-weight:600" title="Letto dalla scatoletta via Bluetooth, non dal cloud di Bluetti">· Bluetooth</span>'
    : '';
  // **L'eta' accanto a un numero dev'essere la sua.** La scheda appendeva a
  // tutti e tre i riquadri quella del cloud, anche quando il numero veniva
  // dalla scatoletta: «Esce · 20 minuti · Bluetooth», dove i venti minuti
  // erano di una lettura **scartata**.
  const quantoVecchio = q => (daBt(q)
    ? (f.eta_minuti ? ` <span style="color:var(--ambra);font-weight:600">· ${esc(dilloInMinuti(f.eta_minuti))}</span>` : '')
    : eta);
  // L'eta' va scritta **accanto al numero**, non solo nella fascia sopra. Il
  // 19/11/2026 la Bluetti e' rimasta ferma sei minuti su una lettura presa un
  // istante prima che il 220 venisse acceso: quadrante al 100%, entra 0,
  // esce 0, mentre erogava quattrocento watt. La fascia c'era e lo diceva, ma
  // stava sotto il quadrante -- e un manometro che segna 100% lo credi prima
  // di leggere la riga piccola che lo smentisce.
  const eta = dati.bluetti?.vecchia
    ? ` <span style="color:var(--ambra);font-weight:600">· ${esc(dilloInMinuti(dati.bluetti.minuti))}</span>`
    : '';

  // Anche quando non e' collegata, la Bluetti si disegna come quadrante: cosi'
  // la pagina ha sempre la stessa forma e si capisce a colpo d'occhio che cosa
  // manca. Un apparecchio che compare solo dopo essere stato collegato sembra
  // un apparecchio che non c'e'.
  // **Senza cloud, i numeri della scatoletta vengono prima del cartello.**
  // Visto dal vivo il 02/12/2026: il collegamento era saltato, la scatoletta
  // leggeva la Bluetti ogni due minuti, e la pagina mostrava soltanto il
  // quadrante vuoto con «da collegare». Il numero c'era e non si vedeva --
  // proprio nel caso in cui la riserva serve. Il cartello resta sotto,
  // perche' ricollegare serve davvero: il Bluetooth non da' i rami della
  // 220 e del 12 V, ne' la modalita', ne' i comandi.
  const capo = !dati.bluetti?.collegato
    ? `${f.fonte === 'bluetooth' ? soloBluetooth(f) : ''}
       <div class="scheda">
        <div class="nota" style="margin-top:10px">Serve una volta sola: si apre la pagina di Bluetti, si preme <b>Agree</b>, e a quel punto chiede l’accesso al tuo account. Si entra, e si torna qui da soli.</div>
        <a class="btn primario largo" style="display:block;text-align:center;text-decoration:none;margin-top:12px" href="${esc(dati.collegamento?.indirizzo || '#')}">Collega la Bluetti</a></div>`
    // **Col cloud muto i numeri della scatoletta si vedono lo stesso**, e
    // questo ramo viene **prima** di quello dell'errore: un cloud che lancia
    // e' esattamente il caso in cui la riserva serve. Prima qui c'era solo
    // il cartello dell'errore, e la lettura Bluetooth restava invisibile
    // proprio quando era l'unica che c'era.
    : (!b && f.fonte === 'bluetooth')
      ? soloBluetooth(f, err)
      : err
      ? `<div class="scheda"><div class="avviso">Bluetti: ${esc(err)}</div></div>`
      : !b
        // **Col cloud muto, i numeri della scatoletta si vedono lo stesso.**
        // E' il caso del permesso scaduto in viaggio: quello in cui la
        // riserva serve davvero. Prima qui c'era solo un cartello, e la
        // lettura Bluetooth restava invisibile proprio quando era l'unica
        // che c'era.
        ? (f.fonte === 'bluetooth' ? soloBluetooth(f) :
          `<div class="scheda"><div class="nota">Nessun apparecchio sul conto Bluetti.</div></div>`)
        : `<div class="scheda">
            <div class="riga">
              <div class="cresci"><div class="eti">Autonomia, secondo lei</div>
                <div class="cifra" style="font-size:22px">${b.autonomia_minuti ? esc(dilloInOre(b.autonomia_minuti / 60)) : '<span class="vuoto">—</span>'}</div></div>
              <div style="text-align:right"><div class="eti">Modalità</div>
                <div class="sotto" style="font-size:14px;color:var(--testo)">${esc(b.modalita || '—')}</div></div>
            </div>
            ${b.errore ? `<div class="avviso" style="margin-top:14px">${esc(b.errore)}
              <div class="perche" style="margin-top:8px">Succede dopo un nuovo «Agree»: il permesso torna buono ma
                l’apparecchio resta scollegato da questa app, e il loro cloud smette di mandarne i valori.
                Il tasto qui sotto lo riaggancia senza rifare il collegamento.</div>
              <button class="btn piccolo" id="riassocia" style="margin-top:10px">↺ Riassocia l’apparecchio</button></div>` : ''}
          </div>
          <div class="griglia stretta">
            <div class="scheda"><div class="eti">Entra${quantoVecchio('fonte_entra')}${comeViene('fonte_entra')}</div><div class="cifra">${forse(dentro, ' W')}</div>
              <div class="sotto">☀️ ${forse(b.fotovoltaico_w, ' W')}<br>🔌 ${forse(b.rete_w, ' W')}</div></div>
            <div class="scheda"><div class="eti">Esce${quantoVecchio('fonte_esce')}${comeViene('fonte_esce')}</div><div class="cifra">${forse(fuori, ' W')}</div>
              <div class="sotto">220 V ${forse(b.uscita_ac_w, ' W')}<br>12 V ${forse(b.uscita_dc_w, ' W')}</div></div>
            <div class="scheda"><div class="eti">Carica residua${quantoVecchio('fonte_carica')}${comeViene('fonte_carica')}</div>
              <div class="cifra">${(f.carica != null ? f.carica : b.carica) == null ? '<span class="vuoto">—</span>' : num(f.carica != null ? f.carica : b.carica, 0) + ' %'}</div>
              <div class="sotto">${c.carica_residua?.detto ? esc(c.carica_residua.detto) : '<span class="vuoto">—</span>'}<br>${bollo(c.carica_residua?.base || 'incompleto')}</div></div>
          </div>
          ${!f.perche ? '' : `<div class="perche" style="margin-top:8px${
            f.fonte === 'cloud' ? '' : ';color:var(--ambra)'}">${esc(f.perche)}</div>`}`;

  // Le Ective avranno due manometri come quello della Bluetti. Finche' non
  // parlano si disegnano smorzati e senza lancetta: un quadrante a zero direbbe
  // «scariche», che e' una bugia diversa dal non sapere.
  // Quando la scatoletta sara' a bordo, qui ci saranno le batterie vere: si
  // riconoscono perche' mandano le celle. Finche' non arrivano, due quadranti
  // spenti con i nomi che avranno.
  const vere = (dati.istantanee || []).filter(r => r.dati?.celle_mv || /^NWJ/i.test(r.apparecchio || ''));
  const quadrante = (r, i) => {
    const d = r?.dati || {};
    // Il nome viene dal **numero di serie**, non dal posto in elenco: «Ective
    // 1» era la posizione, e se un giorno l'ordine cambia la 1 diventa la 2
    // senza che nessuno se ne accorga. Le ultime tre cifre -- 310, 323 --
    // stanno scritte sulle batterie e non si spostano. Senza numero resta il
    // ripiego, perche' due quadranti senza nome non si distinguono.
    const sigla = String(r?.apparecchio || '').slice(-3);
    const nome = `Ective ${sigla || i + 1}`;
    const residuoAh = d.capacita_ah != null && d.carica != null ? d.capacita_ah * d.carica / 100 : null;
    // Colonna alta uguale e riquadro spinto in fondo: cosi' i due «carica
    // residua» stanno sulla stessa riga anche quando il testo del ritmo e' piu'
    // lungo da una parte. Due riquadri sfalsati sembrano un errore.
    return `<div style="display:flex;flex-direction:column;height:100%">
      ${manometro({ pct: d.carica ?? null, nome,
        tendenza: r?.tendenza, atteso: !r, perche: 'con la scatoletta',
        // Un filo di corrente positiva e' rumore attorno allo zero, non una
        // carica: sotto i 50 mA non si annuncia niente.
        carica: d.ampere != null && d.ampere > 0.05,
        verso: d.ampere == null ? null : d.ampere > 0.05 ? 'carica' : d.ampere < -0.05 ? 'scarica' : null })}
      <div class="scheda" style="margin:8px 0 0;padding:10px 9px;margin-top:auto">
        <div class="eti">Carica residua</div>
        <div class="cifra" style="font-size:19px">${d.carica == null ? '<span class="vuoto">—</span>' : num(d.carica, 0) + ' %'}</div>
        <div class="sotto" style="font-size:10.5px">${residuoAh == null ? '<span class="vuoto">—</span>' : num(residuoAh, 0) + ' Ah di ' + num(d.capacita_ah, 0)}${d.volt != null ? `<br>${num(d.volt, 2)} V · ${d.ampere > 0 ? '+' : ''}${num(d.ampere, 2)} A` : ''}</div>
      </div></div>`;
  };
  // Quanto esce dal pacco, e per quanto. Finche' le batterie non parlavano,
  // questo riquadro era una promessa scritta; da quando parlano e' un numero.
  //
  // Zero si scrive **«niente esce»**, non «0 W»: un riquadro che ripete zero
  // tutto il giorno insegna a non guardarlo. E non e' nemmeno «—», che qui
  // vorrebbe dire «non lo so» mentre lo si sa benissimo.
  const uscita = () => {
    const c = dati.conti || {};
    const e = c.consumo_ective || {};
    const t = c.tempo_residuo_ective || {};
    const quanto = e.valore == null ? '<span class="vuoto">\u2014</span>'
      : e.valore === 0 ? 'niente esce'
      : forse(e.valore, ' W');
    // La ripartizione fra le due batterie **non** si ripete qui: sta gia' nei
    // due quadranti qui sopra, «13,08 V - -8,40 A» sotto ciascuno. Scriverla
    // di nuovo costava tre righe di numeri di serie su un telefono, per dire
    // una cosa che si legge due centimetri piu' in alto. Resta nel `perche`
    // del conto, che e' il verbale e va dove vanno i dati; qui va solo quel
    // che non c'e' altrove.
    return `<div class="riga" style="margin-top:8px">
        <div class="cresci"><div class="eti">Esce adesso</div>
          ${e.ampere ? `<div class="perche">${num(e.ampere, 1)} A dal pacco, fra le due</div>` : ''}</div>
        <div class="valore">${quanto} ${bollo(e.base || 'incompleto')}</div>
      </div>
      <div class="riga">
        <div class="cresci"><div class="eti">Quanto durano</div>
          <div class="perche">${esc(t.perche || '')}</div></div>
        <div class="valore">${t.detto ? esc(t.detto) : '<span class="vuoto">\u2014</span>'} ${bollo(t.base || 'incompleto')}</div>
      </div>
      ${e.avviso ? `<div class="perche" style="margin-top:6px;color:var(--ambra)">${esc(e.avviso)}</div>` : ''}
      ${e.vecchia ? `<div class="perche" style="text-align:center;margin-top:6px;color:var(--ambra)">Non &egrave; di adesso: l&rsquo;ultima lettura delle batterie &egrave; di <b>${esc(dilloInMinuti(e.eta_minuti))}</b>. Il numero era vero, ma di allora.</div>` : ''}`;
  };

  const ective = `<div class="scheda">
      <div class="griglia" style="grid-template-columns:1fr 1fr">
        ${quadrante(vere[0], 0)}
        ${quadrante(vere[1], 1)}
      </div>
      ${vere.length ? uscita() : `<div class="riga" style="margin-top:8px">
        <div class="cresci"><div class="eti">Quanto durano</div>
          <div class="perche">${esc(dati.conti?.tempo_residuo_ective?.perche || '')}</div></div>
        <div class="valore"><span class="vuoto">—</span></div>
      </div>
      <div class="perche" style="text-align:center;margin-top:6px">Stesso quadrante della Bluetti, stessa lancetta: appena il Raspberry sarà a bordo si accendono.</div>`}
    </div>`;

  // Nessun filtro qui: il server manda solo chi e' ancora atteso davvero,
  // riconoscendo chi ha cominciato a parlare. Prima c'era un
  // `a.id !== 'ective'` scritto a mano, e SmartSolar e Orion no.
  // Due condizioni diverse, scritte diverse. Chi non ha parlato mai e' un
  // lavoro da fare, e porta la spiegazione di cosa manca. Chi ha parlato e ora
  // tace e' un guasto o una distanza, e quel che serve sapere e' **da quanto**:
  // dieci minuti sono un collegamento che non si e' agganciato, dieci ore sono
  // la scatoletta spenta.
  //
  // Fino al 19/11/2026 erano la stessa riga, e diceva «arriveranno qui quando
  // la scatoletta sara' a bordo» -- falso da quando la scatoletta e' a bordo.
  const attesi = (dati.attesi || []).map(a => `<div class="scheda atteso">
      <div class="riga" style="border:0;padding:0">
        <div class="cresci"><div class="cifra">${a.icona} ${esc(a.nome)}</div>
          ${a.tace_da_minuti == null
            ? `<div class="perche">${esc(a.perche)}</div>
               <div class="perche">Dirà: ${esc(a.cosa)}</div>`
            : `<div class="perche" style="color:var(--ambra)">Ha parlato, e tace da <b>${esc(dilloInMinuti(a.tace_da_minuti))}</b></div>
               <div class="perche">Non mostro i suoi ultimi numeri: a questa distanza di tempo sarebbero una fotografia vecchia spacciata per adesso.</div>`}
        </div>
      </div></div>`).join('');

  // ---------- il primo schermo ----------
  //
  // Tre quadranti in fila, e sotto ciascuno le **sue** ore. Prima qui c'era
  // un manometro solo -- la Bluetti -- e le Ective, che fanno camminare il
  // camper, stavano sotto la piega: per vedere il loro 65 % bisognava
  // scorrere, in piazzola, al buio.
  //
  // La carica del pacco e' una **media semplice** delle batterie che hanno
  // risposto: con una sola viva e' la percentuale di quella. Il numero si
  // mostra -- e' l'unico che c'e' -- ma l'avviso che lo qualifica sale qui,
  // adesso che e' la seconda cosa piu' grande dello schermo.
  const ce = c.consumo_ective || {};
  const trittico = `<div class="trittico">
    <div>${manometro({ pct: f.carica != null ? f.carica : (b?.carica ?? null),
      // Una Bluetti spenta deve dirlo accanto alla sua percentuale: mostrarla
      // viva e' la direzione che tranquillizza. Lo diceva il manometro grande
      // che stava qui prima.
      nome: 'Bluetti' + (b?.in_linea === false ? ' \u00b7 spenta' : ''),
      atteso: !b && f.carica == null, perche: 'da collegare',
      tendenza: b?.tendenza, compatto: true,
      eta: dati.bluetti?.vecchia ? dilloInMinuti(dati.bluetti.minuti) : null,
      carica: (c.ingresso?.valore || 0) > 0, verso: versoBluetti(b) })}
      <div class="ore-sotto">${oreSotto(c.tempo_residuo_bluetti_misurato)}</div></div>
    <div>${manometro({ pct: ce.carica_pacco ?? null,
      nome: 'Ective', atteso: ce.carica_pacco == null, perche: 'con la scatoletta',
      compatto: true,
      // La regola e' di `manometro` stesso: se quel che mostra e' vecchio,
      // deve dirlo **li'**, dove si guarda. Vale per tutte e due le riserve:
      // l'avviso delle Ective esiste ancora, ma e' sceso sotto due animazioni.
      eta: ce.vecchia ? dilloInMinuti(ce.eta_minuti) : null,
      carica: (c.fonti_ective?.valore || 0) > 0,
      verso: ce.valore == null ? null : ce.valore > 0 ? 'scarica' : null })}
      <div class="ore-sotto">${oreSotto(c.tempo_residuo_ective)}</div>
      ${ce.avviso ? `<div class="perche" style="color:var(--ambra)">${esc(ce.avviso)}</div>` : ''}</div>
    <div>${quadranteFlusso({ watt: c.netto_camper?.valore ?? null,
      eta: dati.bluetti?.vecchia ? dilloInMinuti(dati.bluetti.minuti) : null })}
      <div class="perche" style="text-align:center">${
        c.netto_camper?.base ? bollo(c.netto_camper.base) + ' ' : ''
        }${esc(c.netto_camper?.perche || (c.netto_camper?.mancano || []).join(', ') || '')}</div></div>
  </div>`;

  return `${dati.bluetti?.vecchia ? fasciaVecchia() : ''}
    ${dati.bluetti?.travaso ? fasciaTravaso() : ''}
    ${trittico}
    ${vistaFlusso()}
    ${vistaFlussoBluetti()}
    ${fasciaInCarica(c, b, f, dati.impianto?.pannelli_su_bluetti?.valore === 0)}
    <div class="titolo">Stazione di accumulo</div>
    ${capo}
    <div class="titolo">Batterie di servizio</div>
    ${ective}
${catena()}
    ${vistaTemperature()}
    ${vistaTelecamere()}
    ${vistaSegnale()}
        ${!(dati.attesi || []).length ? '' : `
    <div class="titolo">${(dati.attesi || []).some(a => a.tace_da_minuti != null) ? 'Apparecchi che non parlano' : 'Non ancora collegati'}</div>
    <details class="scheda" data-chiave="attesi"${apertoSe('attesi')} style="padding:12px 14px">
      <summary style="cursor:pointer">${esc(riassuntoAttesi(dati.attesi))}</summary>
      <div style="margin-top:10px">
        <div class="nota" style="margin-bottom:12px">Questi apparecchi esistono in camper ma qui non ci sono: alcuni non hanno ancora parlato, altri hanno parlato e ora tacciono — e c’è scritto quale dei due. Finché non ci sono, <b>non mostro numeri</b>: un ultimo valore vecchio di ore, messo dove si guarda «adesso», è peggio di una casella vuota.</div>
        ${attesi}
      </div>
    </details>`}`;
}


// ---------- dalla Bluetti alle Ective ----------
//
// Si disegna solo quando c'e' qualcosa da dire: o la Bluetti sta erogando, o
// le Ective stanno ricevendo. Un riquadro che ripete «zero» tutto il giorno
// insegna a non guardarlo, e il giorno che conta non lo guardi.
function catena() {
  const c = dati.conti || {};
  const k = c.catena || {};
  const f = c.fonti_ective || {};
  if (!(Number(k.esce_w) > 0 || Number(f.valore) > 0)) return '';

  const riga = (eti, val, sotto) => `<div class="riga">
      <div class="cresci"><div class="eti">${eti}</div>${sotto ? `<div class="perche">${sotto}</div>` : ''}</div>
      <div class="valore">${val}</div>
    </div>`;

  return `<div class="titolo">Dalla Bluetti alle Ective</div>
    <div class="scheda">
      ${riga('Esce dalla Bluetti', k.esce_w == null ? '<span class="vuoto">—</span>' : num(k.esce_w, 0) + ' W', 'uscita in alternata')}
      ${riga('Arriva alle Ective', f.rete_w == null ? '<span class="vuoto">—</span>' : num(f.rete_w, 0) + ' W', 'solo la parte che viene dalla 220')}
      ${riga('Ne arriva', (k.valore == null ? '<span class="vuoto">—</span>' : num(k.valore, 0) + ' %') + ' ' + bollo(k.base || 'incompleto'), esc(k.perche || ''))}
      ${f.valore != null ? `<div class="perche" style="margin-top:8px">Nelle Ective entrano <b>${num(f.valore, 0)} W</b> in tutto:
        ${forse(f.sole_w, '')} dal sole, ${forse(f.motore_w, '')} dall’alternatore, ${forse(f.rete_w, '')} dalla 220.
        <br>Il ramo della 220 si ottiene <b>per differenza</b>: quando nelle batterie non entra niente, quella differenza non esiste e resta <span class="vuoto">—</span>, non zero.</div>` : ''}
      <div class="nota" style="margin-top:8px">La differenza fra quel che esce e quel che arriva <b>non è solo perdita del caricabatterie</b>:
        sulla 220 c’è attaccato anche il resto del camper. E la parte «dalla 220» si ottiene <b>per differenza</b>,
        togliendo sole e alternatore che si misurano: per questo porta il bollino della stima quando conta davvero.</div>
    </div>`;
}

// ---------- quanto si sente ----------
//
// Serve a una cosa sola: decidere dove sta il Raspberry. Un apparecchio che si
// sente al limite oggi funziona e domani no, e senza guardarlo lo si scopre il
// giorno in cui serviva. Le soglie sono quelle che si usano per il Bluetooth a
// bassa energia: sotto -85 dBm i pacchetti cominciano a perdersi.
const QUANTO = [[-60, 'ottimo', 4], [-75, 'buono', 3], [-85, 'debole', 2], [-999, 'al limite', 1]];

function antenna(rssi) {
  if (rssi == null) return '';
  const [, parola, tacche] = QUANTO.find(([s]) => rssi >= s);
  const barre = [1, 2, 3, 4].map(n =>
    `<span style="display:inline-block;width:3px;height:${3 + n * 2}px;margin-right:1px;vertical-align:bottom;background:${n <= tacche ? 'currentColor' : 'rgba(255,255,255,.18)'}"></span>`).join('');
  return `<span title="${rssi} dBm">${barre} ${parola}</span>`;
}

// Le webcam Blink: lo stato delle batterie, chiesto una volta la settimana.
//
// Settimanale è la domanda, non il messaggio. Se la pagina dicesse lo stato
// solo una volta la settimana, l'informazione sarebbe vecchia fino a sei
// giorni nel momento in cui la guardi. Così invece: si chiede raramente —
// perché ogni interrogazione costa batteria alle telecamere — e si mostra
// sempre, con la data scritta accanto.
//
// Se non c'è nessuna telecamera la scheda non compare. A differenza della
// Bluetti qui non c'è niente da collegare dal telefono: una scheda vuota con
// un invito che non si può seguire darebbe solo fastidio.
function vistaTelecamere() {
  const cam = (dati.istantanee || []).filter(r => r.dati?.tipo === 'telecamera');
  if (!cam.length) return '';

  const batteria = b => b == null ? '<span class="vuoto">—</span>'
    : b === 'ok' ? 'buona' : b === 'low' ? '<b>scarsa</b>' : esc(String(b));

  const quando = cam.map(r => new Date(r.quando).getTime()).sort((a, b) => b - a)[0];
  const giorni = (Date.now() - quando) / 86400000;
  // Oltre due settimane non è più «l'ultima lettura»: è un dato che nessuno
  // sta più aggiornando, e dirlo è l'unica cosa onesta.
  const vecchia = giorni > 14;

  return `<div class="titolo">Webcam</div>
    <div class="scheda">
      <div class="riga" style="margin-bottom:6px">
        <div class="cresci"><div class="eti">Letto ${esc(dataCorta(quando))}</div></div>
        <div style="text-align:right">${bollo(vecchia ? 'incompleto' : 'misurato')}</div>
      </div>
      ${cam.map(r => `<div class="riga">
        <div class="cresci"><div class="eti">${esc(r.dati.nome || r.apparecchio)}</div>
          <div class="perche">${r.dati.temperatura == null ? '' : num(r.dati.temperatura, 1) + ' °C'}</div></div>
        <div style="text-align:right">
          <div class="sotto" style="font-size:14px;color:var(--testo)">${batteria(r.dati.batteria)}${
            r.dati.volt == null ? '' : ` · ${num(r.dati.volt, 2)} V`}</div>
          <div class="perche">${r.dati.segnale == null ? '' : antenna(r.dati.segnale)}</div></div>
      </div>`).join('')}
      ${vecchia ? `<div class="nota" style="margin-top:10px">Nessuna lettura da <b>${esc(dilloInOre(giorni * 24))}</b>: la scatoletta non parla da un po’, o il
        permesso Blink è scaduto. Si rifà con <code>blink-accedi.py</code>, in camper.</div>`
        : '<div class="nota" style="margin-top:10px">Si chiede a Blink una volta la settimana: interrogarle più spesso consuma la loro batteria.</div>'}
    </div>`;
}

// «lunedì 17», che è come si dice una data a voce.
function dataCorta(quando) {
  try {
    return new Date(quando).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' });
  } catch {
    return '—';
  }
}

// ---------- le temperature ----------
//
// I termometri mandano tre cose che cambiano a velocita' diverse: la
// temperatura, che si guarda; l'umidita', che spiega la condensa prima che si
// veda sulle pareti; e la carica della pila, che dice quando cambiarla prima
// che il sensore taccia.
//
// Tre scelte che sembrano dettagli.
//
// 1. **L'eta' della lettura sta accanto al numero, non in fondo alla scheda.**
//    Un termometro che tace da tre ore mostra comunque un numero plausibile --
//    dieci gradi sono dieci gradi -- e nessuno si accorgerebbe che e' la
//    temperatura di stamattina. Sopra la mezz'ora, cioe' sei giri di
//    scatoletta, l'eta' si colora: uno o due giri persi sono normali, sei no.
// 2. **Se l'elenco e' vuoto la sezione non sparisce: spiega.** Sparendo
//    direbbe «non hai termometri», mentre la verita' e' «non sono ancora in
//    elenco», e sono due cose diverse. Il 19/11/2026 la scatoletta sentiva
//    quattro sensori e non ne mandava nessuno, e dalla pagina non si capiva
//    perche'.
// 3. **Niente zero al posto del non so.** Un sensore che non manda la
//    temperatura mostra una lineetta. Zero gradi e' una notizia, non
//    un'assenza di notizie.
// ---------- dentro e fuori dalle batterie ----------
//
// Tre fonti a sinistra, le Ective al centro, quel che esce a destra. Un ramo
// che porta corrente e' verde con i puntini che scorrono nel suo verso: piu'
// spesso e piu' veloce quando i watt sono tanti. Un ramo fermo e' sottile e
// immobile.
//
// I due lati nella stessa figura perche' e' la domanda che il proprietario fa:
// «cosa entra, e cosa e quanto esce». Il numero in uscita c'era gia' -- in una
// riga di testo, in un'altra scheda -- e non si trovava: quel che entra era un
// disegno e quel che esce una nota in fondo, mentre sono due fatti della stessa
// importanza.
//
// **Un ramo solo in uscita, e senza nome.** Si misura il pacco, non i circuiti.
// I nomi dei carichi arrivano qui dentro soltanto dopo la serata di misure.
//
// I conti -- quali rami, quanto spessi, quanto veloci -- li fa il server in
// `lib/flusso.js`, dove ci sono le prove. Qui si disegna e basta.
//
// Tre scelte.
//
// 1. **Il ramo della 220 e' tratteggiato a puntini anche quando e' attivo**, e
//    porta il bollino della stima. Quei watt non si misurano: si ottengono
//    togliendo sole e alternatore dal totale, e potrebbero venire da una terza
//    fonte che non vediamo. Un'animazione uguale su tutti direbbe «so tutto e
//    tutto allo stesso modo», e sarebbe falso.
// 2. **Quando non carica niente la figura non sparisce**: resta grigia e
//    immobile col totale a zero. Sparire direbbe «non lo so», che e' un'altra
//    cosa -- la stessa regola della sezione Temperature.
// 3. **Chi ha chiesto meno animazioni al sistema** non vede scorrere niente:
//    il ramo attivo resta verde e pieno, con una freccia ferma al centro. Si
//    perde il movimento, non l'informazione. Lo fanno gia' l'alone e la
//    lancetta, in stile.css.
// Il cartello che prende il posto di una figura senza dati.
//
// **Non si lascia un buco.** Da quando le due figure stanno sul primo
// schermo, uno spazio vuoto li' e' una domanda senza risposta: chi guarda
// non sa se non entra niente o se non si sa niente, e sono due cose opposte.
function figuraMuta(titolo, perche) {
  return `<div class="titolo">${esc(titolo)}</div>
    <div class="scheda"><div class="perche">${esc(perche)}</div></div>`;
}

function vistaFlusso() {
  const f = dati.flusso;
  // Niente letture delle Ective. **La figura non sparisce**: adesso sta sul
  // primo schermo, e un buco li' e' una domanda senza risposta. Al suo posto
  // una riga che dice che cosa manca.
  if (!f || !Array.isArray(f.rami)) return figuraMuta('Dentro e fuori dalle batterie',
    'Le batterie parlano solo via Bluetooth: serve la scatoletta accesa in camper.');

  // La geometria, in coordinate del disegno (viewBox 304 x 148): a sinistra la
  // colonna delle fonti, poi i rami che convergono, al centro le batterie, e a
  // destra il ramo di quel che esce. I punti di controllo stanno DENTRO il
  // tratto: messi oltre il punto d'arrivo fanno una pancia che si accavalla
  // invece di una convergenza.
  const L = 8, X0 = 96, X1 = 160, X2 = 184, X3 = 254;
  // La quota a cui passa lo scavalco, e l'aria che gli serve sopra la figura.
  // Il viewBox parte da -22 **sempre**, anche quando il ramo non c'e': una
  // figura che cambia altezza quando compare un ramo si muoverebbe sotto gli
  // occhi, e il primo schermo deve stare fermo.
  const SU = -6;
  const CY = n => 28 + n * 44, BY = CY(1);
  const qualcosaCarica = f.rami.some(r => r.attivo);
  // Il lato in uscita lo prepara il server, come quelli in entrata. Il ripiego
  // serve alle pagine aperte prima di questo aggiornamento, che ricevono un
  // `flusso` senza `uscita`: meglio un ramo che dice «non so» che una figura
  // che non si disegna.
  const u = (f.uscita?.rami || [])[0]
    || { watt: null, ignoto: true, attivo: false, spessore: 2, secondi: null };
  const avviso = dati.conti?.consumo_ective?.avviso;

  // Un tratto che scorre: sotto il ramo colorato, sopra i puntini chiari che si
  // muovono. Uno solo per i due versi, perche' e' la stessa figura: un verso
  // disegnato con un'altra mano si leggerebbe come un'altra cosa.
  //
  // Il tratteggio del ramo dedotto e' fatto di punti; quello degli altri di
  // linee. Si distingue anche da fermo, non solo dal movimento.
  const tratto = (via, r) => `<g>
      <path d="${via}" stroke="${r.attivo ? 'var(--verde)' : 'var(--bordo)'}"
        stroke-width="${r.spessore}" fill="none" stroke-linecap="round"
        opacity="${r.attivo ? 1 : (r.ignoto ? .35 : .55)}"
        ${r.ignoto && !r.attivo ? 'stroke-dasharray="3 5"' : ''}/>
      ${r.attivo ? `<path d="${via}" stroke="var(--carta)" stroke-width="${Math.max(1.5, r.spessore - 3)}"
        fill="none" stroke-linecap="round" stroke-dasharray="${r.certezza === 'dedotto' ? '2 7' : '7 7'}"
        class="scorre" style="animation-duration:${r.secondi}s"/>` : ''}
    </g>`;

  // Una curva, non una spezzata: le linee dritte in un disegno di flusso
  // sembrano un circuito, e questo non e' uno schema elettrico.
  const rami = f.rami.map((r, i) => tratto(
    `M${X0},${CY(i)} C${X0 + 26},${CY(i)} ${X1 - 26},${BY} ${X1},${BY}`, r)).join('');
  // **Il di piu' delle fonti, che scavalca le batterie.** Quel che le fonti
  // danno e nel pacco non entra va ai consumi del camper sullo stesso 12 V:
  // fino al 21/12/2026 quei watt restavano scritti accanto a uno zero, senza
  // una linea che dicesse dove andavano.
  //
  // Scavalca **sopra**, e di proposito: una linea che passasse in mezzo
  // sembrerebbe entrare nelle batterie e uscirne, che e' il contrario di
  // quel che dice. Parte dalla riga della fonte quando e' una sola; dalla
  // colonna, a mezza altezza, quando sono due e quale sia non si misura.
  const scavalco = !f.ai_consumi ? '' : (() => {
    const a = f.ai_consumi;
    const y0 = a.da === 'sole' ? CY(0) : a.da === 'motore' ? CY(1) : 50;
    return tratto(`M${X0},${y0} C${X0 + 44},${SU} ${X3 - 44},${SU} ${X3},${BY}`, a);
  })();

  // Quello in uscita e' dritto perche' non deve convergere da nessuna parte:
  // e' un ramo solo, alla stessa altezza del pacco. Una curva inventata qui
  // suggerirebbe una ramificazione che non c'e'.
  const uscita = tratto(`M${X2},${BY} L${X3},${BY}`, u);

  const nodi = f.rami.map((r, i) => {
    const y = CY(i);
    return `<g>
      <text x="${L}" y="${y + 5}" font-size="14">${r.icona}</text>
      <text x="${L + 20}" y="${y - 2}" font-size="10" fill="var(--fioco)">${esc(r.nome)}</text>
      <text x="${L + 20}" y="${y + 11}" font-size="12.5" font-weight="600"
        fill="${r.attivo ? 'var(--verde)' : 'var(--fioco)'}">${
        r.watt == null ? '—' : num(r.watt, 0) + ' W'}</text>
    </g>`;
  }).join('');

  // Zero non e' «non so»: niente in uscita si scrive, `—` e' riservato al non
  // avere letture. E' la regola della casa, qui nel posto dove si guarda.
  const esce = u.watt == null ? '—' : (u.watt === 0 ? 'niente' : num(u.watt, 0) + ' W');
  const voce = [
    qualcosaCarica
      ? 'entra: ' + f.rami.filter(r => r.attivo).map(r => `${r.nome} ${Math.round(r.watt)} watt`).join(', ')
      : 'nessuna fonte sta caricando',
    u.watt == null ? 'quanto esce non si sa'
      : u.watt === 0 ? 'non esce niente' : `escono ${Math.round(u.watt)} watt`,
    f.ai_consumi ? `${f.ai_consumi.nome} ${Math.round(f.ai_consumi.watt)} watt vanno ai consumi senza passare dalle batterie` : '',
  ].filter(Boolean).join('; ');

  return `<div class="titolo">Dentro e fuori dalle batterie</div>
    <div class="scheda">
      <svg viewBox="0 -22 304 170" style="width:100%;max-width:360px;height:auto;display:block;margin:0 auto"
        aria-label="${esc(voce)}">
        ${rami}
        ${scavalco}
        ${uscita}
        ${nodi}
        ${!f.ai_consumi ? '' : `<text x="${(X0 + X3) / 2}" y="-10" text-anchor="middle" font-size="9.5"
          fill="${f.ai_consumi.attivo ? 'var(--verde)' : 'var(--fioco)'}"
          >${esc(f.ai_consumi.nome)} ai consumi \u00b7 ${num(f.ai_consumi.watt, 0)} W</text>`}
        <g text-anchor="middle">
          <text x="172" y="${BY - 12}" font-size="10" fill="var(--fioco)">Ective</text>
          <text x="172" y="${BY + 6}" font-size="16">\u{1F50B}</text>
        </g>
        <g text-anchor="middle">
          <text x="266" y="${BY - 12}" font-size="10" fill="var(--fioco)">Consumi</text>
          <text x="266" y="${BY + 6}" font-size="16">\u{1F3E0}</text>
          <text x="266" y="${BY + 26}" font-size="14" font-weight="700"
            fill="${u.attivo ? 'var(--verde)' : 'var(--fioco)'}">${esce}</text>
        </g>
      </svg>
      ${(() => {
        // Quanto stanno prendendo i carichi del camper. Il ramo di destra
        // mostra quanto esce **dalle batterie**, che e' un'altra cosa: quando
        // il sole copre tutto, dalle batterie non esce niente e quel ramo dice
        // «niente» -- vero, ma si legge come «non consuma nulla».
        //
        // Nessuno misura i consumi: questo numero e' una sottrazione, e porta
        // il suo bollino. Quando non si puo' dedurre (c'e' una fonte che non
        // vediamo) non si scrive uno zero, che direbbe «ho guardato e non
        // consuma niente»: non si scrive niente.
        const cc = dati.conti?.consumi_camper;
        if (!cc || cc.watt == null) return '';
        const esceDalPacco = (f.uscita?.rami || [])[0]?.watt;
        if (!(cc.watt > 0) || cc.watt === esceDalPacco) return '';
        return `<div class="perche" style="text-align:center">\u{1F3E0} I carichi del camper stanno
          prendendo <b>${num(cc.watt, 0)} W</b> <i>(dedotto: nessuno li misura \u2014 si ricava da quel
          che danno le fonti e da quel che passa nelle batterie)</i>.${esceDalPacco === 0
            ? ' Dalle batterie non esce niente: li\u2019 paga tutto il sole.' : ''}</div>`;
      })()}
      ${(() => {
        // Di cosa e' fatto il buco fra «escono 447 W dalla 220» e «ne entrano
        // 199». Sono due cose diverse: una parte si **disperde** in calore nel
        // caricatore e non torna piu', il resto lo stanno **consumando** il
        // frigo e le luci -- e quelli stanno lavorando, non sprecando.
        //
        // Sta sotto il disegno e non dentro: l'SVG ha tre righe gia' fitte.
        const s = (f.rami || []).find(r => r.id === 'rete')?.scomposizione;
        if (!s) return '';
        const w = v => `<b>${num(v, 0)} W</b>`;
        // I dispersi vengono dal rendimento **di targa** del caricatore:
        // nessuno li ha misurati, e la pagina non deve far credere il
        // contrario.
        if (!s.torna) return `<div class="perche" style="text-align:center">\u2668\ufe0f Nelle batterie
          entra pi\u00f9 di quanto possa arrivare dalla presa: il <b>rendimento dichiarato del caricatore
          non torna</b>, oppure sta caricando anche qualcos\u2019altro. Non scompongo, che sarebbe inventare.</div>`;
        return `<div class="perche" style="text-align:center">Dei ${w(s.dispersi + s.consumi + s.nelle_ective)}
          che escono dalla 220: \u2668\ufe0f ${w(s.dispersi)} <b>dispersi</b> in calore nel caricatore
          (<i>stima</i>, dal rendimento di targa) \u00b7 \u{1F3E0} ${w(s.consumi)} <b>consumi e altro</b>
          (<i>per differenza</i>) \u00b7 \u{1F50B} ${w(s.nelle_ective)} <b>nelle Ective</b> (<i>misurato</i>).
          \u00abConsumi e altro\u00bb tiene dentro anche quel che fosse attaccato alla 220 adesso.</div>`;
      })()}
      ${f.ferma ? `<div class="perche" style="text-align:center;color:var(--ambra)">La figura &egrave; <b>ferma</b>: le ultime letture delle batterie sono di un pezzo fa, e far scorrere i puntini su numeri vecchi direbbe che sta entrando corrente adesso.</div>` : ''}
      ${qualcosaCarica ? '' : (() => {
        // Tre frasi per tre stati, e non una per esclusione. Fino al
        // 21/11/2026 qui c'era un `altrove ? A : B`, e la A diceva «sono
        // gia' cariche» ogni volta che non stava entrando corrente -- anche
        // con i quadranti al 95 % e 98 %, cioe' mentre le batterie si
        // svuotavano. Lo stato lo decide `flusso.js`, dove girano le prove.
        if (!f.spiegazione) {
          return `<div class="perche" style="text-align:center">Nessuna fonte sta caricando: non &egrave; un guasto, &egrave; quel che succede a motore spento, senza sole e senza 220.</div>`;
        }
        // A figura ferma il tempo del verbo cambia: lo stato dice cos'era, e
        // affermarlo al presente su letture di un pezzo fa e' la bugia che
        // la fascia qui sopra sta già cercando di evitare.
        const quando = f.ferma ? `<b>All&rsquo;ultima lettura</b>, non adesso: ` : '';
        const dalleFonti = f.rami.reduce((s, r) => s + (r.watt > 0 ? r.watt : 0), 0);
        const frase = f.spiegazione === 'piene'
          ? `Le fonti producono, ma <b>nelle batterie non entra niente</b>: sono gi&agrave; cariche, e quella corrente sta andando ai consumi del camper invece che alla carica.`
          : f.spiegazione === 'scarica'
            // I consumi si dicono «almeno»: sul 12 V entrano anche fonti che
            // non misuriamo -- il rele' separatore di fabbrica, la Bluetti
            // sulla sua uscita a 12 V -- e un totale esatto sarebbe piu'
            // basso del vero.
            // L'articolo davanti al numero si evita di proposito: «i 8 W»
            // e' sbagliato e «gli 8» dipende da come si pronuncia la cifra,
            // che un modello di stringa non sa. Senza articolo e' giusto
            // sempre, e il conto si legge anche meglio.
            ? `Le fonti producono, ma <b>le batterie si stanno scaricando</b>: dal pacco escono ${num(u.watt, 0)} W, e le fonti ne coprono soltanto ${num(dalleFonti, 0)}. I consumi del camper sono <b>almeno ${num((u.watt || 0) + dalleFonti, 0)} W</b>: almeno, perch&eacute; una fonte sul 12 V che non misuro aggiungerebbe corrente senza farsi vedere.`
            // Nominato e non lasciato all'`else`: un `else` muto si
            // prenderebbe in silenzio anche uno stato futuro che flusso.js
            // aggiungesse, e lo racconterebbe con la frase sbagliata.
            : f.spiegazione === 'non_so'
              ? `Le fonti producono, ma <b>nelle batterie non entra niente</b>. Perch&eacute; non te lo so dire: per distinguere un pacco pieno da un pacco che si scarica mi servono la carica delle batterie e quanto esce, e in questo momento una delle due non c&rsquo;&egrave;.`
              : '';
        const colore = f.spiegazione === 'scarica' ? ';color:var(--ambra)' : '';
        return `<div class="perche" style="text-align:center${colore}">${quando}${frase}</div>`;
      })()}
      ${avviso ? `<div class="perche" style="text-align:center;color:var(--ambra)">${esc(avviso)}</div>` : ''}
      ${(() => {
        const r = f.rami.find(x => x.attivo && x.certezza === 'dedotto');
        if (!r) return '';
        // Il travaso va detto, non solo nominato: non e' energia nuova, e'
        // energia spostata da una batteria all'altra con una perdita.
        const dove = r.travaso
          ? `Quella corrente la sta facendo la <b>Bluetti</b>: non &egrave; energia nuova, &egrave; energia spostata da una batteria all&rsquo;altra, e fra inverter e caricatore se ne perde circa un quinto.`
          : r.origine === 'colonnina'
            ? `Quella corrente arriva dalla <b>colonnina</b>: viene da fuori, non costa niente al camper, e intanto si carica anche la Bluetti.`
            : `Da chi venga quella 220 non si sa in questo momento: la Bluetti non eroga n&eacute; riceve abbastanza da dirlo.`;
        return `<div class="nota" style="margin-top:8px${r.travaso ? ';color:var(--ambra)' : ''}">${dove}
          La <b>quantit&agrave;</b> resta una sottrazione -- il totale meno sole e alternatore -- e per questo il ramo &egrave; a puntini. ${bollo('stima')}</div>`;
      })()}
      <div class="nota" style="margin-top:8px">Quel che esce &egrave; <b>un ramo solo e senza nome</b>: si misura il pacco, non i singoli circuiti. Frigo, Truma, pompa, luci e Starlink compaiono qui dentro dopo la serata di misure, una per volta. ${bollo('misurato')}</div>
    </div>`;
}

// ---------- il flusso della Bluetti ----------
//
// La stessa figura di «Cosa carica le batterie», specchiata: due ingressi a
// sinistra, la Bluetti al centro con la sua carica, due uscite a destra.
//
// Due differenze, ed entrambe sono informazione.
//
// 1. **Nessun ramo dedotto.** I quattro numeri li misura il loro cloud, e la
//    figura non deve mettere bollini di stima dove non servono. Qui non c'e'
//    nessuna sottrazione come quella della 220 lato Ective.
// 2. **L'eta' della lettura si scrive sopra la figura.** Quando il cloud
//    rifiuta, questi numeri sono gli ultimi buoni, e possono essere di
//    parecchi minuti prima: il 19/11/2026 una figura immobile avrebbe detto
//    «non entra ne' esce niente» mentre la Bluetti erogava quattrocento watt.
//    Senza l'eta', un disegno fermo e' una bugia piu' convincente di un numero
//    fermo.
function vistaFlussoBluetti() {
  const f = dati.flusso_bluetti;
  if (!f) return figuraMuta('Dentro e fuori dalla Bluetti',
    'Senza letture della Bluetti non c\u2019\u00e8 niente da disegnare.');
  const vecchia = dati.bluetti?.vecchia;
  // Il centro va tenuto largo: con il nodo stretto la percentuale finiva
  // addosso ai capi dei rami, e si leggevano l'una sopra gli altri.
  // La y si calcola **sul numero dei rami di quella colonna**, perche' le
  // colonne non ne hanno sempre due: quando il cloud non manda i rami di un
  // lato, quel lato e' un ramo solo col totale. Con la y fissa quel ramo
  // finiva in alto e la curva scendeva di sbieco verso il centro -- sembrava
  // un ramo mancante accanto a un ramo che non c'era.
  const MY = 56;
  // Il passo verticale **dipende da quanti rami ha quella colonna**. Col
  // passo fisso di 52 px i tre rami per destinazione uscivano dal riquadro:
  // il primo a y=4 e il terzo a y=108, con le etichette tagliate sopra e
  // sotto. Un ramo tagliato a meta' non dice «tre rami», dice «figura rotta».
  const PASSO = quanti => (quanti >= 3 ? 38 : 52);
  const CY = (n, quanti) => MY + (n - (quanti - 1) / 2) * PASSO(quanti);
  const X0 = 70, X1 = 96, X2 = 140, X3 = 166;

  const colonna = (lato, rami, verso) => rami.map((r, i) => {
    const y = CY(i, rami.length);
    const via = verso === 'entra'
      ? `M${X0},${y} C${X0 + 14},${y} ${X1 - 14},${MY} ${X1},${MY}`
      : `M${X2},${MY} C${X2 + 14},${MY} ${X3 - 14},${y} ${X3},${y}`;
    const colore = r.attivo ? 'var(--verde)' : 'var(--bordo)';
    return `<g>
      <path d="${via}" stroke="${colore}" stroke-width="${r.spessore}" fill="none"
        stroke-linecap="round" opacity="${r.attivo ? 1 : (r.ignoto ? .35 : .55)}"
        ${r.ignoto && !r.attivo ? 'stroke-dasharray="3 5"' : ''}/>
      ${r.attivo ? `<path d="${via}" stroke="var(--carta)" stroke-width="${Math.max(1.5, r.spessore - 3)}"
        fill="none" stroke-linecap="round" stroke-dasharray="${
        r.certezza && r.certezza !== 'misurato' ? '2 7' : '7 7'}" class="scorre"
        style="animation-duration:${r.secondi}s"/>` : ''}
    </g>`;
  }).join('');

  const etichette = (rami, x, ancora) => rami.map((r, i) => {
    const y = CY(i, rami.length);
    return `<g text-anchor="${ancora}">
      <text x="${x}" y="${y - 2}" font-size="10" fill="var(--fioco)">${esc(r.nome)}</text>
      <text x="${x}" y="${y + 11}" font-size="12.5" font-weight="600"
        fill="${r.attivo ? 'var(--verde)' : 'var(--fioco)'}">${
        r.watt == null ? '—' : num(r.watt, 0) + ' W'}</text>
    </g>`;
  }).join('');

  const muove = [...f.entrata.rami, ...f.uscita.rami].some(r => r.attivo);
  return `<div class="titolo">Dentro e fuori dalla Bluetti</div>
    <div class="scheda">
      <svg viewBox="0 0 236 114" style="width:100%;max-width:340px;height:auto;display:block;margin:0 auto"
        aria-label="${muove ? 'la Bluetti sta scambiando corrente' : 'niente entra e niente esce'}">
        ${colonna('entrata', f.entrata.rami, 'entra')}
        ${colonna('uscita', f.uscita.rami, 'esce')}
        ${etichette(f.entrata.rami, 66, 'end')}
        ${etichette(f.uscita.rami, 170, 'start')}
        <g text-anchor="middle">
          <text x="118" y="${MY - 10}" font-size="16">\u{1F50B}</text>
          <text x="118" y="${MY + 16}" font-size="13" font-weight="700"
            fill="${vecchia ? 'var(--fioco)' : 'var(--testo)'}">${
            f.carica == null ? '—' : num(f.carica, 0) + ' %'}</text>
        </g>
      </svg>
      ${(() => {
        // **Da dove viene il totale, quando e' un totale.**
        //
        // Un ramo solo al posto di due non e' una semplificazione grafica: e'
        // un numero di provenienza diversa, e di grana diversa. Chi guarda
        // deve poter sapere perche' stasera vede «Totale» e ieri vedeva
        // «220 V» e «12 V» -- altrimenti il disegno e' cambiato da se', che
        // e' il modo piu' rapido di perdere la fiducia in un cruscotto.
        //
        // Un lato scomposto per destinazione non entra qui: non mostra un
        // totale al posto dei rami, ne ha tre suoi, e la provenienza del
        // numero da cui partono la dichiara la frase sotto.
        const quali = [
          ['in entrata', f.entrata],
          ['in uscita', f.uscita],
        ].filter(([, l]) => !l.destinazione && l.rami.some(r => r.fonte === 'bluetooth'))
         .map(([dove]) => dove);
        if (!quali.length) return '';
        const eta = dati.bluetti_fonte?.eta_minuti;
        // **Due casi diversi, e non vanno raccontati con la stessa frase.**
        // Col cloud scollegato i rami non ci sono perche' non c'e' il cloud;
        // col cloud collegato ci sono tutti tranne quelli dell'uscita, che
        // per questo apparecchio non manda mai. Dire «il cloud non li manda»
        // mentre il cloud non e' nemmeno collegato manderebbe a cercare un
        // guasto dove non c'e', e il tasto per rimediare e' li' sotto.
        const perche = dati.bluetti?.collegato
          ? 'il cloud di Bluetti non manda i due rami separati per questo apparecchio'
          : 'senza il cloud di Bluetti collegato i due rami separati non ci sono';
        return `<div class="perche" style="text-align:center">
          Il totale <b>${quali.join(' e ')}</b> &egrave; letto dalla scatoletta
          via Bluetooth${eta ? `, ${esc(dilloInMinuti(eta))}` : ''}: ${perche}, e un
          totale non si pu&ograve; scrivere al posto di un ramo.</div>`;
      })()}
      ${(() => {
        // **Dove va quel che esce**, chiesto dal proprietario il 03/12/2026
        // guardando 478 W uscire dalla Bluetti: «puoi separare quanto va alle
        // Ective e quanto consuma il camper». Sono due cose opposte in un
        // numero solo -- energia spostata da una batteria all'altra, che si
        // ritrovera', ed energia spesa.
        //
        // La frase sta sotto il disegno e non dentro: nell'SVG ci stanno tre
        // nomi corti, non il metodo con cui sono stati ricavati. E il metodo
        // va detto, perche' **nessuno dei tre e' misurato**: due sono
        // sottrazioni e il terzo viene da un rendimento di targa. Tre numeri
        // secchi accanto a tre rami verdi direbbero «misurato» senza
        // scriverlo.
        if (!f.uscita.destinazione) return '';
        const r = id => f.uscita.rami.find(x => x.id === id);
        const w = v => `<b>${num(v, 0)} W</b>`;
        const eta = dati.bluetti_fonte?.eta_minuti;
        const da = f.uscita.fonte === 'bluetooth'
          ? ` (letti dalla scatoletta via Bluetooth${eta ? `, ${esc(dilloInMinuti(eta))}` : ''})`
          : '';
        return `<div class="perche" style="text-align:center">
          Dei ${w(f.uscita.totale)} che escono${da}: \u{1F50B} ${w(r('ective').watt)}
          <b>alle Ective</b> (<i>dedotto</i>: il totale che entra nelle batterie meno il sole
          e l\u2019alternatore) \u00b7 \u{1F3E0} ${w(r('camper').watt)} <b>consumi del camper</b>
          (<i>per differenza</i>) \u00b7 \u2668\ufe0f ${w(r('dispersi').watt)} <b>dispersi</b>
          in calore nel caricatore (<i>stima</i>, dal rendimento di targa).
          Nessuno dei tre \u00e8 misurato, e sommano esattamente quel che esce.</div>`;
      })()}
      ${muove ? '' : (() => {
        // Due frasi, e la differenza fra loro e' tutta la grammatica di questa
        // pagina: «non entra e non esce niente» e' un'**affermazione**, e si
        // puo' fare solo sui numeri che si conoscono.
        //
        // Il 19 e il 21/11/2026 la Bluetti erogava quattrocento watt e la
        // pagina scriveva quella frase, perche' il cloud rifiutava e l'ultima
        // lettura buona era di prima che il 220 venisse acceso. La fascia
        // dell'eta' c'era e lo diceva; ha perso tutte e due le volte, perche'
        // uno zero non sembra un numero vecchio, sembra lo stato del mondo.
        //
        // Da quando `bluetti.js` toglie gli zeri vecchi, qui i rami arrivano
        // **ignoti** -- e un ramo ignoto non autorizza nessuna affermazione.
        const tuttoIgnoto = [...f.entrata.rami, ...f.uscita.rami].every(r => r.ignoto);
        if (tuttoIgnoto) {
          const eta = dati.bluetti?.minuti == null ? null : dilloInMinuti(dati.bluetti.minuti);
          return `<div class="perche" style="text-align:center;color:var(--ambra)">
            <b>Non so se entra o esce</b>: la Bluetti non si legge${eta ? ` da <b>${esc(eta)}</b>` : ''},
            e l&rsquo;ultima lettura buona segnava zero. Uno zero di allora direbbe
            &laquo;non sta succedendo niente&raquo;, che adesso non lo so.</div>`;
        }
        return `<div class="perche" style="text-align:center">Non entra e non esce niente${
          vecchia ? ' <b>secondo l’ultima lettura buona</b>, che non &egrave; di adesso' : ''}.</div>`;
      })()}
    </div>`;
}

// Quale dei tre termometri si sta guardando.
//
// In elenco stanno uno sotto l'altro con tre nomi che cominciano uguale --
// «bait interno», «bait esterno», «bait freezer» -- e per capire quale sia
// quale bisogna leggere fino all'ultima parola. Un'icona davanti si vede
// prima del nome.
//
// **Si deduce dal nome, e il nome lo decidi tu** nel `config.json` della
// scatoletta: e' li' che si chiamano, ed e' giusto che resti un posto solo.
// Nessuna tabella di indirizzi qui, e nessuna invenzione: un nome che non si
// riconosce prende il termometro generico, che non dice dove sta. Indovinare
// «dentro» per esclusione metterebbe un letto accanto a un sensore appeso al
// gancio del traino -- il verso rassicurante, che e' il piu' pericoloso.
//
// Il freddo si guarda per primo: «freezer interno» e' il freezer.
function iconaTermometro(nome) {
  const n = String(nome ?? '').toLowerCase();
  if (/freezer|congelator|frigo/.test(n)) return '\u2744\uFE0F';
  if (/esterno|esterna|fuori|tetto/.test(n)) return '\u{1F333}';
  if (/interno|interna|dentro|cellula/.test(n)) return '\u{1F690}';
  return '\u{1F321}\uFE0F';
}

function vistaTemperature() {
  const term = (dati.istantanee || []).filter(r => r.dati?.tipo === 'termometro')
    .sort((a, b) => String(a.dati.nome || a.apparecchio).localeCompare(String(b.dati.nome || b.apparecchio)));
  if (!term.length) {
    return `<div class="titolo">Temperature</div>
      <div class="scheda">
        <div class="riga"><div class="cresci">
          <div class="eti">Nessun termometro in elenco</div>
          <div class="perche">La scatoletta sente i sensori che le stanno intorno, ma manda solo quelli che le hai indicato: le misure degli altri non sono tue da conservare. Si aggiungono alla voce <code>termometri</code> di <code>config.json</code>, un indirizzo per riga, col nome che vuoi leggere qui.</div>
        </div></div>
      </div>`;
  }
  const adesso = Date.now();
  return `<div class="titolo">Temperature</div>
    <div class="scheda">
      ${term.map(r => {
        const d = r.dati;
        const minuti = (adesso - new Date(r.quando).getTime()) / 60000;
        const stanca = minuti > 30;
        const sotto = [
          d.umidita == null ? '' : `${num(d.umidita, 0)}% di umidit\u00e0`,
          d.pila == null ? '' : `pila ${num(d.pila, 0)}%`,
          d.rssi == null ? '' : antenna(d.rssi),
        ].filter(Boolean).join(' \u00b7 ');
        return `<div class="riga">
          <div class="cresci"><div class="eti">${iconaTermometro(d.nome || r.apparecchio)} ${esc(d.nome || r.apparecchio)}</div>
            <div class="perche">${sotto}</div></div>
          <div style="text-align:right">
            <div class="cifra" style="font-size:22px">${d.temperatura == null
              ? '<span class="vuoto">\u2014</span>' : num(d.temperatura, 1) + ' \u00b0C'}</div>
            <div class="perche"${stanca ? ' style="color:var(--ambra)"' : ''}>${esc(dilloInMinuti(minuti))}</div></div>
        </div>`;
      }).join('')}
      <div class="nota" style="margin:8px 0 0">L\u2019umidit\u00e0 non e\u2019 un ornamento: sopra il 70% in cellula la condensa si forma sulle pareti fredde, e il numero lo dice prima che si veda.</div>
    </div>`;
}

// Che cosa dice la tendina **da chiusa**.
//
// Serve a montare la scatoletta, e poi non la si guarda per mesi: giusto che
// stia chiusa. Ma chiusa non deve nascondere una brutta notizia, e qui la
// brutta notizia e' tutto il punto della sezione -- «al limite» vuol dire che
// oggi funziona e domani no. Quindi il sommario dice sempre il **peggiore**:
// se sta bene basta un numero, se sta male si legge chi e' e quanto, senza
// aprire niente.
function riassuntoSegnale(sentiti) {
  const quanti = `${sentiti.length} apparecchi`.replace('1 apparecchi', '1 apparecchio');
  const fioco = sentiti[sentiti.length - 1];                 // ordinati dal piu' forte
  const [, parola] = QUANTO.find(([s]) => fioco.dati.rssi >= s);
  return parola === 'ottimo' || parola === 'buono'
    ? `Quanto si sente \u00b7 ${quanti}, tutti forti`
    : `Quanto si sente \u00b7 ${quanti}, il pi\u00f9 fioco \u00e8 ${fioco.apparecchio}: ${parola}`;
}

function vistaSegnale() {
  const sentiti = (dati.istantanee || []).filter(r => r.dati?.rssi != null)
    .sort((a, b) => b.dati.rssi - a.dati.rssi);
  if (!sentiti.length) return '';
  return `<details class="scheda" data-chiave="segnale"${apertoSe('segnale')} style="padding:12px 14px">
      <summary style="cursor:pointer">${esc(riassuntoSegnale(sentiti))}</summary>
      ${sentiti.map(r => `<div class="riga">
        <div class="cresci"><div class="eti">${esc(r.apparecchio)}</div></div>
        <div class="valore" style="font-size:13px">${antenna(r.dati.rssi)}</div>
      </div>`).join('')}
      <div class="nota" style="margin:8px 0 0">Decide dove va montata la scatoletta: se qualcosa sta su <b>debole</b> o <b>al limite</b>, spostarla di mezzo metro cambia tutto. Si misura da sola a ogni giro, quindi si può provare e riguardare.</div>
    </details>`;
}

// «14 minuti fa», non «0,23 ore fa». Serve a dire l'età di una lettura di
// ripiego: se è vecchia bisogna che si legga a colpo d'occhio quanto.
function dilloInMinuti(minuti) {
  if (minuti == null) return 'prima';
  if (minuti < 1) return 'meno di un minuto fa';
  if (minuti === 1) return 'un minuto fa';
  if (minuti < 60) return `${Math.round(minuti)} minuti fa`;
  return `${dilloInOre(minuti / 60)} fa`;
}

function dilloInOre(ore) {
  if (ore == null) return '—';
  if (ore < 1) return `${Math.round(ore * 60)} min`;
  if (ore < 10) { const h = Math.floor(ore), m = Math.round((ore - h) * 60); return m ? `${h} h ${m} min` : `${h} h`; }
  if (ore < 48) return `${Math.round(ore)} ore`;
  return `${Math.round(ore / 24)} giorni`;
}


// ---------- il calcolatore ----------
//
// «Se la Bluetti e' al 30 %, quante ore di motore?» e' la domanda vera, e non
// si risponde con un numero fisso: dipende da dove parti, dove vuoi arrivare e
// da cosa la attacchi.
//
// La finezza che conta: una colonnina da 16 A non carica il doppio di una da
// 8 A, se la Bluetti ne accetta al massimo 1800 W. **Il limite e' il piu'
// piccolo dei due**, e questo va detto, non nascosto dentro il risultato.
const RETE_V = 230;

// Le taglie di presa fra cui si scegle.
//
// **La fonte e' `src/lib/colonnina.js`**, dove c'e' anche il perche'. Qui si
// duplica perche' `app.js` e' servito statico e non puo' importare da
// `src/lib`; una prova (`colonnina-pagina.test.js`) tiene i due elenchi
// uguali, perche' un elenco che vive in due posti con due valori diversi e' il
// modo di far dire a due parti della pagina cose contrarie.
const TAGLIE_A = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 20, 25, 32];
const leggiCalc = () => { try { return JSON.parse(localStorage.getItem('calc') || '{}'); } catch { return {}; } };
const scriviCalc = o => { try { localStorage.setItem('calc', JSON.stringify(o)); } catch { /* finestra privata */ } };

function calcolo() {
  const imp = dati.impianto || {};
  const b = (dati.bluetti?.apparecchi || [])[0];
  const c = leggiCalc();
  const da = c.da != null ? c.da : (b?.carica != null ? Math.round(b.carica) : 30);
  const a = c.a != null ? c.a : 100;
  // Gli ampere stanno nell'**impianto**, non in `localStorage`: devono essere
  // gli stessi sull'iPad e sul telefono, e li devono vedere anche i conti del
  // server -- `ore_colonnina` e il tempo delle Ective. In `localStorage`
  // sarebbero di un apparecchio solo e il server non li vedrebbe affatto.
  const ampere = imp.colonnina_a?.valore ?? 16;

  const capacita = imp.bluetti_wh?.valore ?? null;
  const mancaWh = capacita == null ? null : Math.max(0, capacita * (a - da) / 100);

  const sorgenti = [
    { id: 'motore', nome: '🔑 Col motore acceso', w: imp.charger_w?.valore ?? null,
      misurato: imp.charger_w?.misurato, manca: 'Potenza del Charger 2',
      nota: 'Il motore deve girare davvero: a quadro acceso e motore spento l\u2019alternatore non da\u2019 niente.' },
    { id: 'casa', nome: '🏠 Da casa, presa 220 V', w: imp.bluetti_carica_ac_w?.valore ?? null,
      misurato: imp.bluetti_carica_ac_w?.misurato, manca: 'Carica dalla 220',
      nota: 'Una presa di casa regge piu\u2019 di quanto la Bluetti chieda: comanda lei.' },
    { id: 'colonnina', nome: '🔌 Da colonnina', colonnina: true,
      w: imp.bluetti_carica_ac_w?.valore == null ? null
        : Math.min(imp.bluetti_carica_ac_w.valore, ampere * RETE_V),
      misurato: imp.bluetti_carica_ac_w?.misurato, manca: 'Carica dalla 220' },
  ];

  const righe = sorgenti.map(s => {
    if (s.w == null) return `<div class="riga">
      <div class="cresci"><div>${s.nome} ${bollo('incompleto')}</div>
        <div class="perche">manca: <b>${esc(s.manca)}</b> \u2014 mettilo in Impianto e il conto compare</div></div>
      <div class="valore"><span class="vuoto">\u2014</span></div></div>`;
    const ore = mancaWh == null ? null : mancaWh / s.w;
    const perOra = capacita == null ? null : s.w / capacita * 100;
    const tetto = s.colonnina && imp.bluetti_carica_ac_w?.valore != null && ampere * RETE_V > imp.bluetti_carica_ac_w.valore;
    return `<div class="riga">
      <div class="cresci">
        <div>${s.nome} ${bollo(s.misurato ? 'misurato' : 'stima')}</div>
        ${s.colonnina ? `<div class="perche">${num(ampere, 0)} A \u00d7 ${RETE_V} V = ${num(ampere * RETE_V, 0)} W${tetto
          ? ` \u2014 ma la Bluetti ne accetta <b>${num(imp.bluetti_carica_ac_w.valore, 0)}</b>: <b>comanda lei</b>`
          : ', e la Bluetti sta sotto il suo tetto'}</div>` : ''}
        <div class="perche">a ${num(s.w, 0)} W \u00b7 ogni ora aggiunge <b>${perOra == null ? '\u2014' : '+' + num(perOra, 1) + ' %'}</b>${s.nota ? ' \u00b7 ' + esc(s.nota) : ''}</div>
      </div>
      <div class="valore">${ore == null ? '<span class="vuoto">\u2014</span>' : esc(dilloInOre(ore))}</div>
    </div>`;
  }).join('');

  // **Chiusa, con la risposta gia' fuori.** Misurata il 28/11/2026: questa
  // scheda e' 835 px a larghezza di telefono, un quarto della pagina
  // Energia. Ma e' uno strumento -- si usa quando si pianifica una
  // ricarica -- non un numero da guardare di sfuggita.
  //
  // Il sommario porta fuori i kWh che mancano: chiusa dice gia' la cosa
  // per cui la si apriva, e aprirla serve solo a cambiare i due estremi.
  return `<details class="scheda" data-chiave="calcolatrice"${apertoSe('calcolatrice')} style="padding:12px 14px">
    <summary style="cursor:pointer">${esc(riassuntoCalcolo({ da, a, wh: mancaWh }))}</summary>
    <div style="margin-top:10px">
    <div style="display:flex;gap:12px;align-items:flex-end;padding-bottom:14px;border-bottom:1px solid var(--bordo)">
      <div style="flex:1;min-width:0"><div class="eti">Dalla carica</div>
        <input type="number" id="c-da" min="0" max="100" step="1" value="${da}" style="font-size:22px;font-weight:650;text-align:center"></div>
      <div style="flex:none;padding-bottom:12px;color:var(--fioco);font-size:18px">\u2192</div>
      <div style="flex:1;min-width:0"><div class="eti">fino a</div>
        <input type="number" id="c-a" min="0" max="100" step="1" value="${a}" style="font-size:22px;font-weight:650;text-align:center"></div>
    </div>
    <div class="riga" style="align-items:baseline">
      <div class="cresci"><div class="eti">Da rimettere dentro</div></div>
      <div class="cifra">${mancaWh == null ? '\u2014' : (mancaWh / 1000).toFixed(2).replace('.', ',') + ' kWh'}</div>
    </div>
    ${righe}
    <div class="riga">
      <div class="cresci"><div class="eti">Quanti ampere d\u00e0 la colonnina</div>
        <div class="perche">Si scegle, non si batte: le prese esistono in taglie, e un ampere e mezzo non esiste. I watt sono quelli per ${RETE_V} V.</div></div>
      <div style="flex:none"><select id="c-a-amp" style="width:96px;font-size:17px;font-weight:650;text-align:center">${
        TAGLIE_A.map(a => `<option value="${a}"${a === Number(ampere) ? ' selected' : ''}>${a} A</option>`).join('')
      }</select></div>
    </div>
    <div class="nota">La presa \u00e8 <b>un piatto solo</b>: se carichi Bluetti ed Ective insieme, quei watt <b>si dividono</b>, non raddoppiano. E la Truma elettrica mangia dallo stesso piatto \u2014 1800 W di resistenza su una presa da 6 A non lasciano niente per caricare.</div>
    </div>
  </details>`;
}

function vistaEnergia() {
  const c = dati.conti || {};
  return `${fasciaVecchia()}${fasciaTravaso()}<div class="titolo">Quanto ci vuole a caricarla</div>
    ${calcolo()}
    <div class="nota">Ogni riga dice <b>su cosa si basa</b>. <span class="bollo misurato">misurato</span> vuol dire che i numeri vengono dal tuo impianto; <span class="bollo stima">stima</span> che almeno uno viene da un catalogo. Quando un dato manca, il conto non si fa: si dice quale manca.</div>
    <div class="titolo">Quanta corrente c'è</div>
    <div class="scheda">
      ${rigaConto('Carica residua', c.carica_residua)}
      ${rigaConto('Manca alla piena', c.manca_alla_piena)}
      ${rigaConto('Saldo adesso', c.saldo_adesso)}
    </div>
    <div class="titolo">Bluetti e batterie di servizio</div>
    <div class="scheda">
      ${rigaConto('Il cambio', c.cambio_ective)}
      ${rigaConto('Riempirle da vuote', c.ective_piene_da_vuote)}
    </div>
    <div class="titolo">Quanto manca allo scarico</div>
    <div class="scheda">
      ${rigaConto('Bluetti, col consumo di adesso', c.tempo_residuo_bluetti)}
      ${rigaConto('Bluetti, sulla media misurata', c.tempo_residuo_bluetti_misurato)}
      ${rigaConto('Ective, quanto durano', c.tempo_residuo_ective)}
    </div>
    <div class="titolo">Dalla colonnina</div>
    <div class="scheda">
      ${rigaConto('Bluetti, alla piena', c.ore_colonnina)}
      ${rigaConto('Ective, alla piena', c.ore_colonnina_ective)}
      ${[c.ore_colonnina, c.ore_colonnina_ective].some(x => x?.chi === 'presa')
        ? `<div class="perche" style="margin-top:8px;color:var(--ambra)">\u00c8 <b>la presa</b> a frenare, non l\u2019apparecchio: un apparecchio pi\u00f9 veloce non cambierebbe niente, una piazzola con pi\u00f9 ampere s\u00ec.</div>`
        : ''}
      <div class="nota" style="margin-top:8px">Gli ampere della presa si scelgono qui sopra, in <b>Quanto ci vuole a caricarla</b>: cambiano a ogni piazzola, e per questo non stanno fra i dati fissi dell\u2019Impianto.</div>
    </div>
    <div class="titolo">Quanta Truma elettrica ci sta</div>
    <div class="scheda">
      ${rigaConto('EL 1 e MIX 1', c.ore_truma_el1)}
      ${rigaConto('EL 2 e MIX 2', c.ore_truma_el2)}
      ${rigaConto('Solo acqua', c.ore_truma_boiler)}
      <div class="nota"><b>Solo acqua</b> è il caso più comune di una notte in sosta: con l'aria già a temperatura la seconda resistenza non ha lavoro, e <b>EL 2 non consuma il doppio</b> — sono gli stessi watt di EL 1. Misurato il 28/11/2026.</div>
      <div class="nota">Tempo di <b>resistenza accesa</b>, non di stufa accesa: la Combi stacca quando arriva a temperatura, e l'orologio dura di più. La ventola sta sui 12 V delle Ective e qui non è contata. E vale solo se i 230 V li fa la Bluetti: attaccato alla colonnina, la stufa elettrica alla Bluetti non costa niente.</div>
    </div>
    <div class="titolo">Quanto dura fermo</div>
    <div class="scheda">
      ${rigaConto('Su tutta l’energia di bordo', c.giorni_fermo_bluetti)}
      ${rigaConto('Quanto costa la scatoletta', c.costo_scatoletta)}
    </div>`;
}

// ---------- la storia: quanto e' uscito ----------
//
// Prima c'era un grafico solo, la carica della Bluetti in percentuale. Diceva
// com'era piena, non cosa ha fatto. Al suo posto i due versi in uscita, con lo
// stesso righello: e' la figura «Dentro e fuori» portata indietro nel tempo.
//
// I conti -- gli intervalli, i buchi, i kWh -- li fa il server in
// `lib/storico.js`, dove ci sono le prove. Qui si disegna e basta.
//
// Tre scelte.
//
// 1. **Un buco resta un buco.** La linea si interrompe dove non ci sono
//    letture. Una riga dritta sopra tre ore di silenzio e' la bugia piu'
//    facile da disegnare e la piu' difficile da accorgersene.
// 2. **Due scale indipendenti.** La Bluetti fa centinaia di watt e le Ective
//    decine: una scala sola farebbe del secondo grafico una riga piatta sul
//    fondo. E' la stessa ragione gia' scritta in `flusso.js`.
// 3. **I kWh sotto, non solo i watt.** I watt dicono quanto forte, i kWh
//    quanto in tutto -- ed e' il secondo che risponde a «quanto mi e' costata
//    quella notte».

// Il tetto della scala, arrotondato a un numero che si legge: 1, 2 o 5 per
// una potenza di dieci. Un asse che finisce a 437 W non lo guarda nessuno.
function scalaTonda(max) {
  if (!(max > 0)) return 1;
  const e = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 5, 10]) if (max <= m * e) return m * e;
  return 10 * e;
}

// I tratti continui: gli indici si spezzano dove manca la lettura.
function tratti(punti, ha) {
  const fuori = [];
  let corso = null;
  punti.forEach((p, i) => {
    if (ha(p)) (corso ||= fuori[fuori.push([]) - 1]).push(i);
    else corso = null;
  });
  return fuori;
}

// Un grafico a bande impilate. `bande` e' dal basso verso l'alto.
function graficoUscite(punti, bande, ha) {
  const W = 600, H = 168, SX = 40, DX = 10, SU = 12, GIU = 20;
  const n = punti.length;
  if (!n) return '';
  const tot = p => bande.reduce((a, b) => a + (p[b.campo] || 0), 0);
  const visti = punti.filter(ha);
  const cima = scalaTonda(visti.length ? Math.max(...visti.map(tot)) : 0);
  const px = i => SX + (n === 1 ? 0 : i / (n - 1) * (W - SX - DX));
  const py = v => H - GIU - (Math.max(0, v) / cima) * (H - GIU - SU);

  const pezzi = tratti(punti, ha).map(run => {
    if (run.length === 1) {
      // Una lettura sola in mezzo a due buchi non e' una linea: e' un punto, e
      // disegnarla come un trattino direbbe che e' durata un intervallo.
      const i = run[0];
      return `<circle cx="${px(i).toFixed(1)}" cy="${py(tot(punti[i])).toFixed(1)}" r="2.6"
        fill="${bande[bande.length - 1].colore}"/>`;
    }
    let sotto = run.map(() => 0);
    const strati = bande.map(b => {
      const alto = run.map((i, k) => sotto[k] + (punti[i][b.campo] || 0));
      const su = run.map((i, k) => `${px(i).toFixed(1)},${py(alto[k]).toFixed(1)}`);
      const giu = run.map((i, k) => `${px(i).toFixed(1)},${py(sotto[k]).toFixed(1)}`).reverse();
      sotto = alto;
      return `<polygon points="${su.concat(giu).join(' ')}" fill="${b.colore}" opacity=".30"/>`;
    }).join('');
    const linea = run.map((i, k) => `${k ? 'L' : 'M'}${px(i).toFixed(1)},${py(sotto[k]).toFixed(1)}`).join('');
    return strati + `<path d="${linea}" fill="none" stroke="${bande[bande.length - 1].colore}"
      stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }).join('');

  const tacca = (v, testo) => `<line class="asse" x1="${SX}" y1="${py(v).toFixed(1)}" x2="${W - DX}" y2="${py(v).toFixed(1)}"/>
    <text x="${SX - 6}" y="${(py(v) + 3.5).toFixed(1)}" text-anchor="end">${testo}</text>`;

  return `<svg class="grafico" style="height:auto" viewBox="0 0 ${W} ${H}"
      aria-label="${visti.length ? `massimo ${Math.round(Math.max(...visti.map(tot)))} watt` : 'nessuna lettura nel periodo'}">
    ${tacca(cima, num(cima, 0) + ' W')}
    ${tacca(cima / 2, num(cima / 2, 0))}
    ${tacca(0, '0')}
    ${pezzi}
  </svg>`;
}

const inEnergia = kwh => kwh == null ? { v: '—', u: '' }
  : kwh < 1 ? { v: num(kwh * 1000, 0), u: 'Wh' }
  : kwh < 10 ? { v: num(kwh, 2), u: 'kWh' }
  : { v: num(kwh, 1), u: 'kWh' };

// I tre numeri sotto ogni grafico. Il picco porta con se' la larghezza
// dell'intervallo: senza, «900 W» sembra un istante, e invece e' una media su
// mezz'ora -- cioe' un numero piu' basso del picco vero.
function sottoGrafico(serie, passo, ha) {
  const buchi = serie.punti.filter(p => !ha(p)).length;
  const e = inEnergia(serie.kwh);
  return `<div class="griglia stretta" style="margin-top:12px">
    <div class="scheda"><div class="eti">Uscita</div>
      <div class="cifra">${e.v}</div>
      <div class="sotto">${e.u} nel periodo</div></div>
    <div class="scheda"><div class="eti">Picco</div>
      <div class="cifra">${serie.picco_w == null ? '—' : num(serie.picco_w, 0)}</div>
      <div class="sotto">W &middot; media ${dilloInOre(passo / 60)}</div></div>
    <div class="scheda"><div class="eti">Senza letture</div>
      <div class="cifra">${serie.punti.length ? Math.round(buchi / serie.punti.length * 100) : 0}</div>
      <div class="sotto">% del periodo</div></div>
  </div>`;
}

const spiaLegenda = (colore, testo) =>
  `<span style="display:inline-flex;align-items:center;gap:5px;margin-right:12px">
    <span style="width:10px;height:10px;border-radius:3px;background:${colore};opacity:.55"></span>${testo}</span>`;

async function vistaStoria() {
  const g = +(localStorage.getItem('giorni') || 7);
  const u = await api(`/storia/uscite?giorni=${g}`);
  const ev = await api('/eventi');
  const t0 = u.da ? new Date(u.da) : null, t1 = u.a ? new Date(u.a) : null;
  const quando = t0 && t1
    ? `dal ${t0.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
       a ${t1.toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
       · un punto ogni ${dilloInOre(u.passo_minuti / 60)}`
    : '';

  const vuoto = `<div class="vuoto" style="padding:26px 0;text-align:center">Nessuna misura in questo periodo.
    Le letture si accumulano da sole: la Bluetti dal suo cloud, le batterie dalla scatoletta.</div>`;

  const bl = u.bluetti;
  const hoBl = bl && bl.punti.some(p => p.tot != null);
  const ec = u.ective;
  const hoEc = ec && ec.punti.some(p => p.watt != null);

  return `<div class="riga scheda" style="margin-bottom:14px">
      <div class="cresci"><div class="eti">Ultimi giorni</div>
        <div class="perche">${quando}</div></div>
      <select id="giorni" style="width:auto">
        ${[1, 3, 7, 30, 90].map(x => `<option value="${x}" ${x === g ? 'selected' : ''}>${x} giorn${x === 1 ? 'o' : 'i'}</option>`).join('')}
      </select>
    </div>

    <div class="titolo">Quanto e’ uscito dalla Bluetti</div>
    <div class="scheda">
      ${hoBl ? graficoUscite(bl.punti, [
          { campo: 'dc', colore: 'var(--carica)' },
          { campo: 'ac', colore: 'var(--ambra)' },
        ], p => p.tot != null) + `<div class="sotto" style="margin-top:8px">
          ${spiaLegenda('var(--ambra)', '220 V')}${spiaLegenda('var(--carica)', '12 V')}</div>`
        + sottoGrafico(bl, u.passo_minuti, p => p.tot != null)
        : vuoto}
    </div>

    <div class="titolo">Quanto e’ uscito dalle batterie</div>
    <div class="scheda">
      ${ec == null
        ? `<div class="vuoto" style="padding:26px 0;text-align:center">Nessuna batteria conosciuta: il pacco si riconosce dalle celle, e nessun apparecchio le ha ancora mandate.</div>`
        : hoEc ? graficoUscite(ec.punti, [{ campo: 'watt', colore: 'var(--verde)' }], p => p.watt != null)
            + sottoGrafico(ec, u.passo_minuti, p => p.watt != null)
          : vuoto}
      <div class="nota" style="margin-top:10px">Un intervallo conta solo se <b>tutte e due</b> le batterie hanno parlato: con una sola, il consumo sarebbe la meta’ di quello vero e l’autonomia il doppio. Quegli intervalli restano vuoti invece di mentire.</div>
    </div>

    <div class="titolo">Registro</div>
    ${!(ev.eventi || []).length
      ? '<div class="scheda"><div class="vuoto">Ancora niente da raccontare.</div></div>'
      // Chiuso, come gli altri blocchi grossi: fino a trenta voci una sotto
      // l'altra, e lo si guarda quando **e' successo qualcosa**. Il sommario
      // dice quante e quando e' l'ultima, cioe' le due cose per cui lo si
      // apriva: senza la data bisognerebbe aprirlo ogni volta per sapere se
      // e' cambiato niente.
      : `<details class="scheda" data-chiave="registro"${apertoSe('registro')} style="padding:12px 14px">
          <summary style="cursor:pointer">${esc(riassuntoRegistro(ev.eventi,
            q => new Date(q).toLocaleString('it-IT'), ev.totale))}</summary>
          <div style="margin-top:10px">${ev.eventi.slice(0, 30).map(e => `<div class="riga">
            <div class="cresci"><div>${esc(e.testo)}</div>
              <div class="perche">${new Date(e.quando).toLocaleString('it-IT')}${e.chi ? ' · ' + esc(e.chi) : ''}</div></div>
          </div>`).join('')}</div>
        </details>`}`;
}

// ---------- la taratura ----------
//
// La serata in cui si accende un carico per volta e si guarda lo scalino nella
// corrente. Sta dentro «Impianto» perche' e' esattamente questo: il modo di
// **misurare** l'impianto invece di stimarlo.
//
// Due cose che l'interfaccia deve dire, altrimenti sembra rotta:
//   - la scatoletta si accorge della sessione al giro dopo, quindi fino a
//     cinque minuti;
//   - lo scalino non compare subito: servono tre minuti di letture dopo
//     l'accensione prima che il numero sia credibile.
const CARICHI = ['Luci cucina', 'Luci dinette', 'Pompa acqua', 'Frigo', 'Truma', 'Prese 12 V'];

async function bloccoTaratura() {
  let d;
  try { d = await api('/taratura'); } catch { return ''; }
  const s = d.sessione || {};

  const segni = (d.segni || []).map(g => {
    const m = g.misura || {};
    return `<div class="riga">
      <div class="cresci">
        <div>${esc(g.nome)} ${bollo(m.base || 'incompleto')}</div>
        <div class="perche">${ora(g.quando)} · ${esc(m.perche || '')}</div>
      </div>
      <div style="flex:none;text-align:right">
        <div class="valore">${m.ampere == null ? '<span class="vuoto">—</span>' : num(m.ampere, 2) + ' A'}</div>
        ${m.base === 'misurato'
          ? `<button class="btn piccolo" data-accetta="${g.id}" style="margin-top:4px">accetta</button>`
          : `<button class="btn piccolo" data-scorda="${g.id}" style="margin-top:4px">scorda</button>`}
      </div>
    </div>`;
  }).join('');

  const dentro = s.attiva
    ? `<div class="riga" style="padding-top:0">
        <div class="cresci"><div>Sessione aperta</div>
          <div class="perche">Scade alle ${ora(s.scade)}. La scatoletta legge ogni ${s.secondi || 10} secondi
            finche' dura, poi torna da sola al passo normale.</div></div>
        <button class="btn piccolo" id="taratura-chiudi">chiudi</button>
      </div>
      <div class="griglia stretta" style="margin-top:10px">
        ${CARICHI.map(c => `<button class="btn" data-carico="${esc(c)}">${esc(c)}</button>`).join('')}
      </div>
      <div class="riga" style="margin-top:10px">
        <div class="cresci"><input id="taratura-nome" placeholder="un altro carico…"></div>
        <button class="btn" id="taratura-segna">segna</button>
      </div>
      <div class="nota" style="margin-top:10px">Accendi il carico <b>e subito</b> premi il suo tasto. Lo scalino
        compare dopo circa tre minuti: tanto serve per avere letture stabili dopo l'accensione.</div>`
    : `<div class="riga" style="padding-top:0">
        <div class="cresci"><div>Nessuna sessione aperta</div>
          <div class="perche">Spegni tutto, apri la sessione, e accendi un carico per volta premendo il suo tasto.
            Ne esce il consumo del <b>tuo</b> camper invece di numeri da catalogo.</div></div>
        <button class="btn primario" id="taratura-apri">apri</button>
      </div>
      <div class="nota" style="margin-top:10px">La scatoletta se ne accorge al giro dopo, quindi fino a cinque minuti:
        comincia quando in alto a destra compare <b>dati di adesso</b>.</div>`;

  // **Chiusa, e in fondo alla pagina.** Chiesto il 28/11/2026. E' la cosa che
  // si usa una sera ogni tanto -- quella in cui si accende un carico per
  // volta -- mentre i dati fissi e il collegamento al cloud si guardano di
  // continuo. Stava per prima e aperta sempre, e andava scorsa ogni volta.
  //
  // `<details>` invece di un interruttore scritto a mano: si apre e si chiude
  // da se', la tastiera ci arriva gratis, e dentro un `<details>` chiuso gli
  // elementi **esistono** nel documento -- quindi il cablaggio dei tasti non
  // cambia di una riga.
  //
  // L'intestazione dice **a cosa serve**, non solo come si chiama: una
  // sezione chiusa che dicesse «Taratura» non la aprirebbe piu' nessuno,
  // perche' nessuno ricorda cosa c'e' dentro.
  return `<details class="scheda taratura" style="margin-top:18px;padding:12px 14px">
    <summary style="cursor:pointer;font-weight:600">Taratura dei consumi
      <div class="perche" style="font-weight:400;margin-top:4px">Una sera, accendendo
        un carico per volta, per misurare quanto consuma davvero ogni cosa a
        <b>12 V</b> — frigo, pompa, luci. E' l'unica strada: la Bluetti vede solo
        i suoi 230 V.</div></summary>
    <div style="margin-top:12px">
      <div class="scheda">${dentro}</div>
      ${segni ? `<div class="scheda" style="margin-top:10px">${segni}</div>` : ''}
    </div>
  </details>`;
}

async function vistaImpianto() {
  const d = await api('/impianto');
  // `colonnina_a` **non** sta fra i dati fissi, di proposito: ogni altra riga
  // qui cambia quando cambi un pezzo di camper, quella cambia a ogni piazzola.
  // Si scegle in «Quanto ci vuole a caricarla», dove si usa e dove si legge il
  // risultato. In archivio sta nella stessa tabella perche' deve essere la
  // stessa sull'iPad e sul telefono.
  const righe = (d.righe || []).filter(r => r.chiave !== 'colonnina_a').map(r => `<div class="riga">
      <div class="cresci">
        <div>${esc(etichetta(r.chiave))} ${bollo(r.misurato ? 'misurato' : r.valore == null ? 'incompleto' : 'stima')}</div>
        <div class="perche">${esc(r.nota || '')}</div>
      </div>
      <div style="width:132px;flex:none">
        ${r.unita === UNITA_SI_NO
          // **Tre voci, non due.** Una riga che nessuno ha ancora dichiarato
          // non e' un «no»: mostrandola cosi', chi apre l'Impianto per
          // cambiare tutt'altro e preme Salva trasforma un finto no in un no
          // vero -- e da li' la pagina comincia a chiamare «dal Charger» un
          // ramo sulla base di una decisione che nessuno ha preso.
          ? `<select data-chiave="${esc(r.chiave)}">
               <option value=""${r.valore == null ? ' selected' : ''}>non dichiarato</option>
               <option value="0"${r.valore != null && !Number(r.valore) ? ' selected' : ''}>no</option>
               <option value="1"${Number(r.valore) ? ' selected' : ''}>sì</option>
             </select>`
          : `<input type="number" step="any" data-chiave="${esc(r.chiave)}" value="${r.valore ?? ''}" placeholder="—">`}
        <div class="perche" style="text-align:right">${r.unita === UNITA_SI_NO ? '' : esc(r.unita || '')}</div>
      </div>
    </div>`).join('');
  const taratura = await bloccoTaratura();
  return `<div class="titolo">I dati fissi</div>
    <div class="nota">Questi sono i dati fissi del <b>tuo</b> camper: non stanno nel codice perché cambiano quando cambi un pezzo. Un valore che scrivi qui diventa <span class="bollo misurato">misurato</span>, e i conti che lo usano smettono di chiamarsi stime.</div>
    <div class="scheda">${righe}</div>
    <button class="btn primario largo" id="salva">Salva</button>
    <div class="titolo">Collegamenti</div>
    <div class="scheda">
      <div class="riga" style="padding-top:0">
        <div class="cresci"><div>Cloud Bluetti ${bollo(dati.collegamento?.collegato ? 'misurato' : 'incompleto')}</div>
          <div class="perche">${dati.collegamento?.collegato
            ? 'Collegato. Il permesso dura un mese e si rinnova da sé; se un giorno scade, ricollega da qui.'
            : 'Non collegato. Si apre la pagina di Bluetti, si entra col tuo account e si preme Agree.'}</div>
          <div class="perche">La pagina dirà <b>HomeAssistant</b> e parlerà di controllo a voce: è la porta pubblica che Bluetti tiene aperta per quell’integrazione, l’unica che esiste. Il permesso comprende anche il comando, non solo la lettura.</div>
        </div>
      </div>
      <div class="nota" style="margin-top:10px">Si apre la loro pagina, si preme <b>Agree</b>, e <b>poi</b> chiede l’accesso al tuo account Bluetti:
        entra lì e torni qui da solo. Su iPhone tutto questo succede in <b>Safari</b>, quindi l’accesso va fatto lì —
        essere entrato nell’app Bluetti del telefono non conta.</div>
      <a class="btn primario largo" style="display:block;text-align:center;text-decoration:none;margin-top:10px" href="${esc(dati.collegamento?.indirizzo || '#')}">${dati.collegamento?.collegato ? 'Ricollega' : 'Collega la Bluetti'}</a>
    </div>
    ${taratura}`;
}

// La fascia che dice l'eta' dei numeri.
//
// Stava solo nella prima schermata, e non bastava: Energia fa i conti sugli
// stessi numeri e ci mette accanto il bollo «misurato», che in questa app
// vuol dire «vengono dal tuo impianto» — affermava una freschezza che non
// c'era. E Comandi disegnava le levette secondo una lettura vecchia, accese
// come se fossero la posizione di adesso.
//
// Un numero vecchio dichiarato e' utile. Un numero vecchio spacciato per
// fresco e' peggio di nessun numero.
// Il travaso: le batterie di servizio che si ricaricano dall'inverter del
// Bluetti, senza colonnina attaccata. Non e' un guasto — qualcuno potrebbe
// volerlo — quindi la fascia non grida: dice il numero, dice da quanto, e
// dice quanto costa. Il conto di quel che si perde e' la ragione per cui
// vale la pena saperlo: un quinto dell'energia se ne va in calore.
function fasciaTravaso() {
  const t = dati.bluetti?.travaso;
  if (!t) return '';
  return `<div class="avviso" style="margin-bottom:12px">
    <b>Travaso in corso.</b> Dall’uscita 220 escono <b>${Math.round(t.watt)} W</b>
    da ${esc(dilloInOre(t.minuti / 60))}, e non c’è colonnina attaccata:
    sono le batterie di servizio che si ricaricano dall’inverter.
    Finora <b>${Math.round(t.wh_dalla_batteria)} Wh</b> usciti dalla Bluetti,
    di cui circa <b>${Math.round(t.persi_wh)} Wh</b> persi in calore fra inverter e caricatore.
    Se non è voluto, si spegne da <b>Comandi → Uscita 220</b>.
  </div>`;
}

function fasciaVecchia() {
  if (!dati.bluetti?.vecchia) return '';
  return `<div class="avviso" style="margin-bottom:12px">
    Questi numeri sono di <b>${esc(dilloInMinuti(dati.bluetti.minuti))}</b>.
    ${esc(dati.bluetti.avviso || 'Il cloud di Bluetti non risponde in questo momento.')}
    Si riprova da sé al prossimo giro; per averli adesso, <b>Impianto → Ricollega</b>.
  </div>`;
}

function vistaComandi() {
  const b = (dati.bluetti?.apparecchi || [])[0];
  const com = dati.comandi || {};
  if (!b) return `<div class="scheda"><div class="nota">Nessun apparecchio da comandare.</div></div>`;
  // Con numeri di ripiego le levette si spengono. Un interruttore non si puo'
  // pescare dall'archivio come un numero: deve arrivare davvero
  // all'apparecchio, e in questo momento non ci arriva. Lasciarlo premibile
  // vorrebbe dire far credere che la posizione mostrata sia quella di adesso.
  const vecchia = !!dati.bluetti?.vecchia;
  const righe = Object.entries(com).map(([k, def]) => `<div class="riga">
      <div class="cresci"><div>${esc(def.nome)}</div><div class="perche">${esc(def.avviso)}</div></div>
      <label class="levetta"><input type="checkbox" data-comando="${esc(k)}" ${b[k] ? 'checked' : ''} ${b[k] == null || vecchia ? 'disabled' : ''}><i></i></label>
    </div>`).join('');
  return `${fasciaVecchia()}${vecchia ? `<div class="nota">Le levette sono <b>spente</b> perché quel che vedi è l’ultima posizione conosciuta, non quella di adesso: un comando deve arrivare davvero alla Bluetti, e il cloud non lo passa. Si riaprono appena il collegamento torna.</div>` : ''}
    <div class="nota">I comandi arrivano alla Bluetti vera, in camper. Ogni interruttore chiede conferma prima di partire: <b>un tocco per sbaglio in tasca non deve spegnere la 220 col frigo acceso</b>.</div>
    <div class="scheda">${righe}</div>
    <div class="titolo">Modalità di lavoro</div>
    <div class="scheda"><div class="riga" style="padding:0">
      <div class="cresci"><div>${esc(b.modalita || '—')}</div><div class="perche">Si cambia dall'app Bluetti: da qui non la tocco, perché cambia il comportamento dell'apparecchio in modi che non posso verificare da remoto.</div></div>
    </div></div>`;
}

// ---------- conferma ----------

function conferma(titolo, testo, etichetta = 'Procedi') {
  return new Promise(risolvi => {
    const v = document.createElement('div');
    v.className = 'velo';
    v.innerHTML = `<div class="finestra">
      <h3 style="margin:0 0 8px">${esc(titolo)}</h3>
      <p style="color:var(--fioco);font-size:14px;margin:0 0 18px">${esc(testo)}</p>
      <div style="display:flex;gap:10px">
        <button class="btn" style="flex:1" data-no>Annulla</button>
        <button class="btn primario" style="flex:1" data-si>${esc(etichetta)}</button>
      </div></div>`;
    v.querySelector('[data-no]').onclick = () => { v.remove(); risolvi(false); };
    v.querySelector('[data-si]').onclick = () => { v.remove(); risolvi(true); };
    v.onclick = e => { if (e.target === v) { v.remove(); risolvi(false); } };
    document.body.appendChild(v);
  });
}

// ---------- accesso ----------

function vistaAccesso(primoAvvio) {
  $('#app').className = '';
  $('#app').innerHTML = `<main style="max-width:420px;margin:0 auto;padding-top:48px">
    <div style="text-align:center;margin-bottom:22px">
      <img src="icona.svg" alt="" style="width:76px;height:76px;border-radius:19px">
      <h1 style="font-size:23px;margin:12px 0 4px">Camper Servizi</h1>
      <div class="eti">${primoAvvio ? 'Primo avvio: crea il tuo accesso' : 'Gli impianti del camper, da remoto'}</div>
    </div>
    <div class="scheda">
      <form id="f">
        ${primoAvvio ? '<label class="campo"><span>Nome</span><input name="nome" required autocomplete="name"></label>' : ''}
        <label class="campo"><span>Email</span><input name="email" type="email" required autocomplete="email"></label>
        <label class="campo"><span>Password</span><input name="password" type="password" required minlength="8" autocomplete="${primoAvvio ? 'new-password' : 'current-password'}"></label>
        <button class="btn primario largo">${primoAvvio ? 'Crea l\'accesso' : 'Entra'}</button>
      </form>
    </div></main>`;
  $('#f').onsubmit = sicuro(async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const r = await api(primoAvvio ? '/registra' : '/entra', { method: 'POST', body: d });
    io = r.utente;
    await disegna();
  });
}

// ---------- il giro ----------

// Quali note ha aperto, per chiave. Vive fuori dal disegno perche' deve
// sopravvivergli: `#/adesso` ed `#/energia` si rifanno ogni due secondi e
// mezzo, e senza questo una nota aperta si richiuderebbe in faccia.
//
// In memoria e non in `localStorage`: alla riapertura della pagina e' giusto
// che siano chiuse -- e' tutto il senso della richiesta.
const NOTE_APERTE = new Set();

// Per i blocchi che nascono gia' come `<details>` nel markup -- la
// calcolatrice, gli apparecchi attesi -- e che quindi non passano da
// `comprimiNelTesto`. **Dare la chiave non basta: va anche riletta.** Il
// 28/11/2026 la calcolatrice aveva la chiave e il gestore del tocco la
// registrava, ma il suo markup non la consultava mai: a ogni ridisegno
// rinasceva chiusa, e da fuori sembrava un tasto che non funziona.
const apertoSe = chiave => (NOTE_APERTE.has(chiave) ? ' open' : '');

// Il tocco sul sommario si prende **delegato** su `#app`: i nodi cambiano a
// ogni giro, e un gestore attaccato a ciascun sommario andrebbe riattaccato
// ogni volta. `toggle` non risale, `click` si'.
document.addEventListener('click', ev => {
  const s = ev.target.closest?.('details[data-chiave] > summary');
  if (!s) return;
  const chiave = s.parentElement.dataset.chiave;
  if (!chiave) return;
  // Al momento del tocco `open` e' ancora quello di prima: lo stato nuovo e'
  // il suo contrario.
  if (s.parentElement.open) NOTE_APERTE.delete(chiave); else NOTE_APERTE.add(chiave);
});

async function disegna() {
  const h = location.hash || '#/adesso';
  if (!location.hash) location.hash = '#/adesso';
  dati = await api('/stato');
  $('#app').className = '';
  let dentro = '<div class="caricamento">…</div>';
  if (h.startsWith('#/energia')) dentro = vistaEnergia();
  else if (h.startsWith('#/comandi')) dentro = vistaComandi();
  else if (h.startsWith('#/storia')) dentro = await vistaStoria();
  else if (h.startsWith('#/impianto')) dentro = await vistaImpianto();
  else dentro = vistaAdesso();
  // Si confronta, non si sostituisce. `rifondi` tocca solo quel che e'
  // cambiato: i tasti restano gli stessi oggetti con i loro gestori, le
  // lancette e i numeri hanno un «prima» da cui partire — cioe' si possono
  // animare — e lo scorrimento della pagina non salta in cima a ogni giro.
  //
  // L'istantanea si prende **prima**: dopo, i numeri in pagina sono gia' quelli
  // nuovi e non ci sarebbe piu' traccia di dove stavano.
  const prima = istantanea($('#app'));
  // Le note lunghe si chiudono **qui**, sul testo, e non dopo nel DOM:
  // `rifondi` confronta, e una modifica fatta dopo il disegno verrebbe
  // annullata al giro successivo. Una chiamata sola, e vale per tutte le
  // pagine e per le note che verranno. Vedi note.js.
  // **Prima si comprime, poi si raccoglie.** All'incontrario le note lunghe
  // non sarebbero ancora `<details>` quando la raccolta passa, e resterebbero
  // su: proprio quelle che danno piu' fastidio.
  rifondi($('#app'), raccogliInFondo(comprimiNelTesto(guscio(dentro), NOTE_APERTE), { aperte: NOTE_APERTE }));
  scorri($('#app'), prima);
  aggancia();
  // Di ritorno dalla pagina di Bluetti: si dice com'è andata e si pulisce
  // l'indirizzo, che quel segnale non deve restare appeso a un ricaricamento.
  const esito = (location.hash.match(/[?&]bluetti=([a-z]+)/) || [])[1];
  if (esito) {
    history.replaceState(null, '', location.hash.replace(/[?&]bluetti=[a-z]+/, ''));
    brindello(esito === 'fatto' ? 'Bluetti collegata'
      : esito === 'annullato' ? 'Collegamento annullato'
      : esito === 'scaduto' ? 'Il collegamento è scaduto: ripremi il tasto e rifallo entro un quarto d’ora'
      : 'Il collegamento non è riuscito: riprova');
  }
}

function aggancia() {
  const r = $('#rileggi');
  if (r) r.onclick = sicuro(async () => { r.textContent = '…'; await api('/stato?fresco=1'); await disegna(); brindello('Riletto'); });

  // Riagganciare l'apparecchio al conto: la rotta c'era dal primo giorno, il
  // tasto no. Il 18/11 il proprietario ha rifatto l'Agree e la Bluetti e'
  // sparita dai valori — elenco pieno, stati vuoti — e l'unico rimedio stava
  // in un indirizzo che nessuna pagina chiamava.
  const ra = $('#riassocia');
  if (ra) ra.onclick = sicuro(async () => {
    ra.disabled = true;
    ra.textContent = 'Riaggancio\u2026';
    const e = await api('/bluetti/associa', { method: 'POST' });
    await disegna();
    // Il loro cloud dice OK a qualunque seriale: la prova vera e' che dopo
    // arrivino i numeri. Si riferisce quello, non la risposta.
    brindello(e.arrivano_i_numeri ? 'Riagganciata: arrivano i numeri'
      : 'Richiesta accettata, ma il cloud non manda ancora valori');
  });

  // Gli ampere sono un **elenco**, quindi un evento discreto: si salvano
  // nell'impianto e si ridisegna la pagina, cosi' si aggiornano anche i conti
  // del server. Niente `oninput`: era proprio il ricostruire a ogni tasto che
  // impediva di mettere un numero di una cifra sola dove ce n'era uno di due.
  const amp = $('#c-a-amp');
  if (amp) amp.onchange = sicuro(async () => {
    await api('/impianto/colonnina_a', { method: 'PUT', body: { valore: amp.value } });
    await disegna();
  });

  for (const id of ['c-da', 'c-a']) {
    const e = document.getElementById(id);
    if (!e) continue;
    // Si ricalcola mentre scrive, ma solo il riquadro: ridisegnare tutta la
    // pagina a ogni cifra farebbe perdere il fuoco dal campo.
    e.oninput = () => {
      const c = leggiCalc();
      const v = e.value === '' ? null : Number(e.value);
      if (id === 'c-da') c.da = v; else c.a = v;
      scriviCalc(c);
      const vecchio = e.closest('.scheda');
      const nuovo = document.createRange().createContextualFragment(calcolo()).firstElementChild;
      vecchio.replaceWith(nuovo);
      const rimesso = document.getElementById(id);
      // Su un <input type=number> spostare il cursore lancia InvalidStateError:
      // il fuoco serve, la posizione e' un di piu' che non vale un errore.
      if (rimesso) {
        rimesso.focus();
        try { rimesso.setSelectionRange(rimesso.value.length, rimesso.value.length); } catch { /* i campi numerici non lo permettono */ }
      }
      aggancia();
    };
  }

  const g = $('#giorni');
  if (g) g.onchange = sicuro(async () => { localStorage.setItem('giorni', g.value); await disegna(); });

  const s = $('#salva');
  if (s) s.onclick = sicuro(async () => {
    // **Solo i campi.** `data-chiave` lo portano anche i <details> che si
    // aprono e si chiudono -- le note raccolte in fondo, la calcolatrice, il
    // registro -- e con un selettore largo il salvataggio chiede
    // `PUT /impianto/note-in-fondo`, prende un 404 e mostra un errore a ogni
    // salvataggio. Visto il 21/12/2026.
    const campi = [...document.querySelectorAll('input[data-chiave], select[data-chiave]')];
    for (const c of campi) await api('/impianto/' + encodeURIComponent(c.dataset.chiave), { method: 'PUT', body: { valore: c.value } });
    brindello('Impianto aggiornato');
    await disegna();
  });

  const ta = $('#taratura-apri');
  if (ta) ta.onclick = sicuro(async () => {
    await api('/taratura/apri', { method: 'POST', body: { minuti: 30 } });
    brindello('Taratura aperta per 30 minuti');
    await disegna();
  });

  const tc = $('#taratura-chiudi');
  if (tc) tc.onclick = sicuro(async () => {
    await api('/taratura/chiudi', { method: 'POST', body: {} });
    brindello('Taratura chiusa');
    await disegna();
  });

  // Segnare e' l'unica cosa che si fa col carico in mano: deve costare un tocco
  // e non deve ridisegnare la pagina sotto le dita, altrimenti si perde il
  // tasto successivo. Si avvisa e si ridisegna dopo.
  const segnaCarico = async (nome) => {
    await api('/taratura/segna', { method: 'POST', body: { nome } });
    brindello(`Segnato: ${nome}`);
    await disegna();
  };
  for (const b of document.querySelectorAll('[data-carico]')) {
    b.onclick = sicuro(() => segnaCarico(b.dataset.carico));
  }
  const ts = $('#taratura-segna');
  if (ts) ts.onclick = sicuro(async () => {
    const campo = $('#taratura-nome');
    const nome = (campo?.value || '').trim();
    if (!nome) { brindello('Scrivi come si chiama il carico'); return; }
    await segnaCarico(nome);
  });

  for (const b of document.querySelectorAll('[data-accetta]')) {
    b.onclick = sicuro(async () => {
      const r = await api('/taratura/accetta/' + b.dataset.accetta, { method: 'POST', body: {} });
      brindello(`Salvato in impianto: ${num(r.ampere, 2)} A`);
      await disegna();
    });
  }
  for (const b of document.querySelectorAll('[data-scorda]')) {
    b.onclick = sicuro(async () => {
      await api('/taratura/segni/' + b.dataset.scorda, { method: 'DELETE' });
      await disegna();
    });
  }

  for (const l of document.querySelectorAll('[data-comando]')) {
    l.onchange = sicuro(async () => {
      const quale = l.dataset.comando;
      const acceso = l.checked;
      const def = (dati.comandi || {})[quale] || {};
      l.checked = !acceso;                                  // si muove solo dopo il sì
      const ok = await conferma(`${def.nome}: ${acceso ? 'accendere' : 'spegnere'}?`, def.avviso || '', acceso ? 'Accendi' : 'Spegni');
      if (!ok) return;
      await api('/comandi/' + encodeURIComponent(quale), { method: 'POST', body: { conferma: true, acceso } });
      brindello(`${def.nome}: ${acceso ? 'acceso' : 'spento'}`);
      await disegna();
    });
  }
}

// ---------- l'app che si accorge di essere vecchia ----------
//
// Un'app aggiunta alla schermata Home di iPhone non si ricarica da sola: iOS
// la tiene sospesa e riaprendola riprende la pagina di prima. Chi la usa non
// ha modo di accorgersene, perche' li' dentro non c'e' nemmeno il tasto di
// ricarica di Safari.
//
// Allora chiede lei: a ogni ritorno in primo piano confronta l'impronta del
// programma con quella che aveva all'avvio. Se e' cambiata, si ricarica.
let improntaMia = null;

async function controllaVersione() {
  let v;
  try { v = (await (await fetch('/api/health', { cache: 'no-store' })).json())?.versione; } catch { return; }
  if (!v) return;
  if (improntaMia == null) { improntaMia = v; return; }
  if (v === improntaMia) return;
  brindello('Nuova versione: ricarico\u2026');
  // Un attimo perche' si legga l'avviso, e la ricarica senza la cache
  setTimeout(() => location.reload(), 900);
}

// ---------- il conto alla rovescia ----------
//
// Il server legge la Bluetti a intervalli suoi e dice in /stato quando tocca
// alla prossima. La pagina lo mostra piccolo accanto all'ora, e allo scoccare
// si ricarica da se': senza quello il numero scenderebbe e i dati resterebbero
// fermi, che e' peggio di non avere il conto.
//
// Tre cautele, tutte imparate dal buon senso piu' che dai guasti:
//
// 1. **La grazia.** Il giro del server dura qualche secondo — e se il cloud
//    rifiuta, aspetta sei secondi e riprova. Chiedere allo scoccare esatto
//    riporterebbe il numero di prima. Si aspetta un momento.
// 2. **Solo dove non si scrive.** `disegna()` rifa' tutta la pagina. In
//    «Impianto» si compilano caselle, in «Comandi» si preme: una ricarica
//    automatica sotto le dita cancellerebbe quel che si sta facendo. Li' il
//    conto si vede ma non ricarica niente.
// 3. **Non a scheda nascosta.** Un telefono in tasca non deve chiedere niente.
const GRAZIA_S = 7;
const STANZE_VIVE = ['#/adesso', '#/energia'];
let ultimoAuto = 0;

// Mentre qualcuno tocca la pagina, la pagina non si ridisegna.
//
// Col vivo acceso `#/adesso` si rifa' ogni due secondi e mezzo, e si rifa'
// **sostituendo tutto**: ogni tasto viene distrutto e ricreato. Su un telefono
// un tocco dura qualche decimo di secondo, e se il ridisegno capita in mezzo
// il tocco cade su un elemento che non esiste piu' -- non succede niente, e
// sembra un tasto rotto.
//
// Il 19/11/2026 e' successo con «Riassocia l'apparecchio»: premuto piu' volte,
// nessuna richiesta mai arrivata al server. E valeva per tutti i comandi di
// quella vista, interruttori della 220 compresi.
//
// Prima del vivo la pagina si rifaceva al massimo ogni quindici secondi e il
// problema non si vedeva: l'ho creato accendendo il vivo.
//
// Dieci secondi di quiete dopo l'ultimo tocco. Chi guarda e basta non tocca
// niente e vede i numeri muoversi; chi sta usando un tasto ha il tempo di
// premerlo, leggere la conferma e rispondere.
let ultimoTocco = 0;
for (const evento of ['pointerdown', 'touchstart', 'keydown']) {
  document.addEventListener(evento, () => { ultimoTocco = Date.now(); },
    { passive: true, capture: true });
}
// Dieci secondi erano il rimedio a un guasto che non c'e' piu'.
//
// Servivano perche' il ridisegno distruggeva e ricreava ogni tasto, e un dito
// che scendeva durante il ridisegno trovava il vuoto. Da quando la pagina si
// rifonde invece di sostituirsi, il tasto e' lo stesso oggetto prima e dopo:
// la pressione arriva comunque, ed e' provato in test/rifondi.prova.html.
//
// Resta una quiete breve, per una ragione diversa e piu' sottile: un tasto puo'
// **cambiare significato**. «Accendi» diventa «Spegni» appena il comando passa,
// e il gestore con lui. Se cambiasse nel decimo di secondo fra il dito che
// scende e il dito che lascia, si premerebbe l'altro. Due secondi bastano a
// coprire un tocco; dieci erano una pagina ferma.
const QUIETE_MS = 2000;

function battito() {
  const el = $('#conto');
  if (!el) return;
  const vivo = !!dati?.vivo;
  const p = dati?.prossima_lettura;
  const s = p ? Math.round((new Date(p).getTime() - Date.now()) / 1000) : null;

  // Cosa si scrive nell'angolo.
  if (vivo) {
    // Col vivo non c'e' nessun conto alla rovescia da fare: non si aspetta
    // niente, i numeri arrivano.
    el.textContent = '\u25cf dal vivo';
    el.setAttribute('class', 'conto vicino');
  } else if (s == null) {
    el.textContent = '';
    return;
  } else if (s > 0) {
    el.textContent = `\u21bb ${s} s`;
    el.setAttribute('class', 'conto' + (s <= 10 ? ' vicino' : ''));
    return;
  } else {
    el.textContent = '\u21bb aggiorno\u2026';
    el.setAttribute('class', 'conto vicino');
  }

  // E quando si richiede.
  //
  // `document.hidden` e' il paletto che conta, e viene prima di tutto: appena
  // il telefono va in tasca si smette di chiedere, e dopo novanta secondi di
  // silenzio la scatoletta torna lenta da se'. Nessuno deve scaricare la
  // batteria del camper per aver lasciato una pagina aperta.
  if (document.hidden) return;
  if (!STANZE_VIVE.some(v => (location.hash || '#/adesso').startsWith(v))) return;
  // Non si ridisegna sotto le dita di nessuno, ne' mentre una conferma aspetta
  // una risposta: quella e' un riquadro che il ridisegno porterebbe via.
  if (Date.now() - ultimoTocco < QUIETE_MS) return;
  if (document.querySelector('.conferma, dialog[open]')) return;
  // Senza il vivo si aspetta che la lettura sia scaduta; col vivo no, perche'
  // non c'e' una prossima lettura da aspettare -- la scatoletta ne manda una
  // ogni dieci secondi.
  if (!vivo && (s == null || s > -GRAZIA_S)) return;
  // Due secondi e mezzo col vivo, quindici senza. Aspettarne quindici mentre
  // la scatoletta manda ogni dieci vorrebbe dire dati freschi fatti
  // invecchiare qui dentro.
  if (Date.now() - ultimoAuto < (vivo ? 2500 : 15000)) return;
  ultimoAuto = Date.now();
  disegna().catch(() => { /* un giro saltato non e' un errore da mostrare */ });
}

setInterval(battito, 1000);

document.addEventListener('visibilitychange', () => { if (!document.hidden) controllaVersione(); });
window.addEventListener('focus', controllaVersione);
setInterval(controllaVersione, 10 * 60 * 1000);

async function avvia() {
  try {
    await controllaVersione();          // prende l'impronta di partenza
    const r = await api('/io');
    io = r.utente;
    if (!io) return vistaAccesso(r.primoAvvio);
    await disegna();
  } catch (e) {
    $('#app').className = '';
    $('#app').innerHTML = `<main style="padding-top:60px;text-align:center">
      <div class="avviso" style="display:inline-block;text-align:left">${esc(e.message)}</div>
      <div style="margin-top:16px"><button class="btn" onclick="location.reload()">Riprova</button></div></main>`;
  }
}

window.addEventListener('hashchange', () => { if (io) disegna().catch(e => brindello(e.message)); });
avvia();
