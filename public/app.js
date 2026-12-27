/* Camper dashboard – SPA senza framework */
(() => {
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(+n || 0);
const num = (n, d = 1) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(+n || 0);

// Quanto misura una riga sulla mappa, in chilometri.
//
// Sta qui e non dentro una funzione sola perche' la usano in due: la riga
// della tappa, per dire quando il disegno non somiglia ai chilometri veri, e
// il riquadro di «Ridisegna», per mostrarlo prima di rifarlo.
const lungaQuantoRiga = g => {
  if (!Array.isArray(g) || g.length < 2) return 0;
  const rad = x => x * Math.PI / 180;
  let t = 0;
  for (let i = 1; i < g.length; i++) {
    const [a1, o1] = g[i - 1], [a2, o2] = g[i];
    const h = Math.sin(rad(a2 - a1) / 2) ** 2 + Math.cos(rad(a1)) * Math.cos(rad(a2)) * Math.sin(rad(o2 - o1) / 2) ** 2;
    t += 12742 * Math.asin(Math.sqrt(h));
  }
  return t;
};

// Il numero di park4night da quel che si e' scritto: nudo, col cancelletto, o
// dentro un indirizzo incollato. Stessa regola del server (`geo.js`), che qui
// serve solo a costruire il collegamento mentre si scrive.
// **Quando la pagina aperta non e' piu' quella del server.**
//
// Un'app aggiunta alla schermata Home non si ricarica da sola: il sistema la
// tiene sospesa, e riaprendola riprende il programma che aveva. Dal di fuori
// non c'e' modo di svegliarla -- il server puo' servire il file nuovo quanto
// vuole, chi ha la pagina in mano continua con quello vecchio.
//
// E' successo due volte: il 18/11/2026 nell'app dei servizi, e il 22/11 qui,
// col tasto «Ridisegna» nuovo sul server e quello di prima in mano. Nessuna
// delle due volte la pagina aveva qualcosa da dire.
//
// L'unico che puo' accorgersene e' il programma stesso: conosce l'impronta
// con cui e' stato caricato (sta nel suo indirizzo) e puo' chiedere al server
// quale sta servendo. Quando le due non coincidono lo dice, e si ricarica solo
// se glielo si chiede: ricaricare da soli mentre qualcuno sta scrivendo una
// tappa gli butterebbe via quel che ha scritto.
const MIA_VERSIONE = (() => {
  try {
    const mio = [...document.scripts].map(x => x.src).find(x => /\/app\.js\?/.test(x));
    return mio ? new URL(mio).searchParams.get('v') : null;
  } catch { return null; }
})();

let avvisatoDellaVersione = false;
async function guardaSeSonoVecchio() {
  if (!MIA_VERSIONE || avvisatoDellaVersione) return;
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    const d = await r.json();
    if (!d?.versione || d.versione === MIA_VERSIONE) return;
    avvisatoDellaVersione = true;
    const barra = document.createElement('div');
    barra.className = 'barra-versione';
    barra.innerHTML = '\u2728 C\u2019\u00e8 una <b>versione nuova</b> del programma. '
      + '<button class="btn sm primary" type="button">Ricarica</button>';
    barra.querySelector('button').onclick = () => location.reload(true);
    document.body.appendChild(barra);
  } catch { /* senza rete non si sa, e non si dice niente */ }
}
// Si guarda all'apertura e ogni tanto: un'app sospesa per giorni si risveglia
// senza ricaricare, ed e' proprio quel caso che va preso.
setTimeout(guardaSeSonoVecchio, 4000);
setInterval(guardaSeSonoVecchio, 10 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) guardaSeSonoVecchio(); });

const numeroP4n = v => (String(v ?? '').match(/(?:place|lieu)\/(\d{2,9})/i)
  || String(v ?? '').match(/^#?\s*(\d{2,9})$/) || [])[1] || null;

const fdate = d => d ? new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fdt = d => d ? new Date(d).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const iso = d => { if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10); const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const dur = s => { if (!s) return '—'; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}h ${m}m` : `${m} min`; };
const today = () => iso(new Date());
// Le valute che si possono scegliere su ogni importo. L'euro e' il metro con
// cui si fanno i totali: ogni spesa porta il cambio del suo giorno, congelato.
// L'elenco vero lo tiene il servizio, che e' anche quello che sa dare i cambi:
// qui dentro resta solo una scorta per i primi istanti, prima che arrivi.
let VALUTE = { EUR: '\u20ac Euro', CHF: 'CHF Franchi svizzeri', GBP: '\u00a3 Sterline', NOK: 'kr Corone norvegesi', SEK: 'kr Corone svedesi', DKK: 'kr Corone danesi' };
// `senzaEuro` per il cambio del viaggio: li' l'euro non e' una scelta, e'
// l'assenza di una scelta - «1 euro = 1,16 euro» non vuol dire niente, e
// salvato non si applicherebbe a niente. Nascendo la tendina su Euro, bastava
// scrivere il numero e salvare per non accorgersene.
const scegliValuta = (nome, scelta, { senzaEuro = false } = {}) => `<select name="${nome}">${
  senzaEuro ? `<option value="" ${scelta ? '' : 'selected'}>\u2014 quale valuta \u2014</option>` : ''
}${Object.entries(VALUTE).filter(([c]) => !(senzaEuro && c === 'EUR')).map(([c, e]) => `<option value="${c}" ${c === (scelta || (senzaEuro ? '' : 'EUR')) ? 'selected' : ''}>${e}</option>`).join('')}</select>`;
// Un importo in valuta si legge com'e' stato speso, con accanto quanto fa in
// euro - e, quando il cambio e' quello del proprietario, con detto che e' suo:
// un euro calcolato col cambio della BCE e uno calcolato col tuo si
// assomigliano troppo per lasciarli indistinguibili. Le spese scritte prima di
// questa riga non hanno la fonte e restano com'erano.
const importoConValuta = (v, valuta, cambio, fonte, quando) => valuta && valuta !== 'EUR'
  ? `${num(v, 2)} ${valuta} <span class="muted">(${eur(v * (cambio || 1))})</span>${fonte === 'tuo' ? ` <span class="small muted">${quando ? `cambio tuo del ${fdate(quando)}` : 'cambio tuo'}</span>` : ''}`
  : eur(v);

// Come si fa una tappa. In camper e' il caso normale; gli altri hanno una
// compagnia, un orario e un biglietto, e sulla mappa una linea tutta loro.
// Un viaggio ha tre momenti: lo si pensa, lo si fa, e poi resta.
const STATI = { bozza: 'in costruzione', open: 'in corso', closed: 'concluso' };
const nomeStato = t => STATI[t?.status] || t?.status || '';

const MEZZI = { camper: ['\ud83d\ude90', 'In camper'], traghetto: ['\u26f4\ufe0f', 'Traghetto'],
  aereo: ['\u2708\ufe0f', 'Aereo'], treno: ['\ud83d\ude86', 'Treno'], bus: ['\ud83d\ude8c', 'Bus'],
  bici: ['\ud83d\udeb2', 'In bici'], piedi: ['\ud83e\udd7e', 'A piedi'] };
const mezzoDi = l => MEZZI[l?.mezzo] ? l.mezzo : 'camper';

// **Quanta strada si fa in un giorno, in cinque gradini.** Le soglie sono del
// proprietario: oltre 500 km, da 300 a 500, da 100 a 300, da 20 a 100, meno di
// 20. Servono al calendario per dare a ogni cella il suo colore, e contano
// **solo i chilometri in camper**: un giorno di traghetto non e' un giorno di
// guida, e tingerlo di scuro direbbe che si e' faticato quando invece si e'
// stati a bordo.
//
// `null` quando il numero non c'e'. Non e' pignoleria: `0` vuol dire «il
// camper non si e' mosso», che e' uno zero che si conosce, mentre `null` vuol
// dire «non lo so». Facendoli finire nella stessa fascia, un giorno di cui non
// sappiamo niente si colorerebbe come un giorno di riposo -- l'errore che
// rassicura, che e' sempre il verso peggiore in cui sbagliare.
const fasciaKm = km => {
  const n = typeof km === 'number' ? km : (km === '' || km === null || km === undefined ? NaN : Number(km));
  if (!Number.isFinite(n)) return null;
  if (n > 500) return 4;
  if (n >= 300) return 3;
  if (n >= 100) return 2;
  if (n >= 20) return 1;
  return 0;
};
const inCamper = l => mezzoDi(l) === 'camper';
// Chi si muove a muscoli: stesso elenco che sta sul server, perche' i conti
// si fanno li' e il disegno si fa qui. Serve a dargli un colore e uno strato
// propri, separati dal traghetto: un giro in bici e una traversata non si
// accendono insieme.
const A_MUSCOLI = new Set(['bici', 'piedi']);
const aMuscoli = l => A_MUSCOLI.has(mezzoDi(l));
// Su quale strato della mappa va una tratta. Tre famiglie, non due: il camper,
// i mezzi col biglietto - traghetto, aereo, treno, bus - e chi va a muscoli.
// Questi ultimi prendono uno strato a testa, cosi' si possono guardare i soli
// giri a piedi senza accendere anche le pedalate: un traghetto e una pedalata
// non sono la stessa cosa, e nemmeno una pedalata e una camminata.
// Le tappe dove il camper ci arriva davvero: quelle guidate e quelle su cui
// ci si fa portare, perche' sul traghetto il camper ci sale. Un giro in bici
// o a piedi finisce dove il camper non c'e': proporre di parcheggiarlo li', o
// passare da li' per calcolare la strada, vuol dire mandarlo dove non puo'
// andare.
// Come si chiama una cosa sulla mappa, perche' un tasto la ritrovi. Senza id
// non si fabbrica una chiave: porterebbe a cercare qualcosa che non c'e'.
// Gli allenamenti divisi per disciplina. Pedalare e camminare non sono la
// stessa cosa: sommarli fa un totale che non risponde a nessuna domanda,
// perche' 150 km sono tanti a piedi e pochi in bici.
//
// I chilometri che non ci sono restano `null`, non zero: il nuoto in piscina
// e la palestra non si misurano in chilometri, e scrivere «0 km» direbbe che
// non ci si e' mossi. Basta pero' una sola uscita misurata perche' il totale
// si dica: quei chilometri sono veri.
const perDisciplina = allenamenti => {
  const per = new Map();
  for (const w of allenamenti || []) {
    const sport = String(w.sport || '').trim() || 'Altro';
    if (!per.has(sport)) per.set(sport, { sport, n: 0, metri: 0, misurata: false, kcal: 0 });
    const r = per.get(sport);
    r.n++;
    // Attenzione: qui `num` formatta, non converte. La distanza va letta con
    // Number, e il `> 0` scarta da solo il null e la stringa vuota, che
    // Number manderebbe a zero.
    const m = Number(w.distance_m);
    if (Number.isFinite(m) && m > 0) { r.metri += m; r.misurata = true; }
    const k = Number(w.calories);
    if (Number.isFinite(k)) r.kcal += k;
  }
  return [...per.values()]
    .map(r => ({ sport: r.sport, n: r.n, km: r.misurata ? Math.round(r.metri / 100) / 10 : null, kcal: r.kcal }))
    .sort((a, b) => (b.km ?? -1) - (a.km ?? -1) || b.n - a.n);
};

const chiaveMappa = (tipo, id) => tipo && id != null && id !== '' ? `${tipo}:${id}` : null;

// Il tasto che da una riga porta al suo punto sulla mappa del viaggio. Maps
// porta via dalla pagina; questo fa il contrario: resta, e inquadra la cosa
// sulla mappa che si ha gia' sotto gli occhi.
const tastoVaiA = (tipo, id, cosa = 'questo punto') => {
  const k = chiaveMappa(tipo, id);
  return k ? `<button type="button" class="btn sm ghost" data-vaia="${k}" title="Fammi vedere ${esc(cosa)} sulla mappa">\ud83d\udccd Dov\u2019\u00e8</button>` : '';
};

// Il gemello di `tastoVaiA`, e sono due cose diverse che devono restare due.
// «Dov'e'» inquadra una cosa lasciando acceso tutto il resto: serve a capire
// dove sta rispetto al viaggio. «Solo questa» spegne tutto il resto: serve a
// guardarla, coi suoi numeri sotto.
const tastoSoloQuesta = (tipo, id, cosa = 'questo punto') => {
  const k = chiaveMappa(tipo, id);
  return k ? `<button type="button" class="btn sm ghost" data-solo="${k}" title="Spegni il resto e mostrami solo ${esc(cosa)}">\ud83d\udd0d Solo questa</button>` : '';
};

// La mappa del viaggio aperta adesso, e come farle inquadrare una cosa. La
// riempie `mappaDelViaggio`; finche' non c'e' nessuna mappa il tasto non fa
// niente invece di rompersi.
let portamiSullaMappa = null;
// Lo stesso per «Solo questa». Ritorna false se quella cosa non ha niente da
// disegnare, e chi chiama lo dice invece di lasciare una mappa vuota.
let soloQuestoSullaMappa = null;
// Lo stesso, ma per un giorno intero invece che per un punto solo: lo assegna
// `viewTrip`, dove vivono la mappa e i suoi segnalibri.
let soloIlGiornoSullaMappa = null;
// **Il tempo dentro il popup di un giorno.** Si chiede dopo che il popup e'
// gia' aperto, perche' passa dalla rete: aspettarlo vorrebbe dire tenere il
// dito fermo su una cella che non si apre.
//
// Il posto nasce vuoto e resta vuoto se non si sa niente. Uno zero gradi e
// un'icona di sole sono due affermazioni, e in quel caso tutte e due false -
// ed e' il verso in cui sbagliare costa di piu', perche' chi legge «3 gradi»
// si veste per tre gradi.
//
// Sotto i numeri sta scritto **di che cosa si tratta**: il tempo che ha fatto,
// una previsione con l'ora in cui e' stata letta, o la media degli anni
// passati con detto chiaro che non e' una previsione. Senza quella riga le tre
// cose si leggono uguali, e una media di maggio diventa «domani piove».
const meteoNelPopup = async (bg, g, d) => {
  const dove = bg.querySelector('[data-meteo]');
  if (!dove || !g.data) return;
  // Il punto: dove si dorme, se c'e'; se no l'arrivo dell'ultima tratta
  // scelta. Senza un punto non c'e' un tempo da chiedere.
  const ultima = (g.tratte || []).filter(t => t.scelta !== false).slice(-1)[0];
  const lat = g.sosta?.lat ?? ultima?.to_lat;
  const lon = g.sosta?.lon ?? ultima?.to_lon;
  if (lat == null || lon == null) return;
  dove.innerHTML = '<span class="small muted">leggo il tempo\u2026</span>';
  try {
    const r = await fetch('/api/meteo?lat=' + encodeURIComponent(lat)
      + '&lon=' + encodeURIComponent(lon) + '&giorno=' + encodeURIComponent(g.data));
    if (!r.ok) throw new Error('niente');
    const m = await r.json();
    dove.innerHTML = `<div class="meteo-riga">
      <span class="faccia">${m.faccia || ''}</span>
      <span class="gradi">${m.tmin != null ? m.tmin + '\u00b0' : '\u2014'} / ${m.tmax != null ? m.tmax + '\u00b0' : '\u2014'}</span>
      <span class="small muted">${esc(m.nome || '')}</span>
    </div><div class="small muted meteo-detto">${esc(m.detto || '')}</div>`;
  } catch {
    // Non si sa: lo si dice. Il posto vuoto senza spiegazione farebbe pensare
    // a un guasto; una faccina inventata farebbe molto peggio.
    dove.innerHTML = '<span class="small muted">Il tempo di questo giorno non si sa.</span>';
  }
};

// Una volta sola, qui al livello del file, e non dentro viewTrip: un
// ascoltatore aggiunto li' si moltiplicherebbe a ogni ridisegno della pagina,
// e l'avviso «niente tracciato» uscirebbe tre volte di fila.
document.addEventListener('click', e => {
  const b = e.target && e.target.closest && e.target.closest('[data-solo]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  // La mappa sta in una scheda che puo' essere chiusa: si apre prima, se no
  // si spegnerebbe il viaggio su una mappa che nessuno sta guardando.
  const viaggio = (String(location.hash || '').match(/^#\/trip\/(\d+)/) || [])[1];
  // La mappa sta in cima e non ha piu' una scheda da aprire: si va a vederla.
  if (viaggio) $('#map')?.closest('.card')?.scrollIntoView({ block: 'start' });
  if (!soloQuestoSullaMappa || !soloQuestoSullaMappa(b.dataset.solo))
    toast('Questa tappa non ha ancora un tracciato da mostrare', true);
});
// La mappa viva, per rimisurarla quando la sua scheda torna visibile.
let mappaViaggioViva = null;
// La mappa nasce dentro la scheda nascosta - si apre «Il giro», non la mappa -
// e li' Leaflet la misura 0x0. `fitBounds` su una misura zero non fallisce in
// silenzio: sceglie lo zoom massimo. Misurato il 22/12/2026 sul viaggio di
// Scozia: zoom 19, centro in mezzo al Mare del Nord, tessere caricate, niente
// che somigli a un guasto. `invalidateSize` rimisura il contenitore ma non
// rifa' l'inquadratura, percio' serve rifarla - una volta sola, la prima volta
// che si va a vedere la mappa: chi la sposta e torna dal Giro se la deve
// ritrovare dove l'aveva lasciata.
let inquadraIlViaggio = null;
let mappaDaInquadrare = false;

// Le cinque schede dentro un viaggio. La pagina era un rotolo - trenta giorni
// di Scozia fanno 28 tappe, 90 soste, 30 giornate di diario - e la mappa, che
// e' la cosa che si guarda di piu', era schiacciata in mezzo alla colonna.
// Niente va tolto: va solo smesso di mostrarlo tutto insieme.
// **Le sei tendine della pagina di un viaggio.** Le cinque schede di prima
// risolvevano il rotolo e portavano un difetto loro: per vedere una cosa
// bisognava sapere dietro quale linguetta stava, e da una scheda non si sapeva
// che cosa ci fosse nelle altre. Adesso la strada e' una sola - i numeri, la
// mappa col filmato, il calendario - e sotto sei tendine che **dicono che cosa
// contengono anche da chiuse**.
const TENDINE = {
  tappe: ['\ud83e\udded', 'Tappe e soste'],
  spese: ['\ud83d\udcb6', 'Spese e budget'],
  foto: ['\ud83d\udcf7', 'Foto'],
  diario: ['\ud83d\udcd3', 'Diario'],
  info: ['\ud83d\udcce', 'Info e link'],
  allenamenti: ['\ud83d\udc5f', 'Allenamenti'],
};

// **Gli indirizzi vecchi.** `#/trip/38/conti` sta nei preferiti di qualcuno, o
// e' stato mandato a qualcuno: deve continuare a portare alle spese. La mappa
// non ha piu' una tendina perche' sta in cima, quindi il suo indirizzo apre la
// pagina e basta - che e' esattamente dove la mappa si trova.
const DA_SCHEDA = { mappa: null, giro: 'tappe', conti: 'spese', diario: 'diario', utile: 'info' };

// hasOwnProperty e non TENDINE[nome]: «constructor» e «toString» sono proprieta'
// di qualunque oggetto, e #/trip/38/constructor aprirebbe una tendina che non c'e'.
const tendinaDallHash = h => {
  const m = String(h || '').match(/^#\/trip\/\d+\/([a-z]+)/);
  if (!m) return null;
  const n = m[1];
  if (Object.prototype.hasOwnProperty.call(TENDINE, n)) return n;
  if (Object.prototype.hasOwnProperty.call(DA_SCHEDA, n)) return DA_SCHEDA[n];
  return null;
};

// Il cartellino di una tendina chiusa. Una tendina vuota **dice che e' vuota**
// invece di sparire: sparire e' il modo piu' veloce per far credere che una
// cosa non si possa fare.
function cartellinoTendina(quante) {
  return quante ? String(quante) : 'nessuna';
}


// Nella sua scheda la mappa prende l'altezza che resta sotto i riquadri. Non e'
// un numero fisso: quanti riquadri ci siano dipende dal viaggio - uno senza
// allenamenti ne ha due di meno - e su un telefono occupano piu' righe.
function adattaAltezzaMappa() {
  const el = $('#map');
  // **La guardia va scritta in positivo.** Sulla pagina dell'ospite questa
  // misura non va fatta: li' la mappa ha la sua altezza, e allungarla a tutta
  // la finestra e' il difetto che l'ospite vedeva toccando due volte una voce
  // di legenda. Il segno di «siamo nella pagina di un viaggio» era la scheda
  // che conteneva la mappa; dal 23/12/2026 la mappa sta in cima e fuori da
  // ogni tendina, quindi quel segno non c'e' piu' e ne serve uno suo. Scritta
  // al contrario - «esci solo se trovi qualcosa di nascosto» - tornerebbe a
  // non scattare proprio dove deve: `closest` da' null, la condizione e'
  // falsa, e la misura si fa lo stesso.
  if (!el || !el.closest('[data-mappa-viaggio]')) return;
  // Quel che le sta sopra e sotto quando e' al suo posto: la fascia col nome
  // della sezione, che resta appiccicata in cima, e sul telefono la barra
  // delle sezioni in basso. Non si misura da dove la mappa sta adesso, che e'
  // ancora sotto i riquadri: si misura da dove stara' dopo lo scorrimento.
  const banda = $('.dove');
  const sopra = banda && getComputedStyle(banda).position === 'sticky' ? banda.getBoundingClientRect().height : 0;
  const sotto = $('.tabbar')?.getBoundingClientRect().height || 0;
  // E la targa di «Solo questa», quando c'e': sta sotto la mappa, ed e' la
  // riga che dice che il resto del viaggio e' spento. Senza toglierle il suo
  // posto, nasceva da 597 a 757 px su una finestra alta 681, con la barra in
  // basso che ne copriva gli ultimi 69: i numeri sotto gli occhi e il motivo
  // per cui non sono quelli del viaggio fuori schermo.
  const targa = $('#targa-tappa');
  const sua = targa && !targa.hidden ? targa.getBoundingClientRect().height : 0;
  el.style.height = Math.max(260, Math.round(window.innerHeight - sopra - sotto - sua - 24)) + 'px';
}

// Cambiare scheda **non ridisegna la pagina**: ridisegnare vorrebbe dire rifare
// la mappa da capo, e un tocco su una linguetta costerebbe una chiamata al
// server e una mappa nuova. Si mostra e si nasconde, e l'indirizzo si riscrive
// con replaceState, che non fa scattare hashchange.
// Aprire una tendina non ridisegna la pagina: ridisegnare rifarebbe la mappa, e
// aprire una tendina costerebbe una chiamata al server e una mappa nuova. Si
// apre, e l'indirizzo si riscrive con replaceState, che non fa scattare
// hashchange.
function apriTendina(tripId, nome) {
  const quale = Object.prototype.hasOwnProperty.call(TENDINE, nome) ? nome : null;
  if (quale) {
    const d = $('[data-tendina="' + quale + '"]');
    if (d) d.open = true;
  }
  history.replaceState(null, '', '#/trip/' + tripId + (quale ? '/' + quale : ''));
  if (quale) $('[data-tendina="' + quale + '"]')?.scrollIntoView({ block: 'start' });
}


const conIlCamper = tappe => (tappe || []).filter(l => !A_MUSCOLI.has(mezzoDi(l)));

// **Il conto di ogni giorno del viaggio.** Ci stanno sopra il calendario e il
// popup di ogni giorno: tutto quel che la pagina dice di un giorno passa di
// qui, quindi ogni cosa che sbaglia qui la pagina la mostra convinta.
//
// Di ogni giorno si sa: il numero, la data quando c'e', i chilometri **in
// camper** (quelli che danno il colore), i chilometri a muscoli a parte, gli
// altri mezzi usati, dove si dorme, quante riserve ci sono, tutte le sue
// tratte comprese quelle messe da parte, e se per quella notte manca un posto.
//
// `data` e' `null` finche' la partenza non e' fissata: un viaggio senza data
// e' uno stato normale e voluto, e una data inventata diventa vera appena
// qualcuno la legge.
// **Il calendario del viaggio.** Una riga per settimana, sette colonne, una
// cella per giorno, colorata secondo quanto si guida. Il colore non e' mai
// l'unica cosa che parla: dentro la cella ci sono il giorno del mese e i
// chilometri scritti, cosi' si legge anche in bianco e nero e anche da chi i
// colori non li distingue.
//
// **Senza una data di partenza il calendario non si disegna.** Un viaggio puo'
// non averla - `quando_circa` e' testo apposta - e inventare i giorni della
// settimana vorrebbe dire scrivere «mercoledi'» sotto un giorno che nessuno
// sa quando sara'. Al suo posto una fascia che lo dice.
// **Quel che non ha ancora un giorno.** Un GPX appena caricato nasce senza
// numero di giorno, e un giro komoot pure. Il calendario disegna solo le
// settimane del viaggio e non ha una cella dove metterli: senza questa fascia
// sparirebbero in silenzio, e la pagina nuova e' l'unica che c'e'.
//
// Se non c'e' niente da collocare la fascia non compare: una fascia vuota che
// dice «nessuno» ogni volta sarebbe rumore.
function daCollocare(trip, legs, soste) {
  const { tappe, fermate } = senzaGiorno(trip, legs, soste);
  if (!tappe.length && !fermate.length) return '';
  // `dove` e' la strada della rotta che scrive il giorno: la stessa che usa la
  // pianificazione (`/legs/<id>/giorno`, `/stops/<id>/giorno`).
  const voci = [
    ...tappe.map(l => ({ che: 'tappa', dove: 'legs', id: l.id,
      nome: (l.from_name || '?') + ' \u2192 ' + (l.to_name || '?'),
      ico: MEZZO_ICONA[mezzoDi(l)] || MEZZI.camper[0] })),
    ...fermate.map(x => ({ che: 'sosta', dove: 'stops', id: x.id, nome: x.name || '?', ico: '\ud83d\udccd' })),
  ];
  return `<div class="card" style="margin-top:14px;border-left:3px solid var(--warn)">
    <b>\ud83d\uddc2\ufe0f Da collocare</b>
    <div class="small muted" style="margin:4px 0 8px">Queste ${voci.length} cose non hanno ancora un giorno,
      quindi non stanno in nessuna cella del calendario.</div>
    <!-- **E da qui si puo' dargliene uno.** Una fascia che dice «queste cose
         non hanno un giorno» e non offre il modo di darglielo manda a cercare
         altrove quel che poteva fare qui: il tasto sta accanto alla cosa. -->
    <div class="list">${voci.map(v => `<div class="item"><span>${v.ico}</span>
      <div style="flex:1">${esc(v.nome)}</div>
      <span class="small muted">${v.che}</span>
      <button type="button" class="btn sm ghost" data-dai-giorno="${v.dove}:${v.id}"
        title="Dai un giorno a questa ${v.che}">\ud83d\udcc5 Dagli un giorno</button></div>`).join('')}</div>
  </div>`;
}

// **Il preventivo, dentro la pagina del viaggio.** `budgetDi` tornava gia' al
// browser ma non veniva disegnato da nessuna parte: sei query per niente, e la
// tendina diceva «nessuna» anche con otto voci di preventivo dentro. Il
// preventivo e' quel che si pensa di spendere, le spese sono quel che si e'
// speso: stanno nella stessa tendina perche' si guardano insieme, ma separati
// perche' confonderli vorrebbe dire credere di aver gia' pagato.
//
// Una voce senza importo si vede lo stesso, con la sua nota al posto del
// numero: e' li' che sta scritto perche' non si sa ancora, e cancellarla
// farebbe sparire la domanda insieme alla risposta mancante.
function elencoBudget(budget) {
  const voci = budget?.voci || [];
  if (!voci.length) return '';
  const totale = voci.reduce((a, v) => a + (Number(v.importo) || 0), 0);
  const senzaNumero = voci.filter(v => v.importo == null).length;
  return `<div class="card pad-0" style="margin-top:12px">
    <div class="row between" style="padding:14px 16px 6px"><h2>\ud83e\uddfe Preventivo</h2>
      <span class="small muted">quel che pensiamo di spendere</span></div>
    <div class="list">${voci.map(v => `<div class="item">
      <div style="flex:1">${esc(v.categoria || 'voce')}
        ${v.calcolata ? '<span class="small muted">\u00b7 contata da s\u00e9</span>' : ''}
        ${v.nota ? '<div class="small muted">' + esc(v.nota) + '</div>' : ''}</div>
      <span class="small${v.importo == null ? ' muted' : ''}">${v.importo == null ? 'non si sa ancora' : eur(v.importo)}</span>
    </div>`).join('')}</div>
    <div class="row between" style="padding:10px 16px 14px">
      <b>Totale preventivato</b><b>${eur(totale)}</b></div>
    ${senzaNumero ? `<div class="small muted" style="padding:0 16px 14px">\u26a0\ufe0f ${senzaNumero} ${senzaNumero === 1 ? 'voce non ha' : 'voci non hanno'} ancora un importo: il totale e\u2019 piu\u2019 basso del vero.</div>` : ''}
  </div>`;
}

function calendarioDelViaggio(trip, giorni) {
  const NOMI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
  if (!trip?.start_date) return `<div class="card" style="margin-top:14px"><div style="padding:14px 16px">
      <b>\ud83d\udcc5 Il calendario arriva con la data di partenza.</b>
      <div class="small muted" style="margin-top:6px">Questo viaggio ha ${esc(trip?.quando_circa || 'solo un periodo di massima')},
      e i giorni della settimana non si possono indovinare. Fissa la partenza e i ${giorni.length} giorni si dispongono da s\u00e9.</div>
      <!-- Il tasto, non solo la spiegazione: una fascia che dice come fare e
           non da' il modo di farlo manda a cercare altrove quel che poteva
           offrire qui. La funzione partenzaForm esiste gia' ed e' riusabile. -->
      <button type="button" class="btn sm primary" id="fissa-partenza-calendario"
        style="margin-top:10px">\ud83d\udcc5 Fissa la partenza</button>
    </div></div>`;
  // Lunedi' e' la prima colonna: getUTCDay() da' 0 alla domenica.
  const colonnaDi = data => (new Date(data + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const vuote = colonnaDi(giorni[0].data);
  const celle = giorni.map(g => {
    // I segni accanto ai chilometri: gli altri mezzi, i muscoli, e l'avviso
    // del letto che manca. Dicono a parole quel che il colore non dice.
    const segni = [...g.altri.map(m => MEZZO_ICONA[m] || ''),
      g.muscoli > 0 ? (g.tratte.some(t => mezzoDi(t) === 'bici') ? MEZZI.bici[0] : MEZZI.piedi[0]) : '',
      g.serveLetto ? '\u26a0\ufe0f' : ''].filter(Boolean).join('');
    // I chilometri: un numero quando c'e', «fermo» per uno zero conosciuto,
    // «?» quando nessuna tappa dice quanto. Tre cose diverse, tre scritte.
    const scrittaKm = g.km === null ? '?' : g.km ? num(g.km) + ' km' : 'fermo';
    // **Il nome del posto in chiaro**, non solo nel suggerimento: col dito un
    // `title` non esiste, e questa forma di calendario era stata scelta al
    // posto della striscia proprio perche' «ci sta dentro il nome del posto
    // senza aprire niente». Sul telefono cade, e resta il numero coi km.
    return `<button type="button" class="giorno fascia-${g.fascia === null ? 'ignota' : g.fascia}" data-giorno="${g.n}"
      title="${esc('Giorno ' + g.n + (g.dove ? ' \u00b7 ' + g.dove : g.serveLetto ? ' \u00b7 manca un posto per la notte' : ''))}">
      <span class="numero">${Number(g.data.slice(8, 10))}</span>
      <span class="km">${scrittaKm}</span>
      ${g.dove ? `<span class="posto-giorno">${esc(g.dove)}</span>` : ''}
      ${segni ? `<span class="segni">${segni}</span>` : ''}
    </button>`;
  }).join('');
  return `<div class="card pad-0 calendario-card" style="margin-top:14px">
    <div class="row between" style="padding:14px 16px 8px"><h2>\ud83d\udcc5 I giorni</h2>
      <span class="small muted">tocca un giorno</span></div>
    <div class="calendario-testa">${NOMI.map(x => `<span>${x}</span>`).join('')}</div>
    <div class="calendario">${vuote ? `<span style="grid-column:span ${vuote}"></span>` : ''}${celle}</div>
    ${legendaFasce()}
  </div>`;
}

// La legenda dei colori, sotto il calendario: senza, i colori sono un codice
// che bisogna indovinare.
const FASCE_NOMI = ['meno di 20 km', 'da 20 a 100', 'da 100 a 300', 'da 300 a 500', 'oltre 500'];
const legendaFasce = () => `<div class="calendario-legenda small muted">${FASCE_NOMI.map((t, i) =>
  `<span><i class="fascia-${i}"></i>${t}</span>`).join('')}</div>`;

// **Le varianti di strada di un giorno.** Traslocano dalla pianificazione
// dentro il popup, perche' e' li' che si guardano. Il legame non passa da
// `percorsi.giorno_id`, che punta al giorno di un'ipotesi e non a un giorno
// del calendario: passa da `legs.percorso_id`, cioe' dalla strada da cui
// quella tappa e' nata. E' il legame che esiste davvero.
function percorsiDelGiorno(g, percorsi) {
  const id = new Set((g.tratte || []).map(t => t.percorso_id).filter(Boolean));
  return (percorsi || []).filter(p => id.has(p.id));
}

// Una riga della strada del giorno. Le tappe **messe da parte** si vedono,
// marcate: nasconderle farebbe sparire il fatto che per quel giorno si sta
// ancora decidendo, e mostrarle come la strada vera sarebbe falso.
function rigaTrattaDelGiorno(t) {
  const fuori = t.scelta === false;
  return `<div class="item${fuori ? ' messa-da-parte' : ''}">
    <span>${MEZZO_ICONA[mezzoDi(t)] || MEZZI.camper[0]}</span>
    <div style="flex:1">${esc(t.from_name || '?')} \u2192 ${esc(t.to_name || '?')}
      ${fuori ? '<span class="small muted"> \u00b7 messa da parte</span>' : ''}</div>
    <span class="small muted">${t.distance_km != null ? num(t.distance_km) + ' km' : '\u2014'}${t.duration_min ? ' \u00b7 ' + dur(t.duration_min * 60) : ''}</span>
  </div>`;
}

// Il percorso del giorno su Google Maps: i punti delle sue tappe scelte, in
// fila. Senza nemmeno due punti non c'e' un percorso da mostrare, e un link
// che non porta da nessuna parte e' peggio di nessun link.
function mapsDelGiorno(g) {
  const punti = [];
  for (const t of (g.tratte || []).filter(x => x.scelta !== false)) {
    if (t.from_lat != null && t.from_lon != null) punti.push(t.from_lat + ',' + t.from_lon);
    if (t.to_lat != null && t.to_lon != null) punti.push(t.to_lat + ',' + t.to_lon);
  }
  const unici = punti.filter((x, i) => x !== punti[i - 1]);
  if (unici.length < 2) return null;
  return 'https://www.google.com/maps/dir/' + unici.map(encodeURIComponent).join('/');
}

// **Il popup di un giorno.** In cima quel che si guarda sempre - il tempo, la
// strada, dove si dorme - e sotto, in tendine col loro conto, tutto il resto.
//
// Le tendine nascono aperte solo dove c'e' spazio: su una tavoletta aprirle
// una per una sarebbe lavoro inutile, su un telefono lasciarle aperte
// rifarebbe il rotolo da cui si veniva.
function apriGiorno(n, giorni, d) {
  const g = (giorni || []).find(x => x.n === n);
  if (!g) return;
  const largo = typeof matchMedia === 'function' && matchMedia('(min-width: 1150px)').matches;
  const ap = largo ? ' open' : '';
  const soste = (d?.soste || []).filter(x => giornoDelViaggio(d.trip, x, 'from_date') === n);
  const scelte = (g.tratte || []).filter(t => t.scelta !== false);
  const vicine = soste.filter(x => x.alternativa);
  const spese = (d?.expenses || []).filter(x => g.data && String(x.date).slice(0, 10) === g.data);
  const varianti = percorsiDelGiorno(g, d?.percorsi);
  const link = soste.filter(x => x.link || x.p4n_id);
  const maps = mapsDelGiorno(g);
  const nota = (d?.giornate || []).find(x => x.data === g.data);

  // **Una tendina vuota si vede, ed e' scritto che e' vuota.** Sparire e' il
  // modo piu' veloce per far credere che una cosa non si possa fare: chi non
  // vede «Spese del giorno» non pensa «non ce ne sono», pensa che le spese di
  // un giorno non si possano guardare. Il cartellino dice «nessuna».
  const sezione = (chiave, ico, nome, quante, dentro) =>
    `<details class="sezione${quante ? '' : ' vuota'}"${quante ? ap : ''}><summary><span class="ico">${ico}</span><b>${nome}</b>
      <span class="small muted">${cartellinoTendina(quante)}</span></summary>
      <div class="sezione-corpo">${quante ? dentro : '<div class="small muted">Niente in questo giorno.</div>'}</div></details>`;

  const corpo = `<div class="giorno-testa fascia-${g.fascia ?? 0}">
      <div><b>Giorno ${g.n}</b>${g.data ? ' \u00b7 ' + esc(fdate(g.data)) : ''}</div>
      <div class="giorno-km">${g.km ? num(g.km) + ' km' : 'il camper sta fermo'}${g.muscoli ? ' \u00b7 ' + num(g.muscoli) + ' km a muscoli' : ''}</div>
      <button type="button" class="btn icon ghost" data-chiudi title="Chiudi" aria-label="Chiudi">\u2715</button>
    </div>
    <div class="giorno-corpo">
      <div class="giorno-meteo" data-meteo="${g.data || ''}"></div>
      <div class="giorno-dove">${g.dove
        ? '\ud83d\udecf\ufe0f <b>' + esc(g.dove) + '</b>'
          // **Un letto in forse non si legge come un letto sicuro.** Tutto il
          // resto dell'app mette questo cartellino accanto a una cosa da
          // confermare; su quella che adesso e' la superficie principale
          // mancava, e una sosta scelta ma incerta si leggeva come certa.
          + (g.sosta?.da_confermare ? ' <span class="badge warn">da confermare</span>' : '')
          + (g.sosta?.kind_label || g.sosta?.kind
              ? ' <span class="small muted">\u00b7 ' + esc(g.sosta.kind_label || g.sosta.kind) + '</span>' : '')
          + (g.sosta?.motivo ? '<div class="small muted" style="margin-top:3px">' + esc(g.sosta.motivo) + '</div>' : '')
        : g.serveLetto
          ? '\u26a0\ufe0f <b>Per questa notte non c\u2019\u00e8 ancora un posto scelto.</b>'
            + (g.riserve ? ' <span class="small">Ci sono ' + g.riserve + ' riserve qui sotto fra cui scegliere.</span>'
                        : ' <span class="small">E non ci sono nemmeno riserve.</span>')
          : '<span class="muted">Per questa notte non serve un posto.</span>'}</div>
      ${scelte.length || g.tratte.length
        ? '<div class="list">' + g.tratte.map(rigaTrattaDelGiorno).join('') + '</div>'
        : '<div class="small muted">Nessuna tratta in questo giorno.</div>'}
      <!-- **Il tragitto, qui dentro.** Prima si usciva comunque: «su Google
           Maps» porta fuori dall'app, «solo questo giorno sulla mappa»
           chiude il popup. Un giorno fermo non ha tragitto, e lo dice:
           una mappa vuota si legge come un guasto. -->
      ${scelte.length
        ? '<div class="map mappa-giorno" id="mappa-giorno"></div>'
        : '<div class="small muted" style="padding:0 16px 10px">Questo giorno non si guida: niente tragitto da disegnare.</div>'}
      ${sezione('visite', '\ud83d\udccd', 'Visite e soste', soste.filter(x => !x.alternativa).length,
        soste.filter(x => !x.alternativa).map(x => `<div class="item"><span>\ud83d\udccd</span>
          <div style="flex:1">${esc(x.name || '?')}</div>${x.cost != null ? '<span class="small muted">' + eur(x.cost) + '</span>' : ''}</div>`).join(''))}
      ${sezione('vicine', '\ud83d\udd0e', 'Le altre soste vicine', vicine.length,
        vicine.map(x => `<div class="item"><span>\ud83d\udd0e</span><div style="flex:1">${esc(x.name || '?')}</div></div>`).join(''))}
      ${sezione('spese', '\ud83d\udcb6', 'Spese del giorno', spese.length,
        spese.map(x => `<div class="item"><div style="flex:1">${esc(x.category || x.note || 'spesa')}</div>
          <span class="small muted">${eur(x.amount)}</span></div>`).join(''))}
      ${sezione('strade', '\ud83d\udee3\ufe0f', 'Strade possibili', varianti.length,
        varianti.map(v => `<div class="item"><div style="flex:1">${esc(v.nome || 'strada')}</div>
          <span class="small muted">${esc(v.scelta || '')}</span></div>`).join(''))}
      ${sezione('link', '\ud83d\udcce', 'Link del giorno', link.length,
        link.map(x => `<div class="item"><div style="flex:1">${esc(x.name || '?')}</div>
          ${x.link ? '<a class="btn sm ghost" target="_blank" rel="noopener" href="' + esc(x.link) + '">apri</a>' : ''}
          ${x.p4n_id ? '<a class="btn sm ghost" target="_blank" rel="noopener" href="https://park4night.com/it/place/' + encodeURIComponent(x.p4n_id) + '">park4night</a>' : ''}</div>`).join(''))}
      ${sezione('diario', '\ud83d\udcd3', 'Diario del giorno', nota && (nota.note || nota.stelle) ? 1 : 0,
        '<div class="small">' + esc(nota?.note || '') + '</div>')}
      <div class="giorno-piede">
        ${maps ? '<a class="btn sm" target="_blank" rel="noopener" href="' + maps + '">\ud83d\uddfa\ufe0f Il percorso su Google Maps</a>' : ''}
        <button type="button" class="btn sm ghost" data-solo-giorno="${g.n}">\ud83d\udc41\ufe0f Solo questo giorno sulla mappa</button>
        <!-- Dal calendario si entra in un giorno, e ci si deve poter tornare:
             chiuso il popup si resta dove si era, che sulla pagina della
             pianificazione puo' essere lontano dal calendario. Se in pagina
             un calendario non c'e', questo tasto se ne va invece di restare
             li' a non fare niente. -->
        <button type="button" class="btn sm ghost" data-al-calendario>\ud83d\udcc5 Torna al calendario</button>
      </div>
    </div>`;

  return modal(corpo, (bg, chiudi) => {
    bg.querySelector('.modal')?.classList.add('giorno');
    // Un solo modo di andarsene, qualunque strada si prenda: chiudendo con la
    // \u2715 o toccando fuori, l'ascoltatore di Esc restava attaccato a
    // `document` per sempre, e se ne accumulava uno per ogni giorno aperto.
    //
    // Fra le strade c'e' anche l'indietro del telefono, che qui e' l'uscita
    // vera: toccare fuori non si puo' (il popup copre lo schermo tutto) e Esc
    // vuole una tastiera.
    const uscita = popupConIndietro(chiudi);
    const via = () => { document.removeEventListener('keydown', tasto); uscita(); };
    bg.querySelector('[data-chiudi]')?.addEventListener('click', via);
    bg.addEventListener('click', e => { if (e.target === bg) via(); });
    // Esc: `modal` chiude gia' toccando fuori, ma non ascolta la tastiera.
    // Chi apre un popup con le dita prova la \u2715, chi ha una tastiera prova Esc:
    // mancarne uno vuol dire lasciare qualcuno chiuso dentro.
    const tasto = e => { if (e.key === 'Escape') via(); };
    document.addEventListener('keydown', tasto);
    bg.querySelector('[data-solo-giorno]')?.addEventListener('click', () => {
      via();
      soloIlGiornoSullaMappa?.(g);
    });
    const alCalendario = bg.querySelector('[data-al-calendario]');
    if (alCalendario) {
      if (!document.querySelector('.calendario')) alCalendario.remove();
      else alCalendario.addEventListener('click', () => {
        via();
        document.querySelector('.calendario')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    }
    // Stessa funzione della mappa della pagina: un disegno a parte prima o
    // poi mostrerebbe una strada diversa da quella che si vede di la'. Le
    // tratte sono quelle **scelte** di questo giorno e le soste quelle di
    // questo giorno, non le 98 del viaggio.
    const quadro = bg.querySelector('#mappa-giorno');
    if (quadro) mappaDelViaggio(quadro, { trip: d?.trip, legs: scelte, soste, workouts: [], photos: [] },
      { simple: true, spese: false });
    meteoNelPopup?.(bg, g, d);
  });
}

// **In che giorno del viaggio cade una cosa: il numero, o la data vera.**
// Finche' la partenza non e' fissata un viaggio ha solo i numeri; una volta
// fissata - e in ogni viaggio gia' fatto - le tappe portano la data, e
// `fissa-partenza` lascia i numeri dove sono. Il numero scritto a mano vince,
// perche' e' quello che il proprietario ha deciso mentre pianificava; dove non
// c'e', la data si traduce contando dalla partenza. Senza questa traduzione il
// calendario di un viaggio finito mostra una cella sola.
//
// Sta qui fuori, e non dentro `giorniDelViaggio`, perche' la fascia «da
// collocare» deve rispondere **alla stessa domanda**: quando le due risposte
// divergevano, la stessa tappa compariva nel calendario e insieme fra quelle
// che un giorno non ce l'hanno.
const giornoDelViaggio = (trip, x, campoData) => {
  if (Number.isInteger(x?.giorno) && x.giorno >= 1) return x.giorno;
  const d = x?.[campoData];
  if (!d || !trip?.start_date) return null;
  const p = Date.parse(String(trip.start_date).slice(0, 10) + 'T00:00:00Z');
  const q = Date.parse(String(d).slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(p) || !Number.isFinite(q)) return null;
  const n = Math.round((q - p) / 86400000) + 1;
  // Una data prima della partenza non e' il giorno 1: e' una data che non
  // appartiene a questo viaggio, e metterla nel primo giorno la farebbe
  // contare come se fosse della partenza.
  return n >= 1 ? n : null;
};

// Quel che il calendario non riesce a collocare in nessuna cella.
const senzaGiorno = (trip, legs, soste) => ({
  tappe: (legs || []).filter(l => !Number.isInteger(giornoDelViaggio(trip, l, 'date'))),
  fermate: (soste || []).filter(x => !Number.isInteger(giornoDelViaggio(trip, x, 'from_date'))),
});

const giorniDelViaggio = (trip, legs, soste) => {
  const tappe = (legs || []).map(l => ({ ...l, giorno: giornoDelViaggio(trip, l, 'date') }))
    .filter(l => Number.isInteger(l.giorno));
  const fermate = (soste || []).map(x => ({ ...x, giorno: giornoDelViaggio(trip, x, 'from_date') }))
    .filter(x => Number.isInteger(x.giorno));
  // Quanti giorni dura. Non «fino all'ultima tappa»: un giorno dentro il
  // viaggio c'e' anche se non ha niente dentro, perche' sparire vorrebbe dire
  // che quel giorno non esiste, mentre esiste e non si e' ancora deciso cosa
  // farne. Si prende il piu' lontano fra l'ultima tappa, l'ultima sosta, le
  // notti previste e la data di fine.
  const fine = (() => {
    if (!trip?.end_date || !trip?.start_date) return 1;
    const a = Date.parse(String(trip.start_date).slice(0, 10) + 'T00:00:00Z');
    const b = Date.parse(String(trip.end_date).slice(0, 10) + 'T00:00:00Z');
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
    return Math.max(1, Math.round((b - a) / 86400000) + 1);
  })();
  // Un viaggio concluso non chiede dove si dorme: e' finito, la domanda non ha
  // piu' risposta e un avviso che non porta da nessuna parte e' solo rumore.
  const chiuso = trip?.status === 'closed';
  const quanti = Math.max(1, fine,
    ...tappe.map(l => l.giorno), ...fermate.map(s => s.giorno),
    Number(trip?.notti_previste) ? Number(trip.notti_previste) + 1 : 1);

  return Array.from({ length: quanti }, (_, i) => {
    const n = i + 1;
    const sue = tappe.filter(l => l.giorno === n).sort((a, b) => (a.position || 0) - (b.position || 0));
    // Solo le tappe scelte entrano nei conti: e' la regola di tutto il
    // progetto, e il colore della cella non fa eccezione.
    const scelte = sue.filter(l => l.scelta !== false);
    // **Uno zero conosciuto non e' un chilometraggio ignoto.** Sommare con
    // `|| 0` una tappa senza distanza faceva restare `km` un numero, quindi
    // `fasciaKm` non tornava mai `null` e la cella prendeva la fascia 0 -
    // «meno di 20 km», cioe' giorno di riposo. Era proprio il caso per cui
    // `fasciaKm(null) -> null` era stato scritto, e qui non ci si passava mai.
    //
    // Nessuna tappa in camper: zero vero, il camper sta fermo. Tappe che non
    // dicono quanto: non lo so, e si dice.
    const inCamper = scelte.filter(l => mezzoDi(l) === 'camper');
    // `Number(null)` fa 0, che e' finito: la guardia va messa sul valore
    // prima di convertirlo, se no proprio il caso da prendere passa liscio.
    const dichiarate = inCamper.filter(l => l.distance_km !== null && l.distance_km !== undefined
      && l.distance_km !== '' && Number.isFinite(Number(l.distance_km)));
    const km = !inCamper.length ? 0
      : !dichiarate.length ? null
      : dichiarate.reduce((t, l) => t + Number(l.distance_km), 0);
    const muscoli = scelte.filter(aMuscoli)
      .reduce((t, l) => t + (Number(l.distance_km) || 0), 0);
    // Gli altri mezzi: quelli che non sono il camper e non sono a muscoli.
    // Danno il segno della cella (traghetto, treno), non il suo colore.
    const altri = [...new Set(scelte.map(mezzoDi)
      .filter(m => m !== "camper" && !A_MUSCOLI.has(m)))];

    const qui = fermate.filter(s => s.giorno === n);
    const scelta = qui.find(s => !s.alternativa) || null;
    const riserve = qui.filter(s => s.alternativa).length;

    // **Si dorme in nave** quando una traversata arriva prima di quando e'
    // partita: vuol dire che ha scavalcato la mezzanotte. Il letto viaggia con
    // la nave, e chiedere un posto a terra sarebbe un allarme falso.
    const inNave = scelte.some(l => mezzoDi(l) === "traghetto"
      && l.start_time && l.end_time && String(l.end_time) < String(l.start_time));

    return {
      n,
      data: dataDelGiornoViaggio(trip?.start_date, n),
      km, muscoli, altri,
      fascia: fasciaKm(km),
      dove: scelta ? scelta.name : null,
      sosta: scelta,
      riserve,
      tratte: sue,
      inNave,
      // **Quando chiedere un posto per la notte.** Non quando si dorme in
      // nave, e non l'ultimo giorno **se quel giorno ci si e' mossi**: si e'
      // tornati a casa. Un allarme che grida dove non c'e' niente che non va
      // e' un allarme che si smette di leggere, cioe' il gemello dell'errore
      // che rassicura.
      //
      // La condizione guarda il movimento e non la sola posizione, e il motivo
      // e' il verso in cui si puo' sbagliare. «Ultimo giorno» dedotto dalla
      // posizione dice «non ti serve un letto» anche a un ultimo giorno in cui
      // non si e' andati da nessuna parte - cioe' tace proprio dove non si sa
      // dove si dorme. Legato al movimento, nel dubbio l'avviso compare: si
      // sbaglia chiedendo, non rassicurando.
      serveLetto: !chiuso && !scelta && !inNave && !(n === quanti && scelte.length > 0),
    };
  });
};

// La stessa aritmetica di `dataDelGiorno` in src/lib/giorni.js, dove sta
// l'originale. Qui e' duplicata perche' app.js e' uno script semplice e non
// puo' importare da src/ - come gia' succede per MEZZI.
const dataDelGiornoViaggio = (partenza, giorno) => {
  if (!partenza) return null;
  const p = Date.parse(String(partenza).slice(0, 10) + "T00:00:00Z");
  if (!Number.isFinite(p)) return null;
  return new Date(p + (giorno - 1) * 86400000).toISOString().slice(0, 10);
};

const stratoDi = l => inCamper(l) ? 'camper' : aMuscoli(l) ? mezzoDi(l) : 'altri';

const CAT = { gasolio: ['⛽', 'Gasolio'], traghetto: ['⛴️', 'Traghetti'], area_sosta: ['🅿️', 'Aree sosta'], campeggio: ['⛺', 'Campeggi'], pedaggi: ['🛣️', 'Pedaggi'], vitto: ['🍝', 'Vitto'], spesa: ['🛒', 'Spesa'], visite: ['🏛️', 'Visite'], manutenzione: ['🔧', 'Manutenzione'], altro: ['💶', 'Altro'],
  // In coda, cosi' le categorie di prima tengono il colore che avevano
  bus: ['🚌', 'Bus'], treno: ['🚆', 'Treno'], aereo: ['✈️', 'Aereo'],
  spettacoli: ['🎭', 'Spettacoli'], sport: ['🏟️', 'Incontri sportivi'],
  parcheggio: ['🚗', 'Parcheggi'] };
// Le tipologie aggiunte da lui entrano **dentro** la mappa, in coda: simbolo,
// nome e colore funzionano da se' in ogni grafico, filtro e riquadro, senza
// toccarli uno per uno. Senza questo, la sua categoria comparirebbe come
// `gas_e_bombole` ovunque, perche' il nome leggibile sta qui.
const assorbiCategorieSue = () => Object.assign(CAT, settings.categorie_mie || {});
const catLabel = c => CAT[c] ? `${CAT[c][0]} ${CAT[c][1]}` : c;
const catColor = c => `var(--c${(Object.keys(CAT).indexOf(c) + 15) % 15 + 1})`;
// Nessuna emoji rappresenta un tapis roulant: lo disegniamo (nastro, montante, console)
const ICO_TAPIS = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="var(--accent)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="15" width="14" height="5" rx="2.5"/><path d="M16.5 17.2 19.6 7.4"/><path d="M17.6 7.4h4.2"/></svg>';
// Salute manda i nomi nella lingua del telefono, Komoot in inglese: qui stanno entrambi
const SPORT = { hike: '🥾', hiking: '🥾', escursion: '🥾', trekking: '🥾', alpinis: '🧗',
  walking: '🚶', walk: '🚶', camminat: '🚶', passeggiat: '🚶',
  running: '🏃', jogging: '🏃', cors: '🏃', esegui: '🏃', run: '🏃',
  touringbicycle: '🚴', mtb: '🚵', racebike: '🚴', cycling: '🚴', bike: '🚴', ride: '🚴',
  ciclism: '🚴', bicicl: '🚴', gravel: '🚵',
  swimming: '🏊', swim: '🏊', nuoto: '🏊', nuot: '🏊',
  scialpinis: '🎿', skitour: '🎿', ski: '🎿', sci: '🎿', snowboard: '🏂', mountaineering: '🧗',
  forza: '🏋️', strength: '🏋️', yoga: '🧘', riscaldamento: '🧘', raffreddamento: '🧘' };
// Il tapis roulant va riconosciuto prima della camminata: "Interno Camminata" e' entrambe
const RE_TAPIS = /(interno|indoor|coperto)[\s\S]*(camminat|esegui|cors|walk|run)|(camminat|esegui|cors|walk|run)[\s\S]*(interno|indoor|coperto)|tapis|treadmill/;
const sportIco = s => {
  const testo = String(s || '').toLowerCase();
  if (RE_TAPIS.test(testo)) return ICO_TAPIS;
  const secco = testo.replace(/[^a-z]/g, '');
  // La neve prima di tutto: «scialpinismo» contiene «alpinis», e con la sola
  // ricerca per sottostringa finirebbe con l'icona dell'arrampicata
  if (/scialpinis|scialpin|skitour|sciditondo|scidifondo|scialpino|^sci|ski/.test(secco)) return secco.includes('snowboard') ? '\ud83c\udfc2' : '\ud83c\udfbf';
  if (secco.includes('snowboard')) return '\ud83c\udfc2';
  for (const k in SPORT) if (secco.includes(k)) return SPORT[k];
  return '🏅';
};

let user = null, settings = {}, atleti = [];

// ---------- API ----------
async function api(path, opts = {}) {
  const o = { headers: {}, ...opts };
  if (o.body && !(o.body instanceof FormData)) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.body); }
  const r = await fetch('/api' + path, o);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && user) { user = null; render(); }
    // L'errore porta appresso **il corpo della risposta**. Prima restava solo
    // il messaggio, quindi un server che manda anche un dato utile -- «c'era
    // gia', ed e' questa» -- lo mandava per niente, e chi chiama poteva solo
    // mostrare la frase.
    const e = new Error(data.error || `Errore ${r.status}`);
    e.stato = r.status; e.dati = data;
    throw e;
  }
  return data;
}
const toast = (msg, err = false) => { const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), err ? 4500 : 2500); };
const safe = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };

// Un tasto che lancia un lavoro lungo si spegne, per non farsi premere due
// volte. **Il punto e' che si riaccenda anche quando il lavoro fallisce.**
//
// Spegnere e' facile e sta nel ramo felice; riaccendere, scritto dopo la
// chiamata, non succede mai se la chiamata lancia. Il risultato e' un tasto
// morto: il messaggio d'errore arriva - `safe` lo mostra - ma l'unico modo
// di riprovare e' ricaricare la pagina. Il `finally` e' la differenza fra
// «riprova» e «ricomincia da capo».
//
// L'errore continua a salire: fermarlo qui vorrebbe dire riaccendere un
// tasto senza dire perche' non ha funzionato, che e' la direzione
// rassicurante dell'errore.
async function mentreLavora(bottone, fn) {
  if (bottone) bottone.disabled = true;
  try {
    return await fn();
  } finally {
    if (bottone) bottone.disabled = false;
  }
}

function modal(html, onMount) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal">${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg) bg.remove(); });
  document.body.appendChild(bg);
  onMount?.(bg, () => bg.remove());
  return bg;
}
// **L'indietro del telefono chiude il popup, non la pagina.**
//
// Un popup aperto non sta in cronologia: sul telefono il gesto che si prova
// per primo -- lo scorrimento dal bordo sinistro -- cambiava la pagina di
// sotto e lasciava il popup li' sopra, un giorno del viaggio appoggiato alla
// pianificazione. Misurato, non dedotto.
//
// Il rimedio e' una voce finta, aggiunta all'apertura: l'indietro se la mangia
// e noi chiudiamo. Chiudendo invece dalla \u2715 la voce va tolta, o resterebbe
// li' a mangiarsi il primo indietro vero di dopo. `nostra` distingue le due
// strade: dopo un `popstate` la voce non c'e' piu', e un altro `back()`
// porterebbe fuori dalla pagina -- cioe' il difetto di partenza al contrario.
function popupConIndietro(chiudi) {
  history.pushState({ popup: true }, '', location.href);
  let nostra = true;
  const suIndietro = () => { nostra = false; via(); };
  const via = () => {
    window.removeEventListener('popstate', suIndietro);
    chiudi();
    if (nostra) { nostra = false; history.back(); }
  };
  window.addEventListener('popstate', suIndietro);
  return via;
}

// Il pannello di una tendina si apre verso destra; se cosi' uscirebbe dallo schermo
// lo si ancora al bordo destro del pulsante. Serve soprattutto sui telefoni.
function sistemaTendina(dettaglio) {
  const corpo = $('.tendina-corpo', dettaglio);
  if (!corpo) return;
  corpo.classList.remove('a-destra');
  if (corpo.getBoundingClientRect().right > document.documentElement.clientWidth - 8) corpo.classList.add('a-destra');
}

// Una riga da scrivere, senza aprire un modulo intero: serve quando si scarta
// un posto e il perche' vale piu' della decisione. Annullando torna null, che
// e' diverso da una riga lasciata vuota apposta.
const promptDlg = (titolo, valore = '', segnaposto = '') => new Promise(res => modal(
  `<h2>${esc(titolo)}</h2><form id="f" class="stack" style="margin-top:12px">
    <input name="v" value="${esc(valore)}" placeholder="${esc(segnaposto)}" maxlength="500" autocomplete="off">
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Va bene</button></div></form>`,
  (el, close) => {
    $('[data-x]', el).onclick = () => { close(); res(null); };
    $('[name=v]', el).focus();
    $('#f', el).onsubmit = e => { e.preventDefault(); const v = $('[name=v]', el).value.trim(); close(); res(v); };
  }));

// Cosa ne penso di questo posto, in una riga, accanto al mio voto: chi non ha
// ancora votato e scrive un commento sta dicendo che gli piace.
function commentoPropostaForm(p, dopo) {
  const mio = (p?.voti || []).find(v => v.user_id === user?.id);
  promptDlg(`\u{1F4AC} ${p?.nome || 'Questo posto'}`, mio?.commento || '', 'Es. lontano dal giro del secondo giorno')
    .then(safe(async testo => {
      if (testo === null) return;
      await api(`/proposte/${p.id}/voto`, { method: 'POST', body: { voto: mio?.voto || 1, commento: testo } });
      dopo?.();
    }));
}

// La domanda sta nel titolo, e quello che c'e' da sapere prima di rispondere
// sta sotto: «sei sicuro?» da solo non aiuta nessuno a decidere.
const confirmDlg = (msg, dettaglio, tastoOk) => new Promise(res => modal(`<h2>${esc(msg)}</h2>${dettaglio ? `<div class="small muted" style="margin-top:8px">${esc(dettaglio)}</div>` : ''}<div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" data-x>Annulla</button><button class="btn danger" data-ok>${esc(tastoOk || 'Conferma')}</button></div>`,
  (el, close) => { $('[data-x]', el).onclick = () => { close(); res(false); }; $('[data-ok]', el).onclick = () => { close(); res(true); }; }));

// ---------- Mappe ----------
function makeMap(el, opts = {}) {
  const map = L.map(el, { zoomControl: !opts.simple, attributionControl: true, ...opts });
  const strada = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  // La veduta dall'alto, con sopra i nomi dei paesi e le strade con la loro
  // sigla: rivedendo un viaggio si vuole il mare e la montagna, ma anche sapere
  // che quello era il passo del Tonale e che si e' scesi per la A4.
  const ibrida = L.layerGroup([
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '© Esri' }),
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '' }),
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '' }),
  ]);
  map.strati_sfondo = { strada, ibrida };
  if (!opts.simple) L.control.layers({ 'Mappa': strada, 'Dall\u2019alto': ibrida }, null, { position: 'topright' }).addTo(map);
  map.setView([45.9, 12.3], 7);
  return map;
}

// ---------- Rivedere un percorso ----------
// Il viaggio si rivede dall'alto: l'icona del mezzo avanza sulla strada fatta,
// la scia resta dietro, e quando passa accanto a una foto scattata li' la foto
// compare per un momento e poi si riparte. Non e' un filmato da scaricare: e'
// la mappa che si muove, e si puo' registrare lo schermo del telefono.
const MEZZO_ICONA = { camper: '\ud83d\ude90', traghetto: '\u26f4\ufe0f', aereo: '\u2708\ufe0f', treno: '\ud83d\ude86', bus: '\ud83d\ude8c',
  bici: '\ud83d\udeb2', piedi: '\ud83e\udd7e' };
const iconaCorsa = faccia => L.divIcon({ className: '', html: `<div class="corsa-mezzo">${faccia}</div>`, iconSize: [40, 40], iconAnchor: [20, 20] });

// Quanti metri fra due punti: serve a distribuire il passo e a capire quando
// l'icona e' arrivata accanto a una foto
const metriFra = (a, b) => {
  const R = 6371000, r = x => x * Math.PI / 180;
  const dl = r(b[0] - a[0]), dn = r(b[1] - a[1]);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// Quando un allenamento finisce, i suoi numeri: distanza, dislivello, calorie,
// media oraria e battito. Sono quelli che si cercano appena finita l'uscita, e
// in fondo alla riproduzione arrivano senza doverli andare a prendere.
// Il passo al chilometro ha senso su quello che si fa con i piedi: in bici si
// guarda la media oraria, e un passo di due minuti non lo legge nessuno
const passoAlKm = w => {
  if (!(w.distance_m > 400) || !(w.duration_s > 60)) return null;
  if (!/camminata|corsa|escursione|trekking|nordic/i.test(w.sport || '')) return null;
  const s = w.duration_s / (w.distance_m / 1000);
  return s > 1800 ? null : `${Math.floor(s / 60)}'${String(Math.round(s % 60)).padStart(2, '0')}"`;
};
const numeriAllenamento = w => [
  w.distance_m > 0 ? [num(w.distance_m / 1000), 'km'] : null,
  w.duration_s > 0 ? [dur(w.duration_s), 'di attivit\u00e0'] : null,
  w.elevation_up_m > 0 ? [num(w.elevation_up_m, 0), 'm di salita'] : null,
  w.calories > 0 ? [num(w.calories, 0), 'kcal'] : null,
  mediaKmh(w) ? [num(mediaKmh(w)), 'km/h di media'] : null,
  passoAlKm(w) ? [passoAlKm(w), 'al km'] : null,
  w.hr_avg > 0 ? [num(w.hr_avg, 0), 'bpm medi'] : null,
  w.hr_max > 0 ? [num(w.hr_max, 0), 'bpm massimi'] : null,
].filter(Boolean);

// Che tempo faceva li' quel giorno. Lo chiede il server, che se lo tiene da
// parte; qui si ricorda la richiesta, cosi' rivedere due volte lo stesso
// viaggio non la rifa'.
const METEO = new Map();
const meteoDi = (lat, lon, giorno) => {
  if (lat == null || lon == null || !giorno) return Promise.resolve(null);
  const chiave = `${(+lat).toFixed(2)},${(+lon).toFixed(2)},${giorno}`;
  if (!METEO.has(chiave)) {
    const radice = window.OSPITE ? `/pubblico/${encodeURIComponent(window.OSPITE)}` : '';
    METEO.set(chiave, api(`${radice}/meteo?lat=${lat}&lon=${lon}&giorno=${giorno}`).catch(() => null));
  }
  return METEO.get(chiave);
};
// Il tempo di quel giorno, scritto perche' si legga: l'icona grande, e le due
// temperature dette per quello che sono - massima e minima - che «22 / 16» da
// solo non dice quale sia quale.
const rigaMeteo = m => !m ? '' : `<em>${m.faccia}</em>`
  + (m.tmax != null ? ` <b>${m.tmax}\u00b0</b><span>max</span>` : '')
  + (m.tmin != null ? ` <b>${m.tmin}\u00b0</b><span>min</span>` : '');

// Quanto si e' stati fermi in una sosta: giorni e ore, con gli orari quando ci
// sono. Senza orari restano le notti, che e' come si contano le soste.
const tempoInSosta = s => {
  if (!s.from_date) return '';
  const g1 = iso(s.from_date), g2 = s.to_date ? iso(s.to_date) : g1;
  const da = new Date(`${g1}T${s.arrival_time || '00:00'}`);
  const a = new Date(`${g2}T${s.departure_time || (g1 === g2 ? s.arrival_time || '00:00' : '00:00')}`);
  const ore = (a - da) / 3600000;
  const n = notti(s.from_date, s.to_date);
  if (!(ore > 0)) return n ? `${n} nott${n === 1 ? 'e' : 'i'}` : '';
  const gg = Math.floor(ore / 24), h = Math.round(ore % 24);
  const detto = [gg ? `${gg} giorn${gg === 1 ? 'o' : 'i'}` : '', h ? `${h} or${h === 1 ? 'a' : 'e'}` : ''].filter(Boolean).join(' e ');
  return detto || 'meno di un\u2019ora';
};
// Gli orari di una sosta, detti come si dicono a voce: «arrivati alle cinque,
// ripartiti alle nove»
const orariDetti = s => {
  const a = s.arrival_time ? `arrivo ${s.arrival_time}` : '';
  const p = s.departure_time ? `partenza ${s.departure_time}` : '';
  const detto = [a, p].filter(Boolean).join(' \u00b7 ');
  return detto ? `\ud83d\udd52 ${detto}` : '';
};
const costoSosta = s => !(+s.cost > 0) ? ''
  : s.currency && s.currency !== 'EUR' ? `${num(s.cost, 2)} ${esc(s.currency)}` : eur(s.cost);

// Un traghetto, un volo, un treno non hanno una strada da seguire: fra i due
// capi c'e' una linea sola, fatta di due punti. Bastano a disegnarla, non a
// percorrerla - l'icona ci salterebbe sopra da un capo all'altro, e una foto
// scattata a meta' traversata si aggancerebbe a una delle due punte, come se
// fosse stata fatta in banchina. Si semina la linea di punti, con la curva
// appena accennata delle rotte sulle carte dei voli: cosi' il tragitto si
// percorre, e le foto compaiono dove sono state scattate davvero.
const arcoFra = (a, b, n = 72) => {
  const k = Math.cos((a[0] + b[0]) / 2 * Math.PI / 180) || 1; // i gradi di longitudine si stringono salendo
  const xa = a[1] * k, ya = a[0], xb = b[1] * k, yb = b[0];
  const dx = xb - xa, dy = yb - ya;
  if (!Math.hypot(dx, dy)) return [a, b];
  // il punto di comando sta di fianco alla meta': la pancia della curva e' un
  // ottavo scarso della corda, quanto basta a vedere una rotta e non un righello
  const cx = (xa + xb) / 2 - dy * .12, cy = (ya + yb) / 2 + dx * .12;
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, w0 = u * u, w1 = 2 * u * t, w2 = t * t;
    out.push([w0 * ya + w1 * cy + w2 * yb, (w0 * xa + w1 * cx + w2 * xb) / k]);
  }
  return out;
};
const tragittoDisegnato = l => {
  const g = (l.geometry || [[l.from_lat, l.from_lon], [l.to_lat, l.to_lon]]).map(q => [+q[0], +q[1]]);
  return inCamper(l) || g.length > 2 ? g : arcoFra(g[0], g[g.length - 1]);
};

// Quando una tratta in traghetto, in treno o in aereo finisce, quello che se ne
// cerca: quanto e' durata, quanti chilometri, a che ora, quanto e' costato il
// biglietto. E con chi: fra due anni il nome dei due porti, da solo, non dice
// con quale compagnia si e' passata la notte in mare.
const DURATA_MEZZO = { traghetto: 'di traversata', aereo: 'di volo', treno: 'di treno', bus: 'di bus', camper: 'di guida',
  bici: 'di pedalata', piedi: 'di cammino' };
// Come si dice la durata di una tappa, accanto all'orologio. `DURATA_MEZZO`
// la dice per esteso dove ha senso - «di pedalata», «di traversata» - e per
// gli altri si ripiega sul nome del mezzo. **Il prefisso «in» va solo a chi
// non ce l'ha gia' nel nome:** «In bici» prefissato diventava «in in bici», e
// «A piedi» diventava «in a piedi».
const duraDi = l => DURATA_MEZZO[mezzoDi(l)]
  || (/^(in|a|su) /i.test(MEZZI[mezzoDi(l)][1]) ? '' : 'in ') + MEZZI[mezzoDi(l)][1].toLowerCase();
const biglietto = l => !(+l.tariffa > 0) ? null
  : l.tariffa_currency && l.tariffa_currency !== 'EUR' ? `${num(l.tariffa, 2)} ${esc(l.tariffa_currency)}` : eur(l.tariffa);
// Quando si e' partiti, quando si e' arrivati, e a che media: di una tappa
// rifatta sulla mappa sono le tre cose che si cercano.
const orariTappa = l => {
  const ore = (l.duration_min || 0) / 60;
  return [
    l.start_time && l.end_time ? `${l.start_time} \u2192 ${l.end_time}` : (l.duration_min ? dur(l.duration_min * 60) : ''),
    l.distance_km > 0 ? `${num(l.distance_km, 0)} km` : '',
    ore > 0.15 && l.distance_km > 0 ? `${num(l.distance_km / ore, 0)} km/h di media` : '',
  ].filter(Boolean).join(' \u00b7 ');
};
const compagniaDi = l => [MEZZI[mezzoDi(l)][1], [l.compagnia, l.codice].filter(Boolean).join(' ')].filter(Boolean).join(' \u00b7 ');
// La tappa e' quella scelta per quel giorno, o e' messa da parte: resta
// scritta, con i suoi chilometri e le sue note, ma esce dai totali, dalla mappa
// in chiaro e dal filmato.
//
// Si guarda solo il `false` esplicito: la colonna e' preimpostata a vero, e una
// tappa che non ne sa niente e' scelta. **La stessa regola vive in
// `src/lib/tappe.js`** (`tappaScelta`) e in SQL (`SOLO_TAPPE_SCELTE`).
const tappaScelta = l => l?.scelta !== false;

// Quali tratte entrano in un filmato.
//
// La riga di divisione non e' «camper o no», e' **«il camper si e' spostato o
// no»**. Il traghetto resta dentro al filmato del viaggio, perche' il camper ci
// sale sopra e togliere la traversata per Newcastle spezzerebbe il racconto a
// meta'. Un anello in bici no: durante quel giro il camper sta fermo, e
// infilarlo nel viaggio racconterebbe un pezzo di strada che non ha percorso.
// Una tappa messa da parte non fa parte del viaggio, e il filmato non ci passa.
const tratteDelFilmato = (quale, legs) => {
  const scelte = (legs || []).filter(tappaScelta);
  return quale.startsWith('atleta:') ? []
    : A_MUSCOLI.has(quale) ? scelte.filter(l => mezzoDi(l) === quale)
    : scelte.filter(l => !aMuscoli(l));
};

// Gli allenamenti sono quello che si e' **pedalato davvero**. Un giro proposto e
// un giro fatto restano due cose: mescolarli nello stesso filmato direbbe di
// aver percorso due volte lo stesso tracciato.
const allenamentiDelFilmato = (quale, workouts) => {
  if (quale === 'camper' || A_MUSCOLI.has(quale)) return [];
  const chi = quale.startsWith('atleta:') ? quale.slice(7) : null;
  return workouts.filter(w => w.track?.length > 1 && (!chi || w.athlete === chi));
};

// Come si presenta una tratta nel filmato.
//
// Un anello non si intitola «Vatersay \u2192 Vatersay»: partenza e arrivo sono
// lo stesso posto, e ripeterlo non e' il nome di niente. Un traghetto si
// intitola con la compagnia, perche' fra due anni il nome dei due porti, da
// solo, non dice con chi si e' passata la notte in mare.
// La scheda che chiude il filmato di un mezzo a muscoli: quanti giri, quanti
// chilometri, quanto tempo e quanto si e' salito.
//
// Il dislivello e' la somma dei soli giri **misurati**. Quando qualcuno non lo
// e', la scheda lo dice: un parziale presentato come totale e' la direzione
// rassicurante dell'errore, e chi legge 425 metri su un viaggio da 900 non
// scopre mai che il numero era monco.
const finaleAMuscoli = (quale, totals) => {
  const suo = totals?.a_muscoli?.per_mezzo?.[quale];
  if (!suo) return null;
  return {
    titolo: `${MEZZI[quale][0]} ${esc(MEZZI[quale][1])}`,
    numeri: [
      [suo.n, suo.n === 1 ? 'giro' : 'giri'],
      [num(suo.km, 0), 'km'],
      suo.minuti ? [dur(suo.minuti * 60), MEZZI[quale][1] === 'In bici' ? 'di pedalata' : 'di cammino'] : null,
      suo.salita_m != null ? [num(suo.salita_m, 0), suo.salita_ignota
        ? `m di dislivello \u00b7 ${suo.salita_ignota} non misurat${suo.salita_ignota === 1 ? 'o' : 'i'}`
        : 'm di dislivello'] : null,
      suo.salita_m == null ? ['\u2014', 'nessun dislivello misurato'] : null,
    ].filter(Boolean),
    categorie: [],
    totale: null,
  };
};

// I due capi di una tappa come vanno scritti in una riga sola.
//
// Un giro importato prende il nome dal tour, e i suoi capi si chiamano «X
// (partenza)» e «X (arrivo)»: scritti tutti e due di fila, con i nomi lunghi
// di komoot, la riga diventa illeggibile e ripete la stessa cosa. Quando i due
// capi sono lo stesso posto con due etichette, il nome si dice una volta.
const capiTratta = l => {
  const da = String(l.from_name || '').split(',')[0].trim();
  const a = String(l.to_name || '').split(',')[0].trim();
  const nudo = t => t.replace(/\s*\((?:partenza|arrivo)\)\s*$/i, '').trim();
  if (da === a) return da;
  if (nudo(da) && nudo(da) === nudo(a)) return nudo(da);
  return `${da} → ${a}`;
};

// **I pezzi di un filmato, dalle tratte.** Li costruivano solo i tasti della
// pagina del viaggio; da quando anche la pianificazione ha il suo «Rivedi il
// tracciato» li costruiscono in due, e una copia divergerebbe alla prima
// correzione -- proprio su un conto che si e’ gia’ sbagliato una volta.
const pezziDelleTratte = (quale, legs, trip) => {
  // **Un viaggio in preparazione non ha date sulle tratte.** Ha i numeri dei
  // giorni, e la data si ricava dalla partenza: sul viaggio delle Ebridi tutte
  // e 29 le tratte scelte hanno `date` nullo. Ordinandole per data finivano
  // tutte a pari merito e il filmato seguiva l'ordine del database - partiva
  // da Fort William e poi saltava a Susegana. Da qui «non lo fa vedere
  // tutto»: c'erano tutte, in disordine. Conta doppio adesso che il filmato
  // lo fa partire anche la pianificazione, dove le date non ci sono **mai**.
  //
  // `giornoDelViaggio` e' la stessa funzione del calendario: legge la data se
  // c'e', altrimenti il numero del giorno scritto a mano. E la data si calcola
  // con `dataDelGiornoViaggio`, sempre come il calendario: due conti diversi
  // prima o poi direbbero due giorni diversi per la stessa tratta.
  const giornoTratta = l => giornoDelViaggio(trip, l, 'date');
  const dataTratta = l => l.date || (giornoTratta(l) ? dataDelGiornoViaggio(trip?.start_date, giornoTratta(l)) : null);
  // Una tratta senza data **e** senza giorno non ha posto nel racconto.
  // Prima prendeva ordine 0 e apriva il filmato, cioe' si spacciava per
  // l'inizio del viaggio. Va in fondo, e il cartellino lo dice.
  const ordineTratta = l => {
    const d = dataTratta(l);
    if (d) return new Date(iso(d)).getTime() + (l.position || 0);
    const g = giornoTratta(l);
    return Number.isInteger(g) ? g * 86400000 + (l.position || 0) : Infinity;
  };
  return tratteDelFilmato(quale, legs).map(l => ({
      punti: tragittoDisegnato(l),
      faccia: MEZZO_ICONA[mezzoDi(l)] || MEZZO_ICONA.camper,
      da: l.from_name.split(',')[0], a: l.to_name.split(',')[0],
      // Ogni tratta si presenta: in camper col nome dei due capi, con un
      // altro mezzo anche con la compagnia. Sotto, gli orari e la media:
      // sono i numeri che si cercano guardando una tratta rifatta.
      titolo: titoloTratta(l),
      chi: inCamper(l) ? null : compagniaDi(l),
      nome: `${l.from_name.split(',')[0]} \u2192 ${l.to_name.split(',')[0]}`,
      sotto: orariTappa(l),
      quando: dataTratta(l) ? fdate(dataTratta(l))
        : Number.isInteger(giornoTratta(l)) ? `Giorno ${giornoTratta(l)}` : 'giorno da fissare',
      giorno: giornoTratta(l),
      data: dataTratta(l) ? iso(dataTratta(l)) : null,
      legId: l.id,
      nota: l.notes || '',
      numeri: numeriTappa(l),
      ordine: ordineTratta(l),
  }));
};

const titoloTratta = l => {
  const da = l.from_name.split(',')[0], a = l.to_name.split(',')[0];
  if (!inCamper(l) && !aMuscoli(l)) return compagniaDi(l);
  return da === a ? `anello da ${da}` : `${da} \u2192 ${a}`;
};

// I numeri di una tappa **guardata da sola**. `numeriTappa` qui sotto ritorna
// null per il camper, ed e' giusto: nel filmato il camper ha il suo cartellino
// finale, coi totali di tutto il viaggio. Qui serve il contrario - si sta
// guardando questa tappa e nient'altro, quindi deve dire i suoi numeri, in
// camper come in treno. Il dislivello mai misurato resta «non misurato»:
// scrivere zero al posto di un buco sarebbe dire di sapere una cosa che non
// si sa, e uno zero misurato esiste davvero.
const targaTappa = l => [
  l.distance_km > 0 ? [num(l.distance_km, 0) + ' km', 'di strada'] : null,
  l.duration_min > 0 ? [dur(l.duration_min * 60), DURATA_MEZZO[mezzoDi(l)] || 'di viaggio'] : null,
  l.start_time ? [`${esc(l.start_time)}${l.end_time ? '\u2013' + esc(l.end_time) : ''}`, 'orario'] : null,
  biglietto(l) ? [biglietto(l), l.sconto ? `di biglietto \u00b7 ${esc(l.sconto)}` : 'di biglietto'] : null,
  !inCamper(l) && (l.compagnia || l.codice) ? [esc(compagniaDi(l)), 'con chi'] : null,
  !aMuscoli(l) ? null
    : l.salita_m == null ? ['\u2014', 'dislivello non misurato']
    : [num(l.salita_m, 0) + ' m', 'di dislivello'],
  aMuscoli(l) && l.pendenza_max != null ? [num(l.pendenza_max, 1) + '%', 'la salita piu\u2019 ripida'] : null,
].filter(Boolean);

const numeriTappa = l => inCamper(l) ? null : [
  l.duration_min > 0 ? [dur(l.duration_min * 60), DURATA_MEZZO[mezzoDi(l)]] : null,
  l.distance_km > 0 ? [num(l.distance_km, 0), 'km'] : null,
  l.start_time ? [`${esc(l.start_time)}${l.end_time ? '\u2013' + esc(l.end_time) : ''}`, 'orario'] : null,
  biglietto(l) ? [biglietto(l), l.sconto ? `di biglietto \u00b7 ${l.sconto}` : 'di biglietto'] : null,
  // Di un giro contano quanto si sale e quanto e' ripida la peggiore salita: il
  // proprietario sceglie su quelli, non sui chilometri. Un dislivello mai
  // misurato si dice «non misurato» e non «0 m»: uno zero misurato esiste
  // davvero - Howmore ha dieci metri - e scrivere zero al posto di un buco
  // sarebbe dire di sapere una cosa che non si sa.
  !aMuscoli(l) ? null
    : l.salita_m == null ? ['\u2014', 'dislivello non misurato']
    : [num(l.salita_m, 0), 'm di dislivello'],
  aMuscoli(l) && l.pendenza_max != null ? [num(l.pendenza_max, 1) + '%', 'la salita piu\u2019 ripida'] : null,
].filter(Boolean);

function riproduci(map, segmenti, foto, opzioni = {}) {
  const grezzi = segmenti.filter(s => s.punti?.length > 1);
  if (!grezzi.length) return toast('Non c\u2019e\u2019 nessun percorso da rivedere', true);
  // Com'era inquadrata la mappa prima di partire: alla fine ci si torna
  const bordi = grezzi.flatMap(p => p.punti);

  // I punti di una traccia non sono distribuiti alla stessa distanza: seguirli
  // uno per uno farebbe correre l'icona dove il GPS ha segnato fitto e
  // strisciare dove ha segnato rado. Si misura ogni pezzo e lo si percorre a
  // passo regolare, cosi' il movimento racconta la strada e non il campionamento.
  const pezzi = grezzi.map(p => {
    const acc = [0];
    for (let i = 1; i < p.punti.length; i++) acc.push(acc[i - 1] + metriFra(p.punti[i - 1], p.punti[i]));
    return { ...p, acc, lung: acc[acc.length - 1] || 1 };
  });
  // Il tempo si divide con la radice della lunghezza: i quattrocento chilometri
  // del trasferimento non devono mangiarsi tutto il filmato, e la camminata di
  // tre chilometri non deve essere un lampo
  const FOTOGRAMMI = Math.max(600, (opzioni.secondi || 26) * 60);
  const somma = pezzi.reduce((a, p) => a + Math.sqrt(p.lung), 0) || 1;
  // Nessun pezzo dura meno di due secondi e mezzo. Un allenamento di tre
  // chilometri, in mezzo a quattrocento di trasferimento, si prendeva mezzo
  // secondo: un lampo giallo e via, senza il tempo di vedere dov'era.
  pezzi.forEach(p => { p.frames = Math.max(150, Math.round(FOTOGRAMMI * Math.sqrt(p.lung) / somma)); });

  const doveA = (p, f) => {
    const d = p.lung * Math.min(1, Math.max(0, f));
    let i = 1;
    while (i < p.acc.length - 1 && p.acc[i] < d) i++;
    const a = p.punti[i - 1], b = p.punti[i];
    const t = (d - p.acc[i - 1]) / Math.max(1e-6, p.acc[i] - p.acc[i - 1]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };

  // Ogni foto e ogni sosta si agganciano al punto del percorso che sta loro
  // piu' vicino: e' li' che compariranno, mentre l'icona ci passa davanti.
  const vicinoA = (lat, lon, p) => {
    let b = null;
    p.punti.forEach((pt, i) => {
      const d = metriFra([lat, lon], pt);
      if (!b || d < b.d) b = { d, f: p.acc[i] / p.lung, s: p.acc[i] };
    });
    return b;
  };
  // Dove una tratta finisce, quella dopo comincia: lo stesso piazzale sta nel
  // filmato due volte, a pochi metri di distanza, e scegliere il punto piu'
  // vicino era come tirare a sorte. Meta' delle volte il cartellino della
  // sosta - e le foto scattate li' - uscivano quando il camper ripartiva, il
  // mattino dopo, invece che quando era arrivato. Fra i due capi vince
  // l'arrivo: e' quello il momento in cui ci si e' fermati.
  const DAL_CAPO = 500;    // metri dal capo di una tratta: siamo nel piazzale
  const PARI = 250;        // metri: due agganci cosi' vicini sono lo stesso posto
  const agganciaAlPercorso = (lat, lon) => {
    const vicini = pezzi.map(p => vicinoA(lat, lon, p));
    let k = -1;
    vicini.forEach((v, i) => { if (v && (k < 0 || v.d < vicini[k].d)) k = i; });
    if (k < 0) return null;
    const m = vicini[k], prima = k > 0 ? vicini[k - 1] : null;
    if (prima && m.s < DAL_CAPO && pezzi[k - 1].lung - prima.s < DAL_CAPO && prima.d < m.d + PARI)
      return { d: prima.d, iP: k - 1, f: 1 };
    return { d: m.d, iP: k, f: m.f };
  };
  const scatti = (foto || []).map(f => ({ ...f, ...agganciaAlPercorso(f.lat, f.lon) }))
    .filter(f => f.iP != null).sort((a, b) => a.iP - b.iP || a.f - b.f);
  // Le soste del viaggio si agganciano alla strada come le foto: compaiono
  // quando il camper ci passa davanti
  const fermate = (opzioni.soste || []).filter(s => s.lat != null && s.lon != null)
    .map(s => ({ ...s, ...agganciaAlPercorso(s.lat, s.lon) }))
    .filter(s => s.iP != null).sort((a, b) => a.iP - b.iP || a.f - b.f);

  const strati = map.strati_sfondo;
  const eraStrada = strati && map.hasLayer(strati.strada);
  if (strati) { map.removeLayer(strati.strada); strati.ibrida.addTo(map); }
  const velo = L.rectangle([[-90, -180], [90, 180]], { color: 'transparent', fillColor: '#0b1220', fillOpacity: .4, interactive: false }).addTo(map);

  // Il filmato prende tutto lo schermo. Dentro una scheda alta trecento pixel,
  // su un telefono, non si legge niente: i nomi dei paesi, la data, le foto e
  // i numeri finali stanno tutti in un francobollo. A schermo pieno invece e'
  // un filmato, e con la rotazione dell'iPad diventa un filmato largo.
  const schermoPieno = map.getContainer();
  schermoPieno.classList.add('in-corsa');
  document.body.classList.add('corsa-in-corso');
  const rimisura = () => map.invalidateSize({ animate: false });
  rimisura();
  window.addEventListener('resize', rimisura);
  window.addEventListener('orientationchange', rimisura);

  const barra = document.createElement('div');
  barra.className = 'corsa-barra';
  barra.innerHTML = `<button class="btn sm" data-ferma title="Pausa">\u23f8</button><div class="avanzamento"><i></i></div><span class="quando small"></span><button class="btn sm ghost" data-chiudi title="Chiudi">\u2715</button>`;
  map.getContainer().appendChild(barra);

  // La data in sovraimpressione, in alto, per tutto il tempo che la traccia
  // avanza: nella barra si perde fra il nome dei posti, e chi registra lo
  // schermo si ritrova un filmato senza il giorno in cui e' successo
  const dataSopra = document.createElement('div');
  dataSopra.className = 'corsa-data';
  map.getContainer().appendChild(dataSopra);

  const scia = L.polyline([], { color: '#fbbf24', weight: 5, opacity: .95 }).addTo(map);
  const segnale = L.marker(pezzi[0].punti[0], { icon: iconaCorsa(pezzi[0].faccia), zIndexOffset: 1000 }).addTo(map);
  const avanzamento = barra.querySelector('.avanzamento i'), quando = barra.querySelector('.quando');
  const tastoPausa = barra.querySelector('[data-ferma]');

  // Mettere in pausa e riprendere: lo fanno il tasto e il tocco sulla foto, e
  // sono la stessa cosa. Il tempo che restava da guardare si congela: senza,
  // una foto aperta durante la pausa scadrebbe mentre la si sta guardando.
  const metti = inPausa => {
    if (fermo === inPausa || chiuso) return;
    fermo = inPausa;
    tastoPausa.textContent = fermo ? '\u25b6' : '\u23f8';
    if (fermo) { restante = finoA ? Math.max(0, finoA - performance.now()) : 0; finoA = 0; }
    else if (restante) { finoA = performance.now() + restante; restante = 0; }
  };

  let iP = -1, frame = 0, fatti = 0, fermo = false, chiuso = false, prossimo = 0, prossimaFermata = 0, ultimiFermi = false;
  // Quanto resta da guardare prima di ripartire. Si misura in secondi veri e
  // non in fotogrammi: su uno schermo che ne disegna centoventi al secondo,
  // tre secondi contati a fotogrammi durerebbero un secondo e mezzo.
  let finoA = 0, restante = 0;
  const aspetta = ms => { finoA = ms ? performance.now() + ms : 0; };
  const totaleFrames = pezzi.reduce((a, p) => a + p.frames, 0);
  // Davanti a una sosta il filmato si ferma: nome, tipo, orari, quanto si e'
  // stati, quanto e' costato, perche' e che tempo faceva sono troppe cose per
  // sei secondi. Riparte col tasto, quando chi guarda ha finito di leggere.
  const ATTESA_LUNGA = 3600000;
  // Le foto di quella giornata: quelle scattate quel giorno e quelle della
  // sosta. Si sfogliano dentro al cartellino con avanti e indietro, e quando
  // finiscono il viaggio riprende - che e' il gesto che viene da se'.
  const fotoDelGiorno = (data, sosta) => (opzioni.fotoTutte || [])
    .filter(f => !eVideo(f) && ((data && f.taken_at && iso(f.taken_at) === data) || (sosta && f.stop_id === sosta.id)))
    .filter((f, i, tutte) => tutte.findIndex(x => x.id === f.id) === i)
    .sort((a, b) => (a.taken_at && b.taken_at ? new Date(a.taken_at) - new Date(b.taken_at) : (a.iP - b.iP) || (a.f - b.f)));
  const bloccoFoto = lista => !lista.length ? '' : `<div class="foto-giorno">
    <img alt="" loading="lazy"><div class="dida small"></div>
    <div class="comandi"><button type="button" class="btn sm prec" title="Indietro">\u25c0</button>
      <span class="conta small"></span>
      <button type="button" class="btn sm succ" title="Avanti">\u25b6</button></div></div>`;
  const collegaFoto = (card, lista) => {
    const cornice = card?.querySelector('.foto-giorno');
    if (!cornice || !lista.length) return;
    L.DomEvent?.disableClickPropagation?.(cornice);
    const img = cornice.querySelector('img'), conta = cornice.querySelector('.conta'), dida = cornice.querySelector('.dida');
    const prec = cornice.querySelector('.prec'), succ = cornice.querySelector('.succ');
    let i = 0;
    const mostra = () => {
      const f = lista[i];
      img.src = `/uploads/${f.filename}`;
      conta.textContent = `${i + 1} di ${lista.length}`;
      dida.textContent = [f.dove, f.caption].filter(Boolean).join(' \u00b7 ');
      prec.disabled = i === 0;
      // All'ultima, il tasto avanti fa ripartire il viaggio invece di girare a vuoto
      succ.title = i + 1 < lista.length ? 'Avanti' : 'Finite le foto: riparti';
    };
    // Sfogliando, ogni foto ha la sua forma e il cartellino cambia misura: si
    // rimette al centro da se', cosi' non balla sullo schermo
    prec.onclick = e => { e.stopPropagation(); if (i > 0) { i--; mostra(); tieniDentro(card, true); } };
    succ.onclick = e => { e.stopPropagation(); if (i + 1 < lista.length) { i++; mostra(); tieniDentro(card, true); } else riprendiDalCartello(); };
    // Ogni foto ha la sua forma: quando arriva, il cartellino cresce o si
    // accorcia, e la mappa si risistema perche' resti tutto dentro
    img.onload = () => tieniDentro(card, card.dataset.centrato === 's');
    mostra();
  };
  const tastoContinua = '<button type="button" class="btn sm primary continua">Continua \u25b6</button>';
  const riprendiDalCartello = () => { restante = 0; metti(false); aspetta(1); };
  const collegaContinua = card => {
    const b = card?.querySelector('.continua');
    if (b) b.onclick = e => { e.stopPropagation(); riprendiDalCartello(); };
  };

  // Un cartellino mezzo fuori dallo schermo non lo legge nessuno - e su un
  // telefono fuori ci finisce facile. Allora la mappa si sposta quel tanto che
  // basta perche' ci stia tutto: i limiti non sono i bordi dello schermo ma
  // quelli liberi, sotto la data e sopra la barra, che sul telefono tengono
  // gia' conto della tacca e della striscia di casa.
  const tieniDentro = (el, alCentro) => {
    if (!el || chiuso) return;
    const c = map.getContainer().getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const d = dataSopra.getBoundingClientRect(), b = barra.getBoundingClientRect();
    const su = Math.max(c.top + 8, d.height ? d.bottom + 8 : 0);
    const giu = Math.min(c.bottom - 8, b.height ? b.top - 8 : Infinity);
    const sx = c.left + 10, dx = c.right - 10;
    // Si guarda prima il bordo che taglia la fine, poi quello che taglia
    // l'inizio: se la scheda e' piu' grande dello schermo si vede da sopra e
    // da sinistra, che e' da dove si legge.
    let px = 0, py = 0;
    // Toccato un cartellino, quello va messo in mezzo allo schermo: e' quello
    // che si sta guardando, e leggerlo in un angolo mentre si apre un modulo
    // non e' comodo. Se pero' e' piu' alto dello spazio libero si tiene in
    // alto, che e' da dove si legge.
    if (alCentro && r.height <= giu - su) {
      px = r.left + r.width / 2 - (sx + dx) / 2;
      py = r.top + r.height / 2 - (su + giu) / 2;
    } else {
      if (r.right > dx) px = r.right - dx;
      if (r.left - px < sx) px = r.left - sx;
      if (r.bottom > giu) py = r.bottom - giu;
      if (r.top - py < su) py = r.top - su;
    }
    if (Math.abs(px) < 2 && Math.abs(py) < 2) return;
    // Si sposta ricentrando la mappa, non con un «panBy»: quello muove il
    // riquadro ma poi Leaflet rimette i cartellini dove stavano, e il cartello
    // tornava fuori dallo schermo mezzo secondo dopo. Il centro nuovo e' il
    // vecchio spostato di quei pixel.
    const z = map.getZoom();
    map.setView(map.unproject(map.project(map.getCenter(), z).add([px, py]), z), z, { animate: false });
  };

  let sostaAperta = null, puntoSosta = null;
  const chiudiSosta = () => {
    if (sostaAperta) { map.removeLayer(sostaAperta); sostaAperta = null; }
    if (puntoSosta) { map.removeLayer(puntoSosta); puntoSosta = null; }
  };
  // Quello che si e' scritto di questa sosta: perche' ci si e' fermati, e cosa
  // si e' fatto. Sono della sosta, non della giornata - in un giorno ci si
  // ferma due volte, e sono due cose diverse - cosi' alla sosta dopo il
  // cartellino e' pulito e il campo da riempire e' vuoto.
  const righeSosta = x => `${x.motivo ? `<span class="motivo">\ud83d\udcac ${esc(x.motivo)}</span>` : ''}`
    + `${x.fatto ? `<span class="fatto">\ud83d\udcd3 ${esc(x.fatto)}</span>` : ''}`
    + `${!x.motivo && !x.fatto && opzioni.scriviMotivo
      ? '<span class="motivo invito">\u270f\ufe0f Tocca per scrivere cosa avete fatto</span>' : ''}`;

  // Passando davanti a una sosta si legge di che posto era, quanto ci si e'
  // fermati e quanto e' costato. E che tempo faceva, se si riesce a saperlo:
  // arriva dopo, e se nel frattempo la cartolina se n'e' andata, pazienza.
  const mostraSosta = s => {
    chiudiSosta();
    const sotto = [tipoNome(s), tempoInSosta(s), costoSosta(s)].filter(Boolean).join(' \u00b7 ');
    const orari = orariDetti(s);
    sostaAperta = L.marker([s.lat, s.lon], {
      icon: L.divIcon({
        className: 'sosta-icona',
        html: `<div class="corsa-sosta"><b>${tipoIco(s.kind)} ${esc(s.name)}</b>${sotto ? `<span>${sotto}</span>` : ''}`
          + `${orari ? `<span class="orari">${orari}${s.orari_dedotti ? ' <i>dalle tappe</i>' : ''}</span>` : ''}`
          + `<div class="scritte">${righeSosta(s)}</div>`
          + `<i class="meteo"></i>${bloccoFoto(fotoDelGiorno(s.from_date ? iso(s.from_date) : null, s))}${tastoContinua}</div>`
          + '<i class="punta"></i>',
        // La punta in fondo cade sul fondo del riquadro, e il fondo del
        // riquadro e' il punto: il cartellino indica il posto esatto dove ci
        // si e' fermati, non un dintorno.
        iconSize: [360, 130], iconAnchor: [180, 130],
      }),
      zIndexOffset: 1150, interactive: true,
    }).addTo(map);
    // Il posto resta segnato sotto la punta: un bollo del colore di casa,
    // sulle coordinate vere della sosta e non su un dintorno
    puntoSosta = L.circleMarker([s.lat, s.lon], { radius: 6, weight: 3, color: '#fff', fillColor: '#0f766e', fillOpacity: 1, interactive: false })
      .addTo(map);
    const cartellino = sostaAperta.getElement()?.querySelector('.corsa-sosta');
    if (cartellino) {
      L.DomEvent.disableClickPropagation(cartellino);
      collegaContinua(cartellino);
      collegaFoto(cartellino, fotoDelGiorno(s.from_date ? iso(s.from_date) : null, s));
    }
    metti(true);
    // Toccando il cartellino ci si ferma e si scrive perche' ci si era
    // fermati: e' li' che uno se lo ricorda, non nel modulo della sosta
    if (opzioni.scriviMotivo) {
      const dentro = cartellino;
      if (dentro) {
        dentro.classList.add('si-scrive');
        dentro.onclick = () => {
          metti(true);
          dentro.dataset.centrato = 's';
          tieniDentro(dentro, true);
          opzioni.scriviMotivo(s, nuova => {
            if (nuova) {
              s.motivo = nuova.motivo; s.fatto = nuova.fatto;
              const box = dentro.querySelector('.scritte');
              if (box) box.innerHTML = righeSosta(s);
            }
            tieniDentro(dentro, true);
            aspetta(ATTESA_LUNGA);
          });
        };
      }
    }
    // Se la sosta e' fuori dall'inquadratura il cartellino non lo vede nessuno -
    // e ora che il filmato si ferma, il tasto «Continua» diventa irraggiungibile.
    // Quindi la mappa ci si porta sopra per forza, senza animazione che possa
    // restare a meta', e si ricontrolla un attimo dopo che non l'abbia spostata
    // qualcun altro.
    const mia = sostaAperta;
    const inquadra = () => {
      if (sostaAperta !== mia) return;
      if (!map.getBounds().pad(-0.15).contains([s.lat, s.lon])) map.setView([s.lat, s.lon], map.getZoom(), { animate: false });
      tieniDentro(sostaAperta.getElement()?.querySelector('.corsa-sosta'));
    };
    inquadra();
    setTimeout(inquadra, 400);
    meteoDi(s.lat, s.lon, s.from_date ? iso(s.from_date) : null).then(m => {
      const el = mia === sostaAperta ? sostaAperta?.getElement()?.querySelector('.meteo') : null;
      if (el && rigaMeteo(m)) { el.innerHTML = rigaMeteo(m); inquadra(); }
    });
  };

  let fotoAperta = null, puntoFoto = null, luogoFoto = null;
  const chiudiFoto = () => {
    if (fotoAperta) { map.removeLayer(fotoAperta); fotoAperta = null; }
    if (puntoFoto) { map.removeLayer(puntoFoto); puntoFoto = null; }
    if (luogoFoto) { map.removeLayer(luogoFoto); luogoFoto = null; }
  };
  // Sotto la foto resta la didascalia; il posto si scrive sulla mappa, nel
  // punto dello scatto, e sparisce insieme alla foto. «Circa» quando il posto
  // non viene dalla foto ma dal giorno in cui e' stata scattata: dirlo costa
  // una parola, e non spaccia una deduzione per un dato.
  const sottoLaFoto = f => f.caption ? esc(f.caption) : '';
  const nomeDelPosto = f => f.dove ? `\ud83d\udccd ${f.dove}${f.circa ? ' (circa)' : ''}` : '';

  // Tre secondi sono pochi per una foto che vale: toccandola la corsa si ferma
  // e la foto si apre grande quanto la mappa. Un altro tocco la chiude e il
  // viaggio riprende da dove era rimasto.
  let grande = null;
  const chiudiGrande = () => { grande?.remove(); grande = null; };
  const ingrandisci = sc => {
    if (grande) return riprendiDallaFoto();
    metti(true);
    grande = document.createElement('div');
    grande.className = 'corsa-grande';
    grande.innerHTML = `<img src="/uploads/${sc.filename}" alt="">${sottoLaFoto(sc) ? `<span>${sottoLaFoto(sc)}</span>` : ''}<div class="riprendi">\u25b6 Tocca per riprendere</div>`;
    grande.onclick = riprendiDallaFoto;
    map.getContainer().appendChild(grande);
  };
  // Un video parte da solo quando l'icona ci arriva davanti, con il suo audio,
  // e la corsa aspetta: a dire quando e' finito e' il video, non il cronometro.
  // Finito, restano due strade: rivederlo o andare avanti.
  const partiFilmato = sc => {
    const el = fotoAperta?.getElement()?.querySelector('.corsa-foto');
    const v = el?.querySelector('video');
    if (!v) return aspetta(5000);
    L.DomEvent.disableClickPropagation(el);
    metti(true);
    const scelte = document.createElement('div');
    scelte.className = 'scelte-video';
    scelte.hidden = true;
    scelte.innerHTML = '<button class="btn sm" data-rivedi-filmato>\u21ba Rivedi</button><button class="btn sm primary" data-continua>Continua \u25b6</button>';
    el.appendChild(scelte);
    const avanti = () => { chiudiFoto(); metti(false); aspetta(1); };
    scelte.querySelector('[data-continua]').onclick = avanti;
    scelte.querySelector('[data-rivedi-filmato]').onclick = () => { scelte.hidden = true; v.currentTime = 0; v.play().catch(() => {}); };
    v.onended = () => { scelte.hidden = false; };
    // Se il file non si apre, il viaggio non si ferma li'
    v.onerror = avanti;
    v.play().catch(() => { v.muted = true; v.play().catch(avanti); });
  };

  const riprendiDallaFoto = () => {
    chiudiGrande();
    metti(false);
    aspetta(1);                        // la cartolina piccola si chiude e si riparte
  };

  const fine = () => {
    if (chiuso) return;
    chiuso = true;
    chiudiFoto(); chiudiGrande(); chiudiSosta();
    viaCartelli(); viaScheda();
    [velo, scia, segnale].forEach(l => map.removeLayer(l));
    barra.remove(); dataSopra.remove();
    window.removeEventListener('resize', rimisura);
    window.removeEventListener('orientationchange', rimisura);
    schermoPieno.classList.remove('in-corsa');
    document.body.classList.remove('corsa-in-corso');
    setTimeout(() => { map.invalidateSize({ animate: false }); if (bordi) map.fitBounds(bordi, { padding: [30, 30] }); }, 60);
    if (strati && eraStrada) { map.removeLayer(strati.ibrida); strati.strada.addTo(map); }
  };

  // I cartelli dei due capi: il posto da cui si parte e quello dove si arriva,
  // scritti sulla mappa e non solo nella barra, perche' e' li' che si guarda -
  // e perche' chi registra lo schermo si ritrova il nome dentro al filmato
  let cartelli = [];
  const viaCartelli = () => { cartelli.forEach(c => map.removeLayer(c)); cartelli = []; };
  let scheda = null;
  const viaScheda = () => { scheda?.remove(); scheda = null; };
  // In fondo al viaggio il conto di tutto: i chilometri, il tempo, e le spese
  // divise per tipologia. Resta sullo schermo finche' non si chiude - e' roba
  // che si legge, non che si guarda passare.
  const mostraFinale = () => {
    const f = opzioni.finale;
    if (!f) return false;
    viaScheda();
    scheda = document.createElement('div');
    scheda.className = 'corsa-scheda larga';
    scheda.innerHTML = `<div class="titolo">${f.titolo}</div>
      <div class="numeri">${(f.numeri || []).filter(Boolean).map(([v, u]) => `<div><b>${v}</b><span>${esc(u)}</span></div>`).join('')}</div>
      ${f.categorie?.length ? `<div class="spese">${f.categorie.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>` : ''}
      ${f.totale ? `<div class="totale">Totale speso <b>${f.totale}</b></div>` : ''}
      <button class="btn primary chiudi-scheda" type="button">\u2715 Chiudi</button>`;
    map.getContainer().appendChild(scheda);
    scheda.querySelector('.chiudi-scheda').onclick = fine;
    return true;
  };
  const mostraScheda = p => {
    viaScheda();
    if (!p.numeri?.length) return 0;
    scheda = document.createElement('div');
    scheda.className = 'corsa-scheda';
    scheda.innerHTML = `<div class="titolo">${p.faccia} ${esc([p.nome, p.quando].filter(Boolean).join(' \u00b7 '))}</div>
      ${p.chi ? `<div class="sotto">${esc(p.chi)}</div>` : ''}
      <div class="numeri">${p.numeri.map(([v, u]) => `<div><b>${v}</b><span>${esc(u)}</span></div>`).join('')}</div>`;
    scheda.insertAdjacentHTML('beforeend', `<div class="diario">${rigaDiario(p.data)}</div>`
      + `${bloccoFoto(fotoDelGiorno(p.data, null))}${tastoContinua}`);
    map.getContainer().appendChild(scheda);
    const mia = scheda;
    collegaScrittura(scheda, p.data);
    collegaContinua(scheda);
    collegaFoto(scheda, fotoDelGiorno(p.data, null));
    metti(true);
    if (p.meteo) meteoDi(p.meteo.lat, p.meteo.lon, p.meteo.giorno).then(m => {
      if (mia !== scheda || !rigaMeteo(m)) return;
      mia.querySelector('.numeri')?.insertAdjacentHTML('afterend', `<div class="meteo">${rigaMeteo(m)}${m.nome ? ` <span>${esc(m.nome)}</span>` : ''}</div>`);
    });
    return ATTESA_LUNGA;                     // riparte col tasto \u00abContinua\u00bb
  };
  const cartello = (punto, testo, arrivo) => L.marker(punto, {
    icon: L.divIcon({ className: '', html: `<div class="corsa-cartello${arrivo ? ' arrivo' : ''}">${esc(testo)}</div>`, iconSize: [0, 0], iconAnchor: [0, arrivo ? -6 : 34] }),
    interactive: false, zIndexOffset: 900,
  }).addTo(map);

  // Quello che si e' scritto di quella giornata, e quanto e' valsa. Se non e'
  // ancora scritto niente, il cartello invita a scriverlo: e' il momento buono,
  // perche' si sta guardando proprio quel giorno.
  const diario = opzioni.diario instanceof Map ? opzioni.diario : new Map();
  const siScrive = typeof opzioni.scriviGiornata === 'function';
  const rigaDiario = data => {
    const g = data ? diario.get(data) : null;
    if (!g || (!g.note && !g.stelle)) return siScrive && data ? '<div class="invito">\u270f\ufe0f Tocca per scrivere la giornata</div>' : '';
    return `${g.stelle ? `<div class="stelle">${'\u2605'.repeat(g.stelle)}${'\u2606'.repeat(5 - g.stelle)}</div>` : ''}`
      + `${g.note ? `<div class="nota">${esc(g.note)}</div>` : ''}`;
  };
  // Toccando il cartello si ferma tutto e si scrive: alla fine il cartello si
  // riempie di quello che si e' scritto, e il viaggio riparte
  const collegaScrittura = (card, data) => {
    if (!siScrive || !data) return;
    card.classList.add('si-scrive');
    card.onclick = () => {
      metti(true);
      opzioni.scriviGiornata(data, nuovo => {
        if (nuovo) diario.set(data, nuovo);
        const dentro = card.querySelector('.diario');
        if (dentro) dentro.innerHTML = rigaDiario(data);
        // Sul cartello di un giorno fermo si riparte col tasto, non col tempo
        aspetta(card.querySelector('.continua') ? ATTESA_LUNGA : 4600);
        if (!card.querySelector('.continua')) metti(false);
      });
    };
  };

  // Un giorno senza tappe non e' un giorno in meno: e' il giorno in cui si e'
  // restati fermi da qualche parte, e nel racconto conta quanto gli altri -
  // spesso di piu'. Il cartello dice dove, e perche' se lo si e' scritto.
  const fermi = (opzioni.fermi || []).slice().sort((a, b) => (a.giorno || 0) - (b.giorno || 0));
  let prossimoFermo = 0;
  const mostraFermo = f => () => {
    viaScheda();
    scheda = document.createElement('div');
    scheda.className = 'corsa-scheda annuncio';
    scheda.innerHTML = `<div class="giorno-riga">\ud83d\udcc5 Giorno ${f.giorno}</div>`
      + `<div class="titolo">\u23f8\ufe0f ${esc(f.nome)}</div>`
      + `${f.quando ? `<div class="sotto">${esc(f.quando)}</div>` : ''}`
      + `${f.sotto ? `<div class="sotto">${esc(f.sotto)}</div>` : ''}`
      + `<div class="meteo"></div><div class="diario">${rigaDiario(f.data)}</div>`
      + `${bloccoFoto(fotoDelGiorno(f.data, null))}${tastoContinua}`;
    map.getContainer().appendChild(scheda);
    collegaScrittura(scheda, f.data);
    collegaContinua(scheda);
    collegaFoto(scheda, fotoDelGiorno(f.data, null));
    metti(true);
    if (f.lat != null) map.panTo([f.lat, f.lon], { animate: true, duration: .6 });
    const mia = scheda;
    meteoDi(f.lat, f.lon, f.data).then(m => {
      const el = mia === scheda ? mia.querySelector('.meteo') : null;
      if (el && rigaMeteo(m)) el.innerHTML = rigaMeteo(m);
    });
    return ATTESA_LUNGA;                     // riparte col tasto \u00abContinua\u00bb
  };

  // I cartelli si mettono in fila e si aprono uno alla volta: due insieme non
  // si leggono, e saltarne uno vuol dire perdere un giorno di viaggio
  let coda = [];
  const prossimoCartello = () => {
    while (coda.length) {
      const quanto = coda.shift()();
      if (quanto) { aspetta(quanto); return true; }
    }
    return false;
  };
  const accodaFermi = fino => {
    while (prossimoFermo < fermi.length && (fermi[prossimoFermo].giorno || 0) < fino) coda.push(mostraFermo(fermi[prossimoFermo++]));
  };

  const mostraTitolo = p => {
    if (!p.titolo) return 0;
    viaScheda();
    scheda = document.createElement('div');
    scheda.className = 'corsa-scheda annuncio';
    // Il nome dei due capi non si ripete se e' gia' il titolo
    const seconda = [p.nome === p.titolo ? '' : p.nome, p.quando].filter(Boolean).join(' \u00b7 ');
    // Il giorno del viaggio sta qui dentro, sopra al titolo: un cartello solo,
    // che due di fila sono due attese
    scheda.innerHTML = `${p.giorno ? `<div class="giorno-riga">\ud83d\udcc5 Giorno ${p.giorno}</div>` : ''}`
      + `<div class="titolo">${p.faccia} ${esc(p.titolo)}</div>`
      + `${seconda ? `<div class="sotto">${esc(seconda)}</div>` : ''}`
      + `${p.sotto ? `<div class="sotto">${esc(p.sotto)}</div>` : ''}`
      + `${p.legId && (p.nota || opzioni.scriviNota) ? `<div class="nota-tappa">${p.nota ? `\ud83d\udcac ${esc(p.nota)}`
        : '<span class="invito">\u270f\ufe0f Soste lungo la strada: pranzo, rifornimento\u2026</span>'}</div>` : ''}`
      + `<div class="diario">${rigaDiario(p.data)}</div>`;
    map.getContainer().appendChild(scheda);
    collegaScrittura(scheda, p.data);
    // La riga delle soste si scrive da se', senza toccare il diario del giorno
    const riga = scheda.querySelector('.nota-tappa');
    if (riga && opzioni.scriviNota) {
      riga.classList.add('si-scrive');
      riga.onclick = e => {
        e.stopPropagation();
        metti(true);
        opzioni.scriviNota(p.legId, p.titolo, p.nota, nuova => {
          if (nuova) {
            p.nota = nuova.notes;
            riga.innerHTML = nuova.notes ? `\ud83d\udcac ${esc(nuova.notes)}`
              : '<span class="invito">\u270f\ufe0f Soste lungo la strada: pranzo, rifornimento\u2026</span>';
          }
          aspetta(4600);
          metti(false);
        });
      };
    }
    return 4600;
  };

  // Quanto bisogna stare bassi perche' si legga: su una statale basta meno
  // altezza che su un'autostrada, e su una camminata ancora meno
  const zoomDaVicino = lung => lung > 120000 ? 11 : lung > 25000 ? 12 : lung > 6000 ? 13 : 14;
  // In camper il tracciato si guarda tutto insieme: la mappa non insegue
  const intera = opzioni.intera === true;

  // Da quando la mappa comincia a seguire: prima c'e' la veduta d'insieme e la
  // discesa, e mettersi a inseguire in mezzo a quelle due farebbe un pasticcio
  let seguiDa = 0;

  const apriPezzo = n => {
    iP = n; frame = 0;
    ultimoScatto = null;               // tratta nuova, inquadratura nuova
    seguiDa = performance.now() + 2800;
    const p = pezzi[n];
    scia.setLatLngs([]);
    segnale.setIcon(iconaCorsa(p.faccia));
    quando.textContent = [p.nome, p.quando].filter(Boolean).join(' \u00b7 ');
    dataSopra.textContent = p.quando || '';
    dataSopra.hidden = !p.quando;
    viaCartelli(); viaScheda();
    if (p.da) cartelli.push(cartello(p.punti[0], p.da, false));
    if (p.a) cartelli.push(cartello(p.punti[p.punti.length - 1], p.a, true));
    // Chi sta camminando si dice prima di partire, non alla fine. E i giorni
    // fermi prima di questo si raccontano adesso, che e' il loro turno.
    coda = [];
    accodaFermi(p.giorno ?? Infinity);
    coda.push(() => mostraTitolo(p));
    prossimoCartello();
    // La mappa si porta sul pezzo che comincia: un trasferimento di quattrocento
    // chilometri e una camminata di tre non si guardano dalla stessa altezza
    map.flyToBounds(L.latLngBounds(p.punti), { padding: [50, 50], duration: .8, maxZoom: 15 });
    // Poi, se si vuole leggere la strada, scende a seguire da vicino: i nomi
    // dei paesi e le sigle - A4, SP270 - compaiono solo stando bassi. In camper
    // no: li' conta vedere tutta la tratta in una volta, dove si e' passati e
    // quanto manca, e la mappa resta ferma su tutto il tragitto.
    if (!intera) setTimeout(() => {
      if (chiuso || iP !== n) return;
      map.flyTo(doveA(p, frame / p.frames), zoomDaVicino(p.lung), { duration: 1.1 });
    }, 1500);
  };

  // Rimette la tratta intera nell'inquadratura: serve dopo una foto, che per
  // farsi spazio ha spostato la mappa
  const rinquadra = () => {
    if (!intera || chiuso || iP < 0) return;
    map.flyToBounds(L.latLngBounds(pezzi[iP].punti), { padding: [50, 50], duration: .6, maxZoom: 15 });
  };

  // La foto compare quando l’icona le arriva accanto, e si aspetta un momento
  // Due foto scattate nello stesso posto - entro cinque chilometri - restano
  // ferme in mezzo allo schermo e si danno il cambio: una scorre sull'altra,
  // senza che la mappa si sposti per andarle incontro ogni volta. Era quella
  // rincorsa a farle ballare. Piu' lontano di cosi' e' un altro posto, e li'
  // la mappa ci si porta sopra come prima.
  const VICINE = 5000;
  let ultimoScatto = null;
  const mostraScatto = (iQui, f) => {
    const sc = scatti[prossimo];
    if (!sc || !(sc.iP < iQui || (sc.iP === iQui && sc.f <= f))) return false;
    prossimo++;
    const stessoPosto = !!ultimoScatto && metriFra([sc.lat, sc.lon], ultimoScatto) <= VICINE;
    ultimoScatto = [sc.lat, sc.lon];
    chiudiFoto();
    // La cartolina si stringe addosso alla foto - niente ritagli, niente
    // bianco intorno - e si mette di fianco al posto, non sopra: quello che
    // si vuole vedere e' anche dove e' stata scattata. Sta dalla parte dove
    // c'e' piu' spazio, e il posto resta segnato da un punto.
    const schermo = map.getSize();
    const dove = map.latLngToContainerPoint([sc.lat, sc.lon]);
    // Di fianco quando c'e' spazio di fianco. Su un telefono in verticale non
    // ce n'e': li' la cartolina va sotto il posto, che e' sempre meglio che
    // sopra - il punto resta scoperto - e si vede grande quanto lo schermo.
    const stretto = schermo.x < 560;
    const aDestra = dove.x <= schermo.x / 2;
    const filmato = eVideo(sc);
    const dentro = filmato
      ? `<video src="/uploads/${sc.filename}" playsinline preload="auto" controls></video>`
      : `<img src="/uploads/${sc.filename}" alt="">`;
    fotoAperta = L.marker([sc.lat, sc.lon], {
      icon: L.divIcon({
        className: 'foto-icona',
        html: `<div class="corsa-foto ${stretto ? 'sotto' : aDestra ? 'a-destra' : 'a-sinistra'}${filmato ? ' filmato' : ''}">${dentro}${sottoLaFoto(sc) ? `<span>${sottoLaFoto(sc)}</span>` : ''}</div>`,
        iconSize: [420, 320],
        iconAnchor: stretto ? [210, -22] : aDestra ? [-18, 160] : [438, 160],
      }),
      zIndexOffset: 1200,
    }).addTo(map);
    puntoFoto = L.circleMarker([sc.lat, sc.lon], { radius: 6, weight: 3, color: '#fff', fillColor: '#fbbf24', fillOpacity: 1 }).addTo(map);
    // Il nome del posto compare sulla mappa, sul punto dello scatto, e se ne
    // va insieme alla foto: e' li' che si guarda, non sotto la cartolina
    if (nomeDelPosto(sc)) luogoFoto = cartello([sc.lat, sc.lon], nomeDelPosto(sc), false);
    if (filmato) partiFilmato(sc); else fotoAperta.on('click', () => ingrandisci(sc));
    // La mappa si sposta quel tanto che basta perche' ci stiano tutti e due:
    // il posto da una parte e la cartolina dall'altra
    const bersaglio = stretto
      ? L.point(schermo.x * .5, schermo.y * .24)
      : L.point(schermo.x * (aDestra ? .26 : .74), schermo.y * .52);
    if (!stessoPosto) map.panBy([dove.x - bersaglio.x, dove.y - bersaglio.y], { animate: true, duration: .6 });
    // La cartolina sta nascosta finche' la mappa non e' arrivata e la foto
    // non e' caricata: prima la si vedeva comparire mezza fuori dallo
    // schermo e poi scivolare dentro. Quando c'e' tutto, si misura - una
    // foto in verticale e una panoramica non occupano lo stesso posto - la
    // mappa si aggiusta e solo allora la cartolina compare.
    const mia = fotoAperta, nata = performance.now();
    const cartolina = fotoAperta.getElement()?.querySelector('.corsa-foto');
    const mezzo = cartolina?.querySelector('img, video');
    let apparsa = false;
    // La cartolina si mette in mezzo allo schermo: e' quella che si sta
    // guardando, e di fianco - su un telefono - restava schiacciata contro un
    // bordo. Il posto non resta scoperto: il punto le sta appoggiato di
    // fianco, o sopra quando lo schermo e' stretto, e si vede lo stesso.
    const fallaVedere = () => {
      if (apparsa || mia !== fotoAperta || chiuso) return;
      apparsa = true;
      tieniDentro(cartolina, true);
      cartolina?.classList.add('pronta');
      // La mappa stava ancora scivolando verso il posto: si ricontrolla un
      // attimo dopo, che l'ultimo pezzo di scivolata non la porti fuori squadra
      setTimeout(() => { if (mia === fotoAperta && !chiuso) tieniDentro(cartolina, true); }, 200);
      // Il tempo di guardarla parte da adesso, non da quando la mappa si e'
      // mossa: altrimenti la foto durerebbe mezzo secondo di meno
      if (!filmato && !fermo) aspetta(5000);
    };
    const pronta = mezzo && (mezzo.tagName === 'IMG' ? mezzo.complete && mezzo.naturalWidth : mezzo.readyState >= 1);
    // Se la foto arriva tardi - una connessione lenta, un telefono in giro -
    // la cartolina si fa vedere lo stesso dopo un secondo e mezzo, e quando
    // poi la foto arriva ci si rimette dentro lo schermo con la misura vera
    if (!pronta && mezzo) mezzo.addEventListener(mezzo.tagName === 'IMG' ? 'load' : 'loadedmetadata', () => {
      if (apparsa) return tieniDentro(cartolina, true);
      setTimeout(fallaVedere, Math.max(0, 620 - (performance.now() - nata)));
    }, { once: true });
    setTimeout(fallaVedere, pronta ? 620 : 1600);     // se la foto tarda, pazienza: si vede comunque
    // Una foto dura cinque secondi; un video dura quanto dura, e alla fine
    // aspetta che tu decida se rivederlo o andare avanti
    if (!filmato) aspetta(5700);
    return true;
  };
  // La sosta: il cartellino resta il tempo di leggerlo tutto - nome, tipo,
  // giorni e costo sono quattro cose, e due secondi e mezzo non bastavano
  const mostraFermata = (iQui, f) => {
    const fm = fermate[prossimaFermata];
    if (!fm || !(fm.iP < iQui || (fm.iP === iQui && fm.f <= f))) return false;
    prossimaFermata++;
    mostraSosta(fm);
    aspetta(ATTESA_LUNGA);                 // riparte col tasto «Continua»
    return true;
  };

  // Il tempo passa in millisecondi, non in fotogrammi. Gli schermi di adesso -
  // gli iPhone e gli iPad con ProMotion - ne disegnano centoventi al secondo
  // invece di sessanta, e la traccia correva al doppio della velocita': il
  // filmato di ventisei secondi ne durava tredici. Qui si guarda quanto tempo
  // e' passato davvero da un giro all'altro e si avanza di quello, cosi' il
  // viaggio dura uguale sul telefono, sul computer e sul televisore. Il salto
  // si tiene corto: tornando su una pagina lasciata indietro, il tempo passato
  // altrove non deve far volare la traccia dall'altra parte dell'Italia.
  let ultimoGiro = 0, ultimoInseguimento = 0;
  const passo = ora => {
    if (chiuso) return;
    requestAnimationFrame(passo);
    const trascorso = ultimoGiro ? Math.min(100, ora - ultimoGiro) : 0;
    ultimoGiro = ora;
    if (fermo) return;
    if (finoA) {
      if (performance.now() < finoA) return;
      finoA = 0;
      chiudiFoto(); chiudiSosta();
      if (prossimoCartello()) return;          // c'e' un altro cartello in fila
      rinquadra();
      if (scheda?.classList.contains('annuncio')) viaScheda();
      return;
    }
    // Alla fine di una tratta puo' esserci ancora qualcosa da raccontare: la
    // sosta dove ci si e' fermati, le foto scattate all'arrivo. Vanno dette
    // adesso, prima di passare alla tratta dopo: se no la fine del pezzo gli
    // passava davanti e il cartellino sbucava all'inizio di quella successiva,
    // cioe' il mattino dopo, col camper gia' ripartito.
    if (iP >= 0 && frame >= pezzi[iP].frames && (mostraScatto(iP, 1) || mostraFermata(iP, 1))) return;
    if (iP < 0 || frame >= pezzi[iP].frames) {
      // Finito un allenamento, i suoi numeri restano un momento sullo schermo
      if (iP >= 0 && pezzi[iP].numeri?.length && !scheda) { aspetta(mostraScheda(pezzi[iP])); if (finoA) return; }
      // Arrivati: se c'e' il conto del viaggio resta li' finche' non si chiude,
      // altrimenti l'ultima immagine dura un momento e la mappa torna com'era
      if (iP + 1 >= pezzi.length) {
        // Gli ultimi giorni fermi - quelli dopo l'ultimo spostamento - vanno
        // raccontati prima di tirare le somme
        if (!ultimiFermi) { ultimiFermi = true; accodaFermi(Infinity); if (prossimoCartello()) return; }
        avanzamento.style.width = '100%'; metti(true);
        if (!mostraFinale()) setTimeout(fine, scheda ? 5200 : 4200);
        return;
      }
      return apriPezzo(iP + 1);
    }
    const p = pezzi[iP];
    // I «fotogrammi» restano la misura di prima - sessanta per ogni secondo -
    // ma adesso li conta l'orologio, non lo schermo
    frame += trascorso * .06; fatti += trascorso * .06;
    const f = frame / p.frames;
    const pt = doveA(p, f);
    scia.addLatLng(pt);
    segnale.setLatLng(pt);
    avanzamento.style.width = `${(fatti / totaleFrames * 100).toFixed(1)}%`;
    // Il tracciato sta al centro. Prima la mappa aspettava che l'icona
    // arrivasse al bordo e poi la rincorreva a strappi: ora le sta dietro, e
    // il punto in cui si e' arrivati e' sempre in mezzo allo schermo. Non a
    // ogni fotogramma - vorrebbe dire ridisegnare le tessere sessanta volte al
    // secondo - ma abbastanza spesso da non vedersi.
    if (!intera && !fotoAperta && performance.now() > seguiDa && ora - ultimoInseguimento > 100) {
      ultimoInseguimento = ora;
      // Si punta dove l'icona sara' fra un quarto di secondo, non dove e'
      // adesso: la mappa ci mette quel tempo ad arrivarci, e inseguendo il
      // punto di adesso resterebbe sempre indietro di altrettanto - l'icona
      // scivolerebbe verso il bordo invece di stare in mezzo.
      map.panTo(doveA(p, Math.min(1, (frame + 15) / p.frames)), { animate: true, duration: .25, easeLinearity: 1 });
    }
    if (mostraScatto(iP, f)) return;
    mostraFermata(iP, f);
  };
  apriPezzo(0);
  requestAnimationFrame(passo);

  tastoPausa.onclick = () => metti(!fermo);
  barra.querySelector('[data-chiudi]').onclick = fine;
}

const pin = (color, label) => L.divIcon({ className: '', html: `<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);display:grid;place-items:center"><span style="transform:rotate(45deg);font-size:12px;color:#fff;font-weight:700">${label || ''}</span></div>`, iconSize: [26, 26], iconAnchor: [13, 26], popupAnchor: [0, -24] });
const pinSport = (sport, circa) => L.divIcon({ className: '', html: `<div class="pin-sport${circa ? ' circa' : ''}" style="border-color:${coloreSport(sport)}">${sportIco(sport)}</div>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -16] });
const fotoIcon = src => L.divIcon({ className: '', html: `<div class="pin-foto"><img src="${src}" alt="" loading="lazy"></div>`, iconSize: [46, 46], iconAnchor: [23, 23], popupAnchor: [0, -24] });
const dotIcon = (color, emoji) => L.divIcon({ className: '', html: `<div style="width:24px;height:24px;border-radius:50%;background:#fff;border:2px solid ${color};display:grid;place-items:center;font-size:13px;box-shadow:0 1px 4px rgba(0,0,0,.3)">${emoji}</div>`, iconSize: [24, 24], iconAnchor: [12, 12], popupAnchor: [0, -12] });

// ---------- la lavagna dei posti ----------
// I posti che qualcuno ha visto e vorrebbe, prima che diventino tappe del
// viaggio. Vive finché il viaggio è in costruzione: quando si parte non si
// pianifica più, si guarda la strada — ma resta da rileggere, che è lì che sta
// scritto perché avevate scartato quel campeggio.
const ICO_PROPOSTA = { pernotto: '🛏️', sosta: '⏸️', visita: '👀' };
const STATI_PROPOSTA = { proposto: ['💡', 'proposto'], guardare: ['👀', 'da guardare'], scelto: ['✅', 'scelto'], scartato: ['🚫', 'scartato'] };
// Le scelte in cima, le scartate in fondo: la lavagna si guarda per decidere,
// e quello che è già deciso bene sta davanti
const ORDINE_PROPOSTA = { scelto: 0, proposto: 1, guardare: 1, scartato: 2 };

// Alle Lofoten si paga in corone: un prezzo scritto in euro perche' nessuno
// gli ha chiesto la valuta e' un numero sbagliato con l'aria di essere giusto
const prezzoProposta = p => (p.prezzo == null ? '' : `${importoConValuta(p.prezzo, p.currency)} a notte`);

const vocePropostaHTML = (p, soste, siScrive, io) => {
  // Diventata sosta, comanda la sosta: lo stesso posto non può avere due verità
  const sosta = p.stop_id ? (soste || []).find(x => x.id === p.stop_id) : null;
  const nome = sosta?.name || p.nome;
  const [ico, etichetta] = STATI_PROPOSTA[p.stato] || STATI_PROPOSTA.proposto;
  const mio = (p.voti || []).find(v => v.user_id === io);
  const sotto = [
    p.chi ? esc(p.chi) : '',
    prezzoProposta(p),
    p.p4n_id ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">park4night ${esc(p.p4n_id)} ↗</a>` : '',
  ].filter(Boolean).join(' · ');
  const voti = (p.voti || []).map(v => `<span class="voto">${v.voto > 0 ? '👍' : '🤔'} ${esc(v.nome)}${v.commento ? ` <i>«${esc(v.commento)}»</i>` : ''}</span>`).join('');
  return `<div class="proposta ${p.stato}" data-proposta="${p.id}" data-stato="${p.stato}" data-giorno-n="${p.giorno_n ?? ''}">
    <div class="capo"><b>${ICO_PROPOSTA[p.tipo] || ''} ${esc(nome)}</b><span class="stato">${p.dove_sta ? `<span class="badge">${esc(p.dove_sta)}</span> ` : ''}${ico} ${etichetta}</span></div>
    ${sotto ? `<div class="small muted">${sotto}</div>` : ''}
    ${p.perche ? `<div class="perche">${esc(p.perche)}</div>` : ''}
    ${p.perche_no ? `<div class="small muted">🚫 ${esc(p.perche_no)}</div>` : ''}
    ${voti ? `<div class="voti">${voti}</div>` : ''}
    ${sosta ? `<div class="small diventata">⛺ è la sosta ${siScrive
      ? `<a href="#" data-apri-sosta="${sosta.id}">${esc(sosta.name)}</a>`
      // In sola lettura non c'e' niente da aprire, e un «#» qui riporterebbe
      // all'elenco dei viaggi portandosi via la finestra
      : `<b>${esc(sosta.name)}</b>`}</div>` : ''}
    ${tastiPortami(sosta?.lat ?? p.lat, sosta?.lon ?? p.lon, nome) ? `<div class="portami">${tastiPortami(sosta?.lat ?? p.lat, sosta?.lon ?? p.lon, nome, 'btn sm ghost')}</div>` : ''}
    ${siScrive ? `<div class="azioni">
      <button type="button" class="btn sm ghost${mio && mio.voto > 0 ? ' acceso' : ''}" data-voto="1" title="Mi piace">👍</button>
      <button type="button" class="btn sm ghost${mio && mio.voto < 0 ? ' acceso' : ''}" data-voto="-1" title="Non mi convince">🤔</button>
      <button type="button" class="btn sm ghost" data-commenta title="Dì perché">💬</button>
      <span class="grow"></span>
      ${p.stato !== 'guardare' ? '<button type="button" class="btn sm ghost" data-stato="guardare" title="Da guardare">👀</button>' : ''}
      ${p.stato !== 'scelto' ? '<button type="button" class="btn sm" data-stato="scelto" title="Scegli">✅</button>' : ''}
      ${p.stato !== 'scartato' ? '<button type="button" class="btn sm ghost" data-stato="scartato" title="Scarta">🚫</button>' : ''}
      ${p.stato === 'scelto' && !sosta ? '<button type="button" class="btn sm primary" data-fanne-sosta>⛺ fanne una sosta</button>' : ''}
      <button type="button" class="btn sm ghost icon" data-cambia title="Cambia">✏️</button>
      <button type="button" class="btn sm ghost danger icon" data-togli title="Togli dalla lavagna">🗑</button>
    </div>` : ''}
  </div>`;
};

const elencoProposte = (proposte, soste, siScrive, io) => (proposte || []).slice()
  .sort((a, b) => (ORDINE_PROPOSTA[a.stato] ?? 1) - (ORDINE_PROPOSTA[b.stato] ?? 1) || a.id - b.id)
  .map(p => vocePropostaHTML(p, soste, siScrive, io)).join('');

// **A che giorno del calendario appartiene un posto della lavagna.**
//
// Un posto sta su un giorno d'ipotesi, e quel giorno ha il suo numero. Se pero'
// e' gia' diventato una **sosta**, comanda la sosta: quella sta nel viaggio
// vero, ed e' il viaggio vero che il calendario disegna. Se le due dicessero
// giorni diversi, il posto comparirebbe sotto una cella e non sotto l'altra.
//
// Ne' l'uno ne' l'altra: `null`, non il giorno 1. Un posto ancora da collocare
// messo d'ufficio nel primo giorno comparirebbe sotto quella cella come se
// qualcuno l'avesse deciso -- l'errore che rassicura, che e' sempre il verso
// peggiore in cui sbagliare.
const giornoDelPosto = (p, daIpotesi, daSosta) => {
  const s = p?.stop_id != null ? daSosta(p.stop_id) : null;
  if (Number.isInteger(s)) return s;
  const n = daIpotesi(p?.giorno_id);
  return Number.isInteger(n) ? n : null;
};

// Il dentro della lavagna, senza il riquadro che lo contiene: cosi' lo stesso
// elenco sta sia in un riquadro sempre aperto sia dentro una tendina, senza
// due copie che divergono alla prima correzione.
//
// Nello spazio della pianificazione i filtri sono quelli grandi, in cima:
// due file di tasti che fanno la stessa cosa sarebbero una in troppo.
const corpoLavagna = (trip, elenco, soste, opz = {}) => {
  const proposte = elenco || [];
  const quante = st => proposte.filter(p => p.stato === st).length;
  const filtro = (chiave, testo, n) => `<button type="button" class="btn sm filtro${chiave === 'tutti' ? ' acceso' : ''}" data-filtro="${chiave}">${testo}${n == null ? '' : ` ${n}`}</button>`;
  return `<div class="row between" style="padding:10px 16px 8px;gap:8px;flex-wrap:wrap">
      <span class="small muted" style="flex:1 1 200px">I posti dove potremmo fermarci, finché non si decide. Scegliendone uno diventa una sosta del viaggio.</span>
      <button class="btn sm primary" id="piu-proposta">＋ Aggiungi un posto</button></div>
    ${opz.senzaFiltri || !proposte.length ? '' : `<div class="filtri-lavagna">${[
      filtro('tutti', 'tutti', proposte.length),
      filtro('proposto', '💡', quante('proposto')),
      filtro('guardare', '👀', quante('guardare')),
      filtro('scelto', '✅', quante('scelto')),
      filtro('scartato', '🚫', quante('scartato')),
    ].join('')}</div>`}
    ${proposte.length ? `<div class="proposte">${elencoProposte(proposte, soste, true, user?.id)}</div>`
    : '<div class="empty">Niente sulla lavagna. Il primo posto che vi viene in mente mettetelo qui invece che dirlo a voce: fra due settimane nessuno dei due se lo ricorda.</div>'}`;
};

// **Dal giorno del calendario ai posti in lavagna.** Chiesto: toccando un
// giorno la lavagna si apre sui soli posti di quel giorno, e toccandone un
// altro si richiude e si riapre su quelli del giorno nuovo.
//
// Nessun ridisegno della pagina: si nascondono le righe che non c'entrano,
// come fanno gia' i filtri della lavagna. Tre cose la tengono onesta:
//
// - il filtro **si vede**, nel cartellino della tendina, e si **toglie** da
//   li'. Uno che non si vede e' una pagina che nasconde roba di nascosto: chi
//   non trova un posto penserebbe di averlo perso, non di averlo filtrato;
// - un giorno senza posti lo **dice**, invece di mostrare una lavagna vuota
//   che si legge come un guasto;
// - si richiude e si riapre davvero, che e' anche l'unico modo di accorgersi
//   che il contenuto e' cambiato quando la tendina era gia' aperta.
const lavagnaSulGiorno = n => {
  const det = document.querySelector('#lavagna');
  if (!det) return;
  const righe = [...det.querySelectorAll('.proposta')];
  righe.forEach(x => { x.hidden = n != null && x.getAttribute('data-giorno-n') !== String(n); });
  const quanti = righe.filter(x => !x.hidden).length;

  const sommario = det.querySelector('summary');
  sommario?.querySelector('[data-lavagna-via]')?.remove();
  if (sommario && n != null) {
    const via = document.createElement('button');
    via.type = 'button';
    via.className = 'btn sm ghost';
    via.setAttribute('data-lavagna-via', '');
    via.title = 'Torna a vedere tutti i posti';
    via.textContent = `giorno ${n} \u2715`;
    via.onclick = e => { e.preventDefault(); e.stopPropagation(); lavagnaSulGiorno(null); };
    sommario.appendChild(via);
  }

  let avviso = det.querySelector('[data-lavagna-vuota]');
  if (!avviso) {
    avviso = document.createElement('div');
    avviso.className = 'empty';
    avviso.setAttribute('data-lavagna-vuota', '');
    (det.querySelector('.proposte') || det).appendChild(avviso);
  }
  avviso.hidden = !(n != null && quanti === 0 && righe.length);
  if (!avviso.hidden) avviso.textContent = `Nessun posto in lavagna per il giorno ${n}. Gli altri ${righe.length} non sono spariti: sono nascosti dal filtro qui sopra.`;

  // Un quinto di secondo, non un fotogramma. Richiudere e riaprire dentro lo
  // stesso fotogramma non si vede: l'occhio trova altri posti dove prima ce
  // n'erano altri e non sa se e' cambiato il filtro o se ha letto male. Il
  // battito di ciglia e' il segnale che il contenuto e' nuovo -- ed e'
  // esattamente quello che e' stato chiesto.
  det.open = false;
  clearTimeout(lavagnaSulGiorno.timer);
  lavagnaSulGiorno.timer = setTimeout(() => { det.open = true; }, 200);
};

// Un posto sulla lavagna: dove, cos'è, il codice di park4night, quanto costa e
// perché. Il codice è la via più corta — incollato, riempie nome e puntino.
function propostaForm(tripId, p, dopo) {
  let posto = p ? { name: p.nome, lat: p.lat, lon: p.lon } : null;
  const tipi = [['pernotto', '🛏️ dormire'], ['sosta', '⏸️ sosta breve'], ['visita', '👀 da vedere']];
  modal(`<h2>${p ? '🗒️ Cambia il posto' : '🗒️ Un posto sulla lavagna'}</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Dove</label><input id="luogo-p" required autocomplete="off" value="${esc(p?.nome || '')}" placeholder="Cerca area sosta, campeggio, paese…"></div>
      <div><label class="f">Cos’è</label><select name="tipo">${tipi.map(([k, t]) => `<option value="${k}" ${k === (p?.tipo || 'pernotto') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label class="f">Codice park4night</label><input name="p4n_id" id="p4n-p" value="${esc(p?.p4n_id || '')}" placeholder="Es. 277443, o l’indirizzo incollato">
        <div class="small muted" id="p4n-esito" style="margin-top:4px">Col codice il posto si mette da sé sulla mappa, e sull’iPhone il collegamento apre l’app di park4night. Senza, apre il sito.</div></div>
      <div><label class="f">Quanto costa a notte</label>
        <div class="row" style="gap:8px">
          <input name="prezzo" inputmode="decimal" value="${p?.prezzo ?? ''}" placeholder="Se si sa" style="flex:1">
          ${scegliValuta('currency', p?.currency)}</div></div>
      <div><label class="f">Perché</label><textarea name="perche" rows="3" maxlength="2000" placeholder="Due righe: fra tre mesi è l’unica cosa che spiega la proposta">${esc(p?.perche || '')}</textarea></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">${p ? 'Salva' : 'Mettilo in lavagna'}</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = close;
    const campo = $('#luogo-p', el), codice = $('#p4n-p', el), esito = $('#p4n-esito', el);
    geoInput(campo, r => { if (r) posto = r; });
    // Il codice si legge quando si esce dal campo: una sola volta, non a ogni
    // tasto premuto — dall'altra parte c'è il sito di qualcun altro
    let ultimo = codice.value.trim();
    codice.onblur = safe(async () => {
      const v = codice.value.trim();
      if (!v || v === ultimo) return;
      ultimo = v;
      esito.textContent = 'Lo cerco…';
      try {
        const r = await api('/park4night/' + encodeURIComponent(v));
        posto = { name: r.nome, lat: r.lat, lon: r.lon };
        if (!campo.value.trim() || campo.value.trim() === p?.nome) campo.value = r.nome || campo.value;
        el.dataset.tipoP4n = r.tipo || '';
        // **Un collegamento, non del testo.** Prima qui c'era `textContent`:
        // l'indirizzo compariva scritto e non si poteva toccare, e il link
        // vero arrivava solo dopo aver salvato, nella scheda del posto.
        //
        // L'indirizzo e' gia' quello giusto per aprire l'app: park4night
        // dichiara `*/place/*` fra quelli che le appartengono, e il segmento
        // della lingua davanti non da' fastidio. Su iPhone e Android si apre
        // l'app, altrove il sito.
        const idP4n = r.id || numeroP4n(v);
        const dove = idP4n ? `https://park4night.com/it/place/${encodeURIComponent(idP4n)}` : null;
        esito.innerHTML = `Trovato: <b>${esc(r.nome || '')}</b>${r.tipo ? ` · ${esc(r.tipo)}` : ''}`
          + (dove ? ` · <a href="${esc(dove)}" target="_blank" rel="noopener">apri la scheda ↗</a>` : '');
      } catch (err) {
        esito.textContent = err?.message || 'Questo codice non l’ho trovato: mettilo tu sulla mappa';
      }
    });
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const corpo = {
        nome: campo.value.trim() || posto?.name,
        tipo: $('[name=tipo]', el).value,
        lat: posto?.lat ?? null, lon: posto?.lon ?? null,
        p4n_id: codice.value.trim() || null,
        tipo_p4n: el.dataset.tipoP4n || p?.tipo_p4n || null,
        prezzo: $('[name=prezzo]', el).value,
        currency: $('[name=currency]', el).value,
        perche: $('[name=perche]', el).value,
      };
      const r = p ? await api('/proposte/' + p.id, { method: 'PUT', body: corpo })
        : await api(`/trips/${tripId}/proposte`, { method: 'POST', body: corpo });
      close();
      dopo?.(r);
    });
  });
}

// Le etichette sono poche e fisse: un elenco che cresce da sé torna a essere il
// mucchio da cui si voleva uscire.
const ETICHETTE = { luogo: '🏞️ luogo', esperienza: '🎟️ esperienza', documento: '📄 documento', leggere: '💡 da leggere', sapere: '📍 da sapere' };

// La linea di una strada possibile: la variante scelta porta le sue tratte, e
// ogni tratta la sua geometria. Serve a disegnare sulla mappa anche le strade
// che non sono in mappa - tratteggiate, perche' non contano ancora.
const lineaDiPercorso = p => {
  const varianti = p.varianti || [];
  const v = varianti.find(x => x.chiave === p.scelta) || varianti[0];
  return (v?.tratte || []).map(t => (Array.isArray(t.geometry) && t.geometry.length > 1
    ? t.geometry
    : [[t.from?.lat, t.from?.lon], [t.to?.lat, t.to?.lon]])
    .map(q => [+q[0], +q[1]]).filter(q => Number.isFinite(q[0]) && Number.isFinite(q[1])))
    .filter(g => g.length > 1);
};

// Una strada possibile, con le sue varianti a confronto. I numeri - km, ore,
// gasolio - sono il motivo per cui sta qui: è su quelli che si sceglie.
const stradaRiga = (p, nelGiorno) => {
  const dove = (p.punti || []).map(x => esc(x.name || `${(+x.lat).toFixed(3)}, ${(+x.lon).toFixed(3)}`)).join(' → ');
  const varianti = (p.varianti || []).map(v => `<button type="button" class="variante-piccola${v.chiave === p.scelta ? ' acceso' : ''}" data-scelta="${p.id}:${esc(v.chiave)}">
      <b>${v.chiave === 'senza_pedaggi' ? 'evitando i pedaggi' : 'la più rapida'}</b>
      <span>${num(v.distance_km)} km · ${dur(v.duration_min * 60)} · ${eur(v.gasolio)} di gasolio${v.pedaggio ? ` · ~${eur(v.pedaggio)} di pedaggi` : ''}</span></button>`).join('');
  return `<div class="item strada${p.in_mappa ? ' in-mappa' : ''}" data-strada="${p.id}"><div class="item-main"><div class="grow">
      <div class="title">${esc(p.nome || 'una strada')}${nelGiorno ? ` <span class="badge">${esc(nelGiorno)}</span>` : ''}${p.in_mappa ? ` <span class="badge ok">in mappa · ${p.quante_tappe} tapp${p.quante_tappe === 1 ? 'a' : 'e'}</span>` : ''}${p.da_confermare ? ' <span class="badge warn">da confermare</span>' : ''}</div>
      ${esc(p.nome || '') === dove ? '' : `<div class="meta">${dove}</div>`}
      ${p.perche ? `<div class="meta perche-strada">${esc(p.perche)}</div>` : ''}
      <div class="varianti-strada">${varianti || '<span class="small muted">i numeri non sono ancora stati contati — tocca 🔄</span>'}</div></div></div>
    <div class="item-actions">
      <button class="btn sm ${p.in_mappa ? 'acceso' : 'primary'}" data-in-mappa="${p.id}:${p.in_mappa ? 0 : 1}">🗺️ ${p.in_mappa ? 'togli da mappa' : 'inserisci percorso su mappa'}</button>
      <button class="btn ghost icon${p.da_confermare ? ' acceso' : ''}" data-strada-conferma="${p.id}" title="${p.da_confermare ? 'Segnata da confermare' : 'Segna da confermare'}">📌</button>
      <button class="btn ghost icon" data-strada-perche="${p.id}" title="Perché questa">✏️</button>
      <button class="btn ghost icon" data-strada-rifai="${p.id}" title="Rifai i conti">🔄</button>
      <button class="btn ghost danger icon" data-strada-togli="${p.id}" title="Togli">🗑</button></div></div>`;
};

const materialeRiga = m => `<div class="item" data-materiale="${m.id}"><div class="item-main"><div class="grow">
    <div class="title">${m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.titolo || m.url)} ↗</a>` : esc(m.titolo || '')}</div>
    ${m.testo ? `<div class="meta">${esc(m.testo.slice(0, 220))}</div>` : ''}
    ${m.chi ? `<div class="meta muted">${esc(m.chi)}</div>` : ''}</div></div>
  <div class="item-actions">
    <select class="etichetta-scelta" data-etichetta="${m.id}">
      <option value="">senza etichetta</option>
      ${Object.entries(ETICHETTE).map(([k, t]) => `<option value="${k}" ${k === m.etichetta ? 'selected' : ''}>${t}</option>`).join('')}
    </select>
    <button class="btn ghost danger icon" data-materiale-togli="${m.id}" title="Togli">🗑</button></div></div>`;

// ---------- le ipotesi di viaggio ----------
// Una direzione presa per intero: la destinazione, e sotto i giorni che
// servono ad arrivarci. Ne stanno piu' di una accanto - le Lofoten o la Spagna
// - e si confrontano sul conto, perche' e' su quello che si decide.
const STATI_IPOTESI = { aperta: ['💭', 'in ballo'], scelta: ['✅', 'scelta'], scartata: ['🚫', 'scartata'] };

// La striscia dei soldi. Ogni voce dice quanto e perche', e quello che non si
// sa resta scritto come non saputo: un totale che nasconde i suoi buchi e' un
// totale su cui si decide male.
const contoRiga = c => {
  const voce = (ico, nome, x) => x
    ? `<span class="voce-conto" title="${esc(x.conto)}">${ico} ${eur(x.importo)}</span>`
    : `<span class="voce-conto manca" title="${esc(nome)} ancora da contare">${ico} —</span>`;
  return `<div class="conto-ipotesi">
    ${voce('⛽', 'Il gasolio', c.gasolio)}
    ${voce('🛣️', 'I pedaggi', c.pedaggi)}
    ${voce('⛺', 'I posti dove dormire', c.campeggi)}
    <span class="voce-conto totale">${c.totale == null ? 'niente da sommare, ancora' : `= ${eur(c.totale)}`}</span></div>
    ${c.mancano.length ? `<div class="small muted" style="padding:0 16px 8px">Per il conto pieno manca ancora: ${esc(c.mancano.join('; '))}.</div>` : ''}`;
};

// Un giorno. Dentro ci sta una tratta, due, o nessuna: il giorno fermo e' un
// giorno come gli altri, e si vede che e' fermo.
const giornoRiga = (g, libere, posti) => {
  const tratte = (g.percorsi || []).map(p => {
    const v = (p.varianti || []).find(x => x.chiave === p.scelta) || (p.varianti || [])[0];
    return `<div class="tratta-giorno">
      <span class="grow">🛣️ ${esc(p.nome || 'una strada')}${v
        ? ` <span class="small muted">${num(v.distance_km)} km · ${dur(v.duration_min * 60)}${v.pedaggio_km != null ? ` · ${num(v.pedaggio_km)} km di pedaggio` : ''}</span>`
        : ' <span class="small muted">senza numeri — premi 🔄 fra le strade</span>'}</span>
      <button class="btn ghost icon" data-strada-fuori="${p.id}" title="Togli questa strada dal giorno">✕</button></div>`;
  }).join('');
  // I posti del giorno. Col codice di park4night il posto si colloca da se'
  // sulla mappa e il collegamento apre l'app; senza, resta un nome - e lo si
  // dice, invece di far finta che sia sulla mappa.
  const fermate = (g.proposte || []).map(x => `<div class="fermata-giorno ${x.stato}">
      <span class="grow">${ICO_PROPOSTA[x.tipo] || '📍'} ${esc(x.nome || 'un posto')}
        ${x.prezzo != null ? `<span class="small muted">${eur(x.prezzo)} a notte</span>` : ''}
        ${x.p4n_id ? `<a class="small" href="${esc(x.link)}" target="_blank" rel="noopener" title="Apri la scheda su park4night">park4night ${esc(x.p4n_id)} ↗</a>`
          : x.lat == null ? '<span class="small muted">senza posto sulla mappa</span>' : ''}</span>
      ${tastiPortami(x.lat, x.lon, x.nome, 'btn ghost icon soloico')}
      <button class="btn ghost icon" data-posto-fuori="${x.id}" title="Togli questo posto dal giorno">✕</button></div>`).join('');

  // `giorno-ipotesi`, non `giorno`: quel nome e' gia' della cella del
  // calendario, che adesso sta in questa stessa pagina. La riga ne
  // ereditava `align-items: center`, `padding: 6px 2px` e `min-height`, e
  // il contenuto finiva incolonnato in mezzo a una riga larga 1100 px.
  return `<div class="giorno-ipotesi" data-giorno-riga="${g.id}">
    <div class="row between">
      <b>Giorno ${g.numero}${g.titolo ? ` · <span class="titolo-giorno">${esc(g.titolo)}</span>` : ''}</b>
      <span class="row" style="gap:4px">
        <button class="btn ghost icon" data-giorno-cambia="${g.id}" title="Cambia questo giorno">✏️</button>
        <button class="btn ghost danger icon" data-giorno-togli="${g.id}" title="Togli questo giorno">🗑</button></span></div>
    <!-- In orizzontale: su uno schermo largo le voci di un giorno si
         affiancano invece di incolonnarsi. La base in pixel le fa tornare
         una per riga da sole quando la colonna si stringe, senza una
         seconda soglia da tenere allineata a mano. -->
    <div class="corpo-giorno">
    ${tratte || '<div class="small muted">Nessuna tratta: giorno fermo.</div>'}
    ${fermate}
    ${g.luoghi ? `<div class="small">📍 ${esc(g.luoghi)}</div>` : ''}
    ${g.notte ? `<div class="small muted">🛏️ ${esc(g.notte)}${g.prezzo_notte != null ? ` · ${eur(g.prezzo_notte)}` : ' · prezzo da sapere'}</div>` : ''}
    ${g.note ? `<div class="nota" style="margin-top:6px">${esc(g.note).replace(/\n/g, '<br>')}</div>` : ''}
    <div class="row aggiungi-al-giorno" style="gap:6px;flex-wrap:wrap">
      <select class="btn sm" data-strada-dentro="${g.id}">
        <option value="">＋ una strada…</option>
        ${libere.map(p => `<option value="${p.id}">${esc((p.nome || 'una strada').slice(0, 48))}</option>`).join('')}
        <option value="nuova">✎ disegnane una nuova</option>
      </select>
      <select class="btn sm" data-posto-dentro="${g.id}">
        <option value="">＋ una sosta…</option>
        ${(posti || []).map(x => `<option value="${x.id}">${ICO_PROPOSTA[x.tipo] || ''} ${esc((x.nome || 'un posto').slice(0, 44))}</option>`).join('')}
        <option value="nuova">✎ un posto nuovo, anche col codice park4night</option>
      </select></div></div></div>`;
};

const ipotesiCard = (i, libere, posti) => {
  const [ico, etichetta] = STATI_IPOTESI[i.stato] || STATI_IPOTESI.aperta;
  const c = i.conto;
  return `<div class="card pad-0 ipotesi ${i.stato}" data-ipotesi="${i.id}" style="grid-column:1/-1;margin-bottom:12px">
    <div class="row between" style="padding:14px 16px 4px;gap:8px;flex-wrap:wrap">
      <div><h2 style="margin:0">${ico} ${esc(i.nome || i.destinazione || 'un’ipotesi')}</h2>
        <div class="small muted">${i.destinazione ? `→ ${esc(i.destinazione)}` : 'destinazione da dire'}${i.chi ? ` · ${esc(i.chi)}` : ''} · ${etichetta}</div></div>
      <span class="row" style="gap:4px">
        <button class="btn sm ${i.in_mappa ? 'acceso' : 'primary'}" data-ipotesi-mappa="${i.id}:${i.in_mappa ? 0 : 1}">🗺️ ${i.in_mappa ? 'togli da mappa' : 'metti tutta in mappa'}</button>
        <button class="btn ghost icon" data-ipotesi-stato="${i.id}" title="In ballo, scelta o scartata">${ico}</button>
        <button class="btn ghost icon" data-ipotesi-cambia="${i.id}" title="Cambia">✏️</button>
        <button class="btn ghost danger icon" data-ipotesi-togli="${i.id}" title="Togli questa ipotesi">🗑</button></span></div>
    ${i.perche ? `<div class="small" style="padding:0 16px 6px"><i>«${esc(i.perche)}»</i></div>` : ''}
    ${i.diario ? `<details class="nota" data-chiave="diario-${i.id}" style="margin:0 16px 8px"><summary style="cursor:pointer">\u{1F4D6} Il diario del viaggio</summary><div style="margin-top:8px;white-space:pre-wrap;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.45;overflow-x:auto">${esc(i.diario)}</div></details>` : ''}
    <div style="padding:0 16px 8px"><button class="btn ghost sm" data-diario="${i.id}">\u{1F4D6} ${i.diario ? 'Cambia il diario' : 'Scrivi il diario'}</button></div>
    <div class="small muted" style="padding:0 16px 6px">${c.giorni ? `${c.giorni} giorn${c.giorni === 1 ? 'o' : 'i'} · ${c.notti} nott${c.notti === 1 ? 'e' : 'i'}${c.km ? ` · ${num(c.km)} km · ${dur(c.minuti * 60)} di guida` : ' · ancora senza tratte'}` : 'nessun giorno, ancora'}</div>
    ${contoRiga(c)}
    <div class="giorni-ipotesi">${(i.giorni || []).map(g => giornoRiga(g, libere, posti)).join('')}</div>
    <div style="padding:8px 16px 14px"><button class="btn sm" data-giorno-piu="${i.id}">＋ Aggiungi un giorno</button></div></div>`;
};

// ---------- lo spazio della pianificazione ----------
// Preparare un viaggio e guardarne uno fatto sono due mestieri diversi: nel
// primo si decide, nel secondo si ricorda. Questa pagina serve al primo. Non ha
// dati suoi: le proposte, le tappe e le soste sono quelle del viaggio, e qui si
// vedono dal verso di chi deve ancora scegliere.
//
// I filtri restano fra un ridisegno e l'altro: dopo ogni spunta la pagina si
// rifà, e ritrovarsi daccapo a ogni tocco è il modo migliore per non usarli.
let filtriPianifica = { chi: null, cosa: null, stato: null, voce: null };

const CHE_COSA = { pernotto: '🛏️ dormire', sosta: '⏸️ sosta', visita: '👀 da vedere' };

const filtroAcceso = () => Object.values(filtriPianifica).some(Boolean);

const propostaPassa = p => (!filtriPianifica.chi || p.user_id === filtriPianifica.chi)
  && (!filtriPianifica.cosa || p.tipo === filtriPianifica.cosa)
  && (!filtriPianifica.stato || p.stato === filtriPianifica.stato);
const vocePassa = v => !filtriPianifica.voce || v.categoria === filtriPianifica.voce;
const listaPassa = l => !filtriPianifica.chi || l.user_id === filtriPianifica.chi;

// Un riquadro che non ha il suo dato dice cosa manca, non zero: zero vuol dire
// «nessuno», e non è quello che sta succedendo.
const riquadro = (etichetta, valore, sotto, manca) => `<div class="tile${manca ? ' muto' : ''}">
  <div class="label">${esc(etichetta)}</div>
  <div class="value">${manca ? '—' : valore}</div>
  <div class="sub">${manca ? esc(manca) : (sotto || '')}</div></div>`;

// I ganci della lavagna: li mettono sia la pagina del viaggio sia lo spazio
// della pianificazione, e sono gli stessi. «dopo» dice come rinfrescare quello
// che si sta guardando: la pagina intera di la', solo questa vista di qua.
function ganciLavagna(id, proposte, dopo) {
  $('#piu-proposta')?.addEventListener('click', () => propostaForm(id, null, () => dopo()));
  // Una sosta che ha il codice ma non sta sulla mappa: il posto si va a
  // prendere, una alla volta e quando lo si tocca. In blocco sarebbe una
  // raffica di richieste al sito di qualcun altro.
  $$('[data-coordinate]').forEach(b2 => b2.onclick = safe(async () => {
    const sua = soste.find(x => x.id === +b2.dataset.coordinate);
    const r = await api('/park4night/' + encodeURIComponent(sua.p4n_id));
    await api('/soste/' + sua.id, { method: 'PUT', body: { lat: r.lat, lon: r.lon } });
    toast(`${sua.name} e\u2019 sulla mappa`);
    dopo();
  }));
  $('#lavagna')?.addEventListener('click', safe(async e => {
    const f = e.target.closest('[data-filtro]');
    if (f) {
      $$('#lavagna .filtro').forEach(x => x.classList.toggle('acceso', x === f));
      $$('#lavagna .proposta').forEach(x => { x.hidden = f.dataset.filtro !== 'tutti' && x.dataset.stato !== f.dataset.filtro; });
      return;
    }
    const apri = e.target.closest('[data-apri-sosta]');
    if (apri) { e.preventDefault(); return $(`[data-sosta="${apri.dataset.apriSosta}"]`)?.click(); }
    const box = e.target.closest('[data-proposta]');
    const b = e.target.closest('button');
    if (!box || !b) return;
    const pid = +box.dataset.proposta;
    const sua = (proposte || []).find(x => x.id === pid);
    if (b.dataset.voto) {
      // Toccando il voto che hai già lo togli: ci si ripensa, e non deve
      // restare lì una faccina che non pensi più
      const voto = b.classList.contains('acceso') ? 0 : +b.dataset.voto;
      await api(`/proposte/${pid}/voto`, { method: 'POST', body: { voto, commento: (sua?.voti || []).find(v => v.user_id === user?.id)?.commento || '' } });
      return dopo();
    }
    if (b.dataset.commenta != null) return commentoPropostaForm(sua, () => dopo());
    if (b.dataset.stato) {
      const corpo = { stato: b.dataset.stato };
      if (b.dataset.stato === 'scartato') {
        const perche = await promptDlg('Perché lo scartate?', sua?.perche_no || '', 'Es. troppo lontano dal giro del secondo giorno');
        if (perche === null) return;
        corpo.perche_no = perche;
      }
      await api('/proposte/' + pid, { method: 'PUT', body: corpo });
      return dopo();
    }
    if (b.dataset.fanneSosta != null) {
      const r = await api(`/proposte/${pid}/sosta`, { method: 'POST' });
      toast(r.gia_cera ? 'Quel posto era già una sosta: collegato' : 'Diventata una sosta del viaggio');
      return dopo();
    }
    if (b.dataset.cambia != null) return propostaForm(id, sua, () => dopo());
    if (b.dataset.togli != null) {
      if (!await confirmDlg(`Togliere «${sua?.nome}» dalla lavagna?`)) return;
      await api('/proposte/' + pid, { method: 'DELETE' });
      return dopo();
    }
  }));
  // A viaggio partito la lavagna non si disegna più, ma si rilegge: è lì che
  // sta scritto perché avevate scartato quel campeggio
}

// Eliminare un viaggio che si stava preparando. Si dice prima cosa si porta
// via, pezzo per pezzo e coi numeri veri: dopo non si torna indietro, e un
// viaggio pensato in due per settimane non deve sparire dietro un «sei sicuro?».
// Il cestino si vede solo a chi puo' premerlo: il server rifiuterebbe comunque,
// ma offrire un tasto che non funziona e' peggio che non offrirlo.
const posso = t => user?.role === 'admin' || t?.user_id === user?.id;

const inElenco = voci => voci.length < 2 ? (voci[0] || '')
  : `${voci.slice(0, -1).join(', ')} e ${voci[voci.length - 1]}`;

async function eliminaPianificato(t, dopo) {
  const pezzi = [
    t.proposti ? `${t.proposti} post${t.proposti === 1 ? 'o' : 'i'} in lavagna` : null,
    t.strade ? `${t.strade} strad${t.strade === 1 ? 'a' : 'e'} possibil${t.strade === 1 ? 'e' : 'i'}` : null,
    t.tappe ? `${t.tappe} tapp${t.tappe === 1 ? 'a' : 'e'}` : null,
    t.cose ? `${t.cose} cos${t.cose === 1 ? 'a' : 'e'} da fare` : null,
    t.ipotesi ? `l’ipotesi di spesa da ${eur(t.ipotesi)}` : null,
  ].filter(Boolean);
  const dettaglio = pezzi.length
    ? `Si porta via ${inElenco(pezzi)}. Non si torna indietro.`
    : 'Dentro non c’è ancora niente. Non si torna indietro.';
  if (!await confirmDlg(`Eliminare «${nomeViaggio(t)}»?`, dettaglio, 'Elimina il viaggio')) return;
  await api('/trips/' + t.id, { method: 'DELETE' });
  toast(`«${nomeViaggio(t)}» eliminato`);
  dopo();
}

// La stanza dei viaggi che si stanno preparando. Qui non conta quanti
// chilometri sono stati fatti: conta quanto manca a decidere.
async function viewPianificati() {
  const viaggi = await api('/pianificati');
  const riga = t => `<a class="card viaggio-pianificato" href="#/pianifica/${t.id}">
    <div class="row between"><b>${esc(nomeViaggio(t))}</b>
      <span class="row" style="gap:6px">
        ${t.da_confermare ? `<span class="badge warn">${t.da_confermare} da confermare</span>` : ''}
        ${posso(t) ? `<button class="btn ghost danger icon" data-togli-viaggio="${t.id}" title="Elimina questo viaggio">🗑</button>` : ''}</span></div>
    <div class="small muted">${esc(t.quando_circa || 'quando, ancora da decidere')}${t.notti_previste ? ` · ${t.notti_previste} notti` : ''}</div>
    <div class="riga-numeri">
      <span>🗒️ ${t.scelti} scelt${t.scelti === 1 ? 'o' : 'i'}${t.proposti ? ` su ${t.proposti}` : ''}</span>
      ${t.km ? `<span>🛣️ ${num(t.km)} km</span>` : ''}
      ${t.ipotesi ? `<span>💶 ~${eur(t.ipotesi)}</span>` : ''}
      ${t.cose ? `<span>✅ ${t.cose} da fare</span>` : ''}
    </div></a>`;
  $('#app').innerHTML = layout(`
    <div class="row between" style="margin-bottom:14px"><h1>🧭 Pianificati</h1>
      <button class="btn primary" id="nuovo-pianificato">＋ Nuovo viaggio</button></div>
    <div class="small muted" style="margin-bottom:14px">I viaggi che state preparando. Quelli in corso e quelli finiti stanno in Viaggi.</div>
    ${viaggi.length ? `<div class="stack">${viaggi.map(riga).join('')}</div>`
      : `<div class="card empty">Nessun viaggio in preparazione. Il prossimo comincia qui: un nome, e poi i posti che vi vengono in mente — prima che ve li dimentichiate.</div>`}`);
  $('#nuovo-pianificato').onclick = () => tripForm(null, { bozza: true });
  $$('[data-togli-viaggio]').forEach(b => b.onclick = safe(async e => {
    // Il cestino sta dentro la scheda, che e' un collegamento: senza questo il
    // tocco aprirebbe il viaggio invece di chiedere se eliminarlo
    e.preventDefault(); e.stopPropagation();
    await eliminaPianificato(viaggi.find(t => t.id === +b.dataset.togliViaggio), viewPianificati);
  }));
}

async function viewPianifica(id) {
  const d = await api(`/trips/${id}/pianifica`);
  const { trip, liste, legs, soste, numeri, budget } = d;
  const proposte = d.proposte || [];
  // Di ogni giorno: a che ipotesi appartiene, cosi' una strada o un posto sanno
  // dire dove stanno, anche visti da fuori
  const dovesta = new Map((d.ipotesi || []).flatMap(i => (i.giorni || [])
    .map(g => [g.id, `giorno ${g.numero} di ${(i.nome || i.destinazione || 'un’ipotesi').slice(0, 28)}`])));
  // Un posto che e' il programma di un giorno lo dice anche in lavagna: se no
  // lo si cerca fra i liberi e non c'e'
  // Il numero del giorno, non solo il suo nome: serve al calendario per
  // chiedere alla lavagna i posti di una cella.
  const numeroDiIpotesi = new Map((d.ipotesi || []).flatMap(i => (i.giorni || [])
    .map(g => [g.id, g.numero])));
  const giornoDiSosta = new Map((soste || []).map(s => [s.id, giornoDelViaggio(trip, s, 'from_date')]));
  const viste = proposte.filter(propostaPassa).map(p => ({ ...p,
    dove_sta: dovesta.get(p.giorno_id),
    giorno_n: giornoDelPosto(p, g => numeroDiIpotesi.get(g), s => giornoDiSosta.get(s)) }));
  const vociViste = (budget.voci || []).filter(vocePassa);
  const listeViste = (liste || []).filter(listaPassa);
  const totaleVisto = Math.round(vociViste.reduce((a, v) => a + (v.importo || 0), 0) * 100) / 100;
  const calcolato = vociViste.filter(v => v.calcolata).reduce((a, v) => a + (v.importo || 0), 0);
  const taglio = filtroAcceso() ? '<span class="badge warn" title="I numeri qui sopra sono di quello che stai guardando, non di tutto il viaggio">su un taglio</span>' : '';

  const chiCe = [...new Map(proposte.concat(liste || []).filter(x => x.user_id)
    .map(x => [x.user_id, x.chi || x.scritta_da])).entries()];
  const categorie = [...new Set((budget.voci || []).map(v => v.categoria))];

  const filtro = (campo, valore, testo) => `<button type="button" class="btn sm filtro${filtriPianifica[campo] === valore ? ' acceso' : ''}" data-filtro="${campo}" data-valore="${valore == null ? '' : esc(String(valore))}">${testo}</button>`;

  // Il giorno di una tappa: una data vera se c'e', altrimenti il numero
  // teorico, altrimenti niente - e «niente» va detto, non lasciato in bianco.
  const quando = (data, giorno) => data ? fdate(data) : giorno ? `giorno ${giorno}` : 'giorno da decidere';
  const tastoGiorno = (dove, x) => `<button class="btn ghost icon" data-giorno-quale="${dove}:${x.id}" data-ora="${x.giorno || ''}" title="${x.giorno ? `È il giorno ${x.giorno}` : 'Metti il numero del giorno'}">${x.date || x.from_date ? '📅' : x.giorno ? `${x.giorno}°` : '📅'}</button>`;
  // La spunta: «è questa quella scelta?». Vuota, la tappa resta scritta ma esce
  // dai conti, dal totale in mappa e dal filmato: così si tengono due strade
  // per lo stesso giorno senza che il totale le sommi tutte e due.
  const spuntaScelta = l => `<label class="spunta-scelta" title="${l.scelta === false ? 'Messa da parte: i suoi chilometri non contano' : 'È la tappa scelta'}"><input type="checkbox" aria-label="\u00c8 questa la tappa scelta" data-tappa-scelta="legs:${l.id}" ${l.scelta === false ? '' : 'checked'}></label>`;
  const numerati = legs.filter(l => l.giorno).length + soste.filter(x => x.giorno).length;

  // **Il calendario anche qui.** I giorni sono il piano: il colore dice i
  // chilometri di quel giorno, e serve mentre si decide. Stessa funzione e
  // stessi giorni della pagina del viaggio - non un conto a parte, che
  // prima o poi direbbe un numero diverso dall'altra pagina.
  // Senza data di partenza non inventa niente: dice che manca e offre il
  // tasto per fissarla.
  // Il contenitore e' una griglia e le sezioni vicine si prendono tutta la
  // riga: senza questa fascia il calendario finirebbe in mezza colonna.
  const calendarioQui = `<div style="grid-column:1/-1">${calendarioDelViaggio(trip, giorniDelViaggio(trip, legs, soste))}</div>`;

  // **Rivedere il giro mentre lo si decide.** Il filmato stava solo nella
  // pagina del viaggio, cioe' dopo. Ma e' qui che il giro si guarda per
  // sceglierlo, e un elenco di tratte non dice che viaggio sara'.
  //
  // Qui non ci sono foto, ne' allenamenti, ne' diario: un viaggio che si sta
  // preparando non li ha, e un filmato che si ferma su cose che non esistono
  // non e' un filmato piu' ricco, e' un filmato che aspetta. Ci sono le tratte
  // scelte, le soste, e in fondo i due numeri che gia' esistono.
  const daRivedere = tratteDelFilmato('camper', legs).length;
  const giriAMuscoli = ['bici', 'piedi'].filter(m => tratteDelFilmato(m, legs).length);
  const rivediGiro = daRivedere || giriAMuscoli.length
    ? `<div class="rivedi-sezioni" style="padding:10px 16px 0">
      ${daRivedere ? `<div class="sezione-rivedi">
        <div class="intestazione">\ud83d\ude90 Tracciato in camper</div>
        <div class="small muted">Il giro scelto, giorno per giorno: le tratte, le soste e i conti</div>
        <button class="btn sm primary" data-rivedi-giro="camper">\u25b6 Rivedi il tracciato</button></div>` : ''}
      ${giriAMuscoli.map(m => `<div class="sezione-rivedi">
        <div class="intestazione">${MEZZI[m][0]} Tracciato ${MEZZI[m][1].toLowerCase()}</div>
        <div class="small muted">I giri proposti, uno per uno, con quanto si sale e quanto e\u2019 ripido</div>
        <button class="btn sm" data-rivedi-giro="${m}">\u25b6 Rivedi ${MEZZI[m][1].toLowerCase()}</button></div>`).join('')}
    </div>` : '';

  const sezioneGiro = `<div class="card pad-0" style="grid-column:1/-1">
    <div class="row between" style="padding:14px 16px 6px;gap:8px;flex-wrap:wrap"><h2>🧭 Il giro</h2>
      <div class="row" style="gap:6px">
        ${numerati ? `<button class="btn sm primary" id="fissa-partenza">✅ Fissa la partenza</button>` : ''}
        <span class="small muted">${legs.length ? `${legs.length} tapp${legs.length === 1 ? 'a' : 'e'}${
          numeri.messe_da_parte ? `, ${numeri.messe_da_parte} da parte` : ''} · ${num(numeri.km)} km` : 'ancora da disegnare'}</span></div></div>
    <div class="banco-corpo">
    <div class="banco-mappa">
    <div id="mappa-giro" class="mappa-giro"></div>
    ${rivediGiro}
    <div class="small muted" style="padding:8px 16px 0">Quello che è in mappa fa il totale. Le strade che stai ancora confrontando si vedono tratteggiate${numeri.fuori_mappa ? `: ne hai ${numeri.fuori_mappa}` : ''}.</div>
    </div>
    <div class="banco-lista">
    <div class="list">${aScaglioni(legs.map(l => `<div class="item"><div class="item-main"><div class="grow">
        <div class="title">${esc(capiTratta(l))}${l.percorso_id ? ' <span class="small muted">🛣️ da una strada</span>' : ''}</div>
        <div class="meta">${[quando(l.date, l.giorno), l.distance_km ? `${num(l.distance_km)} km` : null].filter(Boolean).join(' · ')}</div></div></div>
      <div class="item-actions">${spuntaScelta(l)}${tastoGiorno('legs', l)}<button class="btn ghost icon${l.da_confermare ? ' acceso' : ''}" data-conferma="legs:${l.id}" title="${l.da_confermare ? 'Segnata da confermare' : 'Segna da confermare'}">📌</button></div></div>`), 'giro-tappe', trip.id, 'tappe')
      || '<div class="empty">Nessuna tappa in mappa. Le tappe nascono dalle strade possibili qui sopra: scegli una variante e premi «🗺️ inserisci percorso su mappa». Da quel momento i suoi chilometri entrano nel totale.</div>'}</div>
    ${soste.length ? `<div class="list">${aScaglioni(soste.map(x => `<div class="item"><div class="item-main"><div class="grow">
        <div class="title">${tipoIco(x.kind)} ${esc(x.name)}</div>
        <div class="meta">${[quando(x.from_date, x.giorno), x.motivo].filter(Boolean).join(' · ')}</div></div></div>
      <div class="item-actions">${tastoGiorno('soste', x)}<button class="btn ghost icon${x.da_confermare ? ' acceso' : ''}" data-conferma="soste:${x.id}" title="${x.da_confermare ? 'Segnata da confermare' : 'Segna da confermare'}">📌</button></div></div>`), 'giro-soste', trip.id, 'soste')}</div>` : ''}
  </div></div>
  </div>`;

  const percorsi = d.percorsi || [];
  const materiali = d.materiali || [];
  // Quello che c'è da sapere di un paese sta a parte: non è roba da leggere,
  // è roba che serve mentre ci si guida dentro
  const daSapere = materiali.filter(m => m.etichetta === 'sapere');
  const roba = materiali.filter(m => m.etichetta !== 'sapere');
  const perPaese = [...new Map(daSapere.map(m => [m.dove || '', []])).entries()]
    .map(([dove]) => [dove, daSapere.filter(m => (m.dove || '') === dove)]);

  // **Sedici schermate e mezza.** Misurata il 23/12/2026 a 375 px, questa
  // pagina era alta 13.379 px: 16,5 schermate di telefono. Undici di quelle
  // sedici stavano in quattro sezioni -- le ipotesi 2,9, la lavagna 4,0, le
  // strade 2,3, la roba utile 2,0 -- e tutte e quattro sono **attrezzi**: si
  // aprono quando si decide qualcosa, non quando si guarda com'e' messo il
  // viaggio. Scorrerci davanti era il prezzo da pagare per arrivare in fondo.
  //
  // Adesso i sei attrezzi sono tendine. Sul telefono nascono chiuse, col loro
  // cartellino, e restano in chiaro i riquadri, la mappa e il calendario:
  // l'ordine che il proprietario ha chiesto due volte -- prima i box, poi la
  // mappa, poi il calendario. Sul computer e sulla tavoletta nascono aperte:
  // li' lo spazio c'e' e chiuderle sarebbe un clic in piu' per niente.
  //
  // La soglia non e' una nuova: e' **la stessa** con cui il foglio di stile
  // passa all'interfaccia da telefono. Due soglie che governano lo stesso
  // passaggio prima o poi si scordano l'una dell'altra.
  const daTelefono = typeof matchMedia === 'function'
    && matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 560px)').matches;
  const attrezzo = (chiave, ico, nome, quante, corpo, attributi = '') =>
    `<details class="card sezione" data-attrezzo="${chiave}" ${attributi} style="grid-column:1/-1"${
      attrezzoAperto(comeEra(id, 'attrezzo-' + chiave), !daTelefono) ? ' open' : ''}>
      <summary><span class="ico">${ico}</span><b>${nome}</b>
        <span class="small muted">${cartellinoTendina(quante)}</span></summary>
      ${corpo}</details>`;

  const sezioneCassetta = `<div class="card" style="margin-bottom:12px">
    <form id="cassetta" class="row" style="gap:8px">
      <input name="testo" placeholder="Incolla un link, un codice park4night, o scrivi due righe" autocomplete="off" style="flex:1">
      <button class="btn primary">＋</button>
      <label class="btn" title="Un giro in bici o a piedi da un file GPX: la riga e i numeri sono quelli della traccia">\ud83d\udccd GPX<input type="file" id="giro-gpx" accept=".gpx,application/gpx+xml,text/xml,text/plain" hidden></label></form>
    <div class="small muted" id="cassetta-esito" style="margin-top:6px">park4night, Google Maps, il sito di un posto, un appunto: capisce lei cos’è, e te lo dice. Un indirizzo komoot.com/tour/&lt;numero&gt; o un file GPX diventano un giro in mappa.</div></div>`;

  // Le strade senza giorno sono quelle che si possono ancora dare a un giorno
  const libere = percorsi.filter(p => !p.giorno_id);
  // I posti ancora liberi: quelli che non sono il programma di nessun giorno, e
  // che nessuno ha scartato
  const postiLiberi = proposte.filter(p => !p.giorno_id && p.stato !== 'scartato');
  const ipotesi = d.ipotesi || [];
  // **La sezione si chiude.** E' l'attrezzo principale della pagina: sullo
  // schermo largo parte aperta, sul telefono no. Quello che si ricorda e' lo
  // stato vero, non «e' stata chiusa»: con due difetti diversi a seconda dello
  // schermo, ricordare una cosa sola non basta piu'.
  const sezioneIpotesi = attrezzo('ipotesi', '💭', 'Le ipotesi', ipotesi.length,
    `<div class="sezione-corpo">
      <div class="row between" style="margin:0 0 8px"><span class="small muted">Una destinazione e i giorni che servono ad arrivarci. Tienine quante vuoi, anche in direzioni opposte: si confrontano sul conto, e quella che vince si mette in mappa.</span>
      <button class="btn sm primary" id="piu-ipotesi">＋ Un’altra ipotesi</button></div>
    ${ipotesi.map(i => ipotesiCard(i, libere, postiLiberi)).join('')
      || '<div class="card empty">Nessuna ipotesi. Comincia da dove vorresti arrivare — «le Lofoten» — e i giorni si aggiungono dopo, uno per volta.</div>'}</div>`);

  const sezioneStrade = attrezzo('strade', '🛣️', 'Le strade possibili', percorsi.length,
    `<div class="row between" style="padding:10px 16px 8px;gap:8px;flex-wrap:wrap"><span class="small muted" style="flex:1 1 200px">Quelle fra cui state decidendo, coi loro numeri. Non sono tappe: lo diventano quando scegliete.</span>
      <button class="btn sm" id="piu-strada">＋ Una strada</button></div>
    <div class="list">${percorsi.map(p => stradaRiga(p, dovesta.get(p.giorno_id))).join('')
      || '<div class="empty">Nessuna strada a confronto. Incolla qui sopra il link delle indicazioni di Google Maps: diventa una strada coi suoi km, le sue ore e il suo gasolio.</div>'}</div>`);

  const sezioneRoba = attrezzo('roba', '📎', 'Roba utile', roba.length,
    `<div class="list">${roba.map(materialeRiga).join('')
      || '<div class="empty">Link, appunti e documenti finiscono qui: quello che incolli nella cassetta, se non è un posto né una strada.</div>'}</div>`);

  const sezioneSapere = attrezzo('sapere', '📍', 'Da sapere', daSapere.length,
    `<div class="small muted" style="padding:10px 16px 8px">Quello che non è né un posto né una spesa: vignette, ZTL, bombole, documenti, numeri utili. Di quel paese o di quella regione.</div>
    ${perPaese.map(([dove, righe]) => `<div class="gruppo-paese">
      <div class="anno">${esc(dove || 'in generale')}</div>
      <div class="list">${righe.map(m => `<div class="item" data-materiale="${m.id}"><div class="item-main"><div class="grow">
          <div class="title">${esc(m.titolo || '')}</div>
          ${m.testo && m.testo !== m.titolo ? `<div class="meta">${esc(m.testo.slice(0, 300))}</div>` : ''}
          ${m.url ? `<div class="meta"><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.url.slice(0, 60))} ↗</a></div>` : ''}</div></div>
        <div class="item-actions"><button class="btn ghost danger icon" data-materiale-togli="${m.id}" title="Togli">🗑</button></div></div>`).join('')}</div></div>`).join('')}
    <form id="piu-sapere" class="row" style="padding:0 16px 14px;gap:8px;flex-wrap:wrap">
      <input name="dove" placeholder="Dove (es. Norvegia, Lofoten)" maxlength="80" style="flex:1;min-width:130px">
      <input name="testo" placeholder="Cosa c’è da sapere" maxlength="2000" style="flex:2;min-width:160px">
      <button class="btn sm primary">＋</button></form>`);

  const sezioneBudget = attrezzo('budget', '💶', 'Quanto costerà', vociViste.length,
    `<div class="row between" style="padding:10px 16px 8px;gap:8px;flex-wrap:wrap"><span class="small muted" style="flex:1 1 200px">Un'ipotesi, non una spesa: le due non si sommano mai. Quello che l'app sa contare da sé dice con che conto.</span>
      <button class="btn sm" id="piu-voce">＋ Voce</button></div>
    <div class="list">${vociViste.map(v => `<div class="item"${v.calcolata ? '' : ` data-voce="${v.id}"`}><div class="item-main"><div class="grow">
        <div class="title">${catLabel(v.categoria)}${v.calcolata ? ' <span class="badge ok" title="La conta l’app">calcolata</span>' : ''}</div>
        ${v.nota ? `<div class="meta">${esc(v.nota)}</div>` : ''}</div>
        <div class="num"><b>${v.importo == null ? '—' : eur(v.importo)}</b></div></div>
      ${v.calcolata ? '' : `<div class="item-actions"><button class="btn ghost icon" data-cambia-voce="${v.id}" title="Cambia">✏️</button><button class="btn ghost danger icon" data-togli-voce="${v.id}" title="Togli">🗑</button></div>`}</div>`).join('')
      || '<div class="empty">Niente da contare ancora.</div>'}</div>
    <div class="row between" style="padding:10px 16px 14px;border-top:1px solid var(--line)">
      <div><div class="small muted">Ipotesi${filtroAcceso() ? ' (di questo taglio)' : ''}</div><div style="font-size:21px;font-weight:700">${eur(totaleVisto)}</div></div>
      <div style="text-align:right"><div class="small muted">Già speso</div><div style="font-size:21px;font-weight:700">${eur(budget.speso)}</div></div></div>`);

  const unaLista = (chiave, titolo, segnaposto) => {
    const sue = listeViste.filter(x => x.lista === chiave);
    const fatte = sue.filter(x => x.fatta).length;
    return `<div class="card pad-0">
      <div class="row between" style="padding:14px 16px 6px"><h2>${titolo}</h2>
        <span class="small muted">${sue.length ? `${fatte} su ${sue.length}` : ''}</span></div>
      <div class="list">${sue.map(x => `<div class="item${x.fatta ? ' fatta' : ''}" data-voce-lista="${x.id}"><div class="item-main">
          <button class="btn ghost icon spunta" data-spunta="${x.id}" title="${x.fatta ? 'Non è più fatta' : 'Fatta'}">${x.fatta ? '✅' : '⬜️'}</button>
          <div class="grow"><div class="title">${esc(x.testo)}</div>
          ${x.fatta && x.spuntata_da ? `<div class="meta">fatta da ${esc(x.spuntata_da)}</div>` : x.scritta_da ? `<div class="meta">${esc(x.scritta_da)}</div>` : ''}</div></div>
        <div class="item-actions"><button class="btn ghost danger icon" data-togli-lista="${x.id}" title="Togli">🗑</button></div></div>`).join('')
        || `<div class="empty">Niente qui.</div>`}</div>
      <form class="row" data-lista="${chiave}" style="padding:0 16px 14px;gap:8px">
        <input name="testo" placeholder="${esc(segnaposto)}" maxlength="300" autocomplete="off" style="flex:1">
        <button class="btn sm primary">＋</button></form></div>`;
  };

  $('#app').innerHTML = layout(`
    <div class="row between" style="margin-bottom:14px"><div>
      <a class="btn sm ghost" href="#/trip/${trip.id}">← ${esc(nomeViaggio(trip))}</a>
      <h1 style="margin-top:8px">🧭 Pianificazione</h1>
      <div class="row" style="margin-top:8px"><a class="btn sm" href="#/trip/${trip.id}">📅 I giorni del viaggio</a>
        <span class="small muted">il calendario, la mappa e il popup di ogni giorno</span></div></div>
      ${posso(trip) ? '<button class="btn ghost danger icon" id="togli-viaggio" title="Elimina questo viaggio">🗑</button>' : ''}</div>

    <div class="card" style="margin-bottom:14px">
      <div class="row between" style="gap:12px;flex-wrap:wrap">
        <div style="flex:2;min-width:200px"><label class="f">Quando, più o meno</label>
          <input id="quando-circa" value="${esc(trip.quando_circa || '')}" placeholder="Es. fine giugno, 18-20 giorni" maxlength="200"></div>
        <div style="flex:1;min-width:120px"><label class="f">Notti previste</label>
          <input id="notti-previste" inputmode="numeric" value="${trip.notti_previste ?? ''}" placeholder="Quante"></div></div>
      <div class="small muted" style="margin-top:6px">Finché non si decide, le date si scrivono in parole: una data falsa in un campo data diventa vera appena qualcuno la legge.</div>
    </div>

    <div class="tiles" style="margin-bottom:12px">
      ${riquadro('Km del giro', `${num(numeri.km)} km`, [
        numeri.minuti ? `${dur(numeri.minuti * 60)} di guida` : '',
        // Un totale che cala deve dire da dove: senza questa riga il riquadro
        // perdeva chilometri e nessuno poteva nemmeno dubitarne.
        numeri.messe_da_parte ? `${numeri.messe_da_parte} tapp${numeri.messe_da_parte === 1 ? 'a' : 'e'} fuori dal conto` : '',
      ].filter(Boolean).join(' · '), numeri.km ? null : 'nessuna tappa ancora')}
      ${riquadro('Notti', numeri.notti ?? '', numeri.notti ? `${numeri.notti + 1} giorni` : '', numeri.notti ? null : 'dimmi quante')}
      ${riquadro('Posti scelti', viste.filter(p => p.stato === 'scelto').length, `su ${viste.length} in lavagna ${taglio}`, viste.length ? null : 'lavagna vuota')}
      ${riquadro('Ipotesi di spesa', eur(totaleVisto), `${calcolato ? `${eur(calcolato)} calcolati ` : ''}${taglio}`, totaleVisto ? null : 'ancora niente')}
      ${riquadro('Già speso', eur(budget.speso), budget.speso ? `mancano ${eur(Math.max(0, totaleVisto - budget.speso))}` : '', budget.speso ? null : 'non ancora')}
      ${riquadro('Ipotesi', (d.ipotesi || []).length || '', (() => {
        const conti = (d.ipotesi || []).map(i => i.conto.totale).filter(x => x != null);
        return conti.length ? `la pi\u00f9 economica ${eur(Math.min(...conti))}` : 'nessun conto, ancora';
      })(), (d.ipotesi || []).length ? null : 'nessuna, ancora')}
      ${riquadro('Strade in mappa', numeri.in_mappa, numeri.fuori_mappa ? `${numeri.fuori_mappa} ancora fuori` : 'tutte dentro', numeri.in_mappa ? null : 'nessuna, ancora')}
      ${riquadro('Giorni del giro', numeri.giorni_teorici || '', numeri.senza_giorno ? `${numeri.senza_giorno} senza giorno` : 'tutti numerati', numeri.giorni_teorici ? null : 'giorni da numerare')}
      ${riquadro('Da confermare', numeri.da_confermare, 'fra strade, tappe e soste', numeri.da_confermare ? null : 'niente in sospeso')}
    </div>

    <div class="filtri-pianifica">
      ${filtro('chi', null, 'tutti')}${chiCe.map(([uid, nome]) => filtro('chi', uid, esc(nome || 'chi?'))).join('')}
      <span class="stacco"></span>
      ${filtro('cosa', null, 'tutto')}${Object.entries(CHE_COSA).map(([k, t]) => filtro('cosa', k, t)).join('')}
      <span class="stacco"></span>
      ${Object.entries(STATI_PROPOSTA).map(([k, [i]]) => filtro('stato', k, i)).join('')}
      <span class="stacco"></span>
      ${categorie.map(c => filtro('voce', c, catLabel(c))).join('')}
      ${filtroAcceso() ? '<button type="button" class="btn sm ghost" data-filtro="tutto">✕ togli i filtri</button>' : ''}
    </div>

    <!-- **Prima com'e' il viaggio, poi gli attrezzi per cambiarlo.** Aprendo
         un viaggio in preparazione si vedeva per prima cosa la cassetta
         delle ipotesi: cioe' il banco di lavoro, non il lavoro. La mappa
         stava in fondo e il calendario ancora piu' giu'. Adesso l'ordine e'
         quello della pagina del viaggio - riquadri (qui sopra), mappa,
         calendario - e sotto restano ipotesi, lavagna e strade possibili,
         che sono gli strumenti. -->
    ${sezioneGiro}
    ${calendarioQui}
    ${sezioneCassetta}
    ${sezioneIpotesi}
    ${attrezzo('lavagna', '🗒️', 'Lavagna', viste.length,
      corpoLavagna(trip, viste, soste, { senzaFiltri: true }), 'id="lavagna"')}
    ${sezioneStrade}
    ${sezioneBudget}
    ${sezioneRoba}
    ${sezioneSapere}
    <div class="grid due" style="margin-top:14px">
      ${unaLista('fare', '✅ Da fare', 'Es. prenotare il traghetto')}
      ${unaLista('comprare', '🛒 Da comprare', 'Es. il tubo dell’acqua')}
      ${unaLista('portare', '🎒 Da portare', 'Es. le ciaspole')}
    </div>`);

  ganciPianifica(id, d);
}

// Di un giro in bici o a piedi: quanto si sale e quanto e' ripida la peggiore
// salita. Sono i due numeri su cui un giro si sceglie, al posto del gasolio.
//
// Un dislivello mai misurato si dice «non misurato», non «0 m»: uno zero
// misurato esiste davvero - Howmore ha dieci metri - e scriverlo al posto di
// un buco sarebbe dire di sapere una cosa che non si sa.
// Il dislivello si dice con la sua provenienza: komoot lo calcola sui suoi dati
// interi, noi lo contiamo sulla traccia, e sono due cose diverse. Chi legge
// «553 m» deve poter sapere chi li ha contati.
const DA_CHI = { dichiarata: ' dichiarati', misurata: ' misurati' };
const salitaERipido = l => {
  const s = l.salita_m == null ? '<i>dislivello non misurato</i>'
    : `\u26f0\ufe0f ${num(l.salita_m, 0)} m${DA_CHI[l.salita_fonte] || ''}`;
  const p = l.pendenza_max == null ? '' : ` \u00b7 max ${num(l.pendenza_max, 1)}%`;
  return `<br>${s}${p}`;
};

// Quanto costa percorrere una tratta: gasolio piu' pedaggio. I chilometri
// da soli non si confrontano - fra due strade si sceglie sul costo - ma il
// costo va detto per quel che e', cioe' una stima.
//
// **Senza chilometri torna `null`, non zero.** Una tratta di cui non si
// sanno i chilometri non costa niente: non si sa quanto costa. Zero vuol
// dire «gratis», ed e' l'errore che rassicura.
function costoTratta(l, trip) {
  // Chi va a muscoli non consuma gasolio e non paga pedaggi: un costo calcolato
  // sui suoi chilometri sarebbe un numero inventato, e `null` qui vuol dire
  // «non esiste», non «non si sa».
  if (aMuscoli(l)) return null;
  const km = +l.distance_km;
  if (!(km > 0)) return null;
  const v = settings.vehicle || {};
  const kmL = +(trip?.km_per_liter || v.km_per_liter || 10);
  const euL = +(trip?.fuel_price ?? v.fuel_price ?? 1.75);
  const gasolio = kmL > 0 ? (km / kmL) * euL : null;
  // `pedaggio_km` e' null quando il calcolatore non l'ha detto: li' non si
  // sa se c'e' autostrada, e non e' la stessa cosa che sapere che non ce n'e'.
  const pedKm = l.pedaggio_km == null ? null : +l.pedaggio_km;
  const pedaggio = pedKm == null ? null : pedKm * +(v.toll_per_km ?? 0.09);
  return { gasolio, pedaggio, km,
    tot: gasolio == null ? null : gasolio + (pedaggio || 0) };
}

// Il pop-up di un posto dove dormire. Un nome, su una mappa, e' quello che
// si sa gia': quel che serve e' quanto costa, di che giorno e', perche' e'
// stato proposto, e due link per andare a vedere.
//
// **Il sito del gestore accanto a park4night, non al posto suo.**
// park4night dice dove sta e com'e', scritto da chi c'e' stato; il sito
// dice se quest'anno e' aperto, quanto costa adesso e se si prenota.
function popupProposta(p, numeroDelGiorno) {
  const r = [`<b>${esc(p.nome || 'un posto')}</b>`];
  const capo = [];
  if (numeroDelGiorno != null) capo.push(`giorno ${numeroDelGiorno}`);
  if (p.stato === 'scelto') capo.push('<b>scelto</b>');
  else if (p.stato === 'guardare') capo.push('riserva');
  if (p.tipo_p4n) capo.push(esc(p.tipo_p4n));
  if (capo.length) r.push(`<span class="muted">${capo.join(' \u00b7 ')}</span>`);
  // Un prezzo che non si sa si dice, non si mette a zero.
  r.push(p.prezzo != null ? `\ud83d\udcb6 <b>${eur(p.prezzo)}</b> a notte`
    : '\ud83d\udcb6 <i>prezzo da sapere</i>');
  if (p.perche) r.push(`<i>${esc(String(p.perche).slice(0, 160))}</i>`);
  const link = [];
  if (p.link) link.push(`<a href="${esc(p.link)}" target="_blank" rel="noopener">park4night${p.p4n_id ? ' ' + esc(p.p4n_id) : ''}</a>`);
  if (p.sito) link.push(`<a href="${esc(p.sito)}" target="_blank" rel="noopener">il loro sito</a>`);
  if (p.lat != null) link.push(`<a href="https://www.google.com/maps/dir/?api=1&destination=${+p.lat},${+p.lon}" target="_blank" rel="noopener">portami qui</a>`);
  if (link.length) r.push(link.join(' \u00b7 '));
  return r.join('<br>');
}

// La mappa del giro, dentro lo spazio della pianificazione: in pieno le tappe
// che fanno il totale, tratteggiate le strade che si stanno ancora
// confrontando. Vederle vicine e' il motivo per cui si tengono delle
// alternative: su un elenco di numeri non si decide che strada fare.
function disegnaGiro(d) {
  const el = $('#mappa-giro');
  if (!el || !window.L) return;
  const map = makeMap(el, { simple: true });
  const bordi = [];
  const legs = d.legs || [];
  legs.forEach((l, i) => {
    const g = tragittoDisegnato(l);
    L.polyline(g, stileTratta(l)).addTo(map)
      .bindPopup(`<b>${inCamper(l) ? '' : MEZZI[mezzoDi(l)][0] + ' '}Tappa ${i + 1}</b><br>${esc(capiTratta(l))}<br>${num(l.distance_km)} km${l.duration_min > 0 ? ` · ${dur(l.duration_min * 60)}` : ''}`
        + (() => {
          // Di un giro non si dice il gasolio: si dice quanto si sale e quanto
          // e' ripido, che sono i numeri su cui lo si sceglie.
          if (aMuscoli(l)) return salitaERipido(l);
          // Il costo accanto ai chilometri: e' quello su cui si sceglie.
          const c = costoTratta(l, d.trip);
          if (!c || c.tot == null) return '<br><i>costo da sapere: mancano i chilometri</i>';
          return `<br>\u26fd ${eur(c.gasolio)}`
            + (c.pedaggio == null ? ' \u00b7 \u{1F6E3}\u{FE0F} <i>pedaggio da sapere</i>'
              : c.pedaggio > 0 ? ` \u00b7 \u{1F6E3}\u{FE0F} ${eur(c.pedaggio)}` : '')
            + ` \u00b7 <b>${eur(c.tot)}</b> stimati`;
        })()
        + (stradaDedotta(l) ? '<br><i>strada ricostruita: il tracker misura i chilometri, non la strada</i>' : '')
        + (l.date ? `<br>${fdate(l.date)}` : l.giorno ? `<br>giorno ${l.giorno}` : ''));
    L.marker([l.from_lat, l.from_lon], { icon: pin(stileTratta(l).color, i + 1) }).addTo(map).bindPopup(esc(l.from_name));
    if (i === legs.length - 1) L.marker([l.to_lat, l.to_lon], { icon: pin('#dc2626', '🏁') }).addTo(map).bindPopup(esc(l.to_name));
    g.forEach(q => bordi.push(q));
  });
  // Le alternative: la linea c'e' ma e' spezzata, come la decisione
  (d.percorsi || []).filter(p => !p.in_mappa).forEach(p => lineaDiPercorso(p).forEach(g => {
    L.polyline(g, { color: COLORE_MESSA_DA_PARTE, weight: 3, opacity: .75, dashArray: TRATTO_MESSA_DA_PARTE }).addTo(map)
      .bindPopup(`<b>${esc(p.nome || 'una strada possibile')}</b><br>non in mappa: non fa il totale`);
    g.forEach(q => bordi.push(q));
  }));
  (d.soste || []).filter(x => x.lat != null && x.lon != null).forEach(x => {
    L.marker([+x.lat, +x.lon], { icon: dotIcon('#f59e0b', tipoIco(x.kind)) }).addTo(map).bindPopup(`<b>${esc(x.name)}</b>`);
    bordi.push([+x.lat, +x.lon]);
  });
  // **I posti della lavagna.** Finche' restavano un elenco di codici non si
  // vedeva la cosa che conta: che la riserva sta a un chilometro dal posto
  // scelto, o che due notti di fila sono nello stesso punto. Scelti e
  // riserve non possono avere lo stesso segno, altrimenti la mappa non dice
  // piu' quale si e' deciso.
  const numeroDelGiorno = new Map();
  (d.ipotesi || []).forEach(i => (i.giorni || []).forEach(g => numeroDelGiorno.set(g.id, g.numero)));
  (d.proposte || []).filter(p => p.lat != null && p.lon != null)
    .forEach(p => {
      const scelto = p.stato === 'scelto';
      const n = numeroDelGiorno.get(p.giorno_id);
      L.marker([+p.lat, +p.lon], {
        icon: scelto ? pin('#7c3aed', n != null ? String(n) : '\u{1F6CF}')
          : dotIcon('#a78bfa', '\u00b7'),
        opacity: scelto ? 1 : .65,
        zIndexOffset: scelto ? 400 : 0,
      }).addTo(map).bindPopup(popupProposta(p, n));
      if (scelto) bordi.push([+p.lat, +p.lon]);
    });
  if (bordi.length) map.fitBounds(L.latLngBounds(bordi), { padding: [18, 18] });
  // Una mappa appena infilata nella pagina non sa ancora quanto e' larga
  setTimeout(() => map.invalidateSize(), 0);
  // Poi il riquadro puo' cambiare. Girando l'iPad, o passando da una colonna a
  // due, una mappa che non si rimisura resta larga com'era: riquadri grigi dove
  // manca, meta' traccia fuori dal bordo, e sembra un guasto della mappa invece
  // che una misura vecchia.
  //
  // Onesta': di quel caso **Leaflet si occupa gia' da solo**. Nasce con
  // `trackResize` acceso e si attacca al resize della finestra, e un cambio di
  // colonne arriva sempre insieme a un cambio di finestra. Questa riga e'
  // cintura oltre alle bretelle, e copre quel che il resize non vede: un
  // riquadro che cambia perche' cambia la pagina intorno, non la finestra.
  // Non costa niente - `invalidateSize` esce subito se la misura e' la stessa -
  // e quando l'elemento esce dalla pagina se ne va con lui.
  if (window.ResizeObserver) new ResizeObserver(() => map.invalidateSize({ animate: false })).observe(el);

  // Il filmato del giro, sulla mappa che sta qui sotto. Il gancio sta dentro
  // `disegnaGiro` e non fra gli altri perche' e' l'unico posto dove la mappa
  // del giro esiste come oggetto: cercarla da fuori vorrebbe dire tenersela
  // da parte in una variabile che vive piu' a lungo della pagina.
  $$('[data-rivedi-giro]').forEach(b => b.onclick = () => {
    const quale = b.dataset.rivediGiro;
    const pezzi = pezziDelleTratte(quale, legs, d.trip).sort((x, y) => x.ordine - y.ordine);
    if (!pezzi.length) return;
    const soloCamper = quale === 'camper';
    const n = d.numeri || {};
    const ore = (n.minuti || 0) / 60;
    // **Il cartellino finale dice solo quello che si sa gia'.** Un viaggio in
    // preparazione non ha consumi, non ha spese sostenute e non ha pernotti
    // fatti: ha i chilometri e le ore del giro scelto, piu' quanti giorni
    // qualcuno ha scritto. Riempirlo con gli zeri degli altri direbbe «zero
    // litri» dove si vuol dire «ancora non si sa».
    //
    // Per un giro in bici o a piedi non c'e' cartellino: i totali che la
    // pianificazione conta sono del camper, e darglieli sarebbe darglieli
    // sbagliati.
    const finale = soloCamper ? {
      titolo: `\ud83d\ude90 ${esc(nomeViaggio(d.trip))}`,
      numeri: [
        n.km ? [num(n.km, 0), 'km in camper'] : null,
        n.minuti ? [dur(n.minuti * 60), 'di guida'] : null,
        ore > 0.2 && n.km ? [num(n.km / ore, 0), 'km/h di media'] : null,
        n.giorni_teorici ? [n.giorni_teorici, n.giorni_teorici === 1 ? 'giorno pensato' : 'giorni pensati'] : null,
        n.messe_da_parte ? [n.messe_da_parte, n.messe_da_parte === 1 ? 'tappa da parte' : 'tappe da parte'] : null,
      ],
    } : null;
    riproduci(map, pezzi, [], {
      secondi: soloCamper ? Math.min(36, 7 + pezzi.length * 3) : Math.min(130, 32 + pezzi.length * 13),
      intera: soloCamper,
      // Solo i posti scelti: fermarsi anche sulle alternative vorrebbe dire
      // fermarsi in posti dove non si dormira'.
      //
      // Le soste vanno cosi' come sono. Nella pagina del viaggio passano da
      // `sostaConOrari`, che gli orari mancanti li deduce dalle tappe -- da
      // quando e' finita quella che arriva, da quando parte quella che
      // riparte. Qui non c'e' niente da dedurre: un viaggio in preparazione
      // non ha date sulle tappe, figurarsi gli orari.
      soste: soloCamper ? (d.soste || []).filter(x => !x.alternativa) : [],
      ...(finale ? { finale } : {}),
    });
  });
}

// Fissare la partenza: i numeri dei giorni diventano date vere, tutte insieme.
// E' l'atto che chiude la parte teorica, quindi si dice prima cosa fa: riscrive
// la data di ogni tappa e di ogni sosta che ha un numero.
function partenzaForm(tripId, d, dopo) {
  const giorni = d.numeri?.giorni_teorici || 0;
  modal(`<h2>✅ Fissa la partenza</h2>
    <div class="small muted" style="margin-top:8px">Il giorno 1 è quello che scegli qui. Tutti gli altri numeri diventano date da sé${giorni ? `: il giro arriva al giorno ${giorni}` : ''}.</div>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Si parte il</label><input type="date" name="data" value="${d.trip?.start_date ? iso(d.trip.start_date) : ''}" required></div>
      <div class="small muted">I numeri dei giorni restano dove sono: se la partenza slitta, si rifanno tutte le date insieme invece di correggerle a mano.</div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Fissa</button></div></form>`,
  (el, close) => {
    $('[data-x]', el).onclick = close;
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const r = await api(`/trips/${tripId}/fissa-partenza`, { method: 'POST', body: { data: $('[name=data]', el).value } });
      close();
      toast(`Date scritte: ${r.tappe} tapp${r.tappe === 1 ? 'a' : 'e'} e ${r.soste} sost${r.soste === 1 ? 'a' : 'e'}, dal ${fdate(r.partenza)} al ${fdate(r.ultima)}`);
      dopo?.();
    });
  });
}

// Un'ipotesi nuova, o una da correggere. La destinazione si cerca sulla mappa
// perche' «Lofoten» da solo non si disegna; ma si puo' anche solo scriverla, se
// non si sa ancora dove esattamente.
// Il diario di una pianificazione: il racconto che sta dietro ai giorni.
// Sta in una finestra sua e non dentro al modulo dell'ipotesi perche' sono
// mille righe, e perche' chi cambia il nome di un'ipotesi non deve passare in
// mezzo al diario per arrivare al tasto Salva.
function diarioForm(ip, dopo) {
  modal(`<h2>\u{1F4D6} Il diario del viaggio</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <textarea name="diario" rows="18" maxlength="60000" style="font-family:inherit;line-height:1.5"
        placeholder="Perche' quest'ordine di tappe, quante ore si guida, dove conviene fermarsi due notti e perche'.">${esc(ip?.diario || '')}</textarea>
      <div class="small muted">I giorni dicono <b>cosa</b> si fa. Qui si scrive <b>perche' cosi'</b>: fra sei mesi e' l'unica cosa che permette di cambiare il giro senza rifare tutti i ragionamenti da capo.</div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div></form>`,
  (el, close) => {
    $('[data-x]', el).onclick = close;
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      await api('/ipotesi/' + ip.id, { method: 'PUT',
        body: { diario: $('[name=diario]', el).value } });
      close(); dopo?.();
    });
  });
}

function ipotesiForm(tripId, ip, dopo) {
  let punto = ip?.dest_lat != null ? { lat: ip.dest_lat, lon: ip.dest_lon, name: ip.destinazione } : null;
  modal(`<h2>💭 ${ip ? 'Cambia l’ipotesi' : 'Un’ipotesi di viaggio'}</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Dove si vorrebbe arrivare</label>
        <input id="i-dest" value="${esc(ip?.destinazione || '')}" placeholder="Es. Lofoten" autocomplete="off" required></div>
      <div><label class="f">Come la chiamiamo</label>
        <input name="nome" value="${esc(ip?.nome || '')}" placeholder="Es. Lofoten passando dalla Svezia" maxlength="200"></div>
      <div><label class="f">Perché da quella parte</label>
        <textarea name="perche" rows="2" maxlength="1000" placeholder="Es. la strada delle isole, e a giugno c’è luce tutta la notte">${esc(ip?.perche || '')}</textarea></div>
      <div class="small muted">I giorni si aggiungono dopo, uno per volta. I conti li fa l’app.</div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">${ip ? 'Salva' : 'Crea'}</button></div></form>`,
  (el, close) => {
    $('[data-x]', el).onclick = close;
    geoInput($('#i-dest', el), r => { punto = r; });
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const corpo = {
        destinazione: $('#i-dest', el).value.trim(),
        nome: $('[name=nome]', el).value.trim(),
        perche: $('[name=perche]', el).value.trim(),
        lat: punto?.lat ?? null, lon: punto?.lon ?? null,
      };
      if (ip) await api('/ipotesi/' + ip.id, { method: 'PUT', body: corpo });
      else await api(`/trips/${tripId}/ipotesi`, { method: 'POST', body: corpo });
      close(); dopo?.();
    });
  });
}

// Un giorno: cosa si fa, cosa si vede, dove si dorme e quanto costa dormirci.
// La tratta non si mette qui: si attacca dopo, dalla riga del giorno, perche'
// un giorno puo' averne una, due o nessuna.
function giornoForm(ipotesiId, g, dopo) {
  modal(`<h2>📅 ${g ? `Giorno ${g.numero}` : 'Un giorno in più'}</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Cosa si fa</label>
        <input name="titolo" value="${esc(g?.titolo || '')}" placeholder="Es. su fino a Innsbruck — oppure: fermi" maxlength="200"></div>
      <div><label class="f">Cosa si vede, dove si passa</label>
        <textarea name="luoghi" rows="2" maxlength="2000" placeholder="Es. il passo del Brennero, il lago di Resia">${esc(g?.luoghi || '')}</textarea></div>
      <div class="row" style="gap:8px">
        <div style="flex:2;min-width:140px"><label class="f">Dove si dorme</label>
          <input name="notte" value="${esc(g?.notte || '')}" placeholder="Es. area sosta di Innsbruck" maxlength="200"></div>
        <div style="flex:1;min-width:90px"><label class="f">Quanto costa</label>
          <input name="prezzo_notte" inputmode="decimal" value="${g?.prezzo_notte ?? ''}" placeholder="€"></div></div>
      <div><label class="f">Da sapere per questo giorno</label>
        <textarea name="note" rows="4" maxlength="20000" placeholder="Es. il traghetto per Handa prende solo contanti e non si prenota; ultima corsa di andata alle 13:30">${esc(g?.note || '')}</textarea></div>
      <div class="small muted">Un giorno senza un posto dove dormire non si conta fra le notti. I prezzi che sai fanno la media per quelli che non sai.</div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">${g ? 'Salva' : 'Aggiungi'}</button></div></form>`,
  (el, close) => {
    $('[data-x]', el).onclick = close;
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const grezzo = $('[name=prezzo_notte]', el).value.trim().replace(',', '.');
      const corpo = {
        titolo: $('[name=titolo]', el).value.trim(),
        luoghi: $('[name=luoghi]', el).value.trim(),
        notte: $('[name=notte]', el).value.trim(),
        prezzo_notte: grezzo === '' ? null : +grezzo,
        note: $('[name=note]', el).value.trim(),
      };
      if (corpo.prezzo_notte != null && !Number.isFinite(corpo.prezzo_notte)) return toast('Il prezzo è un numero', true);
      if (g) await api('/giorni/' + g.id, { method: 'PUT', body: corpo });
      else await api(`/ipotesi/${ipotesiId}/giorni`, { method: 'POST', body: corpo });
      close(); dopo?.();
    });
  });
}

// Una strada a mano: partenza, arrivo e le tappe in mezzo. Quella veloce è
// incollare le indicazioni di Maps nella cassetta; questa serve quando le
// indicazioni non ci sono ancora e si sta solo immaginando.
// Con che cosa e' stato fatto questo giro: lo si chiede solo quando ne' chi
// carica ne' il file lo dicono. Indovinare sarebbe peggio di chiedere - il
// mezzo sbagliato porta con se' il colore sbagliato sulla mappa, lo strato
// sbagliato e una durata che dice «di pedalata» su una camminata - e si puo'
// anche lasciar perdere, che e' quello che succede chiudendo.
function chiediIlMezzo() {
  return new Promise(risolvi => {
    let risposto = false;
    const chiudi = m => { if (!risposto) { risposto = true; risolvi(m); } };
    const bg = modal(`<h2>\ud83d\udccd Com\u2019\u00e8 stato fatto questo giro?</h2>
      <div class="small muted" style="margin-top:8px">Il file non lo dice, e indovinarlo vorrebbe dire segnarlo sulla mappa nel modo sbagliato.</div>
      <div class="row" style="margin-top:12px;justify-content:flex-end">
        <button class="btn" data-mezzo="piedi">\ud83e\udd7e A piedi</button>
        <button class="btn primary" data-mezzo="bici">\ud83d\udeb2 In bici</button>
      </div>`, (el, close) => {
      $$('[data-mezzo]', el).forEach(b => b.onclick = () => { chiudi(b.dataset.mezzo); close(); });
    });
    // Toccare fuori dal riquadro vuol dire «lascia perdere»: il giro non entra,
    // e nessun mezzo viene scelto al posto di chi non ha risposto.
    bg.addEventListener('click', e => { if (e.target === bg) chiudi(null); });
  });
}

function stradaForm(tripId, dopo, giornoId) {
  const punti = [null, null];
  modal(`<h2>🛣️ Una strada possibile</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Da</label><input id="s-da" autocomplete="off" placeholder="Cerca il posto di partenza" required></div>
      <div id="s-tappe"></div>
      <div><label class="f">A</label><input id="s-a" autocomplete="off" placeholder="Cerca il posto d’arrivo" required></div>
      <button type="button" class="btn sm ghost" id="s-piu">＋ Una tappa in mezzo</button>
      <div class="small muted">I numeri — km, ore, gasolio — li conta l’app appena salvi.</div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Conta</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = close;
    geoInput($('#s-da', el), r => { punti[0] = r; });
    geoInput($('#s-a', el), r => { punti[punti.length - 1] = r; });
    $('#s-piu', el).onclick = () => {
      if (punti.length >= 12) return toast('Al massimo dodici punti', true);
      const i = punti.length - 1;
      punti.splice(i, 0, null);
      const riga = document.createElement('div');
      riga.innerHTML = `<label class="f">E passando da</label><input autocomplete="off" placeholder="Cerca il posto">`;
      $('#s-tappe', el).appendChild(riga);
      geoInput(riga.querySelector('input'), r => { punti[i] = r; });
    };
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const buoni = punti.filter(p => p && p.lat != null);
      if (buoni.length < 2) return toast('Serve almeno la partenza e l’arrivo, scelti dall’elenco', true);
      const nata = await api(`/trips/${tripId}/percorsi`, { method: 'POST', body: { punti: buoni } });
      // Nata dentro un giorno, resta in quel giorno: farla nascere libera e poi
      // chiedere di attaccarla sarebbe un passo in piu' per niente
      if (giornoId && nata?.id) await api(`/percorsi/${nata.id}/in-giorno`, { method: 'PUT', body: { giorno_id: giornoId } });
      close(); dopo?.();
    });
  });
}

function ganciPianifica(id, d) {
  const rifai = () => viewPianifica(id);
  // Dopo la cassetta la pagina si rifà, ma quello che ha capito deve restare
  // sotto gli occhi: è lì che ci si accorge se ha sbagliato
  let ultimaCassetta = null;
  const rifaiTenendo = async frase => {
    await viewPianifica(id);
    const e = $('#cassetta-esito');
    if (!e) return;
    e.innerHTML = frase;
    // «Non era questo»: si disfa quello che ha capito e resta un appunto, che
    // e' la cosa che non puo' essere sbagliata
    $('#cassetta-sbagliato', e) && ($('#cassetta-sbagliato', e).onclick = safe(async ev => {
      ev.preventDefault();
      const u = ultimaCassetta;
      if (!u) return;
      const dove = u.cosa === 'proposta' ? 'proposte' : u.cosa === 'percorso' ? 'percorsi' : 'materiali';
      await api(`/${dove}/${u.riga.id}`, { method: 'DELETE' });
      if (u.testo) await api(`/trips/${id}/cassetta`, { method: 'POST', body: { testo: '\u270f\ufe0f ' + u.testo } });
      ultimaCassetta = null;
      rifaiTenendo('Disfatto: te l\u2019ho lasciato fra gli appunti');
    }));
  };

  // Quando si va e quante notti: si salvano uscendo dal campo, senza un tasto
  // «salva» che nessuno premerebbe
  const salvaQuando = safe(async () => {
    await api(`/trips/${id}/pianifica`, { method: 'PUT', body: {
      quando_circa: $('#quando-circa').value, notti_previste: $('#notti-previste').value } });
    rifai();
  });
  $('#quando-circa').onchange = salvaQuando;
  $('#notti-previste').onchange = salvaQuando;

  // I filtri: toccare quello acceso lo spegne, che è il gesto che viene da sé
  $$('[data-filtro]').forEach(b => b.onclick = () => {
    if (b.dataset.filtro === 'tutto') filtriPianifica = { chi: null, cosa: null, stato: null, voce: null };
    else {
      const campo = b.dataset.filtro;
      const valore = b.dataset.valore === '' ? null : (campo === 'chi' ? +b.dataset.valore : b.dataset.valore);
      filtriPianifica[campo] = filtriPianifica[campo] === valore ? null : valore;
    }
    rifai();
  });

  ganciLavagna(id, d.proposte, rifai);

  // La spunta «è questa quella scelta» su una tappa.
  //
  // L'attributo non e' data-scelta, che nella stessa pagina appartiene gia' ai
  // tasti delle varianti di strada: $$ interroga tutto il documento, e il loro
  // onclick finiva anche su queste caselle, partendo per primo e spedendo
  // «legs» dove la rotta dei percorsi si aspetta un numero. La scrittura
  // giusta andava a buon fine lo stesso, ma a ogni clic compariva un errore di
  // Postgres grezzo, e chi provava la spunta non sapeva che aveva funzionato.
  $$('[data-tappa-scelta]').forEach(c => c.onchange = safe(async () => {
    const [dove, quale] = c.dataset.tappaScelta.split(':');
    await api(`/${dove}/${quale}/scelta`, { method: 'PUT', body: { scelta: c.checked } });
    rifai();
  }));

  // Il bollino «da confermare» su una tappa o una sosta
  $$('[data-conferma]').forEach(b => b.onclick = safe(async () => {
    const [dove, quale] = b.dataset.conferma.split(':');
    await api(`/${dove}/${quale}/conferma`, { method: 'PUT', body: { da_confermare: !b.classList.contains('acceso') } });
    rifai();
  }));

  // Il budget scritto a mano
  const voceForm = (v) => modal(`<h2>${v ? '💶 Cambia la voce' : '💶 Una voce di spesa prevista'}</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Cos’è</label>
        <select name="categoria">${Object.entries(CAT).map(([k, [i, n]]) => `<option value="${k}" ${k === (v?.categoria || 'altro') ? 'selected' : ''}>${i} ${n}</option>`).join('')}</select></div>
      <div><label class="f">Quanto, più o meno</label><input name="importo" inputmode="decimal" value="${v?.importo ?? ''}" placeholder="Es. 320"></div>
      <div><label class="f">Come l’hai contato</label><input name="nota" maxlength="300" value="${esc(v?.nota || '')}" placeholder="Es. 20 giorni × 35 € al giorno">
        <div class="small muted" style="margin-top:4px">Un numero senza il suo conto, fra un mese, non si sa più se era giusto.</div></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = close;
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const corpo = { categoria: $('[name=categoria]', el).value, importo: $('[name=importo]', el).value, nota: $('[name=nota]', el).value };
      if (v) await api('/budget/' + v.id, { method: 'PUT', body: corpo });
      else await api(`/trips/${id}/budget`, { method: 'POST', body: corpo });
      close(); rifai();
    });
  });
  $('#piu-voce').onclick = () => voceForm(null);
  $$('[data-cambia-voce]').forEach(b => b.onclick = () => voceForm((d.budget.voci || []).find(v => v.id === +b.dataset.cambiaVoce)));
  $$('[data-togli-voce]').forEach(b => b.onclick = safe(async () => {
    await api('/budget/' + b.dataset.togliVoce, { method: 'DELETE' });
    rifai();
  }));

  // Le liste: si scrive e si preme invio, si spunta toccando
  $$('form[data-lista]').forEach(f => f.onsubmit = safe(async e => {
    e.preventDefault();
    const campo = $('[name=testo]', f);
    if (!campo.value.trim()) return;
    await api(`/trips/${id}/liste`, { method: 'POST', body: { lista: f.dataset.lista, testo: campo.value } });
    campo.value = '';
    rifai();
  }));
  $$('[data-spunta]').forEach(b => b.onclick = safe(async () => {
    const riga = b.closest('[data-voce-lista]');
    await api('/liste/' + b.dataset.spunta, { method: 'PUT', body: { fatta: !riga.classList.contains('fatta') } });
    rifai();
  }));
  $$('[data-togli-lista]').forEach(b => b.onclick = safe(async () => {
    await api('/liste/' + b.dataset.togliLista, { method: 'DELETE' });
    rifai();
  }));
  // La cassetta: quello che ha capito lo dice, e se ha capito male si rimedia
  // con un tocco. Indovinare in silenzio è il modo di farsi odiare.
  $('#cassetta').onsubmit = safe(async e => {
    e.preventDefault();
    const campo = $('[name=testo]', e.target);
    if (!campo.value.trim()) return;
    const esito = $('#cassetta-esito');
    esito.textContent = 'Guardo cos’è…';
    const r = await api(`/trips/${id}/cassetta`, { method: 'POST', body: { testo: campo.value } });
    campo.value = '';
    esito.innerHTML = `${esc(r.detto)}${r.cosa !== 'nota' ? ' \u00b7 <a href="#" id="cassetta-sbagliato">non era questo</a>' : ''}`;
    ultimaCassetta = { ...r, testo: r.riga?.url || r.riga?.nome || r.riga?.testo || '' };
    rifaiTenendo(esito.innerHTML);
  });

  // Un giro da un file GPX. Il mezzo lo dice il file; quando non lo dice, lo
  // si chiede, perche' indovinarlo porta con se' il colore sbagliato, lo strato
  // sbagliato e la durata sbagliata.
  $('#giro-gpx') && ($('#giro-gpx').onchange = safe(async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    const esito = $('#cassetta-esito');
    esito.textContent = 'Leggo la traccia\u2026';
    const manda = async mezzo => {
      const fd = new FormData();
      fd.append('gpx', file);
      if (mezzo) fd.append('mezzo', mezzo);
      return api(`/trips/${id}/giro-gpx`, { method: 'POST', body: fd });
    };
    let r = null;
    try { r = await manda(null); }
    catch (err) {
      if (!/in bici o a piedi/.test(err.message || '')) throw err;
      const mezzo = await chiediIlMezzo();
      if (!mezzo) { esito.textContent = 'Lasciato stare: senza sapere il mezzo il giro non si mette in mappa'; return; }
      r = await manda(mezzo);
    }
    e.target.value = '';
    esito.textContent = r.detto;
    rifaiTenendo(esc(r.detto));
  }));

  // Le strade possibili
  // Le linguette «altre N» di questa pagina si ricordano di essere state
  // aperte, come quelle della pagina del viaggio: senza questa riga
  // prometterebbero un ricordo che nessuno scrive.
  $$('[data-riserve]').forEach(x => x.ontoggle = () => ricordaAperto(id, x.dataset.riserve, x.open));
  // Qui si ricorda lo stato vero, non la sola chiusura: gli attrezzi nascono
  // chiusi sul telefono e aperti sul computer, e «mai toccato» deve restare
  // distinguibile da «chiuso da me».
  // L'evento `toggle` di <details> non risale: va attaccato a ciascuno.
  $$('[data-attrezzo]').forEach(s => s.addEventListener('toggle',
    () => ricordaStato(id, 'attrezzo-' + s.dataset.attrezzo, s.open)));
  $('#piu-strada').onclick = () => stradaForm(id, rifai);
  $$('[data-scelta]').forEach(b => b.onclick = safe(async () => {
    const [pid, chiave] = b.dataset.scelta.split(':');
    await api('/percorsi/' + pid, { method: 'PUT', body: { scelta: chiave } });
    rifai();
  }));
  $$('[data-strada-conferma]').forEach(b => b.onclick = safe(async () => {
    await api('/percorsi/' + b.dataset.stradaConferma, { method: 'PUT', body: { da_confermare: !b.classList.contains('acceso') } });
    rifai();
  }));
  $$('[data-strada-perche]').forEach(b => b.onclick = safe(async () => {
    const sua = (d.percorsi || []).find(x => x.id === +b.dataset.stradaPerche);
    const t = await promptDlg(`🛣️ ${sua?.nome || 'Questa strada'}`, sua?.perche || '', 'Es. più lunga ma si passa dal passo');
    if (t === null) return;
    await api('/percorsi/' + sua.id, { method: 'PUT', body: { perche: t } });
    rifai();
  }));
  $$('[data-strada-rifai]').forEach(b => b.onclick = safe(async () => {
    await api(`/percorsi/${b.dataset.stradaRifai}/ricalcola`, { method: 'POST' });
    rifai();
  }));
  $$('[data-strada-togli]').forEach(b => b.onclick = safe(async () => {
    if (!await confirmDlg('Togliere questa strada dal confronto?')) return;
    await api('/percorsi/' + b.dataset.stradaTogli, { method: 'DELETE' });
    rifai();
  }));

  // Roba utile: l'etichetta si cambia dalla riga, senza aprire niente
  $$('[data-etichetta]').forEach(sel => sel.onchange = safe(async () => {
    await api('/materiali/' + sel.dataset.etichetta, { method: 'PUT', body: { etichetta: sel.value || null } });
    rifai();
  }));
  $$('[data-materiale-togli]').forEach(b => b.onclick = safe(async () => {
    await api('/materiali/' + b.dataset.materialeTogli, { method: 'DELETE' });
    rifai();
  }));
  $('#piu-sapere').onsubmit = safe(async e => {
    e.preventDefault();
    const dove = $('[name=dove]', e.target).value.trim();
    const testo = $('[name=testo]', e.target).value.trim();
    if (!testo) return;
    await api(`/trips/${id}/materiali`, { method: 'POST', body: { tipo: 'nota', titolo: testo.slice(0, 80), testo, etichetta: 'sapere', dove } });
    rifai();
  });
  // La mappa del giro
  disegnaGiro(d);

  // Il tasto che decide: in mappa fa il totale, fuori resta un'alternativa
  $$('[data-in-mappa]').forEach(b => b.onclick = safe(async () => {
    const [pid, dentro] = b.dataset.inMappa.split(':');
    const r = await mentreLavora(b, () =>
      api(`/percorsi/${pid}/in-mappa`, { method: 'PUT', body: { dentro: dentro === '1' } }));
    toast(r.dentro
      ? `In mappa: ${r.tappe} tapp${r.tappe === 1 ? 'a' : 'e'}, e i suoi chilometri entrano nel totale`
      : 'Tolta dalla mappa: resta fra le strade possibili, fuori dai conti');
    rifai();
  }));

  // I giorni teorici: un numero, non una data
  // Una tendina, non piu' una finestrella in cui battere un numero: ogni voce
  // porta la sua data, cosi' «giorno 13» si sceglie senza contare dalla
  // partenza. Trenta voci come minimo, perche' un viaggio in costruzione non
  // ha ancora ne' date ne' tappe e la tendina sarebbe vuota.
  // `data-giorno-quale`, non `data-giorno`: quello e' il numero del giorno
  // nella cella del calendario, che adesso sta in questa stessa pagina.
  $$('[data-giorno-quale]').forEach(b => b.onclick = () => {
    const [dove, quale] = b.dataset.giornoQuale.split(':');
    const voci = giorniPerTendina(d.trip, Math.max(d.numeri?.giorni_teorici || 0, giorniViaggio(d.trip), 30));
    const ora = b.dataset.ora || '';
    modal(`<h2>\ud83d\udcc5 Che giorno del viaggio è?</h2>
      <form id="f" class="stack" style="margin-top:12px">
        <select name="g">
          <option value=""${ora === '' ? ' selected' : ''}>nessun giorno</option>
          ${voci.map(v => `<option value="${v.giorno}"${String(v.giorno) === ora ? ' selected' : ''}>${esc(v.etichetta)}</option>`).join('')}
        </select>
        <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Va bene</button></div></form>`,
      (el, close) => {
        $('[data-x]', el).onclick = close;
        $('#f', el).onsubmit = safe(async e => {
          e.preventDefault();
          const v = $('[name=g]', el).value;
          close();
          await api(`/${dove}/${quale}/giorno`, { method: 'PUT', body: { giorno: v === '' ? null : +v } });
          rifai();
        });
      });
  });

  const fissa = $('#fissa-partenza');
  if (fissa) fissa.onclick = () => partenzaForm(id, d, rifai);

// ---- le ipotesi ----
  $('#piu-ipotesi').onclick = () => ipotesiForm(id, null, rifai);
  const ipotesiSua = n => (d.ipotesi || []).find(x => x.id === +n);

  $$('[data-ipotesi-cambia]').forEach(b => b.onclick = () => ipotesiForm(id, ipotesiSua(b.dataset.ipotesiCambia), rifai));
  $$('[data-diario]').forEach(b => b.onclick = () => diarioForm(ipotesiSua(b.dataset.diario), rifai));

  $$('[data-ipotesi-stato]').forEach(b => b.onclick = safe(async () => {
    // In ballo → scelta → scartata → in ballo: un giro, non un menu
    const giro = { aperta: 'scelta', scelta: 'scartata', scartata: 'aperta' };
    const sua = ipotesiSua(b.dataset.ipotesiStato);
    await api('/ipotesi/' + sua.id, { method: 'PUT', body: { stato: giro[sua.stato] || 'aperta' } });
    rifai();
  }));

  $$('[data-ipotesi-mappa]').forEach(b => b.onclick = safe(async () => {
    const [iid, dentro] = b.dataset.ipotesiMappa.split(':');
    const r = await mentreLavora(b, () =>
      api(`/ipotesi/${iid}/in-mappa`, { method: 'PUT', body: { dentro: dentro === '1' } }));
    toast(r.dentro
      ? `In mappa: ${r.tappe} tapp${r.tappe === 1 ? 'a' : 'e'}${r.soste ? ` e ${r.soste} sost${r.soste === 1 ? 'a' : 'e'}` : ''}, coi loro giorni. Ora fa il totale del viaggio.`
        + (r.senza_posto ? ` ${r.senza_posto} post${r.senza_posto === 1 ? 'o' : 'i'} ${r.senza_posto === 1 ? 'non ha' : 'non hanno'} coordinate: ${r.senza_posto === 1 ? 'resta' : 'restano'} fuori dalla mappa.` : '')
        + ((r.uscite || []).length ? ` È uscita dalla mappa ${r.uscite.join(' e ')}: in mappa ci sta una direzione per volta.` : '')
      : 'Tolta dalla mappa: l’ipotesi resta, coi suoi giorni e il suo conto');
    rifai();
  }));

  $$('[data-ipotesi-togli]').forEach(b => b.onclick = safe(async () => {
    const sua = ipotesiSua(b.dataset.ipotesiTogli);
    const g = (sua.giorni || []).length;
    if (!await confirmDlg(`Togliere l’ipotesi «${sua.nome || sua.destinazione}»?`,
      `${g ? `Si portano via i suoi ${g} giorn${g === 1 ? 'o' : 'i'}` : 'Non ha ancora giorni'}${sua.in_mappa ? ' e le tappe che aveva messo in mappa' : ''}. Le strade tornano fra quelle libere: una strada vale anche per un’altra direzione.`,
      'Togli l’ipotesi')) return;
    await api('/ipotesi/' + sua.id, { method: 'DELETE' });
    rifai();
  }));

  // ---- i giorni ----
  $$('.calendario [data-giorno]').forEach(b => b.onclick = safe(async () => {
    // Prima la lavagna, poi il popup: la richiesta al server se la prende
    // comoda, e il filtro deve essere gia' a posto quando si chiude il popup e
    // si torna alla pagina.
    lavagnaSulGiorno(+b.dataset.giorno);
    // Il popup legge spese, giornate e percorsi: roba che sta nel viaggio,
    // non nella pianificazione. Se lo aprissimo con quello che abbiamo qui
    // direbbe «nessuna spesa» dove le spese non le abbiamo nemmeno chieste.
    const pieno = await api('/trips/' + id);
    apriGiorno(+b.dataset.giorno, giorniDelViaggio(pieno.trip, pieno.legs, pieno.soste || []), pieno);
  }));
  $$('[data-giorno-piu]').forEach(b => b.onclick = () => giornoForm(+b.dataset.giornoPiu, null, rifai));
  const giornoSuo = n => (d.ipotesi || []).flatMap(i => i.giorni || []).find(g => g.id === +n);
  $$('[data-giorno-cambia]').forEach(b => b.onclick = () => giornoForm(null, giornoSuo(b.dataset.giornoCambia), rifai));
  $$('[data-giorno-togli]').forEach(b => b.onclick = safe(async () => {
    const g = giornoSuo(b.dataset.giornoTogli);
    if (!await confirmDlg(`Togliere il giorno ${g.numero}?`,
      'I giorni dopo scalano di uno. Le strade di questo giorno tornano fra quelle libere.', 'Togli il giorno')) return;
    await api('/giorni/' + g.id, { method: 'DELETE' });
    rifai();
  }));

  // ---- una strada dentro o fuori da un giorno ----
  $$('[data-strada-dentro]').forEach(sel => sel.onchange = safe(async () => {
    const v = sel.value;
    const gid = +sel.dataset.stradaDentro;
    sel.value = '';
    if (!v) return;
    if (v === 'nuova') return stradaForm(id, rifai, gid);
    await api(`/percorsi/${v}/in-giorno`, { method: 'PUT', body: { giorno_id: gid } });
    rifai();
  }));
  // ---- un posto dentro o fuori da un giorno ----
  $$('[data-posto-dentro]').forEach(sel => sel.onchange = safe(async () => {
    const v = sel.value;
    const gid = +sel.dataset.postoDentro;
    sel.value = '';
    if (!v) return;
    if (v === 'nuova') return propostaForm(id, null, async nuovo => {
      // Nato dentro un giorno, resta in quel giorno
      if (nuovo?.id) await api(`/proposte/${nuovo.id}/in-giorno`, { method: 'PUT', body: { giorno_id: gid } });
      rifai();
    });
    await api(`/proposte/${v}/in-giorno`, { method: 'PUT', body: { giorno_id: gid } });
    rifai();
  }));
  $$('[data-posto-fuori]').forEach(b => b.onclick = safe(async () => {
    await api(`/proposte/${b.dataset.postoFuori}/in-giorno`, { method: 'PUT', body: { giorno_id: null } });
    rifai();
  }));

  $$('[data-strada-fuori]').forEach(b => b.onclick = safe(async () => {
    await api(`/percorsi/${b.dataset.stradaFuori}/in-giorno`, { method: 'PUT', body: { giorno_id: null } });
    rifai();
  }));

    const cestino = $('#togli-viaggio');
  if (cestino) cestino.onclick = safe(() => eliminaPianificato({
    ...d.trip,
    proposti: (d.proposte || []).length,
    strade: (d.percorsi || []).length,
    tappe: (d.legs || []).length,
    cose: (d.liste || []).filter(x => !x.fatta).length,
    ipotesi: d.budget?.totale,
  }, () => { location.hash = '#/pianificati'; }));
}



// ---------- Geocoder autocomplete ----------
function geoInput(input, onPick) {
  let box, timer;
  const wrap = input.parentElement; wrap.classList.add('rel');
  const close = () => { box?.remove(); box = null; };
  input.addEventListener('input', () => {
    clearTimeout(timer); input.dataset.lat = ''; onPick(null);
    const v = input.value.trim(); if (v.length < 3) return close();
    timer = setTimeout(async () => {
      let res = []; try { res = await api('/geocode?q=' + encodeURIComponent(v)); } catch { }
      close(); if (!res.length) return;
      box = document.createElement('div'); box.className = 'suggest';
      box.innerHTML = res.map((r, i) => `<div data-i="${i}">📍 ${esc(r.name)}</div>`).join('');
      box.onclick = e => { const i = e.target.closest('[data-i]')?.dataset.i; if (i == null) return; const r = res[i]; input.value = r.name; onPick(r); close(); };
      wrap.appendChild(box);
    }, 350);
  });
  input.addEventListener('blur', () => setTimeout(close, 200));
}

// ---------- Layout ----------
// La scarpa del menu e' disegnata, non un'emoji: un'emoji il colore ce l'ha
// gia' dentro e non si cambia. Cosi' invece ogni atleta ha la sua, e i due
// elenchi si distinguono prima di leggere il nome.
const ICO_SCARPA = colore => `<svg viewBox="1.5 6.6 21.4 12.8" fill="none" stroke="${colore}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">`
  + '<path d="M3 16.8v-4.3h3.4l1.9-3 2.6 1.4-1 1.9 4.7 2 3.5 1c.9.3 1.4.9 1.4 1.7v.3H3z"/><path d="M2.4 17.8h19.1"/></svg>';
// I colori di casa sono scelti; chi arrivasse dopo pesca dalla tavolozza in ordine
const COLORI_ATLETA = { metz: 'var(--c6)', cate: 'var(--c5)' };
const coloreAtleta = (nome, i) => COLORI_ATLETA[String(nome || '').trim().toLowerCase()]
  || ['var(--c3)', 'var(--c4)', 'var(--c7)', 'var(--c10)'][i % 4];

// Il menu ha una voce di allenamenti per atleta: con due persone in casa servono
// due elenchi distinti, e le copie di uno stesso giro non devono mescolarsi.
//
// La quarta casella, dove c'e', e' il **nome corto**: quello che va nella barra
// in basso del telefono, dove di lettere ce ne stanno poche. «Allenamenti Metz»
// e «Allenamenti Cate» sono le due voci piu' lunghe di sette e mandavano la
// barra a scorrere di lato: le altre cinque restavano fuori dallo schermo, e
// per arrivare a «Impostazioni» bisognava sapere che la barra si trascina.
// Nella colonna del computer lo spazio c'e' e il nome lungo resta: accorciarlo
// anche li' sarebbe pagare per un problema che li' non c'e'.
const nav = () => [
  ['#/', '🚐', 'Viaggi'],
  // I viaggi da fare e quelli fatti sono due stanze diverse: in una si decide,
  // nell'altra si ricorda
  ['#/pianificati', '🧭', 'Pianificati'],
  ...atleti.map((a, i) => [`#/allenamenti/${a.id}`, ICO_SCARPA(coloreAtleta(a.name, i)), `Allenamenti ${a.name}`, `All.${a.name}`]),
  ['#/cruscotto', '🎛️', 'Cruscotto'],
  ['#/riepiloghi', '📊', 'Riepiloghi'],
  ['#/impostazioni', '⚙️', 'Impostazioni'],
];
// `dove` e' il titolo da scrivere nella fascia in cima quando la sezione da
// sola non basta: dentro un viaggio «Viaggi» dice meno del nome del viaggio.
// Omesso, si usa il nome della sezione.
function layout(content, dove = null) {
  const h = location.hash || '#/';
  const active = x => (x === '#/' ? (h === '#/' || h.startsWith('#/trip')) : h.startsWith(x)) ? 'active' : '';
  const barra = corto => nav().map(([href, ico, l, c]) => `<a href="${href}" class="${active(href)}"><span class="ico">${ico}</span>${esc(corto && c ? c : l)}</a>`).join('');
  // In cima resta scritto dove sei, anche a meta' pagina. Le pagine sono
  // lunghe e il titolo scorre via dopo due dita: sul telefono la barra delle
  // sezioni sta in **basso** e mostra icone, sul computer la colonna di
  // sinistra ce l'ha ma e' fuori da dove stai guardando.
  //
  // Il nome viene da `nav()`, che e' gia' l'elenco delle sezioni: scriverlo
  // una seconda volta vorrebbe dire che un giorno i due diranno cose diverse.
  const qui = nav().find(([href]) => active(href)) || nav()[0];
  const fascia = `<div class="dove"><span class="ico">${qui[1]}</span>${esc(dove || qui[2])}</div>`;
  return `<aside class="sidebar"><div class="brand"><img src="icon.svg?v=2" alt="">Camper</div><nav class="nav">${barra(false)}</nav><div class="user">${esc(user.name)}<br><a href="#" data-logout>Esci</a></div></aside>
  <main>${fascia}${content}</main><nav class="tabbar">${barra(true)}</nav>`;
}

// ---------- Auth ----------
function viewAuth(setup) {
  const app = $('#app');
  let mode = setup ? 'register' : 'login';
  const draw = () => {
    app.innerHTML = `<div class="auth stack"><div class="brand" style="justify-content:center;font-size:22px"><img src="icon.svg?v=2" alt="" style="width:44px;height:44px">Camper · Viaggi</div>
    <div class="card stack">
      <h2>${mode === 'login' ? 'Accedi' : setup ? 'Crea l\'amministratore' : 'Registrati con invito'}</h2>
      ${setup ? '<p class="muted small">Primo avvio: questo account sarà l\'amministratore che autorizza gli altri.</p>' : ''}
      <form id="f" class="stack">
        ${mode === 'register' ? '<div><label class="f">Nome</label><input name="name" required autocomplete="name"></div>' : ''}
        <div><label class="f">Email</label><input name="email" type="email" required autocomplete="email"></div>
        <div><label class="f">Password</label><input name="password" type="password" required minlength="8" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></div>
        ${mode === 'register' && !setup ? '<div><label class="f">Codice invito</label><input name="invite" required style="text-transform:uppercase" autocomplete="off"></div>' : ''}
        <button class="btn primary" style="width:100%">${mode === 'login' ? 'Entra' : 'Crea account'}</button>
      </form>
      ${setup ? '' : `<a href="#" id="sw" class="small">${mode === 'login' ? 'Hai un codice invito? Registrati' : 'Hai già un account? Accedi'}</a>`}
    </div></div>`;
    $('#sw')?.addEventListener('click', e => { e.preventDefault(); mode = mode === 'login' ? 'register' : 'login'; draw(); });
    $('#f').onsubmit = safe(async e => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      const r = await api(mode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body });
      if (r.pending) { app.innerHTML = `<div class="auth"><div class="card stack"><h2>In attesa di autorizzazione</h2><p>L'amministratore deve approvare il tuo account. Riprova più tardi.</p><button class="btn" onclick="location.reload()">Ricarica</button></div></div>`; return; }
      user = r.user; settings = await api('/settings'); assorbiCategorieSue(); render();
    });
  };
  draw();
}

// ---------- Viaggi ----------
// I viaggi nati dalla divisione automatica si chiamano «3 ago\u201311 ago 2026 \u00b7
// Alpago \u00b7 Tambre»: le date stanno gia' nel titolo e vengono ripetute sotto.
// Qui si mostra il solo nome, senza toccare il titolo in archivio: chi l'ha
// scritto a mano lo rivede com'e'.
const MESI_TITOLO = 'gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic';
const nomeViaggio = t => {
  const titolo = String(t?.title || '').trim();
  const senzaDate = titolo.replace(new RegExp(`^\\d{1,2}\\s*(${MESI_TITOLO})?\\s*(\\u2013|-|\\u2192)?\\s*\\d{0,2}\\s*(${MESI_TITOLO})?\\s*\\d{4}\\s*\\u00b7\\s*`, 'i'), '').trim();
  return senzaDate || titolo;
};

// Le date di un viaggio: si toccano e si cambiano, come il titolo si tocca e si
// rinomina. Compaiono in piu' posti, e in tutti fanno la stessa cosa.
const dateViaggio = t => `${fdate(t.start_date)}${t.end_date ? ' \u2192 ' + fdate(t.end_date) : ''}`;
// Le date si portano dietro i propri valori: cosi' il gestore del clic, che sta
// sul documento e vale ovunque, non deve andare a cercarle da nessuna parte
const dateCliccabili = t => `<span class="data-viaggio" data-date="${t.id}" data-da="${t.start_date ? iso(t.start_date) : ''}" data-a="${t.end_date ? iso(t.end_date) : ''}" title="Tocca per cambiare le date">${dateViaggio(t)}</span>`;
function dateForm(trip, dopo) {
  modal(`<h2>Date del viaggio</h2><p class="small muted">Gli allenamenti che cadono in queste date si agganciano da soli al viaggio.</p>
    <form id="f" class="stack" style="margin-top:12px">
      <div class="form-grid"><div><label class="f">Inizio</label><input type="date" name="start_date" value="${trip.start_date ? iso(trip.start_date) : ''}"></div>
        <div><label class="f">Fine</label><input type="date" name="end_date" value="${trip.end_date ? iso(trip.end_date) : ''}"></div></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div></form>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.target));
        if (d.end_date && d.start_date && d.end_date < d.start_date) return toast('La fine viene prima dell\u2019inizio', true);
        await api('/trips/' + trip.id, { method: 'PUT', body: { start_date: d.start_date || null, end_date: d.end_date || null } });
        close(); toast('Date aggiornate'); (dopo || render)();
      });
    });
}

// La durata in giorni: la prima e l'ultima giornata contano tutt'e due, perche'
// un viaggio che parte e torna lo stesso giorno e' comunque un giorno.
// Un viaggio pianificato entra nei totali solo dal giorno in cui parte: prima
// le sue tappe sono teoriche. Senza data di partenza non matura mai -- non si
// sa quando quei km diventano veri, e sceglierla noi sarebbe inventarla.
//
// Dal 22/12/2026 questa regola riguarda i **viaggi**, non le righe: i riquadri
// «Viaggi» e «Giorni in viaggio», che non si possono spezzare a meta'. I
// chilometri e le spese maturano riga per riga, in SQL
// (`src/lib/viaggi-maturi.js`), e la pagina li riceve gia' maturi.
const pianificatoMaturo = (stato, da, oggi) => {
  if (stato !== 'bozza') return true;
  return !!da && da <= oggi;
};

// I quattro riquadri di «I tuoi viaggi», e quello che e' rimasto fuori.
//
// Nella stessa fila convivono due misure diverse. «Viaggi» e «Giorni in
// viaggio» contano **viaggi**: un viaggio e' uno o nessuno, non mezzo, e la
// regola resta quella della partenza. «Km in camper» e «Spesa totale» contano
// **righe**, e quei numeri arrivano gia' maturi dal database.
//
// Qui si sommano e basta: rifare il confronto delle date nel browser darebbe,
// a cavallo della mezzanotte, un numero diverso da quello del database -- il
// telefono sta in Italia e Postgres su Railway, e non sono lo stesso giorno.
// Cosi' la riga «cosa e' rimasto fuori» e il riquadro non possono smentirsi.
const totaliDeiRiquadri = (viaggi, oggi) => {
  const lista = Array.isArray(viaggi) ? viaggi : [];
  const somma = f => lista.reduce((a, t) => a + (+f(t) || 0), 0);
  const uno = (x, n) => +x.toFixed(n);
  const fatti = lista.filter(t => pianificatoMaturo(t.status, t.start_date ? iso(t.start_date) : null, oggi));
  const km = somma(t => t.km_maturi), spesa = somma(t => t.total_maturo);
  const strada = somma(t => t.strada_matura);
  return {
    viaggi: fatti.length,
    giorni: fatti.reduce((a, t) => a + giorniViaggio(t), 0),
    km: uno(km, 1),
    km_fuori: uno(somma(t => t.km) - km, 1),
    // Una tappa senza data non e' «un giorno che deve arrivare», e' «un giorno
    // che non si sa»: va detto con parole diverse. Il numero lo conta il
    // database come gli altri -- contarlo qui dalla data di partenza del
    // **viaggio** rispondeva a un'altra domanda, e sul vero rispondeva
    // all'incontrario: un viaggio con la partenza fissata e le tappe ancora da
    // datare finiva sotto «entrano da soli, ognuno il giorno suo».
    km_senza_data: uno(somma(t => t.km_senza_data), 1),
    spesa: uno(spesa, 2),
    spesa_fuori: uno(somma(t => t.total) - spesa, 2),
    al_km: km ? strada / km : null,
  };
};

// I giorni di un viaggio, da mettere in una tendina. Il numero da solo non
// dice niente - per sapere che giorno fosse il 13 bisognava contare a mano
// dalla partenza - e la data da sola non si lega alle soste, che vanno a
// numero. Vanno insieme.
//
// La data si fa sommando giorni a **mezzogiorno UTC** della partenza, come in
// src/lib/giorni.js: sommando a mezzanotte locale, la notte in cui scatta
// l'ora legale sparisce un giorno e tutti quelli dopo scalano di uno.
const giorniPerTendina = (trip, quanti) => {
  const n = Math.max(+quanti || 0, 1);
  const parte = trip && trip.start_date ? new Date(iso(trip.start_date) + 'T12:00:00Z') : null;
  return Array.from({ length: n }, (_, k) => {
    const giorno = k + 1;
    if (!parte) return { giorno, etichetta: `giorno ${giorno}` };
    return { giorno, etichetta: `giorno ${giorno} \u00b7 ${fdate(iso(new Date(parte.getTime() + k * 86400000)))}` };
  });
};

const giorniViaggio = t => {
  if (!t.start_date) return 0;
  // Un viaggio in corso che non ha ancora una data di rientro dura da quando
  // e' partito a oggi: contarlo un giorno solo direbbe che in una settimana di
  // vacanza si sono spesi settecento euro al giorno
  const oggi = iso(new Date());
  const fine = t.end_date || (t.status === 'open' && iso(t.start_date) <= oggi ? oggi : t.start_date);
  const da = new Date(iso(t.start_date)), a = new Date(iso(fine));
  const g = Math.round((a - da) / 86400000) + 1;
  return g > 0 && g < 4000 ? g : 0;
};

// La forma dell'itinerario disegnata dai punti delle tappe: fa da copertina
// finche' il viaggio non ha foto. Le longitudini si stringono verso i poli,
// altrimenti alle nostre latitudini ogni percorso sembrerebbe piu' largo di
// quanto e'.
function rottaSvg(punti) {
  const p = (punti || []).filter(x => Number.isFinite(x?.[0]) && Number.isFinite(x?.[1]));
  if (p.length < 2) return '';
  const k = Math.cos(p.reduce((a, x) => a + x[0], 0) / p.length * Math.PI / 180) || 1;
  const xs = p.map(x => x[1] * k), ys = p.map(x => -x[0]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const L = 100, A = 56, orlo = 12;
  const larg = x1 - x0, alt = y1 - y0;
  if (!(larg > 1e-9) && !(alt > 1e-9)) return '';
  const s = Math.min((L - orlo * 2) / (larg || 1e-9), (A - orlo * 2) / (alt || 1e-9));
  const dx = (L - larg * s) / 2, dy = (A - alt * s) / 2;
  const q = xs.map((x, i) => [+((x - x0) * s + dx).toFixed(1), +((ys[i] - y0) * s + dy).toFixed(1)]);
  return `<svg class="rotta" viewBox="0 0 ${L} ${A}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <polyline points="${q.map(a => a.join(',')).join(' ')}"/>
    <circle class="via" cx="${q[0][0]}" cy="${q[0][1]}" r="2.4"/>
    <circle class="meta" cx="${q[q.length - 1][0]}" cy="${q[q.length - 1][1]}" r="2.4"/></svg>`;
}

// L'itinerario in una riga sola. Il rientro a casa non si scrive: in un giro che
// parte e torna dallo stesso posto quel nome sta gia' in testa, e lo spazio serve
// ai posti dove si e' stati davvero. Se restano troppi nomi, si tengono i due
// capi e in mezzo si dice quanti se ne saltano.
const itinerario = mete => {
  if (!mete?.length) return '';
  const andata = mete.length > 2 && mete[0] === mete[mete.length - 1] ? mete.slice(0, -1) : mete;
  const m = andata.length > 4 ? [andata[0], `+${andata.length - 2} mete`, andata[andata.length - 1]] : andata;
  return `<div class="itinerario" title="${esc(mete.join(' \u2192 '))}">${m.map(esc).join(' <i>\u2192</i> ')}</div>`;
};

async function viewTrips() {
  const trips = await api('/trips');
  const open = trips.filter(t => t.status === 'open');
  const bozze = trips.filter(t => t.status === 'bozza');
  const closed = trips.filter(t => t.status !== 'open' && t.status !== 'bozza');
  const card = t => {
    const g = giorniViaggio(t);
    return `<a class="viaggio${t.status === 'open' ? ' in-corso' : ''}" href="#/trip/${t.id}">
      <div class="copertina">${t.cover ? `<img src="/uploads/${esc(t.cover)}" loading="lazy" alt="" style="${stileRitaglio(t.cover_crop)}" data-grande="/uploads/${esc(t.cover)}" data-didascalia="${esc(nomeViaggio(t))}" title="Tocca la foto per ingrandirla">` : rottaSvg(t.rotta) || '<span class="senza">🚐</span>'}
        <span class="badge ${t.status}">${nomeStato(t)}</span>${t.cover_id ? `<button class="ritaglia" data-ritaglia-cover="${t.cover_id}" data-file="${esc(t.cover)}" title="Scegli che parte della foto si vede">\u2702\ufe0f</button>` : ''}</div>
      <div class="corpo">
        <div class="title">${esc(nomeViaggio(t))}</div>
        <div class="meta">${dateCliccabili(t)}${g ? ` · ${g} giorn${g === 1 ? 'o' : 'i'}` : ''}</div>
        ${itinerario(t.mete)}
        <div class="numeri">
          <span title="Km in camper">🛣️ ${num(t.km, 0)}</span>
          <span title="${t.n_legs === 1 ? 'Una tappa' : t.n_legs + ' tappe'}">📍 ${t.n_legs}</span>
          ${t.n_photos ? `<span title="Foto">📷 ${t.n_photos}</span>` : ''}
          ${t.n_workouts ? `<span title="Allenamenti">🥾 ${t.n_workouts}</span>` : ''}
          <b>${eur(t.total)}</b></div></div></a>`;
  };
  // I viaggi conclusi si raggruppano per anno: quando saranno tanti, l'anno e'
  // il primo appiglio per ritrovare quello che si sta cercando
  const perAnno = new Map();
  closed.forEach(t => {
    const anno = (t.start_date || t.created_at || '').slice(0, 4) || '—';
    if (!perAnno.has(anno)) perAnno.set(anno, []);
    perAnno.get(anno).push(t);
  });
  // I riquadri contano quel che si e' gia' fatto e gia' pagato, riga per riga:
  // una tappa dal giorno in cui e' datata, una spesa dalla data che porta. Una
  // caparra pagata a dicembre e' uscita a dicembre, e nasconderla sbaglierebbe
  // dalla parte che rassicura; i chilometri di maggio aspettano maggio.
  const tot = totaliDeiRiquadri(trips, iso(new Date()));
  // Quello che manca va detto, non lasciato indovinare: un totale che tace
  // quello che ha escluso e' un totale di cui non ci si puo' fidare.
  const fuori = !tot.km_fuori && !tot.spesa_fuori ? '' : `<div class="small muted" style="margin:-10px 0 18px">\u{1F557} Non ancora nei totali: ${[
    tot.km_fuori ? num(tot.km_fuori, 0) + ' km' : '',
    tot.spesa_fuori ? eur(tot.spesa_fuori) : '',
  ].filter(Boolean).join(' e ')} di viaggi che devono ancora arrivare: entrano da soli, ognuno il giorno suo.${
    tot.km_senza_data ? ` Di quei chilometri ${num(tot.km_senza_data, 0)} sono di tappe che una data non ce l\u2019hanno, e quelle non entreranno da sole: aspettano che tu dica quando.` : ''}</div>`;
  $('#app').innerHTML = layout(`
    <div class="row between" style="margin-bottom:16px"><h1>I tuoi viaggi</h1><div class="row"><button class="btn" id="carlock">📡 Importa CarLock</button><button class="btn primary" id="new">＋ Nuovo viaggio</button></div></div>
    <div class="tiles" style="margin-bottom:18px">
      <div class="tile accent"><div class="label">Viaggi</div><div class="value">${tot.viaggi}</div><div class="sub">${open.length ? open.length + ' in corso' : 'nessuno in corso'}</div></div>
      <div class="tile"><div class="label">Giorni in viaggio</div><div class="value">${num(tot.giorni, 0)}</div><div class="sub">${tot.viaggi ? num(tot.giorni / tot.viaggi, 1) + ' a viaggio' : ''}</div></div>
      <div class="tile"><div class="label">Km in camper</div><div class="value">${num(tot.km, 0)}</div><div class="sub">~${num(tot.km / (settings.vehicle?.km_per_liter || 10), 0)} litri</div></div>
      <div class="tile"><div class="label">Spesa totale</div><div class="value">${eur(tot.spesa)}</div><div class="sub" title="Gasolio e pedaggi divisi per i chilometri fatti in camper">${tot.al_km != null ? eur(tot.al_km) + '/km di strada' : ''}</div></div>
    </div>
    ${fuori}
    ${open.length ? `<div class="section"><div class="anno">In corso</div><div class="viaggi">${open.map(card).join('')}</div></div>` : ''}
    ${bozze.length ? `<div class="section"><a class="anno come-link" href="#/pianificati">\ud83e\udded ${bozze.length} viagg${bozze.length === 1 ? 'io che stiamo preparando' : 'i che stiamo preparando'} \u00b7 <span>stanno di l\u00e0, in Pianificati</span></a></div>` : ''}
    ${closed.length
      ? [...perAnno.entries()].map(([anno, lista]) => `<div class="section"><div class="anno">${esc(anno)} · <span>${lista.length} viagg${lista.length === 1 ? 'io' : 'i'}</span></div><div class="viaggi">${lista.map(card).join('')}</div></div>`).join('')
      : open.length ? '' : '<div class="card"><div class="empty">Nessun viaggio.<br>Crea il primo e aggiungi le tappe: distanze, gasolio e pedaggi si calcolano da soli.</div></div>'}`);
  $('#new').onclick = () => tripForm();
  $('#carlock').onclick = () => carlockImport(null, open);
  // Le forbici sulla copertina: l'inquadratura si sceglie dove la si vede
  $('main')?.addEventListener('click', safe(e => {
    const b = e.target.closest('[data-ritaglia-cover]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const t = trips.find(x => x.cover_id === +b.dataset.ritagliaCover);
    if (t) ritagliaFoto({ id: t.cover_id, filename: t.cover, crop: t.cover_crop }, render);
  }));
}

// Dalla stanza dei pianificati un viaggio nasce gia' «da organizzare»: e' il
// motivo per cui si e' entrati di la'
function tripForm(t = null, opz = {}) {
  const v = settings.vehicle || {};
  // Il percorso si disegna solo alla nascita del viaggio: dopo, le tappe si
  // modificano una per una, che e' piu' preciso che rifare tutto
  const punti = { partenza: null, arrivo: null, tappe: [] };
  let varianti = [], scelta = null, mappa = null;
  const sezionePercorso = t ? '' : `
    <div class="card" style="padding:12px;margin-top:4px">
      <div class="row between"><b class="small">\ud83d\uddfa\ufe0f Percorso</b><span class="small muted">facoltativo</span></div>
      <div class="row" style="gap:6px;align-items:flex-end;margin-top:8px">
        <div class="grow"><label class="f">Arrivi da Google Maps</label><input id="p-link" placeholder="Incolla qui il link delle indicazioni" autocomplete="off"></div>
        <button type="button" class="btn sm" id="p-incolla" title="Prendi quello che hai copiato">\ud83d\udccb Incolla</button></div>
      <div class="row between small" style="margin-top:4px"><a class="btn sm" href="https://www.google.com/maps" target="_blank" rel="noopener">\ud83d\uddfa\ufe0f Apri Google Maps</a><span class="muted" id="p-esito-link"></span></div>
      <div style="margin-top:8px"><label class="f">Si parte da</label><input id="p-da" placeholder="Cerca citt\u00e0 o luogo\u2026" autocomplete="off"></div>
      <div id="p-tappe" style="margin-top:8px"></div>
      <button type="button" class="btn sm" id="p-piu" style="margin-top:8px">\uff0b Tappa intermedia</button>
      <div style="margin-top:8px"><label class="f">Si arriva a</label><input id="p-a" placeholder="Cerca citt\u00e0 o luogo\u2026" autocomplete="off"></div>
      <button type="button" class="btn primary sm" id="p-calcola" style="margin-top:10px">Calcola il percorso</button>
      <div id="p-esiti" style="margin-top:10px"></div>
      <div id="p-mappa" class="map sm" style="display:none;margin-top:10px"></div>
    </div>`;
  modal(`<h2>${t ? 'Modifica viaggio' : 'Nuovo viaggio'}</h2><form id="f" class="stack" style="margin-top:14px">
    <div><label class="f">Titolo</label><input name="title" required value="${esc(t?.title || '')}" placeholder="Es. Giro della Puglia"></div>
    <div class="form-grid"><div><label class="f">Inizio</label><input type="date" name="start_date" value="${t?.start_date ? iso(t.start_date) : today()}"></div><div><label class="f">Fine</label><input type="date" name="end_date" value="${t?.end_date ? iso(t.end_date) : ''}"></div></div>
    ${t ? '' : `<label class="riga-scelta"><input type="checkbox" name="stato" value="bozza" ${opz.bozza ? 'checked' : ''}> \ud83e\uddf0 Ancora da organizzare
      <span class="small muted">Finisce fra i viaggi in costruzione: ci si mette dentro il materiale, e quando si parte basta un tocco.</span></label>`}
    <div class="form-grid"><div><label class="f">Prezzo gasolio \u20ac/l</label><input type="number" step="0.001" name="fuel_price" value="${t?.fuel_price ?? v.fuel_price ?? 1.75}"></div><div><label class="f">Consumo km/l</label><input type="number" step="0.1" name="km_per_liter" value="${t?.km_per_liter ?? v.km_per_liter ?? 10}"></div></div>
    <div><label class="f">Il mio cambio</label>
      <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
        <span class="small muted">1</span>${scegliValuta('cambio_mio_valuta', t?.cambio_mio_valuta, { senzaEuro: true })}
        <span class="small muted">=</span><input class="w-sm" type="text" inputmode="decimal" name="cambio_mio" value="${t?.cambio_mio ?? ''}" placeholder="Es. 1,16">
        <span class="small muted">\u20ac, del</span><input type="date" name="cambio_mio_data" value="${t?.cambio_mio_data ? iso(t.cambio_mio_data) : ''}"></div>
      <div class="small muted" style="margin-top:4px">Vuoto, i conti usano il cambio della Banca Centrale Europea. Pieno, usano il tuo: quello a cui hai comprato i contanti.</div></div>
    ${sezionePercorso}
    <div><label class="f">Note</label><textarea name="notes" rows="2">${esc(t?.notes || '')}</textarea></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">${t ? 'Salva' : 'Crea'}</button></div></form>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      if (!t) {
        geoInput($('#p-da', el), r => punti.partenza = r);
        geoInput($('#p-a', el), r => punti.arrivo = r);
        const disegnaTappe = () => {
          $('#p-tappe', el).innerHTML = punti.tappe.map((p, i) => `<div class="row" style="gap:6px;margin-top:8px;align-items:flex-end">
            <div class="grow"><label class="f">Passando per</label><input class="p-tappa" data-i="${i}" value="${esc(p?.name || '')}" placeholder="Cerca citt\u00e0 o luogo\u2026" autocomplete="off"></div>
            <button type="button" class="btn ghost danger icon" data-rm="${i}" title="Togli">\ud83d\uddd1</button></div>`).join('');
          $$('.p-tappa', el).forEach(inp => geoInput(inp, r => { punti.tappe[+inp.dataset.i] = r; }));
          $$('[data-rm]', el).forEach(b => b.onclick = () => { punti.tappe.splice(+b.dataset.rm, 1); disegnaTappe(); });
        };
        $('#p-piu', el).onclick = () => { punti.tappe.push(null); disegnaTappe(); };

        // Un itinerario gia' pensato su Google Maps non si riscrive a mano: si
        // incolla, e i suoi punti si sistemano da soli nei campi qui sotto.
        // Non c'e' un tasto «leggi»: con un collegamento incollato non si puo'
        // fare altro che leggerlo.
        const campoLink = $('#p-link', el), esitoLink = $('#p-esito-link', el);
        let lettoOra = '';
        const leggiLink = safe(async testo => {
          const link = linkNelTesto(testo) || String(testo || '').trim();
          if (!link || link === lettoOra) return;
          lettoOra = link;
          esitoLink.textContent = 'leggo\u2026';
          let r;
          try { r = await api('/maps/percorso', { method: 'POST', body: { url: link } }); }
          catch (e) { esitoLink.textContent = e.message; return; }
          if (r.punti.length < 2) { esitoLink.textContent = 'In quel collegamento c\u2019\u00e8 un punto solo'; return; }
          punti.partenza = r.punti[0];
          punti.arrivo = r.punti[r.punti.length - 1];
          punti.tappe = r.punti.slice(1, -1);
          $('#p-da', el).value = punti.partenza.name;
          $('#p-a', el).value = punti.arrivo.name;
          disegnaTappe();
          esitoLink.innerHTML = `<b>${r.punti.length} punti</b>${r.non_trovati.length ? ` \u00b7 non riconosciuti: ${esc(r.non_trovati.join(', '))}` : ''}`;
          $('#p-calcola', el).click();
        });
        campoLink.addEventListener('paste', () => setTimeout(() => leggiLink(campoLink.value), 0));
        let attesaLink;
        campoLink.addEventListener('input', () => { clearTimeout(attesaLink); attesaLink = setTimeout(() => leggiLink(campoLink.value), 700); });
        $('#p-incolla', el).onclick = safe(async () => {
          let testo = '';
          try { testo = await navigator.clipboard.readText(); }
          catch { return toast('Il browser non mi lascia leggere gli appunti: incolla nel campo con \u2318V', true); }
          campoLink.value = linkNelTesto(testo) || testo.trim();
          leggiLink(campoLink.value);
        });

        const mostraScelta = () => {
          $$('[data-variante]', el).forEach(c => c.classList.toggle('scelto', c.dataset.variante === scelta?.chiave));
          const tracce = (scelta?.tratte || []).flatMap(x => x.geometry || []);
          const m = $('#p-mappa', el);
          if (!tracce.length) { m.style.display = 'none'; return; }
          m.style.display = 'block';
          if (!mappa) mappa = makeMap(m, { simple: true });
          else mappa.eachLayer(l => l instanceof L.Polyline && mappa.removeLayer(l));
          mappa.invalidateSize();
          mappa.fitBounds(L.polyline(tracce, { color: '#0f766e', weight: 4 }).addTo(mappa).getBounds(), { padding: [10, 10] });
        };

        $('#p-calcola', el).onclick = safe(async () => {
          const lista = [punti.partenza, ...punti.tappe, punti.arrivo].filter(p => p?.lat);
          if (lista.length < 2) return toast('Scegli partenza e arrivo dai suggerimenti', true);
          $('#p-esiti', el).innerHTML = '<span class="small muted">Calcolo\u2026</span>';
          const fd = new FormData($('#f', el));
          const r = await api('/route/opzioni', { method: 'POST', body: { punti: lista, km_per_liter: fd.get('km_per_liter'), fuel_price: fd.get('fuel_price') } });
          varianti = r.varianti; scelta = varianti[0] || null;
          $('#p-esiti', el).innerHTML = varianti.map(x => `<div class="variante" data-variante="${x.chiave}">
              <div class="row between"><b>${esc(x.nome)}</b><b>${num(x.distance_km)} km</b></div>
              <div class="small muted">${dur(x.duration_min * 60)} di guida \u00b7 ${num(x.litri)} l \u00b7 <b>${eur(x.gasolio)}</b> di gasolio${x.stimato ? ' \u00b7 \u26a0\ufe0f distanza stimata' : ''}</div>
              <div class="small" style="margin-top:4px"><a class="btn sm" href="${mapsPerVariante(lista[0], lista[lista.length - 1], x, lista.slice(1, -1))}" target="_blank" rel="noopener" onclick="event.stopPropagation()">\ud83d\uddfa\ufe0f Vedi su Google Maps</a></div>
              ${x.pedaggio_km == null ? '' : x.pedaggio_km > 0
                ? `<div class="small muted">\ud83d\udee3\ufe0f ${num(x.pedaggio_km)} km a pedaggio \u00b7 <b>${eur(x.pedaggio)}</b> stimati \u00b7 totale <b>${eur(x.gasolio + x.pedaggio)}</b></div>`
                : '<div class="small muted">\ud83d\udee3\ufe0f nessun tratto a pedaggio</div>'}
            </div>`).join('')
            + (r.pedaggi_evitabili
              ? `<p class="small muted" style="margin-top:8px">I chilometri a pedaggio sono quelli veri del percorso; il costo \u00e8 una stima a ${eur(r.toll_per_km)} al km, che cambi nelle impostazioni del mezzo. Quando arriva il conto vero, correggi la spesa e non viene pi\u00f9 ricalcolata.</p>`
              : '<p class="small muted" style="margin-top:8px">La variante senza pedaggi richiede una chiave OpenRouteService: senza, resta il solo percorso pi\u00f9 rapido.</p>');
          $$('[data-variante]', el).forEach(c => c.onclick = () => { scelta = varianti.find(x => x.chiave === c.dataset.variante); mostraScelta(); });
          mostraScelta();
        });
      }
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        if (!t && scelta) body.percorso = scelta;
        if (body.stato !== 'bozza') delete body.stato;
        const r = t ? await api('/trips/' + t.id, { method: 'PUT', body }) : await api('/trips', { method: 'POST', body });
        close();
        if (r.tappe_create) toast(`Viaggio creato con ${r.tappe_create} tappe`);
        location.hash = '#/trip/' + r.id;
        if (t) render();
      });
    });
}

// La copertina si sceglie fra tutte le foto del viaggio, comprese quelle delle
// soste: la foto buona e' dove capita, non per forza nella raccolta.
// Il ritaglio non taglia niente: dice quale rettangolo della foto si vede nella
// copertina. Il file resta intero, e l'inquadratura si rifa' quando si vuole.
// Il rettangolo ha le stesse proporzioni del riquadro della scheda, percio'
// basta allargarlo o stringerlo: quello che c'e' dentro ci finisce preciso.
const stileRitaglio = c => {
  if (!c) return '';
  if (c.w > 0 && c.h > 0) return `position:absolute;left:${(-c.x * 100 / c.w).toFixed(2)}%;top:${(-c.y * 100 / c.h).toFixed(2)}%;`
    + `width:${(100 / c.w).toFixed(2)}%;height:${(100 / c.h).toFixed(2)}%;max-width:none;object-fit:fill`;
  // Le prime inquadrature erano un punto e un ingrandimento: restano buone
  return `object-position:${+c.px}% ${+c.py}%;transform-origin:${+c.px}% ${+c.py}%;--zoom:${+c.z || 1}`;
};

const PROPORZIONE_COPERTINA = 16 / 9;
const MIN_LATO = 48;   // pixel: sotto questa misura il riquadro non si afferra piu'

// Si sceglie l'inquadratura sulla foto intera: il riquadro si sposta
// trascinandolo e si cambia di misura dagli angoli o dai lati. Le proporzioni
// restano quelle della copertina - altrimenti la foto ci entrerebbe schiacciata.
function ritagliaFoto(foto, dopo) {
  const MANIGLIE = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  modal(`<h2>Che parte si vede</h2>
    <p class="small muted">Sposta il riquadro trascinandolo, e cambialo di misura dagli angoli o dai lati: quello che resta dentro e\u2019 la copertina. La foto non viene tagliata.</p>
    <div class="ritaglio-area" id="area"><img id="rf" src="/uploads/${esc(foto.filename)}" alt="" draggable="false">
      ${['su', 'giu', 'sx', 'dx'].map(v => `<div class="velo" id="v-${v}"></div>`).join('')}
      <div class="ritaglio-box" id="box">${MANIGLIE.map(m => `<i data-maniglia="${m}" class="m-${m}"></i>`).join('')}</div></div>
    <div class="row between"><button type="button" class="btn ghost" id="rvia">Rimetti intera</button>
      <div class="row"><button type="button" class="btn" data-x>Annulla</button><button type="button" class="btn primary" id="rok">Salva</button></div></div>`,
    (el, close) => {
      const area = $('#area', el), img = $('#rf', el), riquadro = $('#box', el);
      let A = { w: 0, h: 0 }, B = { x: 0, y: 0, w: 0, h: 0 };

      // Lo spento intorno al riquadro sono quattro bande, non un'ombra larga
      // quanto lo schermo: un'ombra obbliga a tagliare quello che esce dal
      // telaio, e a farne le spese erano le maniglie di sopra e di sotto, che
      // sul bordo della foto restavano mezze fuori e non si riuscivano a prendere
      const banda = (id, x, y, w, h) => {
        const e = $(`#v-${id}`, el);
        e.style.left = `${Math.max(0, x)}px`; e.style.top = `${Math.max(0, y)}px`;
        e.style.width = `${Math.max(0, w)}px`; e.style.height = `${Math.max(0, h)}px`;
      };
      const disegna = () => {
        riquadro.style.left = `${B.x}px`; riquadro.style.top = `${B.y}px`;
        riquadro.style.width = `${B.w}px`; riquadro.style.height = `${B.h}px`;
        banda('su', 0, 0, A.w, B.y);
        banda('giu', 0, B.y + B.h, A.w, A.h - B.y - B.h);
        banda('sx', 0, B.y, B.x, B.h);
        banda('dx', B.x + B.w, B.y, A.w - B.x - B.w, B.h);
      };
      // Il riquadro resta dentro la foto e non si schiaccia: prima la misura,
      // poi la posizione
      const sistema = r => {
        r.w = Math.max(MIN_LATO, Math.min(r.w, A.w, A.h * PROPORZIONE_COPERTINA));
        r.h = r.w / PROPORZIONE_COPERTINA;
        r.x = Math.max(0, Math.min(r.x, A.w - r.w));
        r.y = Math.max(0, Math.min(r.y, A.h - r.h));
        return r;
      };
      const parti = () => {
        const r = img.getBoundingClientRect();
        if (!r.width) return;
        A = { w: r.width, h: r.height };
        const c = foto.crop;
        B = c?.w > 0
          ? sistema({ x: c.x * A.w, y: c.y * A.h, w: c.w * A.w, h: c.h * A.h })
          : sistema({ x: 0, y: 0, w: A.w, h: 0 });
        if (!(c?.w > 0)) { B.x = (A.w - B.w) / 2; B.y = (A.h - B.h) / 2; }
        disegna();
      };
      if (img.complete && img.naturalWidth) parti(); else img.onload = parti;
      addEventListener('resize', parti);

      let presa = null;
      area.addEventListener('pointerdown', e => {
        const m = e.target.closest('[data-maniglia]');
        if (!m && !e.target.closest('#box')) return;
        e.preventDefault();
        presa = { m: m?.dataset.maniglia || null, x: e.clientX, y: e.clientY, da: { ...B } };
        area.setPointerCapture(e.pointerId);
      });
      area.addEventListener('pointermove', e => {
        if (!presa) return;
        const dx = e.clientX - presa.x, dy = e.clientY - presa.y, d = presa.da;
        if (!presa.m) { B = sistema({ ...d, x: d.x + dx, y: d.y + dy }); disegna(); return; }
        const m = presa.m;
        // Dai lati comanda quel lato, dagli angoli comanda la larghezza; il
        // resto segue, perche' le proporzioni non si toccano
        let w = m === 'n' || m === 's' ? (d.h + (m === 's' ? dy : -dy)) * PROPORZIONE_COPERTINA
          : d.w + (m.includes('e') ? dx : 0) + (m.includes('w') ? -dx : 0);
        const r = sistema({ x: d.x, y: d.y, w, h: 0 });
        // L'angolo o il lato opposto sta fermo: si tira da una parte sola
        if (m.includes('w')) r.x = d.x + d.w - r.w;
        if (m.includes('n')) r.y = d.y + d.h - r.h;
        if (m === 'n' || m === 's') r.x = d.x + (d.w - r.w) / 2;
        if (m === 'e' || m === 'w') r.y = d.y + (d.h - r.h) / 2;
        B = sistema(r);
        disegna();
      });
      ['pointerup', 'pointercancel'].forEach(ev => area.addEventListener(ev, () => { presa = null; }));

      $('[data-x]', el).onclick = close;
      $('#rvia', el).onclick = safe(async () => { await api(`/photos/${foto.id}/ritaglio`, { method: 'POST', body: {} }); close(); dopo(); });
      $('#rok', el).onclick = safe(async () => {
        if (!A.w) return close();
        await api(`/photos/${foto.id}/ritaglio`, { method: 'POST', body: { x: B.x / A.w, y: B.y / A.h, w: B.w / A.w, h: B.h / A.h } });
        close(); dopo();
      });
    });
}

// Un video sta nella raccolta insieme alle foto. Si riconosce dal tipo che ha
// dichiarato il telefono, o in mancanza di quello dall'estensione del file.
const eVideo = p => /^video\//.test(p?.mime || '') || /\.(mp4|mov|m4v|webm|avi|mkv|3gp)$/i.test(p?.filename || '');
// La faccia di una miniatura: per una foto e' la foto, per un video il primo
// fotogramma, che il browser va a prendere da solo, col segno del play sopra
const facciaMedia = (p, dentro = '') => eVideo(p)
  ? `<video src="/uploads/${esc(p.filename)}#t=0.1" preload="metadata" muted playsinline${dentro}></video><span class="segno-video">\u25b6</span>`
  : `<img src="/uploads/${esc(p.filename)}" loading="lazy" alt=""${dentro}>`;
const datiLente = p => `data-grande="/uploads/${esc(p.filename)}" data-didascalia="${esc(p.caption || '')}" data-id="${p.id}"${eVideo(p) ? ' data-video="1"' : ''}`;

const stellaCopertina = (p, scelta) => eVideo(p) ? '' : `<button class="copertina-scelta${scelta === p.id ? ' scelta' : ''}" data-copertina="${p.id}"
  title="${scelta === p.id ? 'E\u2019 la copertina del viaggio \u00b7 tocca per togliere la scelta' : 'Usa come copertina del viaggio'}">${scelta === p.id ? '\u2605' : '\u2606'}</button>`;

// ---------- Foto ----------
// Una foto si guarda grande. Si apre sopra la pagina, si scorre con le frecce o
// col dito quando ce n'e' piu' d'una, e si chiude toccando fuori, con la \u2715 o
// con Esc. Sotto la miniatura non si legge niente: e' li' che si va a vedere se
// quella curva era davvero cosi' stretta.
let chiudiLente = null;
function apriLente(foto, i = 0, opz = {}) {
  chiudiLente?.();
  if (!foto.length) return;
  const el = document.createElement('div');
  el.className = 'lente';
  el.innerHTML = `<button class="chiudi" title="Chiudi (Esc)">\u2715</button>
    ${foto.length > 1 ? '<button class="passo prima" title="Precedente">\u2039</button><button class="passo dopo" title="Successiva">\u203a</button>' : ''}
    <figure><img alt=""><video controls playsinline hidden></video>
      <figcaption><span class="testo"></span><button class="btn sm ghost scrivi" hidden>\u270f\ufe0f</button></figcaption></figure>
    ${opz.carosello && foto.length > 1 ? `<div class="giostra-barra">
      <button class="btn sm gioca" type="button" title="Pausa">\u23f8</button>
      <button class="btn sm dacapo" type="button" title="Da capo">\u21ba</button>
      <span class="conta small"></span>
      <button class="btn sm pienone" type="button" title="Riempi lo schermo">\u2922</button></div>` : ''}`;
  if (opz.carosello && foto.length > 1) el.classList.add('con-barra');
  document.body.appendChild(el);
  const scorrimento = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  const img = $('img', el), filmato = $('video', el), didascalia = $('figcaption', el);
  const testo = $('.testo', didascalia), penna = $('.scrivi', didascalia);

  // La didascalia si scrive guardando la foto, che e' il momento in cui uno sa
  // cosa scriverci. Chi guarda da un link non scrive niente.
  const scrivibile = () => !window.OSPITE && foto[i]?.id && !foto[i]?.video;
  const scriviDidascalia = () => {
    if (!scrivibile() || $('input', didascalia)) return;
    const quale = foto[i];
    const campo = document.createElement('input');
    campo.type = 'text';
    campo.maxLength = 300;
    campo.value = quale.caption || '';
    campo.placeholder = 'Che cos\u2019\u00e8, dov\u2019\u00e8, chi c\u2019\u00e8';
    testo.hidden = true; penna.hidden = true;
    didascalia.appendChild(campo);
    campo.focus();
    campo.select();
    let salvato = false;
    const chiudiCampo = () => { campo.remove(); testo.hidden = false; penna.hidden = !scrivibile(); };
    const salva = safe(async () => {
      if (salvato) return;
      salvato = true;
      const nuova = campo.value.trim();
      chiudiCampo();
      if (nuova === (quale.caption || '')) return;
      await api('/photos/' + quale.id, { method: 'PUT', body: { caption: nuova } });
      quale.caption = nuova;
      // La miniatura da cui si e' partiti si aggiorna da se', senza ridisegnare
      // tutta la pagina: chi sta guardando le foto resta dove si trova
      if (quale.el) {
        quale.el.dataset.didascalia = nuova;
        const figura = quale.el.closest('figure');
        if (figura) {
          let sotto = figura.querySelector('figcaption');
          if (!sotto && nuova) { sotto = document.createElement('figcaption'); figura.appendChild(sotto); }
          if (sotto) { sotto.textContent = nuova; sotto.hidden = !nuova; }
        }
      }
      mostra(i);
      toast(nuova ? 'Didascalia salvata' : 'Didascalia tolta');
    });
    campo.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); salva(); } else if (e.key === 'Escape') { e.stopPropagation(); salvato = true; chiudiCampo(); } };
    campo.onblur = salva;
  };
  penna.onclick = e => { e.stopPropagation(); scriviDidascalia(); };
  testo.onclick = e => { if (scrivibile()) { e.stopPropagation(); scriviDidascalia(); } };

  const mostra = n => {
    i = (n + foto.length) % foto.length;
    // Un video si apre nella stessa cornice, ma con i suoi comandi: fermarlo
    // passando alla foto dopo e' il minimo, altrimenti continua a parlare
    filmato.pause();
    const video = !!foto[i].video;
    img.hidden = video; filmato.hidden = !video;
    if (video) { filmato.src = foto[i].src; filmato.play().catch(() => {}); } else img.src = foto[i].src;
    $('input', didascalia)?.remove();
    testo.hidden = false;
    const senza = !foto[i].caption && scrivibile();
    testo.textContent = [foto[i].caption || (senza ? 'Scrivi una didascalia' : ''), foto.length > 1 ? `${i + 1} di ${foto.length}` : '']
      .filter(Boolean).join(' \u00b7 ');
    testo.classList.toggle('vuota', senza);
    const conta = $('.conta', el);
    if (conta) conta.textContent = `${i + 1} di ${foto.length}`;
    // Fermi sull'ultima, il tasto non riprende: ricomincia. Che lo dica.
    const gioca = $('.gioca', el);
    if (gioca && gioca.textContent === '\u25b6') gioca.title = i + 1 >= foto.length ? 'Rivedile da capo' : 'Riparti';
    penna.hidden = !scrivibile();
    penna.title = foto[i].caption ? 'Cambia la didascalia' : 'Scrivi la didascalia';
  };
  // Il carosello: le foto scorrono da sole, qualche secondo l'una. Si ferma al
  // primo gesto - chi prende in mano la pila di fotografie decide lui quanto
  // guardarle - e col tasto riparte da dov'era. Arrivato in fondo si ferma: da
  // li' il tasto ricomincia dalla prima, che e' quello che uno vuole quando
  // preme «riparti» su una pila finita.
  const passoGiostra = Math.max(1200, Math.round((opz.secondi || 2.8) * 1000));
  let giostra = null;
  const segnaGiostra = () => {
    el.classList.toggle('in-giostra', !!giostra);
    const t = $('.gioca', el);
    if (!t) return;
    const finita = !giostra && i + 1 >= foto.length;
    t.textContent = giostra ? '\u23f8' : '\u25b6';
    t.title = giostra ? 'Pausa' : finita ? 'Rivedile da capo' : 'Riparti';
  };
  const fermaGiostra = () => { if (giostra) { clearInterval(giostra); giostra = null; } segnaGiostra(); };
  const viaGiostra = daCapo => {
    if (giostra) clearInterval(giostra);
    // In fondo alla pila non c'e' niente da riprendere: si ricomincia
    if (daCapo || i + 1 >= foto.length) mostra(0);
    giostra = setInterval(() => {
      // Un filmato dura quanto dura: finche' parla, il carosello lo aspetta
      if (foto[i].video && !filmato.paused && !filmato.ended) return;
      if (i + 1 >= foto.length) return fermaGiostra();
      mostra(i + 1);
    }, passoGiostra);
    segnaGiostra();
  };
  if (opz.carosello && foto.length > 1) viaGiostra(false);

  const tasti = e => {
    // La barra spaziatrice ferma e fa ripartire, come in qualunque lettore
    if (e.key === ' ' && opz.carosello && foto.length > 1) {
      e.preventDefault();
      return giostra ? fermaGiostra() : viaGiostra(false);
    }
    if (e.key === 'Escape') chiudi();
    else if (e.key === 'ArrowLeft') { fermaGiostra(); mostra(i - 1); }
    else if (e.key === 'ArrowRight') { fermaGiostra(); mostra(i + 1); }
  };
  const chiudi = () => {
    fermaGiostra();
    document.removeEventListener('keydown', tasti);
    document.body.style.overflow = scorrimento;
    el.remove();
    chiudiLente = null;
  };
  chiudiLente = chiudi;
  document.addEventListener('keydown', tasti);
  // Un tocco fuori dalla foto chiude: e' il gesto che viene da se'
  el.addEventListener('click', e => {
    if (e.target.closest('.chiudi')) return chiudi();
    if (e.target.closest('.gioca')) return giostra ? fermaGiostra() : viaGiostra(false);
    if (e.target.closest('.dacapo')) return viaGiostra(true);
    // A schermo pieno la foto prende tutto, bordi compresi: e' il modo di
    // guardarsela davvero, e si torna indietro con lo stesso tasto
    if (e.target.closest('.pienone')) { el.classList.toggle('pieno'); return; }
    if (e.target.closest('.giostra-barra')) return;
    if (e.target.closest('.prima')) { fermaGiostra(); return mostra(i - 1); }
    if (e.target.closest('.dopo')) { fermaGiostra(); return mostra(i + 1); }
    if (e.target.closest('figcaption')) return;
    // Mentre scorre il carosello, un tocco sulla foto lo ferma: e' il gesto
    // che viene da se' quando una foto merita di restare un momento in piu'
    if (opz.carosello && e.target.closest('img, video')) return giostra ? fermaGiostra() : viaGiostra(false);
    if (!e.target.closest('img, video')) chiudi();
  });
  // Col dito si scorre, come in qualunque raccolta di foto
  let partenza = null;
  el.addEventListener('pointerdown', e => { partenza = e.clientX; });
  el.addEventListener('pointerup', e => {
    if (partenza == null) return;
    const dx = e.clientX - partenza; partenza = null;
    if (Math.abs(dx) > 45 && foto.length > 1) mostra(i + (dx < 0 ? 1 : -1));
  });
  mostra(i);
}

// Le foto da ingrandire si riconoscono dal loro attributo, e si guardano
// insieme a quelle che hanno intorno: la raccolta del viaggio, la striscia di
// una sosta. Una copertina o una foto sulla mappa stanno per conto loro.
document.addEventListener('click', e => {
  const scatto = e.target.closest('[data-grande]');
  if (!scatto) return;
  // Mentre si sceglie quali foto togliere, il tocco serve a spuntarle
  if (scatto.closest('.photos.in-selezione')) return;
  e.preventDefault(); e.stopPropagation();
  const gruppo = scatto.closest('.photos, .foto-sosta');
  const tutte = gruppo ? $$('[data-grande]', gruppo) : [scatto];
  apriLente(tutte.map(x => ({ src: x.dataset.grande, caption: x.dataset.didascalia || '', video: x.dataset.video === '1',
    id: +(x.dataset.id || x.closest('[data-foto]')?.dataset.foto || 0) || null, el: x })), Math.max(0, tutte.indexOf(scatto)));
});


// Dentro la libreria Foto il browser non puo' pescare: nessuna pagina web puo',
// per come e' fatto il Mac, e non e' una mancanza di questa. Quello che si puo'
// fare e' aprire l'app Foto e prendere gli scatti da li' — trascinandoli nel
// riquadro, oppure copiandoli e incollandoli. Chi preferisce il pannello di
// sistema lo trova sempre: la libreria sta nella sua colonna di sinistra, sotto
// «Media».
const SU_MAC = /Mac/i.test(navigator.userAgentData?.platform || navigator.platform || '') && !navigator.maxTouchPoints;
const FOTO_PER_VOLTA = 20;  // quante ne accetta il servizio in una richiesta sola
const paionoFoto = f => /^image\//.test(f.type || '') || /\.(jpe?g|png|heic|heif|webp|gif|tiff?)$/i.test(f.name || '');

// Un guasto che resta sullo schermo di chi ci ha provato non lo vede nessun
// altro. Questo lo racconta anche ai log del servizio, dove si puo' leggere.
const VERSIONE = 'v125';
let segnalazioni = 0;
const segnala = (dove, esito, extra = {}) => {
  // Se anche questa chiamata fallisse, il suo fallimento non deve chiamare se
  // stesso: da un guasto solo nascerebbero mille righe di log
  if (segnalazioni++ > 20) return;
  try { api('/diagnostica', { method: 'POST', body: { dove, esito, agente: navigator.userAgent, ...extra } }).catch(() => {}); } catch { }
};
const dettagli = dt => ({
  tipi: [...(dt?.types || [])],
  elementi: [...(dt?.items || [])].map(i => ({ genere: i.kind, tipo: i.type })),
  file: [...(dt?.files || [])].map(f => ({ nome: f.name, tipo: f.type, byte: f.size })),
});

const DA_FOTO = 'Se le hai trascinate dall\u2019app Foto, prova con \u00ab\ud83d\udcf7 Carica\u00bb: nel pannello, la libreria sta nella colonna di sinistra sotto \u00abMedia\u00bb.';

async function caricaFoto(tripId, elenco, extra = {}) {
  const arrivati = [...(elenco || [])];
  const foto = arrivati.filter(paionoFoto);
  if (!foto.length) {
    segnala('niente-da-caricare', `${arrivati.length} file, nessuna immagine`, { file: arrivati.map(f => ({ nome: f.name, tipo: f.type, byte: f.size })) });
    return toast(arrivati.length ? 'Qui dentro non ci sono immagini' : `Il trascinamento non ha portato nessun file. ${DA_FOTO}`, true);
  }
  // Certi trascinamenti promettono il file e consegnano un guscio vuoto: meglio
  // dirlo qui, che lasciar partire una richiesta destinata a non arrivare
  if (foto.every(f => !f.size)) {
    segnala('foto-vuote', `${foto.length} file da zero byte`, { file: foto.map(f => ({ nome: f.name, tipo: f.type, byte: f.size })) });
    return toast(`Le foto sono arrivate vuote. ${DA_FOTO}`, true);
  }

  const didascalia = prompt(foto.length === 1 ? 'Didascalia (facoltativa)' : `Didascalia per queste ${foto.length} foto (facoltativa)`);
  // A gruppi di venti, che e' quanti ne accetta il servizio in una volta: se ne
  // arrivano quaranta dall'app Foto, non se ne perde nessuna per strada
  let caricate = 0;
  for (let i = 0; i < foto.length; i += FOTO_PER_VOLTA) {
    const gruppo = foto.slice(i, i + FOTO_PER_VOLTA);
    const fd = new FormData();
    gruppo.forEach(f => fd.append('photos', f));
    if (didascalia) fd.append('caption', didascalia);
    for (const [k, v] of Object.entries(extra)) if (v != null) fd.append(k, v);
    toast(foto.length > FOTO_PER_VOLTA ? `Carico ${i + gruppo.length} di ${foto.length}\u2026` : 'Caricamento foto\u2026');
    try {
      caricate += (await api(`/trips/${tripId}/photos`, { method: 'POST', body: fd })).length;
    } catch (e) {
      const elenco = gruppo.map(f => ({ nome: f.name, tipo: f.type, byte: f.size }));
      console.error('foto non caricate:', elenco, e);
      segnala('caricamento', e.message, { file: elenco });
      // Un avviso che scompare in quattro secondi non si fa leggere: un guasto
      // si guarda con calma, e si deve poter riferire a qualcuno
      modal(`<h2>Le foto non sono state caricate</h2>
        <p class="small">Il servizio ha risposto: <b>${esc(e.message)}</b></p>
        <p class="small muted">${DA_FOTO}</p>
        <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn primary" data-x>Ok</button></div>`,
        (el, close) => { $('[data-x]', el).onclick = close; });
      return;
    }
  }
  if (!caricate) toast(`Il servizio non ha accettato ${foto.length === 1 ? 'la foto' : 'nessuna delle foto'}. ${DA_FOTO}`, true);
  else if (caricate < foto.length) toast(`Caricate ${caricate} foto su ${foto.length}: le altre non sono state accettate`, true);
  else toast(foto.length === 1 ? 'Foto caricata' : `${foto.length} foto caricate`);
  restaQui();
}

// Chi si allena in un viaggio, e con che tratto si disegna la sua traccia: in
// due si esce insieme, ma le uscite sono di ciascuno, e sulla mappa il colore
// dice la disciplina - a dire chi e' resta il tratto.
const TRATTI = [['4 6', 'dashed'], ['1 6', 'dotted'], ['12 4 2 4', 'dashed'], ['8 3', 'dashed']];
const atletiDi = ws => [...new Set((ws || []).map(w => w.athlete).filter(Boolean))].sort();
const trattoFra = (nome, atleti) => TRATTI[Math.max(0, atleti.indexOf(nome)) % TRATTI.length];

// La legenda sotto la mappa e i tasti per rivedere. Stanno qui, fuori dalla
// pagina del viaggio, perche' li usa anche chi il viaggio lo guarda da fuori.
function legendaViaggio(d, opz = {}) {
  const { legs, workouts, photos } = d;
  const atletiDelViaggio = atletiDi(workouts);
  const trattoDi = nome => trattoFra(nome, atletiDelViaggio);
  const conTracciati = opz.tracciati !== false;
        const discipline = [...new Set(workouts.filter(w => w.has_track || w.track).map(w => w.sport).filter(Boolean))].sort();
        const conPosto = photos.filter(p => p.lat != null).length;
        // Un viaggio che si sta preparando non ha ancora tappe: ha la lavagna, e
        // i suoi puntini vanno poter spenti e accesi come tutto il resto
        const daLavagna = (d.proposte || []).filter(x => x.lat != null).length;
        if (!legs.length && !discipline.length && !conPosto && !workouts.length && !daLavagna) return '';
        return `<div class="legenda-mappa">
          ${!conTracciati ? '' : (() => {
            // Due cose diverse, due riquadri: la strada del camper e le uscite
            // a piedi o in bici. Mischiati in una fila di tasti, uno non capiva
            // che erano due filmati diversi.
            const conTraccia = atletiDelViaggio.filter(nome => workouts.some(w => w.athlete === nome && w.track?.length > 1));
            if (!legs.length && !conTraccia.length) return '';
            return `<div class="rivedi-sezioni">
              ${legs.length ? `<div class="sezione-rivedi">
                <div class="intestazione">\ud83d\ude90 Tracciato in camper</div>
                <div class="small muted">Tutto il viaggio, giorno per giorno: le tratte, le soste, le foto e i conti</div>
                <button class="btn sm primary" data-rivedi="camper">\u25b6 Rivedi il tracciato</button></div>` : ''}
              ${(d.photos || []).length > 1 ? `<div class="sezione-rivedi">
                <div class="intestazione">\ud83d\udcf7 Tutte le foto</div>
                <div class="small muted">Una dopo l\u2019altra, in ordine di quando sono state scattate</div>
                <button class="btn sm" data-guarda-tutte>\u25b6 Guarda tutte</button></div>` : ''}
              ${['bici', 'piedi'].filter(m => legs.some(l => mezzoDi(l) === m)).map(m => `<div class="sezione-rivedi">
                <div class="intestazione">${MEZZI[m][0]} Tracciato ${MEZZI[m][1].toLowerCase()}</div>
                <div class="small muted">I giri proposti, uno per uno, con quanto si sale e quanto e\u2019 ripido</div>
                <button class="btn sm" data-rivedi="${m}">\u25b6 Rivedi ${MEZZI[m][1].toLowerCase()}</button></div>`).join('')}
              ${conTraccia.length ? `<div class="sezione-rivedi">
                <div class="intestazione">\ud83d\udc5f Tracciato allenamenti</div>
                <div class="small muted">Le uscite dentro le date del viaggio, una per una</div>
                <div class="row">${conTraccia.map((nome, i) => `<button class="btn sm" data-rivedi="atleta:${esc(nome)}">\u25b6 ${ICO_SCARPA(coloreAtleta(nome, i))} ${esc(nome)}</button>`).join('')}</div></div>` : ''}
            </div>`;
          })()}
          <span class="small muted" style="width:100%">Tocca una voce per vedere solo quella, ingrandita sul suo percorso. Toccala di nuovo per rivedere tutto.</span>
          ${legs.some(inCamper) ? `<span class="voce" data-strato="camper"><i style="background:${COLORE_CAMPER}"></i>In camper</span>` : ''}
          ${legs.some(l => inCamper(l) && stradaDedotta(l)) ? `<span class="voce" data-strato="camper"><i class="tratteggio" style="border-top-color:${COLORE_CAMPER};border-top-style:dotted"></i>strada ricostruita</span>` : ''}
          ${legs.some(l => !inCamper(l) && !aMuscoli(l)) ? `<span class="voce" data-strato="altri"><i class="tratteggio" style="border-top-color:${COLORE_ALTRI_MEZZI}"></i>${[...new Set(legs.filter(l => !inCamper(l) && !aMuscoli(l)).map(l => MEZZI[mezzoDi(l)][0] + ' ' + MEZZI[mezzoDi(l)][1]))].join(', ')}</span>` : ''}
          ${['bici', 'piedi'].filter(m => legs.some(l => mezzoDi(l) === m)).map(m => `<span class="voce" data-strato="${m}"><i class="tratteggio" style="border-top-color:${COLORE_MEZZO[m]}"></i>${MEZZI[m][0]} ${MEZZI[m][1]}</span>`).join('')}
          ${discipline.map(d => `<span class="voce" data-strato="sport:${esc(d)}"><i class="tratteggio" style="border-top-color:${coloreSport(d)}"></i>${sportIco(d)} ${esc(d)}</span>`).join('')}
          ${atletiDelViaggio.length > 1 ? '<span class="stacco"></span>' + atletiDelViaggio.map(nome => `<span class="voce" data-strato="atleta:${esc(nome)}"><i class="tratteggio" style="border-top-color:var(--muted);border-top-style:${trattoDi(nome)[1]}"></i>${esc(nome)}</span>`).join('') : ''}
          ${(d.soste || []).some(x => x.lat != null) ? `<span class="voce" data-strato="soste"><i style="background:${COLORE_SOSTA}"></i>Dove dormiamo</span>` : ''}
          ${conPosto ? `<span class="voce" data-strato="foto">\ud83d\udcf7 ${conPosto} fot${conPosto === 1 ? 'o' : 'o'} nel punto dello scatto</span>` : ''}
          ${daLavagna ? `<span class="voce" data-strato="proposte">\ud83d\uddd2\ufe0f ${daLavagna} dalla lavagna</span>` : ''}
        </div>`;
}

// La mappa del viaggio: le tappe, le tracce degli allenamenti, le foto nel
// punto dello scatto, la legenda che accende una cosa per volta e i tasti per
// rivedere. E' una sola per chi il viaggio lo fa e per chi lo guarda da fuori:
// quello che si aggiusta qui, si aggiusta per tutti e due.
function mappaDelViaggio(el, d, opz = {}) {
  const { trip, legs, workouts, photos, totals } = d;
  const soste = d.soste || [];
  const atletiDelViaggio = atletiDi(workouts);
  const trattoDi = nome => trattoFra(nome, atletiDelViaggio);
  const ospite = !!opz.ospite;
  const conSpese = opz.spese !== false;
  const map = makeMap(el);
  // **Il riquadro che cambia misura senza che cambi la finestra.** Da 1150 px
  // la mappa sta in una colonna del banco: passando la soglia il riquadro si
  // dimezza, e Leaflet non ridisegna le mattonelle finche' non glielo si dice
  // - resta un rettangolo grigio dove c'era la mappa.
  //
  // Leaflet nasce con `trackResize` acceso e il cambio di colonne arriva
  // insieme a un cambio di finestra, quindi di solito ci pensa lui. Questa
  // riga copre il resto: un riquadro che cambia perche' cambia la pagina
  // intorno - una tendina che si apre, la targa che compare. Non costa niente,
  // `invalidateSize` esce subito se la misura e' la stessa, e se ne va insieme
  // all'elemento quando la pagina si ridisegna.
  if (window.ResizeObserver) new ResizeObserver(() => map.invalidateSize({ animate: false })).observe(el);
  const bounds = [];
  // Sulla mappa di un viaggio lungo si accavallano la strada del camper, le
  // tracce degli allenamenti e le foto: separarle e' l'unico modo di guardarne
  // una. Ogni voce della legenda e' uno strato che si spegne e si riaccende.
  const strati = {}, estensioni = {};
  const strato = chiave => (strati[chiave] ||= L.layerGroup().addTo(map));
  // I punti di ogni strato si tengono da parte: sono quelli su cui la mappa si
  // stringe quando si chiede di vedere solo quello
  const segna = (chiave, punti) => { (estensioni[chiave] ||= []).push(...punti); };
  // Dove sta ogni cosa, per chiave: serve al tasto «Dov'è» delle righe.
  const segnalibri = new Map();
  // `oggetti` sono le cose davvero disegnate di quella riga: servono a
  // «Solo questa», che spegne tutti gli strati e rimette in mappa solo
  // quelle. Senza oggetti il tasto rifiuta invece di svuotare la mappa.
  const segnala = (chiave, punti, apri, oggetti = []) => { if (chiave && punti?.length) segnalibri.set(chiave, { punti, apri, oggetti }); };
  // Dove finiscono gli oggetti della cosa guardata da sola.
  const soloGruppo = L.layerGroup().addTo(map);
  // Un allenamento sta nello strato della sua disciplina e del suo atleta
  // insieme: cosi' «Escursione» chiama quelle di tutti e due, e «Metz» chiama
  // tutto quello che ha fatto lui, senza doverli disegnare due volte
  const chiaveSport = w => `sport:${w.sport}|${w.athlete || ''}`;
  const gruppiDi = sel => {
    if (sel.startsWith('atleta:')) { const chi = sel.slice(7); return Object.keys(strati).filter(k => k.startsWith('sport:') && k.slice(k.indexOf('|') + 1) === chi); }
    if (sel.startsWith('sport:')) { const d = sel.slice(6); return Object.keys(strati).filter(k => k.startsWith(`sport:${d}|`)); }
    return strati[sel] ? [sel] : [];
  };
  legs.forEach((l, i) => {
    const g = tragittoDisegnato(l);
    // Il traghetto e l'aereo non seguono la strada: linea dritta e tratteggiata,
    // perche' quella non e' una strada che si puo' percorrere
    const suGomma = inCamper(l);
    const suoStrato = strato(stratoDi(l));
    const riga = L.polyline(g, { ...stileTratta(l), opacity: .85 })
      .addTo(suoStrato).bindPopup(`<b>${suGomma ? '' : MEZZI[mezzoDi(l)][0] + ' '}Tappa ${i + 1}</b><br>${esc(capiTratta(l))}<br>${num(l.distance_km)} km${l.duration_min > 0 ? ` · ${dur(l.duration_min * 60)}` : ''}${l.compagnia || l.codice ? `<br>${esc([l.compagnia, l.codice].filter(Boolean).join(' '))}` : ''}${l.start_time ? `<br>${esc(l.start_time)}–${esc(l.end_time || '')}` : ''}`);
    const partenza = L.marker([l.from_lat, l.from_lon], { icon: pin(stileTratta(l).color, i + 1) }).addTo(suoStrato).bindPopup(esc(l.from_name));
    const arrivo = i === legs.length - 1
      ? L.marker([l.to_lat, l.to_lon], { icon: pin('#dc2626', '🏁') }).addTo(suoStrato).bindPopup(esc(l.to_name)) : null;
    g.forEach(p => bounds.push(p));
    // I punti dichiarati si segnano: sono l'unica parte di quella riga che
    // viene da chi ha guidato, e vederli dice anche se sono finiti dove ci si
    // aspettava -- un nome ambiguo puo' essere stato riconosciuto altrove.
    (l.via || []).filter(v => v.lat != null && v.lon != null).forEach(v =>
      L.marker([+v.lat, +v.lon], { icon: dotIcon(COLORE_CAMPER, '\u2022') }).addTo(suoStrato)
        .bindPopup(`<b>${esc(v.nome)}</b><br>ci siete passati: la riga passa di qui`));
    segna(stratoDi(l), g);
    segnala(chiaveMappa('tappa', l.id), g, () => riga.openPopup(), [riga, partenza, arrivo].filter(Boolean));
    (l.pois?.stops || []).forEach(s => L.marker([s.lat, s.lon], { icon: dotIcon('#f59e0b', s.kind === 'area_sosta' ? '🅿️' : s.kind === 'campeggio' ? '⛺' : '🚰') }).addTo(suoStrato).bindPopup(`<b>${esc(s.name)}</b><br>${s.kind.replace('_', ' ')}${s.fee ? '<br>Tariffa: ' + esc(s.fee) : ''}${s.website ? `<br><a href="${esc(s.website)}" target="_blank">sito</a>` : ''}`));
  });
  // Un allenamento senza traccia \u2014 il nuoto in piscina, la camminata sul tapis
  // \u2014 non ha coordinate proprie. Il posto dove e' successo pero' si sa: e' dove
  // si era quel giorno, la sosta in cui si dormiva o l'ultima meta raggiunta.
  // E' una posizione dedotta, non misurata, e si vede che lo e'.
  const dovEravamo = (w, opz = {}) => {
    const g = iso(new Date(w.started_at));
    const s = opz.soloTappe ? null
      : soste.find(x => x.lat != null && x.from_date && g >= iso(x.from_date) && g <= iso(x.to_date || x.from_date));
    if (s) return { lat: s.lat, lon: s.lon, dove: s.name };
    const arrivo = legs.filter(l => l.date && l.to_lat != null && iso(l.date) <= g).pop();
    return arrivo ? { lat: arrivo.to_lat, lon: arrivo.to_lon, dove: arrivo.to_name.split(',')[0] } : null;
  };
  let dedotti = 0;
  workouts.forEach(w => {
    const traccia = w.track?.length ? w.track.map(x => [x[0], x[1]]) : null;
    const colore = coloreSport(w.sport);
    const km = num((w.distance_m || 0) / 1000);
    let punto = null, circa = false, dove = '';
    let tracciaDisegnata = null;
    if (traccia) {
      tracciaDisegnata = L.polyline(traccia, { color: colore, weight: 3.5, opacity: .95, dashArray: trattoDi(w.athlete)[0] }).addTo(strato(chiaveSport(w)))
        .bindPopup(`<b>${sportIco(w.sport)} ${esc(w.name || w.sport || 'Allenamento')}</b><br>${esc(w.athlete || '')} \u00b7 ${fdt(w.started_at)} \u00b7 ${km} km \u00b7 ${dur(w.duration_s)}${ospite ? '' : `<br><a href="#/allenamento/${w.id}">Apri l\u2019allenamento</a>`}`);
      // L'icona sta a meta' del giro: sull'attivita', e lontana dai segnaposto
      // delle tappe, che stanno quasi sempre dove si e' partiti
      punto = traccia[Math.floor(traccia.length / 2)];
      // La traccia conta per l'inquadratura: una camminata fuori dal tragitto
      // del camper finirebbe fuori schermo
      const passo = Math.max(1, Math.floor(traccia.length / 20));
      for (let i = 0; i < traccia.length; i += passo) bounds.push(traccia[i]);
      segna(chiaveSport(w), traccia);
    } else {
      const l = dovEravamo(w);
      if (!l) return;
      punto = [l.lat, l.lon]; circa = true; dove = l.dove; dedotti++;
    }
    const segno = L.marker(punto, { icon: pinSport(w.sport, circa), zIndexOffset: 300, riseOnHover: true })
      .addTo(strato(chiaveSport(w)))
      .bindTooltip(`<b>${esc(w.name || w.sport || 'Allenamento')}</b><br>${fdt(w.started_at)} \u00b7 ${esc(w.athlete)}${w.distance_m ? ' \u00b7 ' + km + ' km' : ''} \u00b7 ${dur(w.duration_s)}${circa ? `<br><i>senza traccia \u00b7 ${esc(dove)}</i>` : ''}`, { direction: 'top', offset: [0, -14] })
      .on('click', () => { if (!ospite) location.hash = '#/allenamento/' + w.id; });
    if (circa) bounds.push(punto);
    segna(chiaveSport(w), [punto]);
    segnala(chiaveMappa('allenamento', w.id), traccia || [punto], () => segno.openTooltip(), [tracciaDisegnata, segno].filter(Boolean));
  });
  // La legenda si scrive prima di sapere quanti allenamenti finiranno in un posto
  // dedotto: il conto vero si sa solo dopo averli messi, e si aggiunge qui
  if (dedotti) $('.legenda-mappa')?.insertAdjacentHTML('beforeend',
    `<span class="voce"><i class="cerchio-circa"></i>${dedotti} senza traccia, ${dedotti === 1 ? 'segnato' : 'segnati'} dove eravate</span>`);

  // Una foto che porta con se' le coordinate sta sulla mappa nel punto esatto in
  // cui e' stata scattata, e ci sta con la propria faccia: un puntino uguale a
  // tutti gli altri non direbbe quale foto e'.
  const nomeSostaDi = p => soste.find(x => x.id === p.stop_id)?.name;
  photos.filter(p => p.lat != null && p.lon != null).forEach(p => {
    const dove = nomeSostaDi(p);
    L.marker([p.lat, p.lon], { icon: fotoIcon(`/uploads/${p.filename}`), zIndexOffset: 500 })
      .addTo(strato('foto'))
      .bindPopup(`<a href="/uploads/${p.filename}" data-grande="/uploads/${p.filename}" data-didascalia="${esc(p.caption || '')}" title="Tocca per ingrandire"><img src="/uploads/${p.filename}" style="width:220px;border-radius:8px;display:block"></a>
        ${p.caption ? `<b>${esc(p.caption)}</b><br>` : ''}${p.taken_at ? fdt(p.taken_at) : ''}${dove ? `<br>\ud83c\udd7f\ufe0f ${esc(dove)}` : ''}`);
    bounds.push([p.lat, p.lon]);
    segna('foto', [[p.lat, p.lon]]);
  });
  // **Dove si dorme.** Fino al 21/12/2026 sulla mappa c'erano le aree sosta
  // cercate intorno alle destinazioni e i posti della lavagna, ma non quelli
  // dove si dorme davvero: la cosa piu' concreta del viaggio era l'unica che
  // non si vedeva. Hanno il loro strato, cosi' si possono guardare da soli.
  soste.filter(x => x.lat != null && x.lon != null).forEach(x => {
    const n = notti(x.from_date, x.to_date);
    const segno = L.marker([+x.lat, +x.lon], { icon: dotIcon(COLORE_SOSTA, tipoIco(x.kind)), zIndexOffset: 200 })
      .addTo(strato('soste'))
      .bindPopup(`<b>${tipoIco(x.kind)} ${esc(x.name)}</b>`
        + (x.from_date ? `<br>${fdate(x.from_date)}${n ? ` \u00b7 ${n} ${n === 1 ? 'notte' : 'notti'}` : ''}` : '<br><i>giorni da decidere</i>')
        + (x.stars ? `<br>${stelline(x.stars)}` : '')
        + `<br>${tastiPortami(+x.lat, +x.lon, x.name, 'btn sm')}`);
    bounds.push([+x.lat, +x.lon]);
    segna('soste', [[+x.lat, +x.lon]]);
    segnala(chiaveMappa('sosta', x.id), [[+x.lat, +x.lon]], () => segno.openPopup(), [segno]);
  });

  // I posti ancora da decidere: si vedono insieme a tutto il resto, che e' il
  // momento in cui si capisce se il giro sta in piedi o se si zigzaga. Scelto
  // col verde di casa, da decidere in giallo, scartato spento.
  (d.proposte || []).filter(x => x.lat != null && x.lon != null).forEach(x => {
    const colore = x.stato === 'scelto' ? COLORE_CAMPER : x.stato === 'scartato' ? '#94a3b8' : '#f59e0b';
    L.marker([x.lat, x.lon], { icon: dotIcon(colore, ICO_PROPOSTA[x.tipo] || '📍'), opacity: x.stato === 'scartato' ? .55 : 1 })
      .addTo(strato('proposte'))
      .bindPopup(`<b>${esc(x.nome)}</b><br>${(STATI_PROPOSTA[x.stato] || []).join(' ')}${x.perche ? `<br>${esc(x.perche)}` : ''}`
        + `<br>${tastiPortami(x.lat, x.lon, x.nome, 'btn sm')}`);
    // Un posto scartato non deve allargare l'inquadratura: uno scarto a
    // quattrocento chilometri dal giro farebbe vedere mezza Europa
    if (x.stato !== 'scartato') bounds.push([x.lat, x.lon]);
    segna('proposte', [[x.lat, x.lon]]);
  });
  if (bounds.length) map.fitBounds(bounds, { padding: [30, 30] });

  // Rivedere il viaggio: si mettono in fila le tappe e gli allenamenti nell'ordine
  // in cui sono successi, dal primo giorno all'ultimo. L'icona cambia con il
  // mezzo - il camper sulla strada, la bici o lo scarpone sull'allenamento - e
  // le foto scattate lungo il percorso compaiono quando ci si passa davanti.
  // Com'e' fatto il pezzo di un allenamento: serve ai tasti del viaggio e a
  // quello su ogni singola uscita
  // Il giorno del viaggio: il primo e' uno, non zero, come si conta a voce
  const giornoDi = data => {
    if (!data || !trip.start_date) return null;
    const n = Math.round((new Date(iso(data)) - new Date(iso(trip.start_date))) / 86400000) + 1;
    return n > 0 && n < 400 ? n : null;
  };

  // I numeri di un'uscita, detti in una riga: come gli orari di una tratta
  const rigaAllenamento = w => [
    w.distance_m > 0 ? `${num(w.distance_m / 1000)} km` : '',
    w.duration_s > 0 ? dur(w.duration_s) : '',
    passoAlKm(w) ? `${passoAlKm(w)} al km` : (mediaKmh(w) ? `${num(mediaKmh(w))} km/h di media` : ''),
    w.elevation_up_m > 0 ? `\u26f0\ufe0f ${num(w.elevation_up_m, 0)} m` : '',
  ].filter(Boolean).join(' \u00b7 ');

  const pezzoAllenamento = w => ({
    punti: w.track.map(p => [p[0], p[1]]),
    giorno: giornoDi(w.started_at),
    data: iso(w.started_at),
    sotto: rigaAllenamento(w),
    meteo: { lat: w.track[0][0], lon: w.track[0][1], giorno: iso(w.started_at) },
    faccia: sportIco(w.sport),
    da: w.luogo || null,
    titolo: `Allenamento ${w.athlete || ''}`.trim(),
    nome: [w.luogo, w.name || w.sport].filter(Boolean).join(' \u00b7 '),
    quando: fdate(w.started_at),
    numeri: numeriAllenamento(w),
    ordine: new Date(w.started_at).getTime(),
  });
  // Nel filmato le foto ci sono tutte. Quelle con le coordinate stanno dove
  // sono state scattate; quelle senza - il telefono col GPS spento, uno scatto
  // mandato da un altro - si mettono dove si era quel giorno, come si fa con
  // gli allenamenti senza traccia: e' una posizione dedotta, e si dice che lo
  // e'. Il nome del posto, quando si sa, compare sotto la foto.
  // Si arriva in una sosta quando finisce la tappa che ci ha portati, e si
  // riparte quando comincia quella dopo. Con CarLock quegli orari sono veri al
  // minuto: scriverli a mano sarebbe ricopiare quello che l'app sa gia'.
  const orariDaTappe = s => {
    const g1 = s.from_date ? iso(s.from_date) : null;
    if (!g1) return { arrivo: null, partenza: null };
    const g2 = s.to_date ? iso(s.to_date) : g1;
    const arrivata = legs.filter(l => l.date && l.end_time && iso(l.date) <= g1).pop();
    const ripartita = legs.find(l => l.date && l.start_time && iso(l.date) >= g2);
    return { arrivo: arrivata?.end_time || null, partenza: ripartita?.start_time || null };
  };
  // La sosta con gli orari addosso: i suoi se li hai scritti, quelli delle
  // tappe se no, e il segno di dove vengono
  const sostaConOrari = s => {
    const dedotti = orariDaTappe(s);
    const arrivo = s.arrival_time || dedotti.arrivo;
    const partenza = s.departure_time || dedotti.partenza;
    return { ...s, arrival_time: arrivo, departure_time: partenza,
      orari_dedotti: (!s.arrival_time && !!dedotti.arrivo) || (!s.departure_time && !!dedotti.partenza) };
  };

  const fotoSullaMappa = (soloSoste = false) => photos.filter(p => !soloSoste || p.stop_id != null).map(p => {
    if (p.lat != null && p.lon != null) return { ...p, dove: p.luogo || nomeSostaDi(p) || null };
    const sua = p.stop_id ? soste.find(x => x.id === p.stop_id) : null;
    if (sua?.lat != null) return { ...p, lat: sua.lat, lon: sua.lon, circa: true, dove: sua.name };
    // Se la sosta a cui appartiene non ha le coordinate - capita quando il
    // posto e' stato scritto a mano senza sceglierlo dall'elenco - la foto si
    // mette dove si e' arrivati quel giorno, e non in un'altra sosta: un'altra
    // sosta e' un altro paese, e la foto di Venaria comparirebbe alla Chiusa
    // di San Michele. Il nome resta quello della sua sosta, che quello si sa.
    const quando = p.taken_at || sua?.from_date || null;
    const li = quando ? dovEravamo({ started_at: quando }, { soloTappe: !!sua }) : null;
    if (li) return { ...p, lat: li.lat, lon: li.lon, circa: true, dove: sua?.name || li.dove };
    // Senza data e senza posto resta l'arrivo: meglio in fondo al viaggio che fuori
    const ultima = legs[legs.length - 1];
    return ultima?.to_lat != null
      ? { ...p, lat: ultima.to_lat, lon: ultima.to_lon, circa: true, dove: ultima.to_name.split(',')[0] }
      : null;
  }).filter(Boolean);

  // Un allenamento solo, dal suo rigo nell'elenco del viaggio
  // Il tasto \u00abDov'\u00e8\u00bb di una riga qualsiasi. Delegato, perche' le liste si
  // ridisegnano: le soste quando se ne aggiunge una, le tappe quando si
  // riordinano. Un ascoltatore per riga morirebbe al primo ridisegno.
  // preventDefault perche' la riga dell'allenamento e' tutta un collegamento.
  document.addEventListener('click', e => {
    const b = e.target && e.target.closest && e.target.closest('[data-vaia]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (portamiSullaMappa) portamiSullaMappa(b.dataset.vaia);
  });

  $$('[data-rivedi-uno]').forEach(b => b.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    const w = workouts.find(x => x.id === +b.dataset.rivediUno);
    if (!w?.track?.length) return;
    $('#map')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(() => riproduci(map, [pezzoAllenamento(w)], fotoSullaMappa(), { secondi: 28 }), 400);
  });

  $$('[data-rivedi]').forEach(b => b.onclick = () => {
    const quale = b.dataset.rivedi;
    const soloCamper = quale === 'camper';
    const atleta = quale.startsWith('atleta:') ? quale.slice(7) : null;
    const pezzi = [
      ...pezziDelleTratte(quale, legs, trip),
      ...allenamentiDelFilmato(quale, workouts).map(pezzoAllenamento),
    ].sort((a, b) => a.ordine - b.ordine);
    // Alla fine del giro in camper il conto di tutto il viaggio: chilometri,
    // tempo, consumi, e le spese divise per tipologia
    const ore = totals.minutes / 60;
    const pernotti = soste.reduce((a, s) => a + (notti(s.from_date, s.to_date) || 0), 0);
    const finale = soloCamper ? {
      titolo: `\ud83d\ude90 ${esc(nomeViaggio(trip))}`,
      numeri: [
        [num(totals.km, 0), 'km in camper'],
        totals.altri_mezzi ? [num(totals.altri_mezzi.km, 0), 'km con altri mezzi'] : null,
        totals.minutes ? [dur(totals.minutes * 60), 'di guida'] : null,
        ore > 0.2 && totals.km ? [num(totals.km / ore, 0), 'km/h di media'] : null,
        totals.liters ? [num(totals.liters, 0), 'litri di gasolio'] : null,
        totals.pedaggio_km ? [num(totals.pedaggio_km, 0), 'km di autostrada'] : null,
        pernotti ? [pernotti, pernotti === 1 ? 'pernotto' : 'pernotti'] : null,
        conSpese && totals.cost_per_km ? [eur(totals.cost_per_km), 'al km di strada'] : null,
        conSpese && giorniViaggio(trip) ? [eur(totals.total / giorniViaggio(trip)), 'al giorno'] : null,
      ],
      categorie: conSpese ? totals.by_category.map(c => [catLabel(c.category), eur(c.total)]) : [],
      totale: conSpese ? eur(totals.total) : null,
    } : finaleAMuscoli(quale, totals);
    // I giorni in cui il camper non si e' mosso: dove si era, e perche' ci si
    // era fermati. Si guarda la sosta aperta quel giorno; se non c'e', il
    // posto dove era arrivata l'ultima tappa.
    const giorniFermi = () => {
      if (!soloCamper || !trip.start_date) return [];
      const date = legs.map(l => (l.date ? iso(l.date) : null)).filter(Boolean);
      const ultimo = [trip.end_date ? iso(trip.end_date) : '', ...date].filter(Boolean).sort().pop();
      const conTappa = new Set(date);
      const out = [];
      const giorno = new Date(iso(trip.start_date));
      for (let i = 0; i < 400 && iso(giorno) <= ultimo; i++, giorno.setDate(giorno.getDate() + 1)) {
        const g = iso(giorno);
        if (conTappa.has(g)) continue;
        const s = soste.find(x => x.from_date && g >= iso(x.from_date) && g <= iso(x.to_date || x.from_date));
        const arrivo = legs.filter(l => l.date && iso(l.date) <= g).pop();
        const dove = s ? { nome: s.name, lat: s.lat, lon: s.lon, sotto: [tipoNome(s), orariDetti(sostaConOrari(s)), s.motivo].filter(Boolean).join(' \u00b7 ') }
          : arrivo && arrivo.to_lat != null ? { nome: arrivo.to_name.split(',')[0], lat: arrivo.to_lat, lon: arrivo.to_lon, sotto: 'Fermi qui' }
          : null;
        if (!dove || dove.lat == null) continue;
        out.push({ giorno: giornoDi(g), data: g, quando: fdate(g), ...dove });
      }
      return out;
    };

    // Il tempo cresce con quello che c'e' da guardare: dieci tappe in ventisei
    // secondi sono una corsa, e di un viaggio non resta niente. Ma il camper si
    // guarda tutto insieme, senza inseguire nulla, e li' si puo' andare piu'
    // spediti: il passo di prima faceva aspettare davanti a una strada ferma.
    const secondi = soloCamper
      ? Math.min(36, 7 + pezzi.length * 3)
      : Math.min(130, 32 + pezzi.length * 13);
    // In camper le foto sono quelle delle soste: nel giro di tutto un viaggio
    // ogni scatto della vacanza fermerebbe la strada ogni tre secondi
    riproduci(map, pezzi, fotoSullaMappa(soloCamper), {
      secondi, intera: soloCamper,
      // Solo i posti scelti: il filmato si fermava su tutte e cinque, cioe'
      // quattro volte in posti dove non si e' dormito
      soste: soloCamper ? soste.filter(x => !x.alternativa).map(sostaConOrari) : [],
      // Nel giro in camper si vedono le foto caricate sulle soste, e solo
      // quelle: lungo la strada e dentro ai cartellini. Le altre - quelle di
      // una gita, di un allenamento, di un giorno qualunque - hanno la loro
      // raccolta e il loro carosello, e qui farebbero rumore. Rivedendo un
      // allenamento invece ci sono tutte.
      fotoTutte: fotoSullaMappa(soloCamper),
      fermi: giorniFermi(),
      scriviMotivo: window.OSPITE ? null : (sosta, fatto) => motivoSostaForm(sosta, fatto),
      scriviNota: window.OSPITE ? null : (legId, titolo, nota, fatto) => notaTappaForm(legId, titolo, nota, fatto),
      diario: new Map((d.giornate || []).map(x => [x.data, x])),
      // Chi guarda da un link legge il diario, non lo scrive
      scriviGiornata: window.OSPITE ? null : (data, fatto) => giornataForm(trip.id, data,
        `\ud83d\udcd3 ${fdate(data)}`, (d.giornate || []).find(x => x.data === data),
        (nuovo, annullato) => {
          if (!annullato && nuovo) {
            const altre = (d.giornate || []).filter(x => x.data !== data);
            d.giornate = nuovo.note || nuovo.stelle ? [...altre, nuovo] : altre;
          }
          fatto(annullato ? null : nuovo);
        }),
      ...(finale ? { finale } : {}),
    });
  });

  // Toccando una voce resta sulla mappa solo quella, e la mappa ci si stringe
  // sopra: e' il modo di guardare un percorso senza che gli altri gli passino
  // addosso. Toccandola di nuovo torna tutto, inquadratura compresa.
  const voci = $$('.legenda-mappa .voce[data-strato]');
  let solo = null;
  const tutto = () => {
    solo = null;
    // Prima si svuota il gruppo di servizio, poi si riaccendono gli strati:
    // gli oggetti stanno in tutti e due, e riaccendere per primi gli strati
    // vorrebbe dire toglierli di nuovo dalla mappa un attimo dopo.
    soloGruppo.clearLayers();
    document.body.classList.remove('una-sola-in-mappa');
    const targa = $('#targa-tappa');
    if (targa) { targa.hidden = true; targa.innerHTML = ''; }
    // La targa se n'e' andata: la mappa si riprende il suo posto.
    adattaAltezzaMappa();
    map.invalidateSize();
    Object.values(strati).forEach(g => g.addTo(map));
    voci.forEach(v => v.classList.remove('spento', 'acceso'));
    if (bounds.length) map.fitBounds(bounds, { padding: [30, 30] });
  };
  voci.forEach(v => v.onclick = () => {
    const sel = v.dataset.strato;
    const scelti = gruppiDi(sel);
    if (!scelti.length || solo === sel) return tutto();
    solo = sel;
    document.body.classList.add('una-sola-in-mappa');
    Object.entries(strati).forEach(([k, g]) => scelti.includes(k) ? g.addTo(map) : map.removeLayer(g));
    voci.forEach(x => {
      x.classList.toggle('acceso', x.dataset.strato === sel);
      x.classList.toggle('spento', x.dataset.strato !== sel);
    });
    // Un allenamento senza traccia e' un punto solo: senza un limite allo
    // zoom la mappa ci finirebbe sopra col naso, e non si capirebbe piu' dove
    const punti = scelti.flatMap(k => estensioni[k] || []);
    if (punti.length) map.fitBounds(punti, { padding: [40, 40], maxZoom: 15 });
  });

  // Il tasto «Dov'è» di una riga finisce qui. Riaccende tutto - se si stava
  // guardando un solo strato, la cosa cercata potrebbe stare in un altro e
  // non comparire affatto - poi inquadra e apre il suo cartellino. Un punto
  // solo non si puo' «inquadrare»: li' si sceglie uno zoom da cui si capisce
  // ancora dove si è.
  portamiSullaMappa = chiave => {
    const b = segnalibri.get(chiave);
    if (!b) return false;
    tutto();
    if (b.punti.length === 1) map.setView(b.punti[0], Math.max(map.getZoom(), 14));
    else map.fitBounds(b.punti, { padding: [50, 50], maxZoom: 15 });
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => b.apri?.(), 350);
    return true;
  };

  // **Tutto un giorno sulla mappa, non un punto solo.** Si prendono i
  // segnalibri di tutte le tratte scelte di quel giorno e delle sue soste, e
  // si accendono insieme. Se di quel giorno non c'e' niente di disegnabile si
  // risponde di no invece di lasciare una mappa vuota senza dire perche': chi
  // chiama lo dice a parole.
  soloIlGiornoSullaMappa = g => {
    const chiavi = [
      ...(g.tratte || []).filter(t => t.scelta !== false).map(t => chiaveMappa('tappa', t.id)),
      ...(g.sosta ? [chiaveMappa('sosta', g.sosta.id)] : []),
    ].filter(Boolean);
    const trovati = chiavi.map(k => segnalibri.get(k)).filter(b => b && b.oggetti?.length);
    if (!trovati.length) {
      toast('Questo giorno non ha ancora niente da mostrare sulla mappa', true);
      return false;
    }
    solo = null;
    voci.forEach(v => v.classList.remove('spento', 'acceso'));
    Object.values(strati).forEach(x => map.removeLayer(x));
    soloGruppo.clearLayers();
    trovati.forEach(b => b.oggetti.forEach(o => soloGruppo.addLayer(o)));
    document.body.classList.add('una-sola-in-mappa');
    map.fitBounds(trovati.flatMap(b => b.punti), { padding: [40, 40], maxZoom: 15 });
    adattaAltezzaMappa();
    map.invalidateSize();
    el.closest('.card')?.scrollIntoView({ block: 'start' });
    return true;
  };

  // «Solo questa»: spegne tutto il viaggio e lascia accesa una cosa sola, con
  // sotto i suoi numeri e, in chiaro, che il resto e' spento. Senza quella
  // riga i numeri della targa si leggerebbero come i numeri del viaggio: e'
  // esattamente la bugia tranquilla che qui non si fa.
  // Come si inquadra tutto il viaggio, lasciato detto a chi apre la scheda
  // della mappa: la mappa e' nata dentro una scheda nascosta, dove la misura
  // era zero e l'inquadratura e' finita allo zoom massimo.
  inquadraIlViaggio = () => { if (bounds.length) map.fitBounds(bounds, { padding: [30, 30] }); };
  soloQuestoSullaMappa = chiave => {
    const b = segnalibri.get(chiave);
    // Una tappa pianificata puo' non avere ancora nessuna geometria: isolarla
    // lascerebbe una mappa vuota senza dire perche'. Chi chiama lo dice.
    if (!b || !b.oggetti?.length) return false;
    solo = null;
    voci.forEach(v => v.classList.remove('spento', 'acceso'));
    Object.values(strati).forEach(g => map.removeLayer(g));
    soloGruppo.clearLayers();
    b.oggetti.forEach(o => soloGruppo.addLayer(o));
    // Il segno che sulla mappa c'e' una cosa sola: lo legge il ridisegno in
    // sottofondo, che altrimenti dopo dodici secondi riaccende tutto.
    document.body.classList.add('una-sola-in-mappa');
    map.fitBounds(b.punti, { padding: [40, 40], maxZoom: 15 });
    mostraTarga(chiave);
    // La targa adesso c'e': la mappa le fa posto, e si rimisura.
    adattaAltezzaMappa();
    map.invalidateSize();
    el.closest('.card')?.scrollIntoView({ block: 'start' });
    setTimeout(() => b.apri?.(), 350);
    return true;
  };

  // La targa sotto la mappa: che cosa si sta guardando, e i suoi numeri.
  const mostraTarga = chiave => {
    const targa = $('#targa-tappa');
    if (!targa) return;
    const [tipo, id] = String(chiave).split(':');
    let che = '', numeri = [];
    if (tipo === 'tappa') {
      const l = (legs || []).find(x => String(x.id) === id);
      if (l) { che = capiTratta(l); numeri = targaTappa(l); }
    } else if (tipo === 'sosta') {
      const x = (d.soste || []).find(y => String(y.id) === id);
      if (x) {
        che = x.name;
        numeri = [
          [esc(tipoNome(x)), 'che posto e\u2019'],
          x.giorno != null ? ['giorno ' + x.giorno, 'del viaggio'] : null,
          // Non «a notte»: `stops.cost` e' il costo di tutta la sosta, e la
          // spesa che ne nasce si chiama «Portree Campsite (3 notti)». Scritto
          // «a notte», un campeggio da 54 euro per tre notti si legge 162.
          x.cost != null ? [importoConValuta(x.cost, x.currency, x.rate), 'costo della sosta'] : null,
          x.motivo ? [esc(x.motivo), 'perche\u2019 qui'] : null,
        ].filter(Boolean);
      }
    }
    // La stessa targa serve tappe e soste: «una tappa sola» su un campeggio e'
    // una parola che non c'entra.
    const cosaSto = tipo === 'sosta' ? 'una sosta sola' : 'una tappa sola';
    targa.innerHTML = `<div class="targa-avviso">\ud83d\udd0d Stai guardando ${cosaSto}: il resto del viaggio e\u2019 spento.
        <button type="button" class="btn sm" data-rivedi-tutto>\u21ba Rivedi tutto</button></div>
      ${che ? `<div class="targa-che">${esc(che)}</div>` : ''}
      <div class="targa-numeri">${numeri.map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>`;
    targa.hidden = false;
    targa.querySelector('[data-rivedi-tutto]').onclick = () => tutto();
  };

  return map;
}

// **Le soste all'arrivo arrivano dopo, ma solo se qualcuno le sta cercando.**
//
// Qui prima c'era un rinvio secco: se una tappa non aveva ancora le soste,
// fra dodici secondi `render()`. Due guai in una riga. `render()` senza
// «mantieniPosizione» riporta lo sguardo a zero, cioe' in cima: chi stava
// leggendo a meta' pagina si ritrovava all'inizio, ogni dodici secondi. E il
// rifacimento ritrovava le stesse tappe senza soste e riarmava l'attesa, senza
// spegnere la vecchia: piu' si teneva aperta l'app, piu' spesso saltava.
// Misurato il 27/12/2026 in produzione: il viaggio di Scozia aveva 32 tappe su
// 32 senza soste all'arrivo, e nessuno le stava cercando -- il server le cerca
// quando una tappa nasce o cambia destinazione, e per quelle non era mai
// partito. L'attesa era senza fine per costruzione.
//
// Adesso si chiede al server quante tappe le hanno, e la pagina si rifa' solo
// se il numero e' cresciuto -- tenendo lo sguardo dov'era. Se non cresce, dopo
// qualche giro si smette: aspettare in eterno una cosa che nessuno sta
// cercando costa dati e batteria e non porta niente.
const attesaSoste = { timer: null };
// Le opzioni arrivano sempre da chi chiama, senza valore di partenza nella
// firma: le graffe di un `= {}` li' chiudono la firma al primo giro per chi
// legge il sorgente nelle prove, e la funzione risulterebbe tagliata a meta'.
function aspettaLeSoste(id, pronte, opz) {
  const { chiedi, ridisegna, qui, occupato = () => false,
    dopo = (f, ms) => setTimeout(f, ms), ferma = clearTimeout,
    giri = 10, passo = 12000 } = opz;
  let restanti = giri;
  const arma = () => { ferma(attesaSoste.timer); attesaSoste.timer = dopo(giro, passo); };
  async function giro() {
    attesaSoste.timer = null;
    if (!qui()) return;                       // si e' cambiata pagina: non e' piu' affar nostro
    if (occupato()) return arma();            // filmato in corso: non si disturba, e il giro non si consuma
    const r = await chiedi().catch(() => null);
    if (!r) return arma();                    // senza rete non si sa: si riprova
    if (r.pronte > pronte) return ridisegna(); // ne e' arrivata almeno una: il disegno nuovo riarma se serve
    if (r.pronte >= r.tappe) return;          // ci sono tutte: non c'e' piu' niente da aspettare
    if (--restanti > 0) arma();
  }
  arma();
}

async function viewTrip(id) {
  const d = await api('/trips/' + id);
  const { trip, legs, expenses, photos, workouts, totals } = d;
  const soste = d.soste || [], materiali = d.materiali || [];
  // Una foto sta in un posto solo: se e' di una sosta, sta sotto la sosta e non
  // anche nella raccolta del viaggio, che sarebbe la stessa foto due volte
  const fotoSosta = new Map();
  soste.forEach(x => fotoSosta.set(x.id, []));
  photos.forEach(p => { if (p.stop_id && fotoSosta.has(p.stop_id)) fotoSosta.get(p.stop_id).push(p); });
  const fotoViaggio = photos.filter(p => !p.stop_id || !fotoSosta.has(p.stop_id));

  // In due si esce insieme, ma gli allenamenti sono di ciascuno: separati si
  // leggono, mischiati bisogna spulciare riga per riga di chi e' ognuno. Sulla
  // mappa il colore dice la disciplina, quindi a dire chi e' resta il tratto.
  const atletiDelViaggio = atletiDi(workouts);
  const trattoDi = nome => trattoFra(nome, atletiDelViaggio);
  const closed = trip.status === 'closed';
  const tendinaAperta = tendinaDallHash(location.hash);
  const giorniDelCalendario = giorniDelViaggio(trip, legs, soste);
  const nascosta = k => (k === scheda ? '' : 'hidden');
  const catRows = totals.by_category.map(c => `<span><i class="dot" style="display:inline-block;background:${catColor(c.category)}"></i>${catLabel(c.category)} <b>${eur(c.total)}</b></span>`).join('');
  // Il tempo in strada di una tappa: dall'orario di partenza a quello di
  // arrivo. Dentro ci sono anche le soste, quindi non e' tempo di guida.
  // Una tappa che unisce piu' tragitti e dura quanto tutto l'intervallo non
  // distingue la guida dalle soste che ci sono in mezzo: non si spaccia per guida
  const conSoste = l => String(l.external_id || '').includes('+') && inStrada(l) <= (l.duration_min || 0);
  // Quanto e' lunga la riga disegnata. Se non somiglia ai chilometri veri, la
  // strada ricostruita non e' quella fatta: meglio dirlo prima che se ne accorga
  // chi guarda la mappa e si chieda perche' passa di li'.
  const lungaQuanto = lungaQuantoRiga;
  // **La riga passa davvero da quel punto?**
  //
  // Trovato in revisione il 21/11/2026: la frase diceva «passando per Vidor,
  // come hai detto tu» anche quando la geometria salvata per Vidor non
  // passava -- perche' il ridisegno era fallito, o perche' un'altra strada
  // l'aveva sovrascritta. In archivio non c'e' niente che distingua «punti
  // dichiarati» da «punti applicati», ma **la riga ce l'abbiamo**: basta
  // guardarla invece di fidarsi.
  //
  // Dieci chilometri di tolleranza: un paese non e' un punto, e il navigatore
  // aggancia il passaggio alla strada piu' vicina, non al centro del paese.
  const passaDa = (g, p) => Array.isArray(g) && g.some(([la, lo]) => {
    const rad = x => x * Math.PI / 180;
    const h = Math.sin(rad(p.lat - la) / 2) ** 2
      + Math.cos(rad(la)) * Math.cos(rad(p.lat)) * Math.sin(rad(p.lon - lo) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h)) <= 10;
  });
  const puntiSullaRiga = l => (l.via || []).filter(p => p.lat != null && passaDa(l.geometry, p));
  const puntiFuoriDallaRiga = l => (l.via || []).filter(p => p.lat != null && !passaDa(l.geometry, p));
  // Il confronto coi chilometri veri serve quando la strada l'ha scelta il
  // programma: li' la lunghezza e' l'unico indizio che ha. Su una strada
  // **dichiarata** non vale piu': quella senza pedaggi e' piu' lunga, ed e' il
  // motivo per cui la si sceglie. Lasciarlo acceso faceva comparire il cartello
  // che invita a rifare la riga subito sotto «senza autostrada» -- il
  // programma si smentiva nello stesso paragrafo e consigliava di rifare una
  // cosa appena fatta bene.
  // Col **tracciato vero** non c'e' niente da ridisegnare: il confronto fra
  // la lunghezza della riga e i chilometri veri serve quando la strada l'ha
  // scelta il programma. Lasciarlo acceso consigliava di premere Ridisegna
  // sopra una strada misurata -- cioe' di sostituire la verita' con una
  // supposizione.
  const stradaSospetta = l => l.source === 'carlock' && l.distance_km > 0
    && !l.tracciato_vero
    && !l.pedaggi_dichiarati
    && Math.abs(lungaQuanto(l.geometry) - l.distance_km) > Math.max(15, l.distance_km * 0.08);
  // **La rete sulle tracce vere.** Zittire `stradaSospetta` sulla strada
  // misurata era giusto -- non si consiglia di sostituire una misura con una
  // supposizione -- ma portava via l'unico controllo che c'era. Il caso: la
  // finestra di una tappa si prende un tragitto in piu', uno che nessun'altra
  // tappa reclama (quindi non ambiguo, quindi attaccato), e la cucitura lo
  // unisce al resto. La riga passa dove non si e' passati, con sopra scritto
  // che e' la traccia registrata.
  //
  // Il consiglio qui non e' «ridisegna» ma «guarda gli orari». E la soglia e'
  // larga perche' il campionamento **accorcia** -- taglia le curve: se la riga
  // misura molto di piu' dei chilometri veri, ci e' finita dentro roba che non
  // e' di questa tappa.
  const tracciaPiuLunga = l => l.tracciato_vero && l.distance_km > 0
    && lungaQuanto(l.geometry) - l.distance_km > Math.max(10, l.distance_km * 0.15);
  const inStrada = l => {
    const m = t => { const x = String(t || '').match(/^(\d{1,2}):(\d{2})/); return x ? +x[1] * 60 + +x[2] : null; };
    const a = m(l.start_time), b = m(l.end_time);
    if (a == null || b == null) return 0;
    return b >= a ? b - a : b + 1440 - a;
  };
  // Quanto e' costata una tappa: il gasolio si conta sui litri, il pedaggio si
  // stima sui chilometri di autostrada. Sono due spese separate, e quello che
  // conta per la tappa e' la somma.
  const costiDi = l => {
    const sue = expenses.filter(e => e.leg_id === l.id && e.auto);
    const quanto = e => e ? +e.amount * (+e.rate || 1) : null;
    const g = sue.find(e => e.category === 'gasolio'), p = sue.find(e => e.category === 'pedaggi');
    // Con un mezzo altrui la spesa e' il biglietto, nella categoria del mezzo
    const b = sue.find(e => e.category !== 'gasolio' && e.category !== 'pedaggi');
    return { g: quanto(g), p: quanto(p), b: quanto(b), biglietto: b,
      gMano: !!g?.edited, pMano: !!p?.edited, bMano: !!b?.edited,
      tot: (quanto(g) || 0) + (quanto(p) || 0) + (quanto(b) || 0) };
  };
  const rigaCosti = l => {
    const c = costiDi(l);
    if (c.b != null) {
      const e = c.biglietto;
      return `<div class="small costi-tappa">${MEZZI[mezzoDi(l)][0]} <b>${importoConValuta(e.amount, e.currency, e.rate)}</b>${c.bMano ? ' <span class="badge warn" title="Importo scritto da te: non viene ricalcolato">a mano</span>' : ''}${l.sconto ? ` \u00b7 <span title="Sconto">\ud83c\udff7\ufe0f ${esc(l.sconto)}</span>` : ''}</div>`;
    }
    if (c.g == null && c.p == null) return '';
    const mano = ' <span class="badge warn" title="Importo scritto da te: non viene ricalcolato">a mano</span>';
    return `<div class="small costi-tappa">${c.g != null ? `⛽ <b>${eur(c.g)}</b>${c.gMano ? mano : ''}` : ''}${c.p != null ? `${c.g != null ? ' · ' : ''}<span title="${c.pMano ? 'Pedaggio scritto da te' : 'Stima sui chilometri di autostrada: il conto vero lo sai al casello'}">🛣️ <b>${eur(c.p)}</b>${l.pedaggio_km ? ` <span class="muted">(${num(l.pedaggio_km)} km)</span>` : ''}</span>${c.pMano ? mano : ''}` : ''}${c.g != null && c.p != null ? ` · <b>${eur(c.tot)}</b> in tutto` : ''}</div>`;
  };
  const legRow = (l, i) => `<div class="step"><div class="ordine">
      <button class="freccia" data-su="${l.id}" title="Sposta prima" ${i === 0 ? 'disabled' : ''}>\u25b2</button>
      <div class="n">${i + 1}</div>
      <button class="freccia" data-giu="${l.id}" title="Sposta dopo" ${i === legs.length - 1 ? 'disabled' : ''}>\u25bc</button>
    </div><div class="grow">
      <div class="row between"><div>${inCamper(l) ? '' : `<span title="${esc(MEZZI[mezzoDi(l)][1])}">${MEZZI[mezzoDi(l)][0]}</span> `}<b>${esc(capiTratta(l))}</b></div><div class="nowrap"><b>${num(l.distance_km)} km</b> <span class="muted small">${l.duration_min > 0 ? `\u00b7 ${dur(l.duration_min * 60)} ${!inCamper(l) ? duraDi(l) : conSoste(l) ? 'in strada' : 'di guida'}` : aMuscoli(l) ? '\u00b7 <i>durata non registrata</i>' : ''}${!conSoste(l) && inStrada(l) > (l.duration_min || 0) + 5 ? ` \u00b7 ${dur(inStrada(l) * 60)} in strada` : ''}</span></div></div>
      <div class="small muted">${l.compagnia || l.codice ? `<b>${esc([l.compagnia, l.codice].filter(Boolean).join(' '))}</b> · ` : ''}${fdate(l.date)}${l.start_time ? ' ' + l.start_time + '–' + l.end_time : ''}${l.source === 'carlock' ? ` <span class="badge ok" title="${l.tracciato_vero ? 'Chilometri, orari e strada veri dal tracker: la traccia registrata e\u2019 stata caricata.' : 'Chilometri e orari veri dal tracker. La strada sulla mappa e\u2019 ricostruita: CarLock non registra il percorso.'}">CarLock</span>` : ''}${l.source === 'carlock' && !l.tracciato_vero && !stradaSospetta(l) ? ` <span class="badge warn" title="Chilometri e orari sono quelli veri del tracker. La strada disegnata qui sopra l\u2019ha scelta il programma: il file dei tragitti non porta il percorso. Con \u00ab\ud83d\udce1 Guarda\u00bb la traccia registrata prende il suo posto.">strada ricostruita</span>` : ''}${stradaSospetta(l) ? ` <span class="badge warn" title="La riga sulla mappa e\u2019 lunga ${num(lungaQuanto(l.geometry), 0)} km, i chilometri veri sono ${num(l.distance_km, 0)}: la strada ricostruita non e\u2019 quella percorsa. Prova \u00ab\ud83e\udded Ridisegna\u00bb.">strada da ridisegnare</span>` : ''}${l.fuel_price ? ' · gasolio ' + l.fuel_price + ' €/l' : ''}${l.senza_gasolio ? ' · <span class="badge" title="La spesa del gasolio l\u2019hai tolta: si riaccende da Modifica">gasolio non calcolato</span>' : ''}${l.notes ? ' \u00b7 \ud83d\udcac ' + esc(l.notes) : ''}${aMuscoli(l) ? (l.salita_m == null ? ' · <i>dislivello non misurato</i>'
        : ` · \u26f0\ufe0f ${num(l.salita_m, 0)} m${DA_CHI[l.salita_fonte] || ''}${l.pendenza_max != null ? ` · max ${num(l.pendenza_max, 1)}%` : ''}`)
        : l.pois ? ` · 🅿️ ${l.pois.stops?.length || 0} soste` : ' · <i>soste non cercate</i>'}</div>
      ${daCarlock(l) ? (() => {
        const sulla = puntiSullaRiga(l), fuori = puntiFuoriDallaRiga(l);
        const vero = !!l.tracciato_vero;
        const persi = (l.via || []).filter(p => p.lat == null);
        const nomi = v => esc(v.map(p => p.nome).join(', '));
        // L'autostrada dichiarata sta nella stessa frase dei luoghi: sono la
        // stessa informazione, e vengono tutte e due da chi ha guidato.
        //
        // **Ma la frase guarda anche la strada che e' stata disegnata.** Un
        // avviso che passa non puo' reggere un'affermazione che la riga ripete
        // a ogni apertura: se la strada senza pedaggi non si e' ottenuta,
        // dire per sempre «senza autostrada» sopra una riga di costi che dice
        // «54 km di autostrada» sono due righe attaccate che si smentiscono -
        // e quella nella voce del programma, attribuita a chi ha guidato, e'
        // la rassicurante. I due dati che servono sono gia' tutti e due qui.
        //
        // **Col tracciato vero quel numero non descrive questa riga.**
        // `pedaggio_km` sono i chilometri di autostrada *sulla strada
        // calcolata*, e la traccia l'ha sostituita. Il numero resta nel
        // database -- il pedaggio e la sua stima non si rifanno attaccando una
        // traccia, e' un non-obiettivo del disegno -- ma smette di essere
        // attribuito alla riga. Senza questo, trovato in revisione il
        // 24/11/2026: con «niente autostrada» dichiarato e un numero vecchio
        // maggiore di zero, la frase diventava vuota e **la dichiarazione del
        // proprietario spariva dalla riga**, mentre il disegno promette che
        // resta scritta.
        const pedKm = vero || l.pedaggio_km == null ? null : +l.pedaggio_km;
        const autostrada = l.pedaggi_dichiarati === 'no'
          ? (pedKm == null ? 'senza autostrada' : pedKm > 0 ? '' : 'senza autostrada')
          : l.pedaggi_dichiarati === 'si' ? (pedKm === 0 ? '' : 'in autostrada') : '';
        // Quando quel che e' uscito smentisce quel che e' stato detto, lo dice
        // la riga, non solo l'avviso del momento.
        // Sulla traccia vera non si smentisce nessuno: il numero con cui si
        // darebbe torto a chi ha guidato veniva da una strada che il
        // programma stesso ha buttato.
        const smentita = vero ? '' : l.pedaggi_dichiarati === 'no' && pedKm > 0
          ? ` <b>Avevi detto senza autostrada, ma la riga ne fa ${num(pedKm, 0)} km</b>: una strada senza pedaggi fra questi posti non si è trovata.`
          : l.pedaggi_dichiarati === 'si' && pedKm === 0
            ? ' <b>Avevi detto autostrada, ma su questa riga non ce n’è</b>: di pedaggi non ne fa nemmeno un chilometro.'
            : l.pedaggi_dichiarati && pedKm == null
              ? ' <b>Dei pedaggi però non so dire</b>: il servizio dei percorsi non li ha misurati su questa strada.'
              : '';
        const detto = [sulla.length ? `passando per ${nomi(sulla)}` : '', autostrada].filter(Boolean).join(', ');
        return `<div class="small muted" style="margin-top:3px">\u2022 \u2022 \u2022 ${vero
          ? `<b>Chilometri, orari e strada veri dal tracker</b>${detto ? ` \u2014 ${detto}, come avevi detto` : ''}.`
          : `<b>Chilometri e orari veri</b>, strada <b>ricostruita</b>${
              detto ? ` <b>${detto}</b>, come hai detto tu` : ''
            }: il tracker registra quanto si \u00e8 percorso, non per dove.`}${
          !fuori.length ? ''
            : vero
              // Con la traccia vera non c'e' niente da ridisegnare: e' la
              // strada percorsa che smentisce quel che era stato dichiarato,
              // ed e' un fatto, non un guasto.
              ? ` <b>La strada percorsa non passa per ${nomi(fuori)}</b>.`
              : ` <b>Ma la riga non passa ancora per ${nomi(fuori)}</b>: il ridisegno non \u00e8 riuscito, riprova da Modifica.`
        }${smentita}${persi.length ? ` <b>Non ho trovato ${nomi(persi)}</b>: prova un nome pi\u00f9 preciso.` : ''}${
          tracciaPiuLunga(l) ? ` <b>Ma la traccia \u00e8 lunga ${num(lungaQuanto(l.geometry), 0)} km contro ${num(l.distance_km, 0)} veri</b>: si \u00e8 presa un tragitto che forse non \u00e8 di questa tappa \u2014 controlla gli orari da \u00abModifica\u00bb.` : ''
        }${
          stradaSospetta(l) ? ` <b>La riga \u00e8 lunga ${num(lungaQuanto(l.geometry), 0)} km contro ${num(l.distance_km, 0)} veri</b>: ${
            sulla.length ? 'controlla l\u2019ordine o i nomi dei posti' : 'la strada ricostruita non \u00e8 quella percorsa \u2014 prova \u00ab\ud83e\udded Ridisegna\u00bb'
          }.` : ''
        }</div>`;
      })() : ''}
      ${rigaCosti(l)}
      <div class="row" style="margin-top:6px"><a class="btn sm" href="${mapsIndicazioni({ lat: l.from_lat, lon: l.from_lon }, { lat: l.to_lat, lon: l.to_lon }, [], '', MODO_MAPS[mezzoDi(l)] || 'driving')}" target="_blank" rel="noopener" title="Indicazioni su Google Maps, calcolate adesso">\ud83d\uddfa\ufe0f Maps</a>${aMuscoli(l) ? '' : `<a class="btn sm" href="${p4n(l.to_lat, l.to_lon)}" target="_blank" rel="noopener" title="Apri park4night su ${esc(l.to_name.split(',')[0])}">\ud83c\udd7f\ufe0f park4night</a>`}${eCasa(l.to_name) || aMuscoli(l) ? '' : `<button class="btn sm ghost" data-poi="${l.id}">Soste all\u2019arrivo</button>`}${inCamper(l) ? `<button class="btn sm ghost" data-carlock-leg="${l.id}" title="Porta in questa tappa il tragitto davvero percorso">\ud83d\udce1 CarLock</button>` : ''}${stradaDedotta(l) ? `<button class="btn sm ghost" data-ridisegna="${l.id}" title="CarLock registra i chilometri, non la strada: dimmi per dove siete passati e la riga passa di l\u00ec">\ud83e\udded Ridisegna</button>` : ''}${tastoVaiA('tappa', l.id, capiTratta(l))}${tastoSoloQuesta('tappa', l.id, capiTratta(l))}<button class="btn sm ghost" data-edit-leg="${l.id}">Modifica</button><button class="btn sm ghost danger" data-del-leg="${l.id}">Elimina</button></div></div></div>`;
  // Ogni materiale si presenta per quello che e': l'appunto si legge, il link
  // si apre, l'immagine si guarda, il file si scarica
  const pesoFile = n => !n ? '' : n > 1048576 ? `${num(n / 1048576, 1)} MB` : `${num(n / 1024, 0)} kB`;
  const rigaMateriale = m => {
    const ico = m.tipo === 'nota' ? '\ud83d\udcdd' : m.tipo === 'link' ? '\ud83d\udd17' : m.tipo === 'immagine' ? '\ud83d\uddbc\ufe0f' : '\ud83d\udcc4';
    const quando = `${fdate(m.created_at)}${m.chi ? ' \u00b7 ' + esc(m.chi) : ''}`;
    const corpo = m.tipo === 'nota'
      ? `<div class="meta">${quando}</div>${m.testo ? `<div class="appunto">${esc(m.testo)}</div>` : ''}`
      : m.tipo === 'link'
        ? `<div class="meta">${esc((() => { try { return new URL(m.url).hostname.replace(/^www\./, ''); } catch { return m.url; } })())} \u00b7 ${quando}</div>`
        : `<div class="meta">${pesoFile(m.dimensione)}${m.mime ? ' \u00b7 ' + esc(String(m.mime).split('/').pop().toUpperCase()) : ''} \u00b7 ${quando}</div>`;
    const apri = m.tipo === 'link' ? `<a class="btn ghost icon" href="${esc(m.url)}" target="_blank" rel="noopener" title="Apri il sito">\u2197\ufe0f</a>`
      : m.filename ? `<a class="btn ghost icon" href="/uploads/${esc(m.filename)}" target="_blank" rel="noopener" download title="Scarica">\u2b07\ufe0f</a>` : '';
    const faccia = m.tipo === 'immagine'
      ? `<img class="miniatura" src="/uploads/${esc(m.filename)}" alt="" loading="lazy" data-grande="/uploads/${esc(m.filename)}" data-didascalia="${esc(m.titolo || '')}" title="Tocca per ingrandire">`
      : `<div class="sport-ico">${ico}</div>`;
    return `<div class="item materiale"><div class="item-main" style="cursor:default">${faccia}
      <div class="grow"><div class="title">${esc(m.titolo || (m.tipo === 'nota' ? 'Appunto' : m.filename || m.url || ''))}</div>${corpo}</div></div>
      <div class="item-actions">${apri}${m.tipo === 'nota' ? `<button class="btn ghost icon" data-mod-mat="${m.id}" title="Modifica">\u270f\ufe0f</button>` : ''}
        <button class="btn ghost danger icon" data-del-mat="${m.id}" title="Elimina">\ud83d\uddd1</button></div></div>`;
  };
  const exRow = e => `<tr data-ex="${e.id}"><td class="nowrap">${fdate(e.date)}</td><td>${catLabel(e.category)}</td><td>${esc(e.description || '')}${e.auto ? ` <span class="badge ${e.edited ? 'warn' : 'ok'}" title="${e.edited ? 'Calcolo automatico sostituito da te' : 'Calcolata automaticamente'}">${e.edited ? 'modificata' : 'auto'}</span>` : ''}${e.place ? `<div class="small muted">\ud83d\udccd ${esc(e.place)}</div>` : ''}</td><td class="num"><b>${importoConValuta(e.amount, e.currency, e.rate, e.meta?.cambio_da, e.meta?.cambio_da_data)}</b></td>
    <td class="num">${`<button class="btn sm ghost" data-edit-ex="${e.id}">✏️</button>${e.auto && e.edited ? `<button class="btn sm ghost" title="Ripristina calcolo automatico" data-reset-ex="${e.id}">↺</button>` : ''}<button class="btn sm ghost danger" data-del-ex="${e.id}" data-auto-ex="${e.auto ? 1 : 0}" title="Elimina">🗑</button>`}</td></tr>`;
  $('#app').innerHTML = layout(`
    <div class="row between" style="margin-bottom:14px"><div><a href="#/" class="small">← Viaggi</a><h1><span id="ttl" title="Tocca per rinominare" style="cursor:pointer">${esc(nomeViaggio(trip))}</span> <span class="badge ${trip.status}">${closed ? 'concluso' : 'in corso'}</span></h1>
      <div class="muted small">${dateCliccabili(trip)} · creato da ${esc(trip.owner)} · gasolio ${trip.fuel_price ?? settings.vehicle?.fuel_price} €/l · ${trip.km_per_liter} km/l</div></div>
      <div class="row">${trip.status === 'bozza' ? `<a class="btn primary" href="#/pianifica/${trip.id}" title="I posti, quando, quanto costera' e cosa c'e' da preparare">\ud83e\udded Pianifica</a>` : ''}${trip.status !== 'bozza' && (d.proposte || []).length ? '<button class="btn" id="vedi-lavagna" title="I posti che avevate messo in lista quando lo preparavate">\ud83d\uddd2\ufe0f La lavagna</button>' : ''}<button class="btn" id="edit">✏️ Modifica</button>${trip.status === 'bozza' ? '<button class="btn primary" id="parti" title="Il viaggio comincia: passa fra quelli in corso">\ud83d\ude80 Si parte</button>'
        : closed ? '<button class="btn" id="reopen">Riapri</button>'
        : '<button class="btn primary" id="close">Concludi viaggio</button>'}${trip.status === 'bozza' ? '' : '<button class="btn" id="incostruzione" title="Rimettilo fra i viaggi che stiamo preparando">\ud83e\uddf0 In costruzione</button>'}${legs.length > 1 ? '<button class="btn icon" id="split" title="Dividi in viaggi casa → casa">✂️</button>' : ''}<button class="btn ghost danger icon" id="del" title="Elimina viaggio">🗑</button></div></div>
    <div class="tiles" style="margin-bottom:14px">
      <div class="tile accent"><div class="label">Totale speso</div><div class="value">${eur(totals.total)}</div><div class="sub" title="Gasolio e pedaggi divisi per i chilometri fatti in camper. Campeggi, vitto e biglietti sono spese del viaggio, non della strada.">${totals.cost_per_km ? `${eur(totals.cost_per_km)} al km di strada<br><span class="muted">${eur(totals.costo_strada)} fra gasolio e pedaggi</span>` : ''}</div></div>
      ${(() => {
        // Quanto costa un giorno di viaggio: tutto quello che si e' speso
        // diviso i giorni che e' durato. Qui dentro ci sta tutto - campeggi,
        // mangiare, visite, traghetti - perche' e' quello che un giorno di
        // vacanza costa davvero, non solo la strada.
        const g = giorniViaggio(trip);
        if (!g) return '';
        return `<div class="tile"><div class="label">Giorni</div><div class="value">${g}</div>
          <div class="sub" title="Tutte le spese del viaggio divise per i giorni che e\u2019 durato">${eur(totals.total / g)} al giorno${trip.status === 'open' && !trip.end_date ? '<br><span class="muted">finora</span>' : ''}</div></div>`;
      })()}
      <div class="tile"><div class="label">Distanza in camper</div><div class="value">${num(totals.km)} km</div><div class="sub">${totals.legs_guidate ?? totals.legs} tappe \u00b7 ${totals.km && totals.minutes ? num(totals.km / (totals.minutes / 60), 0) + ' km/h di media' : ''}</div></div>
      <div class="tile"><div class="label">Ore di guida</div><div class="value">${dur(totals.minutes * 60)}</div><div class="sub">${totals.minuti_strada > totals.minutes + 5 ? `${dur(totals.minuti_strada * 60)} in strada, soste comprese` : ''}${totals.tappe_con_soste ? `${totals.minuti_strada > totals.minutes + 5 ? '<br>' : ''}su ${totals.tappe_con_soste} tapp${totals.tappe_con_soste === 1 ? 'a' : 'e'} comprende le soste` : ''}</div></div>
      <div class="tile"><div class="label">Gasolio</div><div class="value">${num(totals.liters)} l</div><div class="sub">${eur(totals.by_category.find(c => c.category === 'gasolio')?.total || 0)}</div></div>
      ${totals.altri_mezzi ? `<div class="tile"><div class="label">Altri mezzi</div><div class="value">${num(totals.altri_mezzi.km)} km</div><div class="sub">${Object.entries(totals.altri_mezzi.per_mezzo).map(([k, v]) => `${MEZZI[k] ? MEZZI[k][0] : ''} ${num(v.km)} km`).join(' · ')}</div></div>` : ''}
      ${totals.pedaggio_km > 0 || (totals.by_category.find(c => c.category === 'pedaggi')?.total || 0) > 0
        ? `<div class="tile"><div class="label">Autostrada</div><div class="value">${eur(totals.by_category.find(c => c.category === 'pedaggi')?.total || 0)}</div><div class="sub">${[totals.pedaggio_km > 0 ? `${num(totals.pedaggio_km)} km a pedaggio` : '', expenses.some(e => e.category === 'pedaggi' && e.edited) ? '' : 'stima'].filter(Boolean).join(' · ')}</div></div>`
        : ''}
      <div class="tile"><div class="label">Allenamenti</div><div class="value">${workouts.length}</div><div class="sub">${atletiDelViaggio.length > 1 ? atletiDelViaggio.map(n => `${esc(n)} ${workouts.filter(w => w.athlete === n).length}`).join(' \u00b7 ') + '<br>' : ''}${perDisciplina(workouts).map(r => `<span class="riga-disciplina">${sportIco(r.sport)} ${esc(r.sport)} ${r.n}${r.km == null ? '' : ` \u00b7 ${num(r.km)} km`}</span>`).join('')}${workouts.some(w => w.calories) ? `<div>${num(workouts.reduce((a, w) => a + (w.calories || 0), 0), 0)} kcal</div>` : ''}</div></div>
    </div>
    <!-- **Il banco.** Da 1150 px la mappa sta a sinistra e resta ferma, il
         calendario e le tendine scorrono a destra. Le stesse classi del banco
         della pianificazione, non classi nuove: due banchi che si comportano
         uguale ma con regole proprie divergono al primo ritocco. Sotto la
         soglia la griglia torna a una colonna sola e l'ordine del documento -
         mappa, calendario, resto - e' gia' quello giusto. -->
    <div class="card pad-0 banco-viaggio"><div class="banco-corpo">
      <div class="banco-mappa" data-mappa-viaggio><div id="map" class="map tall"></div>
        <div id="targa-tappa" hidden></div>
        ${legendaViaggio(d)}</div>
      <div class="banco-lato">
    ${calendarioDelViaggio(trip, giorniDelCalendario)}
    ${daCollocare(trip, legs, soste)}
    <details class="card sezione" data-tendina="tappe" ${tendinaAperta === 'tappe' ? ' open' : ''}><summary><span class="ico">${TENDINE.tappe[0]}</span><b>${TENDINE.tappe[1]}</b><span class="small muted">${cartellinoTendina(legs.length + soste.length)}</span></summary><div class="sezione-corpo grid due">
      ${carlockTroppoVecchio(trip, legs, Date.now(), d.carlock_mesi_storico ?? 3) ? `<div class="small muted" id="carlock-vecchio" style="margin-bottom:10px">
        \ud83d\udce1 CarLock tiene ${d.carlock_mesi_storico} mesi di storico: i tragitti di questi giorni non ci sono pi\u00f9.
        Se hai il file dei tracciati, \u00ab\ud83d\udccd Tracciati veri\u00bb funziona ancora.</div>` : ''}
      ${cartelloCarlock(trip, legs, Date.now(), d.carlock_mesi_storico ?? 3) ? `<div class="card" id="cartello-carlock" style="border-left:3px solid var(--ok)">
        <div class="row between">
          <div class="small"><b>\ud83d\udce1 CarLock ha registrato i vostri spostamenti in questi giorni.</b>
            <span class="muted">Guardo cosa c\u2019\u00e8? Non cambio niente finch\u00e9 non scegli tu.</span></div>
          <button class="btn sm primary" id="carlock-rubinetto">Guarda</button>
        </div></div>` : ''}
      <div class="card pad-0"><div class="row between" style="padding:14px 16px 6px"><h2>Tappe</h2>${`<div class="row">${legs.some(l => !l.external_id) ? '<button class="btn sm" id="sostituisci" title="Al posto del percorso previsto, quello davvero percorso">\ud83d\udce1 Sostituisci con CarLock</button>' : '<button class="btn sm" id="carlock">\ud83d\udce1 Importa CarLock</button>'}${legs.some(l => !l.pois) ? `<button class="btn sm" data-cerca-soste title="Cerca le aree sosta, i campeggi e i punti acqua intorno all’arrivo delle tappe che non li hanno ancora">\ud83c\udd7f\ufe0f Cerca le soste all’arrivo</button>` : ''}<button class="btn sm" id="riordina" title="Rimette le tappe in fila per data e ora">\u2195\ufe0f In ordine di data</button><button class="btn sm" id="tracciati" title="Il percorso davvero registrato dal tracker, per i giorni di questo viaggio">\ud83d\udccd Tracciati veri</button><button class="btn sm" id="damaps" title="Incolla un itinerario di Google Maps">\ud83d\uddfa\ufe0f Da Maps</button><button class="btn primary sm" id="addleg">\uff0b Tappa</button></div>`}</div>
        <div id="legs">${legs.length ? aScaglioni(legs.map(legRow), 'tappe', trip.id, 'tappe') : '<div class="empty">Aggiungi la prima tappa: la distanza stradale e il costo del gasolio vengono calcolati automaticamente.</div>'}</div></div>
      <div class="card pad-0"><div class="row between" style="padding:14px 16px 6px"><h2>\ud83c\udd7f\ufe0f Dove dormiamo o dove ci fermiamo</h2>${'<div class="row"><button class="btn sm" id="cercasoste" title="Aree sosta e campeggi alle destinazioni delle tappe">\ud83d\udd0e Alle destinazioni</button><button class="btn primary sm" id="addsosta">\uff0b Sosta</button></div>'}</div>
        ${conIlCamper(legs).length ? (() => { const gomma = conIlCamper(legs); return `<div class="small muted" style="padding:0 16px 10px">
          <a class="btn sm" href="${mapsIndicazioni({ lat: gomma[0].from_lat, lon: gomma[0].from_lon }, { lat: gomma[gomma.length - 1].to_lat, lon: gomma[gomma.length - 1].to_lon }, gomma.slice(0, -1).map(l => ({ lat: l.to_lat, lon: l.to_lon })))}" target="_blank" rel="noopener">\ud83d\uddfa\ufe0f Tutto il percorso su Maps</a>
          ${gomma.length > MAX_TAPPE_MAPS + 1 ? `<span class="small muted"> \u00b7 Google accetta ${MAX_TAPPE_MAPS} punti intermedi: le tappe oltre restano fuori</span>` : ''}
          <div style="margin-top:8px">Apri park4night sui punti del viaggio:
          ${[{ n: gomma[0].from_name, lat: gomma[0].from_lat, lon: gomma[0].from_lon }, ...gomma.map(l => ({ n: l.to_name, lat: l.to_lat, lon: l.to_lon }))]
            .filter(x => x.lat != null)
            .map(x => `<a class="p4n-punto" href="${p4n(x.lat, x.lon)}" target="_blank" rel="noopener">\ud83c\udd7f\ufe0f ${esc(String(x.n).split(',')[0])}</a>`).join(' ')}</div></div>`; })() : ''}
        <div class="list" id="soste">${soste.length ? aScaglioni(raggruppaSoste(soste).map(g => {
          const riga = x => sostaRiga(x, fotoSosta.get(x.id), trip.cover_photo_id);
          // Senza un principale non c'e' niente dietro cui nascondersi: le
          // righe restano in chiaro, perche' nasconderle le farebbe sparire.
          if (!g.principale) return g.alternative.map(riga).join('');
          if (!g.alternative.length) return riga(g.principale);
          const chiave = 's' + g.principale.id;
          const n = g.alternative.length;
          return riga(g.principale) + `<details class="riserve" data-riserve="${chiave}" ${eraAperto(trip.id, chiave) ? 'open' : ''}>
            <summary>altre ${n} qui vicino</summary>${g.alternative.map(riga).join('')}</details>`;
        }), 'soste', trip.id, 'soste') : '<div class="empty">Nessuna sosta segnata. Cercale alle destinazioni, oppure aggiungile a mano: sosta, infratto, area sosta, camping, appartamento o quello che \u00e8, con i giorni, il costo e un giudizio a stelle.</div>'}</div></div>

    </div></details>
    <details class="card sezione" data-tendina="spese" ${tendinaAperta === 'spese' ? ' open' : ''}><summary><span class="ico">${TENDINE.spese[0]}</span><b>${TENDINE.spese[1]}</b><span class="small muted">${cartellinoTendina(expenses.length + (d.budget?.voci?.length || 0))}</span></summary><div class="sezione-corpo grid due">
      ${elencoBudget(d.budget)}
      <div class="card pad-0" style="grid-column:1/-1"><div class="row between" style="padding:14px 16px 6px"><h2>Spese</h2><button class="btn primary sm" id="addex">＋ Spesa</button></div>
        ${catRows ? `<div class="legend" style="padding:0 16px 10px">${catRows}</div>` : ''}
        <div class="table-wrap"><table class="ex-table"><thead><tr><th>Data</th><th>Categoria</th><th>Descrizione</th><th class="num">Importo</th><th></th></tr></thead><tbody>${expenses.length ? expenses.map(exRow).join('') : '<tr><td colspan="5" class="empty">Nessuna spesa</td></tr>'}</tbody></table></div></div>
    </div></details>
    <details class="card sezione" data-tendina="foto" ${tendinaAperta === 'foto' ? ' open' : ''}><summary><span class="ico">${TENDINE.foto[0]}</span><b>${TENDINE.foto[1]}</b><span class="small muted">${cartellinoTendina(photos.length)}</span></summary><div class="sezione-corpo  grid cols-2">
      <div class="card"><div class="row between"><h2>Foto</h2><div class="row">${photos.length > 1 ? '<button class="btn sm primary" data-guarda-tutte title="Le foto del viaggio una dopo l\u2019altra, da sole">\u25b6 Guarda tutte</button>' : ''}${fotoViaggio.length ? '<button class="btn sm" id="selfoto">\u2611\ufe0f Seleziona</button>' : ''}${SU_MAC ? '<a class="btn sm" id="apri-foto" href="photos://" title="Apre l\u2019app Foto: da l\u00ec trascina gli scatti qui dentro">\ud83c\udf3a App Foto</a>' : ''}<label class="btn sm" title="Foto e filmati">\ud83d\udcf7 Carica<input type="file" id="ph" accept="image/*,video/*" multiple hidden></label></div></div>
        <div class="card barra-selezione" id="barra-foto" hidden style="margin-top:10px;padding:10px 12px">
          <div class="row between"><div><b id="quante-foto">0</b> selezionate</div>
          <div class="row"><button class="btn danger sm" id="elimina-foto">\ud83d\uddd1 Elimina</button><button class="btn sm" id="annulla-foto">Annulla</button></div></div></div>
        ${SU_MAC ? `<div class="small muted" style="margin-top:10px">Trascina gli scatti dall\u2019app Foto o dal Finder in un punto qualsiasi di questa pagina, oppure copiali e incollali con \u2318V.</div>` : ''}
        <div class="photos${fotoViaggio.length ? '' : ' empty-grid'}" style="margin-top:12px" id="photos">${fotoViaggio.map(p => `<figure data-foto="${p.id}" class="${eVideo(p) ? 'e-video' : ''}">${facciaMedia(p, ` ${datiLente(p)} title="Tocca per ${eVideo(p) ? 'guardarlo' : 'ingrandire'}"`)}${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}${stellaCopertina(p, trip.cover_photo_id)}<button class="del" data-del-ph="${p.id}">\u2715</button></figure>`).join('') || `<div class="muted small">Nessuna foto${photos.length ? ' oltre a quelle delle soste' : ''}. Le foto con GPS vengono posizionate sulla mappa.</div>`}</div></div>
    </div></details>
    <details class="card sezione" data-tendina="diario" ${tendinaAperta === 'diario' ? ' open' : ''}><summary><span class="ico">${TENDINE.diario[0]}</span><b>${TENDINE.diario[1]}</b><span class="small muted">${cartellinoTendina((d.giornate || []).length)}</span></summary><div class="sezione-corpo grid due">
      ${(() => {
        // Il diario: una riga per giornata, dall'inizio alla fine del viaggio.
        // Dove si era lo sa gia' l'app - la tappa o la sosta di quel giorno -
        // e quello che resta da scrivere e' solo cosa si e' fatto.
        const g1 = trip.start_date ? iso(trip.start_date) : null;
        if (!g1) return '';
        const ultime = legs.map(l => (l.date ? iso(l.date) : null)).filter(Boolean);
        const gN = [trip.end_date ? iso(trip.end_date) : '', ...ultime].filter(Boolean).sort().pop() || g1;
        const scritte = new Map((d.giornate || []).map(x => [x.data, x]));
        const righe = [];
        const corsa = new Date(g1);
        for (let i = 0; i < 400 && iso(corsa) <= gN; i++, corsa.setDate(corsa.getDate() + 1)) {
          const g = iso(corsa);
          const suoi = legs.filter(l => l.date && iso(l.date) === g);
          const sosta = soste.find(x => x.from_date && g >= iso(x.from_date) && g <= iso(x.to_date || x.from_date));
          const dove = suoi.length
            ? suoi.map(l => `${esc(l.from_name.split(',')[0])} \u2192 ${esc(l.to_name.split(',')[0])}`).join(' \u00b7 ')
            : sosta ? `\u23f8\ufe0f ${esc(sosta.name)}` : '\u23f8\ufe0f fermi';
          const scritta = scritte.get(g);
          righe.push(`<div class="item giornata" data-giornata="${g}"><div class="item-main">
            <div class="sport-ico">${i + 1}</div>
            <div class="grow"><div class="title">${fdate(g)} \u00b7 <span class="muted">${dove}</span>${scritta?.stelle ? ` <span class="stelle">${stelline(scritta.stelle)}</span>` : ''}</div>
              ${scritta?.note ? `<div class="meta appunto">${esc(scritta.note)}</div>` : '<div class="meta muted"><i>Scrivi cosa avete fatto</i></div>'}</div></div>
            <div class="item-actions"><button class="btn ghost icon" data-scrivi-giornata="${g}" title="Scrivi la giornata">\u270f\ufe0f</button></div></div>`);
        }
        const conNota = [...scritte.values()].filter(x => x.note || x.stelle).length;
        return `<div class="card pad-0" style="grid-column:1/-1"><div class="row between" style="padding:14px 16px 6px"><h2>\ud83d\udcd3 Diario di bordo</h2>
          <div class="small muted">${conNota} giornat${conNota === 1 ? 'a scritta' : 'e scritte'} su ${righe.length}</div></div>
          <div class="list">${righe.join('')}</div></div>`;
      })()}
      ${(() => {
        const seq = sequenzeDiFoto(d);
        if (!seq.quante) return '';
        const quante = n => `${n} fot${n === 1 ? 'o' : 'o'}`;
        return `<div class="card pad-0" style="grid-column:1/-1" id="sequenze">
          <div class="row between" style="padding:14px 16px 6px"><h2>\ud83c\udf9e\ufe0f Sequenze di foto</h2>
            <div class="chips">
              ${[['giorni', '\ud83d\udcc5 Giorni', seq.giorni.length], ['luoghi', '\ud83d\udccd Luoghi', seq.luoghi.length], ['allenamenti', '\ud83d\udc5f Allenamenti', seq.allenamenti.length]]
                .map(([k, l, n], i) => `<span class="chip ${i === 0 ? 'active' : ''} ${n ? '' : 'spenta'}" data-seq="${k}">${l}${n ? ` <b>${n}</b>` : ''}</span>`).join('')}
            </div></div>
          <div class="small muted" style="padding:0 16px 10px">Le ${quante(seq.quante)} si sistemano da sole: il giorno dall\u2019ora dello scatto, il luogo dal GPS o dalla sosta, l\u2019allenamento dall\u2019essere state scattate mentre lo facevate. Tocca una foto per aprirla, o \u00ab\u25b6 Carosello\u00bb per vederle scorrere.</div>
          <div id="sequenze-corpo"></div></div>`;
      })()}
    </div></details>
    <details class="card sezione" data-tendina="info" ${tendinaAperta === 'info' ? ' open' : ''}><summary><span class="ico">${TENDINE.info[0]}</span><b>${TENDINE.info[1]}</b><span class="small muted">${cartellinoTendina(materiali.length)}</span></summary><div class="sezione-corpo grid due">
      <div class="card pad-0" style="grid-column:1/-1" id="materiali"><div class="row between" style="padding:14px 16px 6px"><h2>\ud83d\udcce Info e dati utili</h2>
        <div class="row"><button class="btn sm" id="m-nota">\uff0b Nota</button><button class="btn sm" id="m-link">\uff0b Link</button><button class="btn sm primary" id="m-file">\uff0b File</button>
          <input type="file" id="m-input" multiple hidden></div></div>
        <div class="list">${materiali.length ? materiali.map(rigaMateriale).join('')
          : `<div class="empty">Qui sta il materiale con cui si prepara il viaggio: appunti, indirizzi di siti, il pdf del traghetto, la pagina di una rivista fotografata. Quando si parte \u00e8 tutto in un posto solo.</div>`}
      <div class="small muted" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)">\u2601\ufe0f Il tempo dei giorni viene da <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0); nel Regno Unito e in Irlanda col modello del Met Office. Le mappe sono di <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>.</div></div></div>

    </div></details>
    <details class="card sezione" data-tendina="allenamenti" ${tendinaAperta === 'allenamenti' ? ' open' : ''}><summary><span class="ico">${TENDINE.allenamenti[0]}</span><b>${TENDINE.allenamenti[1]}</b><span class="small muted">${cartellinoTendina(workouts.length)}</span></summary><div class="sezione-corpo  grid cols-2">
      ${atletiDelViaggio.length ? atletiDelViaggio.map(nome => {
        const suoi = workouts.filter(w => w.athlete === nome);
        const km = suoi.reduce((a, w) => a + (w.distance_m || 0), 0) / 1000;
        return `<div class="card pad-0"><div class="row between" style="padding:14px 16px 6px"><h2>\ud83d\udc5f ${esc(nome)}</h2>
          <div class="small muted"><i class="segno-atleta" style="border-top-style:${trattoDi(nome)[1]}"></i> ${suoi.length} ${suoi.length === 1 ? 'uscita' : 'uscite'}${km >= 0.1 ? ` \u00b7 ${num(km)} km` : ''}</div></div>
          <div class="list">${suoi.map(w => `<a class="item" href="#/allenamento/${w.id}"><div class="sport-ico">${sportIco(w.sport)}</div><div class="grow"><div class="title">${esc(w.name || w.sport || 'Allenamento')}</div><div class="meta">${fdt(w.started_at)} \u00b7 ${num((w.distance_m || 0) / 1000)} km \u00b7 ${dur(w.duration_s)}${w.elevation_up_m ? ' \u00b7 \u26f0\ufe0f ' + w.elevation_up_m + ' m' : ''}${w.hr_avg ? ' \u00b7 \u2764\ufe0f ' + w.hr_avg : ''}${w.calories ? ' \u00b7 \ud83d\udd25 ' + w.calories : ''}</div></div>${w.track?.length > 1 ? `<button class="btn ghost icon rivedi-uno" data-rivedi-uno="${w.id}" title="Rivedi questo percorso sulla mappa">\u25b6</button>` : ''}${tastoVaiA('allenamento', w.id, w.name || w.sport || 'questa uscita')}</a>`).join('')}</div></div>`;
      }).join('') : '<div class="card pad-0"><div style="padding:14px 16px 6px"><h2>Allenamenti del viaggio</h2></div><div class="empty">Gli allenamenti nelle date del viaggio compaiono qui automaticamente.</div></div>'}
    </div></details>
      </div></div></div>`, trip.title);

  // La mappa, la legenda e i tasti per rivedere: gli stessi che vede l\u2019ospite
  // La mappa nasce in cima e visibile: Leaflet la misura giusta al primo
  // disegno, e l'inquadratura si puo' fare subito. Prima nasceva dentro una
  // scheda nascosta, dove la misura era zero e l'inquadratura finiva allo zoom
  // massimo, e restava segnato che andava rifatta alla prima occhiata.
  mappaViaggioViva = mappaDelViaggio($('#map'), d);
  mappaDaInquadrare = false;
  // Aprire una tendina finisce nell'indirizzo, cosi' un indirizzo copiato
  // riporta dov'era chi l'ha copiato.
  $$('[data-tendina]').forEach(x => x.addEventListener('toggle', () => {
    if (x.open) history.replaceState(null, '', '#/trip/' + id + '/' + x.dataset.tendina);
  }));
  // L'evento toggle di <details> non risale: va attaccato a ciascuno, e
  // riattaccato a ogni disegno perche' la lista delle soste si rifa'.
  $$('[data-riserve]').forEach(x => x.ontoggle = () => ricordaAperto(id, x.dataset.riserve, x.open));
  $$('[data-giorno]').forEach(b => b.onclick = () => apriGiorno(+b.dataset.giorno, giorniDelCalendario, d));
  // Il tasto della fascia «da collocare»: la stessa tendina della
  // pianificazione, perche' la domanda e' la stessa e due finestre diverse per
  // la stessa domanda si comportano diverso al primo ritocco.
  $$('[data-dai-giorno]').forEach(b => b.onclick = () => {
    const [dove, quale] = b.dataset.daiGiorno.split(':');
    const voci = giorniPerTendina(trip, Math.max(giorniDelCalendario.length, giorniViaggio(trip), 30));
    modal(`<h2>\ud83d\udcc5 Che giorno del viaggio \u00e8?</h2>
      <form id="f" class="stack" style="margin-top:12px">
        <select name="g">
          <option value="" selected>nessun giorno</option>
          ${voci.map(v => `<option value="${v.giorno}">${esc(v.etichetta)}</option>`).join('')}
        </select>
        <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div>
      </form>`,
      (el, close) => {
        $('[data-x]', el).onclick = close;
        $('#f', el).onsubmit = safe(async e => {
          e.preventDefault();
          const v = $('[name=g]', el).value;
          close();
          await api(`/${dove}/${quale}/giorno`, { method: 'PUT', body: { giorno: v === '' ? null : +v } });
          render();
        });
      });
  });
  const fissaDalCalendario = $('#fissa-partenza-calendario');
  if (fissaDalCalendario) fissaDalCalendario.onclick = () => partenzaForm(id, d, render);
  if (tendinaAperta) apriTendina(id, tendinaAperta);

  // Azioni
  $('#edit')?.addEventListener('click', () => tripForm(trip));
  $('#ttl').onclick = () => modal(`<h2>Rinomina viaggio</h2><form id="f" class="stack" style="margin-top:12px"><input name="title" value="${esc(trip.title)}" required maxlength="120"><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div></form>`,
    (el, close) => { $('[data-x]', el).onclick = close; $('[name=title]', el).select(); $('#f', el).onsubmit = safe(async e => { e.preventDefault(); await api('/trips/' + id, { method: 'PUT', body: { title: $('[name=title]', el).value.trim(), start_date: trip.start_date, end_date: trip.end_date, fuel_price: trip.fuel_price, km_per_liter: trip.km_per_liter, notes: trip.notes } }); close(); render(); }); });
  $('#split')?.addEventListener('click', () => modal(`<h2>✂️ Dividi in viaggi</h2><p class="small muted">Ogni partenza da casa fino al rientro a casa diventa un viaggio separato, con le sue tappe, spese e foto. Il titolo prende date e mete.</p><form id="f" class="stack"><div><label class="f">Nome di casa (come compare nelle tappe)</label><input name="home" value="Susegana" required></div><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Dividi</button></div></form>`,
    (el, close) => { $('[data-x]', el).onclick = close; $('#f', el).onsubmit = safe(async e => { e.preventDefault(); const r = await api(`/trips/${id}/split`, { method: 'POST', body: { home: $('[name=home]', el).value } }); close();
      if (!r.created.length) return toast('Nessuna divisione possibile: ' + (r.reason || 'serve almeno un rientro a casa'), true);
      toast(`Creati ${r.created.length} viaggi`); location.hash = '#/'; render(); }); }));
  $('#del').onclick = safe(async () => { if (await confirmDlg('Eliminare il viaggio con tappe, spese e foto?')) { await api('/trips/' + id, { method: 'DELETE' }); location.hash = '#/'; } });
  $('#close')?.addEventListener('click', safe(async () => {
    if (!await confirmDlg('Concludere il viaggio? Verranno mostrati i totali finali.')) return;
    const r = await api(`/trips/${id}/close`, { method: 'POST', body: {} });
    const t = r.totals;
    modal(`<h2>🏁 Viaggio concluso</h2><div class="tiles" style="margin:14px 0"><div class="tile accent"><div class="label">Totale</div><div class="value">${eur(t.total)}</div></div><div class="tile"><div class="label">Km</div><div class="value">${num(t.km)}</div></div><div class="tile"><div class="label">Gasolio</div><div class="value">${num(t.liters)} l</div></div><div class="tile"><div class="label">Al km di strada</div><div class="value">${t.cost_per_km ? eur(t.cost_per_km) : '—'}</div></div></div>
      <table>${t.by_category.map(c => `<tr><td>${catLabel(c.category)}</td><td class="num">${eur(c.total)}</td></tr>`).join('')}</table><div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn primary" data-x>Ok</button></div>`, (el, close) => $('[data-x]', el).onclick = () => { close(); render(); });
  }));
  $('#reopen')?.addEventListener('click', safe(async () => { await api(`/trips/${id}/close`, { method: 'POST', body: { reopen: true } }); render(); }));
  $('#parti')?.addEventListener('click', safe(async () => { await api(`/trips/${id}/stato`, { method: 'POST', body: { stato: 'open' } }); toast('Buon viaggio'); render(); }));
  $('#incostruzione')?.addEventListener('click', safe(async () => { await api(`/trips/${id}/stato`, { method: 'POST', body: { stato: 'bozza' } }); toast('Torna fra i viaggi in costruzione'); render(); }));

  // ---- le sequenze di foto ----
  const sequenze = sequenzeDiFoto(d);
  const disegnaSequenze = quale => {
    const corpo = $('#sequenze-corpo');
    if (!corpo) return;
    const gruppi = sequenze[quale] || [];
    corpo.innerHTML = gruppi.length ? gruppi.map((g, i) => `<div class="sequenza" data-gruppo="${i}">
      <div class="row between" style="margin-bottom:6px"><div><div class="titolo">${esc(g.titolo)}</div>
        ${g.sotto ? `<div class="small muted">${esc(g.sotto)}</div>` : ''}</div>
        <button class="btn sm" data-carosello="${i}">\u25b6 Carosello</button></div>
      <div class="striscia">${g.foto.map((p, j) => `<figure data-scatto="${i}:${j}">
        <img src="/uploads/${esc(p.filename)}" alt="" loading="lazy">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`).join('')}</div></div>`).join('')
      : '<div class="empty">Niente da raccogliere in questo modo: alle foto manca l\u2019informazione che serve.</div>';
    const album = i => (sequenze[quale][i].foto || []).map(p => ({ src: `/uploads/${p.filename}`, caption: [p.luogo, p.caption].filter(Boolean).join(' \u00b7 '), id: p.id }));
    $$('[data-carosello]', corpo).forEach(b2 => b2.onclick = () => apriLente(album(+b2.dataset.carosello), 0, { carosello: true }));
    $$('[data-scatto]', corpo).forEach(f => f.onclick = () => {
      const [i, j] = f.dataset.scatto.split(':').map(Number);
      apriLente(album(i), j);
    });
  };
  disegnaSequenze('giorni');
  $$('[data-seq]').forEach(c => c.onclick = () => {
    $$('[data-seq]').forEach(x => x.classList.toggle('active', x === c));
    disegnaSequenze(c.dataset.seq);
  });

  // ---- il diario ----
  const apriGiornata = (g, intestazione) => giornataForm(id, g, intestazione, (d.giornate || []).find(x => x.data === g), (nuovo, annullato) => {
    if (!annullato) restaQui();
  });
  $$('[data-scrivi-giornata]').forEach(b => b.onclick = () => {
    const g = b.dataset.scriviGiornata;
    apriGiornata(g, `\ud83d\udcd3 ${fdate(g)}`);
  });
  $$('.item.giornata').forEach(r => r.addEventListener('click', e => {
    if (e.target.closest('button')) return;
    apriGiornata(r.dataset.giornata, `\ud83d\udcd3 ${fdate(r.dataset.giornata)}`);
  }));

  // ---- info e dati utili ----
  $('#m-file')?.addEventListener('click', () => $('#m-input').click());
  $('#m-input')?.addEventListener('change', safe(async e => {
    const scelti = [...(e.target.files || [])];
    if (!scelti.length) return;
    const fd = new FormData();
    scelti.forEach(f => fd.append('file', f));
    toast(scelti.length === 1 ? 'Carico il file\u2026' : `Carico ${scelti.length} file\u2026`);
    const r = await api(`/trips/${id}/materiali/file`, { method: 'POST', body: fd });
    toast(`${r.length} fra file e immagini nel materiale`);
    restaQui();
  }));
  $('#m-nota')?.addEventListener('click', () => materialeForm(id, 'nota'));
  $('#m-link')?.addEventListener('click', () => materialeForm(id, 'link'));
  $$('[data-mod-mat]').forEach(b => b.onclick = safe(() => materialeForm(id, 'nota', materiali.find(m => m.id === +b.dataset.modMat))));
  $$('[data-del-mat]').forEach(b => b.onclick = safe(async () => {
    if (!await confirmDlg('Togliere questo materiale dal viaggio?')) return;
    await api('/materiali/' + b.dataset.delMat, { method: 'DELETE' });
    toast('Tolto'); restaQui();
  }));
  $('#addleg')?.addEventListener('click', () => legForm(trip, legs));
  $('#damaps')?.addEventListener('click', () => tappeDaMaps(trip, legs));
  // I tracciati veri: il file che CarLock manda su richiesta, con le
  // posizioni registrate. Si guardano **solo i giorni di questo viaggio**: il
  // file ne copre mesi, e un tragitto di agosto non deve finire su una tappa
  // di novembre.
  // Il rubinetto: i tragitti chiesti a CarLock, senza passare da un file.
  //
  // Il cartello ha gia' deciso che vale la pena, guardando solo le date e il
  // segno; qui si chiede davvero. L'elenco e' leggero -- i punti non ci sono
  // dentro -- quindi il tocco costa una chiamata da pochi kB.
  $('#carlock-rubinetto')?.addEventListener('click', safe(async () => {
    toast('Chiedo a CarLock\u2026');
    let r;
    try {
      r = await api(`/trips/${trip.id}/carlock/tragitti`);
    } catch (e) {
      // Un guasto di CarLock non e' un guasto dell'app, e la strada che
      // funziona ancora si indica invece di lasciarlo fermo.
      return toast(`CarLock non risponde (${String(e.message).slice(0, 80)}). I tasti col file funzionano comunque: \u00ab\ud83d\udce1 Importa CarLock\u00bb e \u00ab\ud83d\udccd Tracciati veri\u00bb.`, true);
    }
    if (r.oltre_lo_storico)
      return toast(`CarLock tiene ${r.mesi_storico} mesi di storico: i giorni di questo viaggio sono pi\u00f9 vecchi, e i loro tragitti non ci sono pi\u00f9. Se hai il file, \u00ab\ud83d\udccd Tracciati veri\u00bb funziona ancora.`, true);
    const nuovi = (r.tragitti || []).filter(t => !t.gia_presente);
    if (!nuovi.length)
      return toast(r.tragitti?.length
        ? 'Nessun tragitto nuovo: quelli di questi giorni sono gi\u00e0 tappe di questo viaggio.'
        : `In questi giorni CarLock non ha tragitti sopra i 3 km${r.corti ? ` (${r.corti} pi\u00f9 corti li ho lasciati fuori)` : ''}.`);

    const previste = r.previste || [];
    modal(`<h2>\ud83d\udce1 Tragitti da CarLock</h2>
      <p class="small muted">${r.totale} tragitti nei giorni guardati, uniti in ${r.uniti}${r.corti ? `, di cui ${r.corti} sotto i 3 km` : ''}${r.doppioni ? `, ${r.doppioni} gi\u00e0 tappe` : ''}${r.senza_misura ? `, ${r.senza_misura} senza la misura dei chilometri` : ''}.
        Chilometri e orari sono <b>misurati dal tracker</b>; la strada arriva dalla traccia registrata.</p>
      <form id="f" class="stack">
        <div class="stack" style="gap:4px">
          ${(r.tragitti || []).map(t => `<label class="row" style="gap:8px;align-items:flex-start">
            <input type="checkbox" name="uuid" value="${esc(t.uuid)}" ${t.gia_presente ? 'disabled' : t.corto ? '' : 'checked'}>
            <span class="small">${fdate(t.date)} ${esc(t.start)}\u2013${esc(t.end)} \u00b7 <b>${num(t.km)} km</b>
              \u00b7 ${esc(t.from)} \u2192 ${esc(t.to)}${t.merged > 1 ? ` <span class="muted">(${t.merged} tratte unite)</span>` : ''}
              ${t.gia_presente ? '<span class="badge">gi\u00e0 una tappa</span>' : ''}${t.corto ? '<span class="badge">sotto i 3 km</span>' : ''}</span></label>`).join('')}
        </div>
        ${previste.length ? `<div class="small" style="margin-top:4px"><b>Al loro posto togliresti ${previste.length === 1 ? 'una tappa prevista' : previste.length + ' tappe previste'}</b>,
          con la loro stima di gasolio. Togli la spunta per tenerle: i chilometri verrebbero contati due volte.</div>
        <div class="stack" style="gap:4px">
          ${previste.map(p => `<label class="row" style="gap:8px"><input type="checkbox" name="togli" value="${p.id}" checked>
            <span class="small">${esc(p.nome)}${p.km != null ? ` \u00b7 <span class="muted">${num(p.km)} km previsti</span>` : ''}</span></label>`).join('')}
        </div>` : ''}
        <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Crea le tappe e prendi le strade</button></div>
      </form>`, (el, close) => {
      $('[data-x]', el).onclick = close;
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const scelti = [...$$('input[name="uuid"]:checked', el)].map(x => x.value);
        if (!scelti.length) return toast('Non hai scelto nessun tragitto.', true);
        toast('Creo le tappe e prendo le strade\u2026');
        // **Al server vanno solo delle scelte, non dei numeri.** Chilometri e
        // orari diventano gasolio, pedaggi e totali del viaggio: se li
        // mandasse la pagina, li potrebbe cambiare chi vuole.
        const esito = await api(`/trips/${trip.id}/carlock/tappe`, { method: 'POST', body: {
          uuid: scelti,
          togli: [...$$('input[name="togli"]:checked', el)].map(x => +x.value),
        } });
        close();
        toast(esito.create
          ? `${esito.create === 1 ? 'Una tappa' : esito.create + ' tappe'} dal tracker, con la strada vera${esito.togliute ? `, al posto di ${esito.togliute === 1 ? 'una prevista' : esito.togliute + ' previste'}` : ''}.`
          : 'Nessuna tappa nuova.');
        if (esito.gia_presenti) toast(`${esito.gia_presenti} ${esito.gia_presenti === 1 ? 'tragitto era gi\u00e0 una tappa' : 'tragitti erano gi\u00e0 tappe'} di questo viaggio: non ho fatto doppioni.`, true);
        // Una strada ricostruita al posto della traccia va detta: la riga
        // sulla mappa e' una supposizione, e si vede dal puntinato.
        // **Tre ragioni, tre frasi.** Prima erano un conto solo e la pagina ne
        // diceva una -- «i punti non sono arrivati» -- falsa per le altre due,
        // e in un caso parlava di una tappa che non era nata.
        if (esito.senza_punti) toast(`${esito.senza_punti === 1 ? 'Una tappa ha' : esito.senza_punti + ' tappe hanno'} la strada ricostruita: i punti di quei tragitti non sono arrivati.`, true);
        if (esito.traccia_parziale) toast(`${esito.traccia_parziale === 1 ? 'Una traccia copriva' : esito.traccia_parziale + ' tracce coprivano'} solo un pezzo del percorso: ${esito.traccia_parziale === 1 ? 'quella tappa ha' : 'quelle tappe hanno'} la strada ricostruita, non la registrata.`, true);
        if (esito.non_create) toast(`${esito.non_create === 1 ? 'Un tragitto non e\u2019 diventato una tappa' : esito.non_create + ' tragitti non sono diventati tappe'}: non ho riconosciuto l\u2019indirizzo di partenza o di arrivo.`, true);
        if (esito.capi_lontani?.length) toast(`La traccia comincia o finisce lontano dal punto salvato su: ${
          esito.capi_lontani.map(x => `${x.nome} (${x.metri} m)`).join(', ')}. I capi non li ho spostati.`, true);
        // **Qui invece i capi li ho spostati, e lo dico.** E' il caso opposto:
        // la riga non e' nuova, e' una ricostruzione che ha appena lasciato il
        // posto alla traccia registrata. I suoi capi venivano da un indirizzo
        // cercato sulla mappa, e potevano stare chilometri fuori strada.
        if (esito.capi_rimessi?.length) toast(`Rimesso il capo dove comincia la traccia su: ${
          esito.capi_rimessi.map(x => `${x.nome} (era a ${x.metri >= 1000 ? num(x.metri / 1000, 1) + ' km' : x.metri + ' m'})`).join(', ')}.`);
        restaQui();
      });
    });
  }));
  $('#tracciati')?.addEventListener('click', () => modal(`<h2>\ud83d\udccd Tracciati veri da CarLock</h2>
    <p class="small muted">La strada disegnata sulle tappe del tracker \u00e8 una <b>ricostruzione</b>: CarLock
      registra quanto si \u00e8 percorso, non per dove. Il file dei tracciati contiene le posizioni vere,
      e lo mandano <b>su richiesta</b> scrivendo a <b>info@carlock.co</b>.</p>
    <p class="small muted">Guardo <b>solo i giorni di questo viaggio</b>: il resto del file lo lascio
      perdere. Chilometri, orari e capi delle tappe <b>non si toccano</b> \u2014 cambia il disegno.</p>
    <form id="f" class="stack">
      <input type="file" name="file" accept=".csv,text/csv,text/plain,application/csv" required>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Carica</button></div>
    </form>`, (el, close) => {
      $('[data-x]', el).onclick = close;
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        toast('Leggo i tracciati\u2026');
        const r = await api(`/trips/${trip.id}/tracciati`, { method: 'POST', body: new FormData($('#f', el)) });
        close();
        toast(r.attaccati
          ? `${r.attaccati === 1 ? 'Una tappa ha' : r.attaccati + ' tappe hanno'} adesso la strada vera.`
          : r.gia_veri || r.vere_intatte
            ? `Nessuna tappa nuova: ${r.gia_veri + r.vere_intatte === 1 ? 'quella' : 'quelle'} di questi giorni ${
                r.gia_veri + r.vere_intatte === 1 ? 'ha' : 'hanno'} gi\u00e0 la strada vera.`
            : 'Nessuna tappa nuova: di questi giorni nel file non c\u2019\u00e8 un tragitto che si agganci.');
        // **Quel che e' rimasto fuori si dice, e ogni secchio ha la sua
        // ragione.** Fino alla revisione del 24/11/2026 la pagina diceva tre
        // conti su sei, e per le tappe rimaste senza traccia dava una ragione
        // sola -- \u00abnel file non c'e'\u00bb -- anche al traghetto, dove e' falsa.
        if (r.senza_traccia) toast(`${r.senza_traccia === 1 ? 'Una tappa resta' : r.senza_traccia + ' tappe restano'} senza traccia: nel file non c\u2019\u00e8 un tragitto che ${r.senza_traccia === 1 ? 'la' : 'le'} copra.`, true);
        // Queste non e' il file a poterle sistemare: un traghetto o un aereo
        // non seguono le statali, e una tappa senza orari non si sa quando
        // abbia viaggiato. Dirlo come le altre sarebbe mandarlo a cercare un
        // file migliore per niente.
        if (r.senza_finestra) toast(`${r.senza_finestra === 1 ? 'Una tappa non si pu\u00f2' : r.senza_finestra + ' tappe non si possono'} cercare nel file: fuori dal camper, o senza orari.`, true);
        // I tragitti scartati di proposito: quelli che cadono nella finestra
        // di due tappe. Meglio una tappa senza traccia che una traccia sulla
        // tappa sbagliata -- ma la traccia buttata va detta, non scoperta.
        if (r.non_agganciati) toast(`${r.non_agganciati} ${r.non_agganciati === 1 ? 'tragitto di questi giorni non si aggancia' : 'tragitti di questi giorni non si agganciano'} a una tappa sola: ${r.non_agganciati === 1 ? 'cade' : 'cadono'} negli orari di due tappe, e non so di quale.${r.fuori_periodo ? ` Altri ${r.fuori_periodo} stanno fuori dai giorni del viaggio.` : ''}`, true);
        if (r.capi_lontani?.length) toast(`La traccia comincia o finisce lontano dal punto salvato su: ${
          r.capi_lontani.map(x => `${x.nome} (${x.metri} m)`).join(', ')}. I capi non li ho spostati.`, true);
        restaQui();
      });
    }));
  // L'ordine di una tappa e' un numero a parte e **non** si ricalcola quando
  // si corregge una data: per questo una tappa puo' avere la data giusta e
  // comparire lo stesso nel momento sbagliato dentro «Rivedi il percorso».
  // Le soste all'arrivo le cerca il server quando una tappa nasce o cambia
  // destinazione. Un viaggio pianificato giorno per giorno puo' restare con
  // tutte le tappe senza: da qui si chiede di cercarle davvero, e solo allora
  // ha senso aspettarle.
  $('[data-cerca-soste]')?.addEventListener('click', safe(async e => {
    e.target.disabled = true;
    const r = await api(`/trips/${id}/soste-arrivo`, { method: 'POST' });
    if (!r.avviate) return toast('Nessuna tappa da cercare: o le hanno gia\u2019, o non hanno un punto d\u2019arrivo');
    // Arrivano una alla volta, tre secondi l'una: si dice quanto ci vuole,
    // invece di lasciare un pulsante spento e nessuna notizia.
    toast(`Cerco le soste su ${r.avviate} tappe: ci vorra\u2019 un paio di minuti, la pagina si aggiorna da sola`);
    aspettaLeSoste(id, legs.filter(l => l.pois).length, {
      chiedi: () => api(`/trips/${id}/soste-pronte`),
      ridisegna: restaQui,
      qui: () => new RegExp('^#/trip/' + id + '(/|$)').test(location.hash || ''),
      occupato: () => document.body.classList.contains('corsa-in-corso')
        || document.body.classList.contains('una-sola-in-mappa'),
      giri: 40,                             // una ogni tre secondi: quaranta giri coprono le piu' lunghe
    });
  }));
  $('#riordina')?.addEventListener('click', () => modal(`<h2>\u2195\ufe0f Rimetti le tappe in ordine di data</h2>
    <p class="small muted">Le ${legs.length} tappe di questo viaggio vanno in fila per <b>data</b> e <b>orario di partenza</b>.
      Quelle senza data finiscono in fondo: una data che manca non \u00e8 il primo gennaio, \u00e8 \u00abnon so quando\u00bb.
      Due tappe nello stesso momento <b>non si toccano</b> fra loro: l\u2019ordine l\u2019hai messo tu, e l\u00ec sei l\u2019unico a sapere com\u2019\u00e8 andata.</p>
    <p class="small muted">Non cambia nessun dato: n\u00e9 chilometri, n\u00e9 orari, n\u00e9 costi. Solo il posto in cui stanno nella fila.</p>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button type="button" class="btn primary" data-ok>Rimetti in ordine</button></div>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      $('[data-ok]', el).onclick = safe(async () => {
        const r = await api(`/trips/${trip.id}/riordina`, { method: 'POST' });
        close();
        // Zero spostate e' una risposta, non un silenzio: vuol dire che erano
        // gia' in ordine.
        toast(r.spostate ? `Rimesse in ordine: ${r.spostate === 1 ? 'una tappa si \u00e8 mossa' : r.spostate + ' tappe si sono mosse'} su ${r.tappe}.`
          : 'Erano gi\u00e0 in ordine di data: non ho mosso niente.');
        restaQui();
      });
    }));
  $('#carlock')?.addEventListener('click', () => carlockImport({ ...trip, legs }));
  $('#sostituisci')?.addEventListener('click', () => carlockImport({ ...trip, legs }, [], true));
  $('#addsosta')?.addEventListener('click', () => sostaForm(trip));
  $$('[data-sosta]').forEach(b => b.onclick = () => sostaForm(trip, soste.find(x => x.id === +b.dataset.sosta)));
  $$('[data-sostaspesa]').forEach(b => b.onclick = safe(async () => {
    const r = await api(`/soste/${b.dataset.sostaspesa}/spesa`, { method: 'POST' });
    toast(`Rimessa fra le spese: ${importoConValuta(r.amount, r.currency, r.rate).replace(/<[^>]+>/g, '')}`);
    restaQui();
  }));
  // Le foto di una sosta: si caricano dal suo pulsante, e si tolgono dal loro \u2715
  $$('[data-fotososta]').forEach(inp => inp.onchange = safe(async e => {
    await caricaFoto(id, e.target.files, { stop_id: inp.dataset.fotososta });
    e.target.value = '';
  }));
  $('#soste')?.addEventListener('click', safe(async e => {
    const b = e.target.closest('[data-del-ph]');
    if (b && await confirmDlg('Eliminare la foto?')) { await api('/photos/' + b.dataset.delPh, { method: 'DELETE' }); restaQui(); }
  }));
  // La stella sceglie la copertina del viaggio, ovunque stia la foto: nella
  // raccolta o sotto una sosta
  $('main')?.addEventListener('click', safe(async e => {
    const b = e.target.closest('[data-copertina]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const r = await api(`/trips/${id}/copertina`, { method: 'POST', body: { photo_id: +b.dataset.copertina } });
    toast(r.cover_photo_id ? 'Copertina del viaggio scelta' : 'Copertina di nuovo automatica: la prima foto');
    restaQui();
  }));
  $$('[data-delsosta]').forEach(b => b.onclick = safe(async () => {
    if (!await confirmDlg('Togliere questa sosta e il suo costo dalle spese?')) return;
    const r = await api('/soste/' + b.dataset.delsosta, { method: 'DELETE' });
    toast(r.spese_tenute
      ? `Sosta tolta \u00b7 ${r.spese_tenute === 1 ? 'una spesa resta' : r.spese_tenute + ' spese restano'} fra quelle del viaggio`
      : r.spese_tolte ? 'Sosta e sua spesa tolte' : 'Sosta tolta');
    restaQui();
  }));
  // Lungo il percorso: i posti arrivano da OpenStreetMap, i giudizi da park4night
  $('#cercasoste')?.addEventListener('click', safe(async () => {
    const finestra = modal(`<h2>\ud83d\udd0e Soste alle destinazioni</h2>
      <div class="row" style="gap:10px;align-items:center;margin-top:8px"><label class="small muted">Raggio</label>
        <select id="raggio" style="width:auto">${[5, 10, 20, 30].map(k => `<option value="${k * 1000}" ${k === 5 ? 'selected' : ''}>${k} km</option>`).join('')}</select></div>
      <div id="vic" style="margin-top:12px"><div class="empty">Cerco\u2026</div></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-x>Chiudi</button></div>`,
      (el, close) => {
        $('[data-x]', el).onclick = close;
        const cerca = safe(async () => {
          $('#vic', el).innerHTML = '<div class="empty">Cerco\u2026</div>';
          const r = await api(`/trips/${trip.id}/vicinanze?raggio=${$('#raggio', el).value}`);
          $('#vic', el).innerHTML = r.avviso ? `<div class="empty">${esc(r.avviso)}</div>`
            : !r.luoghi.length ? '<div class="empty">Nessuna area sosta o campeggio in questo raggio. Prova ad allargarlo, oppure aprilo su park4night: loro ne conoscono di piu\u2019.</div>'
            : `<p class="small muted">${r.luoghi.length} posti da OpenStreetMap entro ${r.raggio / 1000} km dalle destinazioni delle tappe. Il pulsante \ud83c\udd7f\ufe0f apre park4night centrato l\u00ec, dove trovi foto, prezzi e commenti.</p>
              <div class="list" style="max-height:46vh;overflow:auto;margin-top:8px">${r.luoghi.map((p, i) => `<div class="item"><div class="item-main" style="cursor:default">
                <div class="sport-ico">${p.kind === 'campeggio' ? '\u26fa' : p.kind === 'camper_service' ? '\ud83d\udeb0' : '\ud83c\udd7f\ufe0f'}</div>
                <div class="grow"><div class="title">${esc(p.name)}</div><div class="meta">${p.kind === 'campeggio' ? 'campeggio' : p.kind === 'camper_service' ? 'camper service' : 'area sosta'}</div></div></div>
                <div class="item-actions"><a class="btn ghost icon" href="${esc(p.park4night)}" target="_blank" rel="noopener" title="Apri su park4night">\ud83c\udd7f\ufe0f</a>
                  ${trip.status === 'bozza' ? `<button class="btn sm ghost" data-in-lavagna="${i}" title="Mettilo fra i posti da decidere">\ud83d\uddd2\ufe0f</button>` : ''}
                  <button class="btn sm" data-aggiungi="${i}">Aggiungi</button></div></div>`).join('')}</div>`;
          $$('[data-aggiungi]', el).forEach(b => b.onclick = () => { const p = r.luoghi[+b.dataset.aggiungi]; close(); sostaForm(trip, null, p); });
          // Nome, posto e collegamento ci sono gia': e' la via piu' veloce per
          // riempire la lavagna, e non costa niente perche' quei dati sono li'
          $$('[data-in-lavagna]', el).forEach(b => b.onclick = safe(async () => {
            const p = r.luoghi[+b.dataset.inLavagna];
            await api(`/trips/${trip.id}/proposte`, { method: 'POST', body: {
              nome: p.name, lat: p.lat, lon: p.lon,
              tipo: p.kind === 'camper_service' ? 'sosta' : 'pernotto',
              tipo_p4n: p.kind === 'campeggio' ? 'Campeggio' : null,
            } });
            close();
            toast(`${p.name} e\u2019 sulla lavagna`);
            restaQui();
          }));
        });
        $('#raggio', el).onchange = cerca;
        cerca();
      });
  }));
  $('#addex')?.addEventListener('click', () => expenseForm(trip, legs, null, soste));
  $('#legs').onclick = safe(async e => {
    const b = e.target.closest('button'); if (!b) return;
    // Una ricerca finita a vuoto non vale come risposta: si rifa'. Per mesi il
    // servizio ci ha rifiutati e quelle tappe sarebbero rimaste vuote per sempre
    if (b.dataset.poi) {
      const l = legs.find(x => x.id == b.dataset.poi);
      // Si cerca se non si e' mai cercato davvero. Un elenco vuoto dopo una
      // ricerca riuscita e' una risposta: qui intorno non c'e' niente.
      if (!l.pois?.cercato_il) { toast('Cerco aree sosta\u2026'); l.pois = await api(`/legs/${l.id}/pois`, { method: 'POST' }); }
      poiModal(l, trip);
    }
    if (b.dataset.su || b.dataset.giu) {
      const r = await api(`/legs/${b.dataset.su || b.dataset.giu}/sposta`, { method: 'POST', body: { verso: b.dataset.su ? 'su' : 'giu' } });
      if (r.spostata) restaQui();
    }
    // «Ridisegna» **chiede per dove sei passato**, non ricalcola in silenzio.
    //
    // Prima rifaceva il conto da se' e, fra le due strade che il navigatore
    // propone, prendeva quella piu' vicina ai chilometri veri. Su una tappa
    // dove la strada fatta non e' nessuna delle due -- Novaledo-Udine per
    // Vidor e Pieve di Soligo -- ridava sempre la stessa riga, e chi premeva
    // il tasto che la pagina gli indicava non vedeva cambiare niente.
    //
    // Quell'informazione la ha solo chi ha guidato, quindi gliela si chiede.
    if (b.dataset.ridisegna) ridisegnaTappa(legs.find(x => x.id == b.dataset.ridisegna));
    if (b.dataset.carlockLeg) carlockPerTappa(trip, legs.find(x => x.id == b.dataset.carlockLeg));
    if (b.dataset.editLeg) { const q = legs.find(x => x.id == b.dataset.editLeg); legForm(trip, legs, q, costiDi(q)); }
    if (b.dataset.delLeg && await confirmDlg('Eliminare la tappa e la sua spesa gasolio?')) {
      const r = await api('/legs/' + b.dataset.delLeg, { method: 'DELETE' });
      toast(r.spese_tenute
        ? `Tappa eliminata \u00b7 ${r.spese_tenute === 1 ? 'una spesa resta' : r.spese_tenute + ' spese restano'} fra quelle del viaggio`
        : r.spese_tolte ? 'Tappa e spesa gasolio eliminate' : 'Tappa eliminata');
      restaQui();
    }
  });
  $('tbody').onclick = safe(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.editEx) expenseForm(trip, legs, expenses.find(x => x.id == b.dataset.editEx), soste);
    if (b.dataset.resetEx) { await api(`/expenses/${b.dataset.resetEx}/reset`, { method: 'POST' }); toast('Calcolo automatico ripristinato'); restaQui(); }
    if (b.dataset.delEx) {
      const auto = b.dataset.autoEx === '1';
      if (!await confirmDlg(auto
        ? 'Eliminare la spesa? \u00c8 calcolata da sola: la tappa smettera\u2019 di calcolarla, e non torna finche\u2019 non la riaccendi dalla tappa.'
        : 'Eliminare la spesa?')) return;
      const r = await api('/expenses/' + b.dataset.delEx, { method: 'DELETE' });
      toast(!r.calcolo_spento ? 'Spesa eliminata'
        : r.da === 'sosta' ? 'Spesa eliminata \u00b7 il costo della sosta resta fuori dalle spese'
        : 'Spesa eliminata \u00b7 la tappa non calcola piu\u2019 il gasolio');
      restaQui();
    }
  });
  $('#ph').onchange = safe(async e => { await caricaFoto(id, e.target.files); e.target.value = ''; });
  // Il collegamento apre l'app Foto da se': qui si dice solo cosa farne, perche'
  // aprirla e basta lascerebbe l'utente davanti alla libreria senza sapere come
  // portarne fuori uno scatto
  $('#apri-foto')?.addEventListener('click', () => toast('Trascina gli scatti dall\u2019app Foto su questa pagina'));
  // Le foto si tolgono una per volta col suo \u2715, oppure a gruppi: si entra in
  // selezione, si toccano quelle da togliere e si conferma una volta sola
  const scelteFoto = new Set();
  const aggiornaBarraFoto = () => {
    const barra = $('#barra-foto');
    if (!barra) return;
    barra.hidden = !scelteFoto.size;
    $('#quante-foto').textContent = scelteFoto.size;
    $$('#photos figure').forEach(f => f.classList.toggle('scelta', scelteFoto.has(+f.dataset.foto)));
  };
  let inSelezione = false;
  // Tutte le foto del viaggio una dopo l'altra: quelle delle soste, quelle
  // delle giornate, quelle degli allenamenti - tutte, in ordine di quando sono
  // state scattate. E' il modo di rivedersi la vacanza senza cercare niente.
  // La lavagna: votare, cambiare stato, farne una sosta. Ogni tocco parla col
  // server e poi la pagina si rifà dov'era: sono in due, e chi guarda vuole
  // vedere subito quello che ha appena fatto l'altro.
  $('#vedi-lavagna')?.addEventListener('click', () => modal(`<h2>🗒️ La lavagna di ${esc(nomeViaggio(trip))}</h2>
    <div class="proposte sola-lettura" style="margin-top:10px">${elencoProposte(d.proposte, d.soste, false, user?.id)}</div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" data-x>Chiudi</button></div>`,
    (el, close) => { $('[data-x]', el).onclick = close; }));

  $$('[data-guarda-tutte]').forEach(b => b.onclick = () => {
    const tutte = photos
      .slice()
      .sort((a, b) => (a.taken_at && b.taken_at ? new Date(a.taken_at) - new Date(b.taken_at)
        : a.taken_at ? -1 : b.taken_at ? 1 : a.id - b.id))
      .map(x => ({ src: `/uploads/${x.filename}`, id: x.id, video: eVideo(x), caption: x.caption || '',
        dove: [x.luogo || (x.stop_id ? soste.find(y => y.id === x.stop_id)?.name : null),
          x.taken_at ? fdate(x.taken_at) : null].filter(Boolean).join(' \u00b7 ') }));
    if (!tutte.length) return toast('Non c\u2019e\u2019 ancora nessuna foto', true);
    apriLente(tutte.map(x => ({ ...x, caption: [x.dove, x.caption].filter(Boolean).join(' \u2014 ') })), 0,
      { carosello: true, secondi: 4 });
  });

  $('#selfoto')?.addEventListener('click', () => {
    inSelezione = !inSelezione;
    $('#selfoto').textContent = inSelezione ? '\u2716\ufe0f Esci dalla selezione' : '\u2611\ufe0f Seleziona';
    $('#photos').classList.toggle('in-selezione', inSelezione);
    if (!inSelezione) { scelteFoto.clear(); }
    aggiornaBarraFoto();
  });
  $('#annulla-foto')?.addEventListener('click', () => { scelteFoto.clear(); aggiornaBarraFoto(); });
  $('#elimina-foto')?.addEventListener('click', safe(async () => {
    const ids = [...scelteFoto];
    if (!ids.length) return;
    if (!await confirmDlg(ids.length === 1 ? 'Eliminare la foto selezionata?' : `Eliminare le ${ids.length} foto selezionate?`)) return;
    const r = await api('/photos/elimina', { method: 'POST', body: { ids } });
    toast(r.eliminate === 1 ? 'Foto eliminata' : `${r.eliminate} foto eliminate`);
    restaQui();
  }));
  $('#photos').onclick = safe(async e => {
    const fig = e.target.closest('figure[data-foto]');
    if (inSelezione && fig && !e.target.closest('[data-del-ph]')) {
      const id = +fig.dataset.foto;
      scelteFoto.has(id) ? scelteFoto.delete(id) : scelteFoto.add(id);
      return aggiornaBarraFoto();
    }
    const b = e.target.closest('[data-del-ph]');
    if (b && await confirmDlg('Eliminare la foto?')) { await api('/photos/' + b.dataset.delPh, { method: 'DELETE' }); restaQui(); }
  });
  // I punti d'interesse arrivano dopo, in sottofondo: quando ci sono, la pagina
  // si rifa' da sola. Ma non mentre scorre un filmato - rifare la pagina vuol
  // dire rifare la mappa, e la mappa e' quella su cui il viaggio sta
  // scorrendo: spariva tutto dopo dodici secondi, sempre, e il filmato non
  // arrivava mai in fondo. Si riprova quando il filmato e' finito.
  // Le soste all'arrivo si aspettano chiedendo, non rifacendo la pagina alla
  // cieca: `aspettaLeSoste` qui sopra racconta cosa andava storto.
  if (legs.some(l => !l.pois)) aspettaLeSoste(id, legs.filter(l => l.pois).length, {
    chiedi: () => api(`/trips/${id}/soste-pronte`),
    ridisegna: restaQui,
    // L'indirizzo porta anche la scheda aperta (#/trip/38/mappa): un confronto
    // esatto con #/trip/<id> non combacerebbe mai piu'. E non basta
    // startsWith: #/trip/380 comincia come #/trip/38.
    qui: () => new RegExp('^#/trip/' + id + '(/|$)').test(location.hash || ''),
    // Rifare la pagina vuol dire rifare la mappa, e la mappa e' quella su cui
    // il viaggio sta scorrendo: spariva tutto dopo dodici secondi e il filmato
    // non arrivava mai in fondo. Vale anche per «Solo questa» e per una voce
    // di legenda tenuta accesa da sola.
    occupato: () => document.body.classList.contains('corsa-in-corso')
      || document.body.classList.contains('una-sola-in-mappa'),
  });
}

// Una sosta segnata: che tipo e', quando ci si sta, e la porta verso park4night
// Dove ci si ferma, secondo chi gira in camper: la sosta breve di passaggio,
// l'infratto — il posto tranquillo trovato per strada — l'area attrezzata, il
// camping, l'appartamento, e «altro» col nome che si vuole.
const TIPI_SOSTA = {
  sosta: ['\u23f8\ufe0f', 'Sosta'],
  infratto: ['\ud83c\udf32', 'Infratto'],
  area_sosta: ['\ud83c\udd7f\ufe0f', 'Area sosta'],
  camping: ['\u26fa', 'Camping'],
  appartamento: ['\ud83c\udfe0', 'Appartamento'],
  // Un punto d'interesse: un castello, una spiaggia, un faro. Non ci si dorme,
  // e il filtro «\ud83d\udc40 da vedere» della pianificazione lo cercava gia' senza
  // che ci fosse un tipo da dargli: finiva per forza sotto «Altro».
  da_vedere: ['\ud83d\udc40', 'Da vedere'],
  altro: ['\ud83d\udccd', 'Altro'],
};

// Quali campi ha senso chiedere per un tipo di sosta. Un castello non si
// prenota per due notti, e una scheda che chiede le notti di un castello
// invita a scriverci dentro un numero che non vuol dire niente.
//
// Un tipo che non si conosce chiede tutto: nascondere i campi di una cosa che
// non si sa che cos'e' vorrebbe dire perdere quello che ci si era scritto.
// In che tipo di spesa finisce il costo di una sosta quando non si sceglie
// niente. **La stessa mappa vive in `src/routes/trips.js`** (CATEGORIA_SOSTA):
// qui serve solo a dire, nella tendina, dove andrebbe da se'.
const CATEGORIA_DA_SE = { camping: 'campeggio', appartamento: 'altro', da_vedere: 'visite' };
const categoriaDaSe = kind => CATEGORIA_DA_SE[kind] || 'area_sosta';
const campiSosta = kind => kind === 'da_vedere'
  ? { notti: false, orari: false, costo: true, data: true }
  : { notti: true, orari: true, costo: true, data: true };

// Quello che, salvando, va svuotato perche' la scheda non lo chiede piu'.
//
// Un campo nascosto si spedisce lo stesso: un camping da 18 euro convertito in
// «da vedere» si portava dietro i suoi 18 euro, che restavano fra le spese del
// viaggio mentre la scheda diceva «niente costo». Ma si svuota **solo** quello
// che davvero non si chiede piu': la data d'arrivo di una visita si chiede, e
// cancellarla le toglierebbe il giorno che «Fissa la partenza» le ha appena
// scritto.
const campiDaAzzerare = kind => {
  const c = campiSosta(kind);
  return [
    ...(c.orari ? [] : ['arrival_time', 'departure_time']),
    ...(c.notti ? [] : ['to_date']),
    ...(c.data ? [] : ['from_date']),
    ...(c.costo ? [] : ['cost']),
  ];
};
const tipoIco = k => (TIPI_SOSTA[k] || TIPI_SOSTA.altro)[0];
const tipoNome = s => s.kind === 'altro' && s.kind_label ? s.kind_label : (TIPI_SOSTA[s.kind] || TIPI_SOSTA.altro)[1];

// Quante notti separano due date: e' il numero che si guarda davvero
const notti = (da, a) => (da && a) ? Math.max(0, Math.round((new Date(a) - new Date(da)) / 86400000)) : 0;
const stelline = n => n ? '\u2605'.repeat(n) + '\u2606'.repeat(5 - n) : '';

// Una sosta segnata: quando si arriva e si riparte, quanto e' piaciuta, quanto
// e' costata, e la porta verso park4night o qualunque altro indirizzo
// Le soste in gruppi: il posto scelto per quella notte, e dietro le riserve
// che gli stanno vicino. Un giorno con un posto scelto e quattro riserve
// occupava cinque righe uguali; su trenta giorni fanno centocinquanta righe,
// e per arrivare al giorno dopo bisogna scorrere quattro posti dove non si e'
// dormito.
//
// Una riserva entra nel gruppo aperto **solo se e' dello stesso giorno**: nello
// stesso giorno possono convivere due varianti del viaggio - la terraferma e
// Skye, nel giro di Scozia - e mescolarne le riserve direbbe «qui vicino» di
// posti a centoventi chilometri l'uno dall'altro. Una riserva che non trova il
// suo principale fa gruppo da sola e resta in chiaro: nasconderla la farebbe
// sparire, e il disegno vieta proprio quello.
// Di che giorno e' questa sosta. Il giorno del viaggio quando c'e'; la data
// d'arrivo quando manca, perche' `stops.giorno` si riempie a mano una sosta
// per volta e la riscrittura una tantum ha riempito solo `alternativa`: senza
// questo ripiego, su un viaggio dove i giorni non sono stati messi le riserve
// restavano tutte in chiaro e la fisarmonica era inerte, senza dirlo.
// La casella sulla scheda chiede «e' questa quella scelta?», la colonna sotto
// risponde «e' una riserva?»: sono la stessa cosa al contrario, e il
// ribaltamento sta qui perche' lo si possa provare.
//
// Una spunta tolta non compare affatto in FormData, e il PUT fonde
// `{...cur, ...body}`: senza questa funzione la chiave mancherebbe, vincerebbe
// il valore vecchio, e togliere la spunta non avrebbe nessun effetto. Una sosta
// nuova nasce con la casella spuntata, quindi scelta.
const alternativaDallaScelta = spunta => !spunta;

const quandoSta = s => s == null ? null
  : s.giorno != null ? 'g' + s.giorno
  : s.from_date ? 'd' + String(s.from_date).slice(0, 10) : null;
const giornoDelGruppo = g => quandoSta(g.principale) ?? quandoSta(g.alternative[0]);
const raggruppaSoste = soste => {
  const gruppi = [];
  for (const sosta of soste || []) {
    if (!sosta.alternativa) { gruppi.push({ principale: sosta, alternative: [] }); continue; }
    // All'indietro, non solo il gruppo appena aperto: le soste arrivano in
    // ordine di data e di id, e una riserva aggiunta dopo - dal programma, che
    // e' il modo normale - ha l'id piu' alto e finisce in fondo all'elenco,
    // lontana dal suo posto scelto. Guardando solo l'ultimo gruppo resterebbe
    // in chiaro per sempre. All'indietro e non in avanti perche' con due
    // varianti nello stesso giorno le riserve stanno sotto la loro, non sotto
    // quella che viene dopo.
    const quando = quandoSta(sosta);
    const suo = quando == null ? null
      : [...gruppi].reverse().find(g => giornoDelGruppo(g) === quando);
    if (suo) suo.alternative.push(sosta);
    else gruppi.push({ principale: null, alternative: [sosta] });
  }
  return gruppi;
};

const CHIAVE_APERTE = tripId => 'camper:aperte:' + tripId;

// Quali fisarmoniche sono aperte, per viaggio. Una sezione che chiudo e
// ritrovo aperta al ricarico non e' un comando: e' una decorazione. Mai
// toccata vuol dire chiusa, che e' come nascono.
//
// try/catch perche' in una finestra privata il solo leggere localStorage puo'
// lanciare: li' si perde la memoria, non la pagina.
const eraAperto = (tripId, chiave) => {
  try { return !!JSON.parse(localStorage.getItem(CHIAVE_APERTE(tripId)) || '{}')[chiave]; }
  catch { return false; }
};
const ricordaAperto = (tripId, chiave, aperto) => {
  try {
    const k = CHIAVE_APERTE(tripId);
    const tutte = JSON.parse(localStorage.getItem(k) || '{}');
    if (aperto) tutte[chiave] = true; else delete tutte[chiave];
    localStorage.setItem(k, JSON.stringify(tutte));
  } catch { /* finestra privata: pazienza */ }
};

// **Tre stati, non due.** `ricordaAperto` cancella la chiave quando si chiude:
// «chiusa da me» e «mai toccata» finiscono nello stesso casellario. Finche' le
// fisarmoniche nascevano chiuse dappertutto la cosa non dava fastidio -- i due
// stati portavano allo stesso disegno. Da quando gli attrezzi della
// pianificazione nascono chiusi sul telefono e aperti sul computer non basta
// piu': «mai toccata» deve poter dire «decidi tu, schermo», e per dirlo deve
// esistere.
const comeEra = (tripId, chiave) => {
  try {
    const v = JSON.parse(localStorage.getItem(CHIAVE_APERTE(tripId)) || '{}')[chiave];
    return v === true || v === false ? v : null;
  } catch { return null; }
};
const ricordaStato = (tripId, chiave, aperto) => {
  try {
    const k = CHIAVE_APERTE(tripId);
    const tutte = JSON.parse(localStorage.getItem(k) || '{}');
    tutte[chiave] = !!aperto;
    localStorage.setItem(k, JSON.stringify(tutte));
  } catch { /* finestra privata: pazienza */ }
};
// Aperta o chiusa adesso: la mano se l'ha toccata, altrimenti lo schermo. Mai
// il contrario -- una sezione che chiudo e ritrovo aperta non e' un comando,
// e' una decorazione.
const attrezzoAperto = (stato, schermoLargo) => (stato == null ? !!schermoLargo : stato);
// **Lo scroll infinito dell'iPhone.** Un viaggio di 29 giorni apriva «Tappe e
// soste» su ventuno schermate di telefono: 29 tappe e 24 gruppi di soste,
// tutti in chiaro insieme. Le prime otto restano fuori, il resto va dietro la
// stessa linguetta delle riserve.
//
// Due cose la rendono onesta invece che furba: dice **quante** ne tiene, cosi'
// non sparisce niente di nascosto; e si **ricorda** di essere stata aperta,
// cosi' chi li vuole tutti li apre una volta sola e non a ogni visita.
const A_SCAGLIONI = 8;
function aScaglioni(righe, chiave, tripId, cosa) {
  if (righe.length <= A_SCAGLIONI) return righe.join('');
  const resto = righe.length - A_SCAGLIONI;
  return righe.slice(0, A_SCAGLIONI).join('')
    + `<details class="riserve altre-righe" data-riserve="${chiave}"${eraAperto(tripId, chiave) ? ' open' : ''}>`
    + `<summary>altre ${resto} ${esc(cosa)}</summary>${righe.slice(A_SCAGLIONI).join('')}</details>`;
}


const sostaRiga = (s, foto = [], copertina = null) => {
  const n = notti(s.from_date, s.to_date);
  const quando = !s.from_date ? '<i>giorni da decidere</i>'
    : fdate(s.from_date) + (s.arrival_time ? ` alle ${s.arrival_time}` : '')
      + (s.to_date && s.to_date !== s.from_date ? ` \u2192 ${fdate(s.to_date)}${s.departure_time ? ` alle ${s.departure_time}` : ''}` : (s.departure_time ? ` \u2192 ${s.departure_time}` : ''))
      + (n ? ` \u00b7 ${n} ${n === 1 ? 'notte' : 'notti'}` : '');
  return `<div class="item sosta" data-sosta-riga="${s.id}"><div class="item-main" style="cursor:default">
    <div class="sport-ico">${tipoIco(s.kind)}</div>
    <div class="dove-sosta">${s.lat != null ? tastoVaiA('sosta', s.id, s.name) + tastoSoloQuesta('sosta', s.id, s.name) : ''}</div>
    <div class="grow"><div class="title">${esc(s.name)}${s.stars ? ` <span class="stelle" title="${s.stars} su 5">${stelline(s.stars)}</span>` : ''}</div>
      <div class="meta"><span class="badge ${s.kind === 'sosta' ? '' : 'ok'}">${esc(tipoNome(s))}</span> \u00b7 ${quando}${s.cost != null ? ` \u00b7 <b>${importoConValuta(s.cost, s.currency, s.rate)}</b>` : ''}${s.cost > 0 ? (s.in_spese ? ' \u00b7 <span class="badge ok" title="Il costo \u00e8 fra le spese del viaggio">nelle spese</span>' : ' \u00b7 <span class="badge warn" title="La spesa l\u2019hai tolta: il tasto \ud83d\udcb6 la rimette">fuori dalle spese</span>') : ''}</div>
      ${s.motivo ? `<div class="meta"><b>\ud83d\udcac ${esc(s.motivo)}</b></div>` : ''}
      ${s.notes ? `<div class="meta">${esc(s.notes)}</div>` : ''}</div></div>
  <div class="item-actions">${tastiPortami(s.lat, s.lon, s.name, 'btn ghost icon soloico')}${s.lat == null && s.p4n_id ? `<button class="btn ghost icon" data-coordinate="${s.id}" title="Prendi il posto da park4night: ha il codice ma non sta sulla mappa">\ud83d\udccd</button>` : ''}${s.cost > 0 && !s.in_spese ? `<button class="btn ghost icon" data-sostaspesa="${s.id}" title="Rimetti il costo fra le spese del viaggio">\ud83d\udcb6</button>` : ''}${s.link ? `<a class="btn ghost icon" href="${esc(s.link)}" target="_blank" rel="noopener" title="${s.p4n_id ? `Posto ${esc(s.p4n_id)} su park4night` : 'Apri il collegamento'}">${s.p4n_id ? '\ud83c\udd7f\ufe0f' : '\ud83d\udd17'}</a>` : ''}
    <button class="btn ghost icon" data-sosta="${s.id}" title="Modifica">\u270f\ufe0f</button>
    <button class="btn ghost danger icon" data-delsosta="${s.id}" title="Elimina">\ud83d\uddd1</button></div>
  <div class="foto-sosta">${foto.map(p => `<figure data-foto="${p.id}" class="${eVideo(p) ? 'e-video' : ''}"><a href="/uploads/${p.filename}" ${datiLente(p)} title="${esc(p.caption || (eVideo(p) ? 'Tocca per guardarlo' : 'Tocca per ingrandire'))}">${facciaMedia(p)}</a>${stellaCopertina(p, copertina)}<button class="del" data-del-ph="${p.id}" title="Elimina">\u2715</button></figure>`).join('')}
    <label class="aggiungi" title="${foto.length ? 'Aggiungi foto a questa sosta' : 'Metti le foto di questa sosta'}">
      <span class="ico">\ud83d\udcf7</span><span>${foto.length ? 'Aggiungi' : 'Foto'}</span>
      <input type="file" data-fotososta="${s.id}" accept="image/*,video/*" multiple hidden></label></div></div>`;
};

// Scheda di una sosta: il posto si cerca come ogni altro luogo, il tipo dice se
// e' un passaggio o una notte, e le date sono i giorni in cui ci si ferma
// Una giornata di viaggio: cosa si e' fatto, e quanto e' valsa. Si apre dal
// diario del viaggio e dal cartello che compare mentre lo si rivede - li' e'
// il momento in cui uno se la ricorda.
function giornataForm(tripId, data, intestazione, corrente, dopo) {
  let stelle = corrente?.stelle || 0;
  const stella = n => `<button type="button" class="stella ${n <= stelle ? 'accesa' : ''}" data-stella="${n}" title="${n} su 5">\u2605</button>`;
  modal(`<h2>${esc(intestazione || fdate(data))}</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Com\u2019\u00e8 andata</label>
        <div class="stelle-scelta" id="stelle">${[1, 2, 3, 4, 5].map(stella).join('')}
          <button type="button" class="btn ghost sm" data-stella="0" title="Togli il giudizio" style="margin-left:8px">\u2715</button></div></div>
      <div><label class="f">Cosa abbiamo fatto</label>
        <textarea name="note" rows="5" maxlength="4000" placeholder="La giornata in due righe: dove si \u00e8 andati, cosa si \u00e8 visto, com\u2019\u00e8 andata a finire">${esc(corrente?.note || '')}</textarea></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = () => { close(); dopo?.(corrente, true); };
    const disegna = () => $$('[data-stella]', el).forEach(b => b.classList.toggle('accesa', +b.dataset.stella && +b.dataset.stella <= stelle));
    $$('[data-stella]', el).forEach(b => b.onclick = () => { stelle = +b.dataset.stella; disegna(); });
    $('[name=note]', el).focus();
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const r = await api(`/trips/${tripId}/giornate/${data}`, { method: 'PUT', body: { note: $('[name=note]', el).value, stelle } });
      close();
      toast(r.note || r.stelle ? 'Giornata salvata' : 'Giornata svuotata');
      dopo?.(r, false);
    });
  });
}

// Il perche' di una sosta, scritto senza aprire tutto il modulo: serve mentre
// si rivede il viaggio, quando il cartellino passa e ci si ricorda che quel
// giorno ci si era fermati per il pranzo.
// Le soste di una tappa, scritte senza aprire il modulo intero: serve mentre
// si rivede il viaggio, che e' quando ci si ricorda del pranzo a Ferrara.
function notaTappaForm(legId, titolo, nota, dopo) {
  modal(`<h2>\ud83d\ude90 ${esc(titolo)}</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Soste lungo la strada</label>
        <input name="notes" maxlength="500" value="${esc(nota || '')}" placeholder="Es. pranzo a Ferrara, rifornimento in A1, visita al borgo">
        <div class="small muted" style="margin-top:4px">Le fermate fatte strada facendo: quelle che non sono un pernotto.</div></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = () => { close(); dopo?.(null); };
    $('[name=notes]', el).focus();
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const r = await api(`/legs/${legId}/nota`, { method: 'PUT', body: { notes: $('[name=notes]', el).value } });
      close();
      toast(r.notes ? 'Soste salvate' : 'Nota tolta');
      dopo?.(r);
    });
  });
}

function motivoSostaForm(sosta, dopo) {
  modal(`<h2>${tipoIco(sosta.kind)} ${esc(sosta.name)}</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Cosa abbiamo fatto</label>
        <textarea name="fatto" rows="4" maxlength="2000" placeholder="Qui: cosa avete visto, chi avete incontrato, com\u2019era">${esc(sosta.fatto || '')}</textarea>
        <div class="small muted" style="margin-top:4px">\u00c8 di questa sosta e solo di questa: alla prossima il campo riparte vuoto.</div></div>
      <div><label class="f">Perch\u00e9 ci si \u00e8 fermati</label>
        <input name="motivo" maxlength="120" value="${esc(sosta.motivo || '')}" placeholder="Es. pranzo, visita al castello, gasolio, riposo">
        <div class="small muted" style="margin-top:4px">\u00c8 quello che fra un anno spiega la deviazione.</div></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = () => { close(); dopo?.(null); };
    $('[name=fatto]', el).focus();
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const r = await api('/soste/' + sosta.id, { method: 'PUT',
        body: { motivo: $('[name=motivo]', el).value, fatto: $('[name=fatto]', el).value } });
      close();
      toast(r.motivo ? 'Motivo salvato' : 'Motivo tolto');
      dopo?.(r);
    });
  });
}

function sostaForm(trip, s = null, preimpostato = null) {
  let luogo = s?.lat != null ? { name: s.name, lat: s.lat, lon: s.lon } : preimpostato;
  let stelle = s?.stars || 0;
  const stella = n => `<button type="button" class="stella ${n <= stelle ? 'accesa' : ''}" data-stella="${n}" title="${n} su 5">\u2605</button>`;
  modal(`<h2>${s ? 'Modifica sosta' : 'Nuova sosta'}</h2><form id="f" class="stack" style="margin-top:14px">
    <div><label class="f">Posto</label><input id="luogo" required value="${esc(s?.name || preimpostato?.name || '')}" placeholder="Cerca area sosta, campeggio, paese\u2026" autocomplete="off"></div>
    <div><label class="f">Tipo</label><select name="kind" id="tipo">${Object.entries(TIPI_SOSTA).map(([k, [ico, nome]]) => `<option value="${k}" ${k === (s?.kind || 'area_sosta') ? 'selected' : ''}>${ico} ${nome}</option>`).join('')}</select></div>
    <div id="riga-altro" ${s?.kind === 'altro' ? '' : 'hidden'}><label class="f">Che cos\u2019\u00e8</label><input name="kind_label" value="${esc(s?.kind_label || '')}" placeholder="Es. agriturismo, parcheggio del rifugio, casa di amici"></div>
    <div class="form-grid" id="riga-orari">
      <div id="cella-arrivo"><label class="f">Arrivo</label><input type="date" name="from_date" value="${s?.from_date ? iso(s.from_date) : (trip.start_date ? iso(trip.start_date) : '')}"></div>
      <div id="cella-ora-arrivo"><label class="f">Ora</label><input type="time" name="arrival_time" value="${esc(s?.arrival_time || '')}"></div>
      <div id="cella-partenza"><label class="f">Partenza</label><input type="date" name="to_date" value="${s?.to_date ? iso(s.to_date) : ''}"></div>
      <div id="cella-ora-partenza"><label class="f">Ora</label><input type="time" name="departure_time" value="${esc(s?.departure_time || '')}"></div>
    </div>
    <div class="row" id="riga-notti" style="gap:10px;align-items:flex-end">
      <div class="field w-sm"><label class="f">Notti</label><input type="number" min="0" max="120" id="notti" value="${notti(s?.from_date, s?.to_date) || ''}" placeholder="0"></div>
      <div class="grow small muted" id="quanti-giorni"></div>
    </div>
    <div><label class="f">Gradimento</label>
      <div class="stelle-scelta" id="stelle">${[1, 2, 3, 4, 5].map(stella).join('')}
        <button type="button" class="btn ghost sm" data-stella="0" title="Togli il giudizio" style="margin-left:8px">\u2715</button></div></div>
    <div id="riga-costo">
      <div class="form-grid">
        <div><label class="f">Costo</label><input type="text" inputmode="decimal" name="cost" value="${s?.cost ?? ''}" placeholder="Es. 18,50"></div>
        <div><label class="f">Valuta</label>${scegliValuta('currency', s?.currency)}</div>
        <div><label class="f">Tipo di spesa</label>
          <select name="categoria_spesa" id="categoria-spesa"><option value=""></option>${(settings.categories || Object.keys(CAT)).map(c => `<option value="${c}" ${s?.categoria_spesa === c ? 'selected' : ''}>${catLabel(c)}</option>`).join('')}</select></div>
      </div>
      <div class="small muted" style="margin-top:4px">Il costo entra da solo fra le spese del viaggio, e si aggiorna se lo cambi. Dalle spese lo puoi togliere quando vuoi.</div></div>
    <div><label class="f">Numero park4night</label><input name="p4n_id" inputmode="numeric" value="${esc(s?.p4n_id || '')}" placeholder="Es. 277443"></div>
    <div class="small muted" style="margin-top:-4px">È il numero della scheda del posto; va bene anche incollare l’indirizzo intero. Da quello il collegamento qui sotto si rifa’ da sé e apre il posto, non la ricerca intorno.</div>
    <div><label class="f">Collegamento</label><input name="link" value="${esc(s?.link || preimpostato?.park4night || '')}" placeholder="park4night, sito del campeggio, qualunque indirizzo"></div>
    <div class="small muted" id="riga-da-vedere" hidden style="margin-top:-4px">Un posto da vedere, non dove si dorme: niente notti e niente orari — se ce n’erano, salvando si tolgono. Il costo invece c’è: il biglietto si scrive qui, e il giorno dice quando. Il collegamento qui sopra apre il sito, il tasto \ud83d\uddfa\ufe0f le indicazioni.</div>
    <div><label class="f">Perch\u00e9 ci si \u00e8 fermati</label><input name="motivo" maxlength="120" value="${esc(s?.motivo || '')}" placeholder="Es. pranzo, visita al castello, gasolio, riposo">
      <div class="small muted" style="margin-top:4px">Di una sosta in itinere \u00e8 la cosa che si dimentica per prima, ed \u00e8 quella che fra un anno spiega la deviazione.</div></div>
    <label class="riga-scelta"><input type="checkbox" name="scelta" ${s?.alternativa ? '' : 'checked'}> \u2705 Questa è quella scelta
      <div class="small muted">Togli la spunta e diventa una riserva: va chiusa dietro alla sosta scelta di quel giorno, e il filmato del viaggio non ci si ferma.</div></label>
    <div><label class="f">Cosa abbiamo fatto</label><textarea name="fatto" rows="3" maxlength="2000" placeholder="Cosa avete visto, chi avete incontrato, com\u2019era">${esc(s?.fatto || '')}</textarea>
      <div class="small muted" style="margin-top:4px">\u00c8 di questa sosta: compare sul cartellino mentre si rivede il viaggio.</div></div>
    <div><label class="f">Commenti</label><textarea name="notes" rows="2" placeholder="Es. carico acqua, silenzioso, ombra la mattina">${esc(s?.notes || '')}</textarea>
      <div class="small muted" style="margin-top:4px">Del posto, non della volta: acqua, ombra, rumore.</div></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">${s ? 'Salva' : 'Aggiungi'}</button></div></form>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      geoInput($('#luogo', el), r => luogo = r);
      // Il nome scritto a mano serve solo ad «altro»: altrimenti sta nascosto
      const tipo = $('#tipo', el);
      // La stessa funzione accorcia la scheda: per «\ud83d\udc40 Da vedere» spariscono
      // date, orari, notti e costo, e compare la riga che dice perche'.
      const secondoIlTipo = () => {
        $('#riga-altro', el).hidden = tipo.value !== 'altro';
        const c = campiSosta(tipo.value);
        // Una visita tiene il giorno e lascia andare gli orari: la riga resta,
        // dentro si spengono le celle che non servono.
        $('#riga-orari', el).hidden = !c.orari && !c.data;
        for (const cella of ['#cella-ora-arrivo', '#cella-ora-partenza']) $(cella, el).hidden = !c.orari;
        $('#cella-partenza', el).hidden = !c.notti;
        $('#cella-arrivo', el).hidden = !c.data;
        $('#riga-notti', el).hidden = !c.notti;
        $('#riga-costo', el).hidden = !c.costo;
        $('#riga-da-vedere', el).hidden = tipo.value !== 'da_vedere';
        // La voce vuota non e' muta: dice dove andrebbe la spesa se non si
        // sceglie niente, col nome vero, e cambia quando cambia il tipo.
        const vuota = $('#categoria-spesa option[value=""]', el);
        if (vuota) vuota.textContent = `da s\u00e9: ${catLabel(categoriaDaSe(tipo.value))}`;
      };
      tipo.onchange = secondoIlTipo;
      secondoIlTipo();

      // Date e notti dicono la stessa cosa: chi tocca l'una aggiorna l'altra
      const dal = $('[name=from_date]', el), al = $('[name=to_date]', el), quante = $('#notti', el);
      const mostraGiorni = () => {
        const n = notti(dal.value, al.value);
        $('#quanti-giorni', el).textContent = !dal.value ? 'Scegli la data di arrivo'
          : n ? `${n} ${n === 1 ? 'notte' : 'notti'} \u00b7 ${n + 1} giorni` : 'Stesso giorno, nessun pernotto';
      };
      const daDate = () => { quante.value = notti(dal.value, al.value) || ''; mostraGiorni(); };
      dal.onchange = al.onchange = daDate;
      quante.oninput = () => {
        const n = Math.max(0, Math.round(+quante.value || 0));
        if (!dal.value) return;
        const d = new Date(dal.value + 'T12:00:00'); d.setDate(d.getDate() + n);
        al.value = iso(d); mostraGiorni();
      };
      mostraGiorni();

      const disegnaStelle = () => $$('[data-stella]', el).forEach(b => b.classList.toggle('accesa', +b.dataset.stella && +b.dataset.stella <= stelle));
      $$('[data-stella]', el).forEach(b => b.onclick = () => { stelle = +b.dataset.stella; disegnaStelle(); });

      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target));
        // Quello che la scheda non chiede piu', non lo manda piu': un campo
        // nascosto si spedisce lo stesso.
        for (const k of campiDaAzzerare(fd.kind)) fd[k] = '';
        const corpo = { ...fd, stars: stelle || '', name: $('#luogo', el).value.trim() || luogo?.name,
          lat: luogo?.lat ?? s?.lat ?? null, lon: luogo?.lon ?? s?.lon ?? null,
          alternativa: alternativaDallaScelta(fd.scelta),
          source: preimpostato ? 'osm' : (s?.source || 'manuale') };
        if (s) await api('/soste/' + s.id, { method: 'PUT', body: corpo });
        else await api(`/trips/${trip.id}/soste`, { method: 'POST', body: corpo });
        close(); restaQui();
      });
    });
}

// Un itinerario pensato su Google Maps diventa tappe: ogni tratto fra due punti
// e' una tappa, con la distanza vera su strada e il gasolio che ne consegue.
// Da un testo incollato si pesca il primo indirizzo: la condivisione di Maps
// sul telefono manda il nome del percorso e sotto il link, e chiedere all'utente
// di ritagliarlo a mano sarebbe fargli fare il lavoro del programma.
const linkNelTesto = t => (String(t || '').match(/https?:\/\/[^\s<>"']+/) || [])[0] || '';

// Il posto da cui si riparte: l'arrivo dell'ultima tappa, o casa. Serve per
// aprire Maps gia' al punto giusto invece che su una mappa qualunque.
const mapsDaCui = legs => {
  const u = legs?.[legs.length - 1];
  const dove = u?.to_lat != null ? `${u.to_lat},${u.to_lon}` : '';
  return dove ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(dove)}` : 'https://www.google.com/maps';
};

// Un itinerario pensato su Google Maps diventa tappe: ogni tratto fra due punti
// e' una tappa, con la distanza vera su strada e il gasolio che ne consegue.
// Si incolla e basta: leggere il collegamento non e' un'altra decisione da
// prendere, e' l'unica cosa che si puo' fare con un collegamento incollato.
function tappeDaMaps(trip, legs) {
  const ultima = legs[legs.length - 1];
  let punti = [], lettoOra = '';
  modal(`<h2>\ud83d\uddfa\ufe0f Tappe da Google Maps</h2>
    <p class="small muted">Su Maps: <b>Indicazioni</b> \u2192 <b>Condividi</b> \u2192 <b>Copia link</b>. Poi incolla qui \u2014 va bene anche tutto il testo che Maps condivide, e il link corto.</p>
    <form id="f" class="stack">
      <div class="row" style="gap:6px;align-items:flex-end">
        <div class="grow"><label class="f">Collegamento</label><input name="url" placeholder="Incolla qui" autocomplete="off"></div>
        <button type="button" class="btn" id="incolla" title="Prendi quello che hai copiato">\ud83d\udccb Incolla</button>
      </div>
      <div class="row between small">
        <a class="btn sm" href="${mapsDaCui(legs)}" target="_blank" rel="noopener">\ud83d\uddfa\ufe0f Apri Google Maps${ultima ? ' da ' + esc(String(ultima.to_name).split(',')[0]) : ''}</a>
        <span class="muted" id="stato-link"></span>
      </div>
      <div class="form-grid">
        <div><label class="f">Data della prima tappa</label><input type="date" name="date" value="${ultima?.date ? iso(ultima.date) : (trip.start_date ? iso(trip.start_date) : today())}"></div>
        <div style="align-self:end"><label class="riga-scelta"><input type="checkbox" name="un_giorno"> Un giorno per tappa</label></div>
      </div>
      <div id="letti"></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary" id="crea" disabled>Crea le tappe</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = close;
    const campo = $('[name=url]', el), stato = $('#stato-link', el);
    const leggi = safe(async testo => {
      const url = linkNelTesto(testo) || String(testo || '').trim();
      if (!url || url === lettoOra) return;
      lettoOra = url;
      stato.textContent = 'leggo\u2026';
      $('#letti', el).innerHTML = '';
      let r;
      try { r = await api('/maps/percorso', { method: 'POST', body: { url } }); }
      catch (e) { stato.textContent = ''; $('#letti', el).innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
      punti = r.punti;
      stato.textContent = '';
      if (punti.length < 2) return $('#letti', el).innerHTML = '<div class="empty">Serve almeno una partenza e un arrivo.</div>';
      const tratti = punti.slice(1).map((p, i) => `${esc(String(punti[i].name).split(',')[0])} \u2192 ${esc(String(p.name).split(',')[0])}`);
      $('#letti', el).innerHTML = `<div class="small"><b>${tratti.length} ${tratti.length === 1 ? 'tappa' : 'tappe'}</b> da ${punti.length} punti</div>
        <div class="quali-tappe" style="margin-top:6px">${tratti.map((t, i) => `<div class="small">${i + 1}. ${t}</div>`).join('')}</div>
        ${r.non_trovati.length ? `<div class="small muted" style="margin-top:6px">Non riconosciuti e saltati: ${esc(r.non_trovati.join(', '))}</div>` : ''}`;
      $('#crea', el).disabled = false;
    });
    // Incollato il collegamento, si legge da se': era l'unica cosa da farci
    campo.addEventListener('paste', e => setTimeout(() => leggi(campo.value), 0));
    let attesa;
    campo.addEventListener('input', () => { clearTimeout(attesa); attesa = setTimeout(() => leggi(campo.value), 700); });
    $('#incolla', el).onclick = safe(async () => {
      let testo = '';
      try { testo = await navigator.clipboard.readText(); }
      catch { return toast('Il browser non mi lascia leggere gli appunti: incolla nel campo con \u2318V', true); }
      campo.value = linkNelTesto(testo) || testo.trim();
      leggi(campo.value);
    });
    setTimeout(() => campo.focus(), 50);
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      if (punti.length < 2) return toast('Incolla prima un percorso di Google Maps', true);
      const fd = Object.fromEntries(new FormData(e.target));
      $('#crea', el).disabled = true; $('#crea', el).textContent = 'Creo le tappe\u2026';
      let quante = 0;
      for (let i = 1; i < punti.length; i++) {
        const giorno = fd.date && fd.un_giorno
          ? iso(new Date(new Date(fd.date + 'T12:00:00').getTime() + (i - 1) * 86400000))
          : (fd.date || null);
        await api(`/trips/${trip.id}/legs`, { method: 'POST', body: { from: punti[i - 1], to: punti[i], date: giorno } });
        quante++;
      }
      close();
      toast(quante === 1 ? 'Tappa creata' : `${quante} tappe create`);
      restaQui();
    });
  });
}

// Un appunto o un indirizzo. Del link basta l'indirizzo: il titolo, se non lo
// si scrive, lo va a leggere il servizio sulla pagina stessa.
function materialeForm(tripId, tipo, m = null) {
  const link = tipo === 'link';
  modal(`<h2>${m ? 'Modifica appunto' : link ? 'Nuovo link' : 'Nuovo appunto'}</h2><form id="f" class="stack" style="margin-top:14px">
    ${link ? `<div><label class="f">Indirizzo</label><input name="url" required placeholder="www.esempio.it/pagina" autocomplete="off"></div>` : ''}
    <div><label class="f">Titolo${link ? ' (vuoto = quello della pagina)' : ''}</label><input name="titolo" value="${esc(m?.titolo || '')}" placeholder="${link ? 'Lo leggo dal sito' : 'Es. traghetti per la Sardegna'}"></div>
    ${link ? '' : `<div><label class="f">Appunto</label><textarea name="testo" rows="7" placeholder="Quello che non deve andare perso: orari, numeri, prezzi, chi ha detto cosa">${esc(m?.testo || '')}</textarea></div>`}
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div></form>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target));
        if (m) await api('/materiali/' + m.id, { method: 'PUT', body: { titolo: fd.titolo, testo: fd.testo } });
        else await api(`/trips/${tripId}/materiali`, { method: 'POST', body: { ...fd, tipo } });
        close(); restaQui();
      });
    });
}

function legForm(trip, legs, leg = null, costi = null) {
  const last = legs[legs.length - 1];
  let from = leg ? { name: leg.from_name, lat: leg.from_lat, lon: leg.from_lon } : last ? { name: last.to_name, lat: last.to_lat, lon: last.to_lon } : null;
  let to = leg ? { name: leg.to_name, lat: leg.to_lat, lon: leg.to_lon } : null;
  // Le strade possibili fra i due punti, con quanto costano. Si cercano da sole
  // appena ci sono partenza e arrivo: chiederle con un tasto sarebbe far premere
  // un tasto per avere l'unica cosa che serve.
  let varianti = [], scelta = null, sceltaEsplicita = false, cercandoPer = '';
  modal(`<h2>${leg ? 'Modifica tappa' : 'Nuova tappa'}</h2><form id="f" class="stack" style="margin-top:14px">
    <div><label class="f">Come</label><select name="mezzo" id="mezzo">${Object.entries(MEZZI).map(([k, [ico, nome]]) => `<option value="${k}" ${k === mezzoDi(leg) ? 'selected' : ''}>${ico} ${nome}</option>`).join('')}</select></div>
    <div><label class="f">Partenza</label><input id="from" required value="${esc(from?.name || '')}" placeholder="Cerca citt\u00e0 o luogo\u2026" autocomplete="off"></div>
    <div><label class="f">Arrivo</label><input id="to" required value="${esc(to?.name || '')}" placeholder="Cerca citt\u00e0 o luogo\u2026" autocomplete="off"></div>
    <div class="form-grid"><div><label class="f">Data</label><input type="date" name="date" value="${leg?.date ? iso(leg.date) : (last?.date ? iso(last.date) : (trip.start_date ? iso(trip.start_date) : today()))}"></div>
      <div id="riga-gasolio"><label class="f">Gasolio \u20ac/l (vuoto = ${trip.fuel_price ?? settings.vehicle?.fuel_price})</label><input type="number" step="0.001" name="fuel_price" value="${leg?.fuel_price ?? ''}" placeholder="${trip.fuel_price ?? settings.vehicle?.fuel_price}"></div></div>
    <div id="altimetria" hidden class="form-grid">
      <div><label class="f">Dislivello (m)</label><input type="number" step="1" min="0" name="salita_m" value="${leg?.salita_m ?? ''}" placeholder="vuoto = non si sa">
        <div class="small muted">Lasciandolo vuoto resta «non misurato», che non è come scrivere zero.</div></div>
      <div><label class="f">Salita più ripida (%)</label><input type="number" step="0.1" min="0" name="pendenza_max" value="${leg?.pendenza_max ?? ''}" placeholder="vuoto = non si sa"></div>
    </div>
    <div id="biglietto" hidden class="stack">
      <div class="form-grid">
        <div><label class="f">Compagnia</label><input name="compagnia" value="${esc(leg?.compagnia || '')}" placeholder="Es. Moby, ITA Airways, Trenitalia"></div>
        <div><label class="f">Numero</label><input name="codice" value="${esc(leg?.codice || '')}" placeholder="Es. MY 512, AZ 1234, IC 589"></div>
      </div>
      <div class="form-grid">
        <div><label class="f">Partenza (ora)</label><input type="time" name="start_time" value="${esc(leg?.start_time || '')}"></div>
        <div><label class="f">Arrivo (ora)</label><input type="time" name="end_time" value="${esc(leg?.end_time || '')}"></div>
        <div><label class="f">Tariffa</label><input type="text" inputmode="decimal" name="tariffa" value="${leg?.tariffa ?? ''}" placeholder="Es. 180,50"></div>
        <div><label class="f">Valuta</label>${scegliValuta('tariffa_currency', leg?.tariffa_currency)}</div>
      </div>
      <div><label class="f">Sconto</label><input name="sconto" value="${esc(leg?.sconto || '')}" placeholder="Es. socio Touring -10%, bimbi gratis"></div>
      <div><label class="f">Condizioni</label><textarea name="condizioni" rows="2" placeholder="Es. cabina interna, camper fino a 7 m, modificabile entro 48 h, bagaglio 20 kg">${esc(leg?.condizioni || '')}</textarea></div>
      <p class="small muted" style="margin:-4px 0 0">La tariffa entra da sola fra le spese del viaggio, nella categoria del mezzo. I chilometri di questa tappa non contano come chilometri di camper, e le ore non sono ore di guida.</p>
    </div>
    ${leg && leg.source === 'carlock' ? `<div><label class="f">Ci siamo passati per\u2026 <span class="small muted">(cambia la riga sulla mappa)</span></label>
      <input name="via" maxlength="300" value="${esc((leg.via || []).map(p => p.nome).join(', '))}" placeholder="Es. Vidor, Pieve di Soligo">
      <div class="small muted" style="margin-top:4px">Il tracker registra <b>quanto</b> si \u00e8 percorso, non <b>per dove</b>: la riga sulla mappa \u00e8 ricostruita, e di suo prende la strada pi\u00f9 probabile. Scrivi qui i posti attraversati, nell\u2019ordine, e la riga passa di l\u00ec. I chilometri non cambiano: quelli sono veri.</div></div>` : ''}
    <div><label class="f">Soste lungo la strada e note <span class="small muted">(non cambia la riga sulla mappa)</span></label><input name="notes" maxlength="500" value="${esc(leg?.notes || '')}" placeholder="Es. pranzo a Ferrara, rifornimento in A1, deviazione per il borgo">
      <div class="small muted" style="margin-top:4px">Le fermate fatte in viaggio: quelle che non sono un pernotto e non hanno una scheda tutta loro. Per <b>disegnare</b> una strada diversa c\u2019\u00e8 il campo qui sopra.</div></div>
    <div id="costi-camper">${leg ? `<div class="form-grid">
      <div><label class="f">Costo gasolio €</label><input type="number" step="0.01" min="0" name="costo_gasolio" value="${costi?.gMano && costi.g != null ? (+costi.g).toFixed(2) : ''}" placeholder="${costi?.g != null ? (+costi.g).toFixed(2) : 'calcolato'}"></div>
      <div><label class="f">Km in autostrada</label><input type="number" step="0.1" min="0" name="pedaggio_km" value="${leg.pedaggio_km ?? ''}" placeholder="0">
        <div class="small muted" style="margin-top:4px">Dipende dalla strada: se la riga si ridisegna, questo numero si rif\u00e0.</div></div>
      <div><label class="f">Costo pedaggi €</label><input type="number" step="0.01" min="0" name="costo_pedaggio" value="${costi?.pMano && costi.p != null ? (+costi.p).toFixed(2) : ''}" placeholder="${costi?.p != null ? (+costi.p).toFixed(2) : 'calcolato'}"></div></div>
    <p class="small muted" style="margin:-4px 0 0">Lascia vuoti gli importi e li calcola: il gasolio dai chilometri e dal prezzo al litro, il pedaggio dai chilometri di autostrada a ${eur(settings.vehicle?.toll_per_km ?? 0.09)} al km. Scrivi una cifra e resta quella, anche nel totale del viaggio; svuota il campo per tornare al calcolo.</p>
    <label class="riga-scelta"><input type="checkbox" name="gasolio" ${leg.senza_gasolio ? '' : 'checked'}> Calcola da solo il gasolio di questa tappa
      <span class="small muted">${leg.senza_gasolio ? 'Ora e\u2019 spento: la spesa l\u2019hai tolta a mano.' : 'La spesa si aggiorna con i chilometri e il prezzo.'}</span></label>
    <label class="riga-scelta"><input type="checkbox" name="pedaggio" ${leg.senza_pedaggio ? '' : 'checked'}> Calcola da solo il pedaggio di questa tappa
      <span class="small muted">${leg.senza_pedaggio ? 'Ora e\u2019 spento: la spesa l\u2019hai tolta a mano.' : 'Senza chilometri di autostrada non viene nessuna spesa.'}</span></label>` : ''}</div>
    <div id="strade"></div><div id="pmap" class="map sm" style="display:none"></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">${leg ? 'Salva' : 'Aggiungi'}</button></div></form>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      const kml = num(trip.km_per_liter, 10) || 10;
      const prezzo = () => +String($('[name=fuel_price]', el).value || trip.fuel_price || settings.vehicle?.fuel_price || 0).replace(',', '.');
      let pmap;

      const disegna = () => {
        const tracce = (scelta?.tratte || []).flatMap(x => x.geometry || []);
        const m = $('#pmap', el);
        if (!tracce.length) { m.style.display = 'none'; return; }
        m.style.display = 'block';
        if (!pmap) pmap = makeMap(m, { simple: true });
        else pmap.eachLayer(l => l instanceof L.Polyline && pmap.removeLayer(l));
        pmap.invalidateSize();
        pmap.fitBounds(L.polyline(tracce, { color: '#0f766e', weight: 4 }).addTo(pmap).getBounds(), { padding: [10, 10] });
      };

      const mostra = () => {
        $('#strade', el).innerHTML = varianti.map(x => {
          const litri = x.distance_km / kml;
          return `<div class="variante ${x.chiave === scelta?.chiave ? 'scelto' : ''}" data-variante="${x.chiave}">
            <div class="row between"><b>${esc(x.nome)}</b><b>${num(x.distance_km)} km</b></div>
            <div class="small muted">${dur(x.duration_min * 60)} di guida \u00b7 ${num(litri)} l \u00b7 <b>${eur(litri * prezzo())}</b> di gasolio${x.stimato ? ' \u00b7 \u26a0\ufe0f distanza stimata' : ''}</div>
            ${x.pedaggio_km == null ? '' : x.pedaggio_km > 0
              ? `<div class="small muted">\ud83d\udee3\ufe0f ${num(x.pedaggio_km)} km a pedaggio \u00b7 <b>${eur(x.pedaggio)}</b> stimati</div>`
              : '<div class="small muted">\ud83d\udee3\ufe0f nessun tratto a pedaggio</div>'}</div>`;
        }).join('') + (scelta ? `<div class="small" style="margin-top:6px"><a class="btn sm" href="${mapsPerVariante(from, to, scelta)}" target="_blank" rel="noopener">\ud83d\uddfa\ufe0f Vedi su Google Maps${varianti.length > 1 ? ` \u00b7 ${esc(scelta.nome.toLowerCase())}` : ''}</a></div>` : '');
        $$('[data-variante]', el).forEach(c => c.onclick = () => {
          scelta = varianti.find(x => x.chiave === c.dataset.variante);
          sceltaEsplicita = true;
          mostra(); disegna();
        });
      };

      // Un traghetto o un volo non hanno strade fra cui scegliere e non
      // consumano gasolio: i pezzi che parlano di strada se ne vanno, e al loro
      // posto compare il biglietto
      const mezzo = () => $('#mezzo', el).value;
      const mostraMezzo = () => {
        const camper = mezzo() === 'camper';
        // Il riquadro del biglietto promette che «la tariffa entra da sola fra
        // le spese». Per bici e piedi non entra: `MEZZI` non da' loro una
        // categoria di spesa, per scelta, perche' una pedalata non si paga.
        // Offrirlo lo stesso vuol dire far scrivere dodici euro a qualcuno e
        // non fargli vedere nessuna spesa, senza spiegazione.
        $('#biglietto', el).hidden = camper || A_MUSCOLI.has(mezzo());
        // Dislivello e pendenza si dicono solo di un giro: di una tappa in
        // camper o in traghetto non vuol dire niente quanto si è saliti.
        $('#altimetria', el).hidden = !A_MUSCOLI.has(mezzo());
        $('#riga-gasolio', el).hidden = !camper;
        $('#costi-camper', el).hidden = !camper;
        $('#strade', el).hidden = !camper;
        if (!camper) $('#pmap', el).style.display = 'none';
        if (camper) cerca();
      };

      const cerca = safe(async () => {
        if (mezzo() !== 'camper') return;
        if (!from?.lat || !to?.lat) { $('#strade', el).innerHTML = '<div class="small muted">Scegli partenza e arrivo dai suggerimenti: le strade possibili le trovo da sola.</div>'; return; }
        const chiave = `${from.lat},${from.lon}>${to.lat},${to.lon}`;
        if (chiave === cercandoPer) return;
        cercandoPer = chiave;
        $('#strade', el).innerHTML = '<div class="small muted">Cerco le strade possibili\u2026</div>';
        let r;
        try { r = await api('/route/opzioni', { method: 'POST', body: { punti: [from, to], km_per_liter: kml, fuel_price: prezzo() } }); }
        catch (e) {
          cercandoPer = '';
          $('#strade', el).innerHTML = `<div class="small muted">${esc(e.message)} \u00b7 <button type="button" class="btn sm ghost" id="riprova">Riprova</button></div>`;
          $('#riprova', el).onclick = cerca;
          return;
        }
        varianti = r.varianti || [];
        scelta = varianti[0] || null;
        sceltaEsplicita = false;
        mostra(); disegna();
      });

      geoInput($('#from', el), r => { from = r; cerca(); });
      geoInput($('#to', el), r => { to = r; cerca(); });
      $('[name=fuel_price]', el).addEventListener('input', () => { if (varianti.length) mostra(); });
      $('#mezzo', el).onchange = mostraMezzo;
      mostraMezzo();

      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        if (!from?.lat || !to?.lat) return toast('Scegli partenza e arrivo dai suggerimenti', true);
        const fd = Object.fromEntries(new FormData(e.target));
        const body = { from, to, date: fd.date || null, fuel_price: fd.fuel_price || null, notes: fd.notes,
          mezzo: fd.mezzo, compagnia: fd.compagnia, codice: fd.codice, tariffa: fd.tariffa,
          tariffa_currency: fd.tariffa_currency, condizioni: fd.condizioni, sconto: fd.sconto,
          start_time: fd.start_time, end_time: fd.end_time };
        if (leg) {
          body.senza_gasolio = !fd.gasolio;
          body.senza_pedaggio = !fd.pedaggio;
          body.pedaggio_km = fd.pedaggio_km ?? '';
          // Stringa vuota vuol dire «torna a calcolarlo»: va distinta dal campo
          // che nessuno ha toccato, e per questo si manda sempre
          body.costo_gasolio = fd.costo_gasolio ?? '';
          body.costo_pedaggio = fd.costo_pedaggio ?? '';
        }
        // La strada scelta si porta dietro il suo disegno. Su una tappa che
        // esiste gia' si manda solo se e' stata scelta davvero: una tappa di
        // CarLock ha il tracciato vero, e non va sostituito da uno previsto.
        if (fd.mezzo === 'camper' && scelta?.tratte?.[0]?.geometry && (!leg || sceltaEsplicita)) {
          body.percorso = { distance_km: scelta.distance_km, duration_min: scelta.duration_min, geometry: scelta.tratte[0].geometry, stimato: scelta.stimato,
            pedaggio_km: scelta.tratte[0].pedaggio_km ?? scelta.pedaggio_km ?? null };
        }
        const r = leg ? await api('/legs/' + leg.id, { method: 'PUT', body }) : await api(`/trips/${trip.id}/legs`, { method: 'POST', body });
        if (r.routing_warning) toast(r.routing_warning, true);
        // I punti per cui si e' passati vanno per la loro strada: il
        // geocoding e il ridisegno stanno in una rotta sua, e il salvataggio
        // della tappa non deve aspettarli ne' fallire per loro.
        if (leg && fd.via !== undefined && fd.via !== (leg.via || []).map(x => x.nome).join(', ')) {
          const v = await api(`/legs/${leg.id}/via`, { method: 'POST', body: { nomi: fd.via } });
          if (v?.troppi > 0) {
            toast(`Ne tengo ${v.via.length}: gli altri ${v.troppi} li ho lasciati fuori, perch\u00e9 ogni posto costa una ricerca e un pezzo di strada da calcolare.`, true);
          }
          if (v?.non_trovati?.length) {
            toast(`Non ho trovato: ${v.non_trovati.join(', ')}. Il nome resta scritto: provane uno piu\u2019 preciso.`, true);
          } else if (v?.ridisegnata === false) {
            toast('Punti salvati, ma la riga non si \u00e8 rifatta: riprova da Modifica.', true);
          } else if (v?.stimata) {
            // Il servizio dei percorsi non ha risposto e la riga e' una stima
            // in linea d'aria: va detto, come lo dice la creazione di una
            // tappa. Una riga dritta fra due paesi non e' una strada.
            toast('Il servizio dei percorsi non ha risposto: la riga \u00e8 una stima in linea d\u2019aria, non una strada.', true);
          }
        }
        close(); restaQui();
      });
    });
}

// Ridisegnare la strada di una tappa: chiedendo per dove si e' passati.
//
// Il tracker registra **quanto** si e' percorso, non **per dove**: la riga
// sulla mappa e' sempre una ricostruzione, e di suo il programma prende la
// strada piu' probabile fra le due che il navigatore propone. Quando quella
// giusta non e' nessuna delle due, l'unico che lo sa e' chi ha guidato.
//
// I chilometri e gli orari non si toccano: sono veri, e sono la base del
// gasolio e dei totali del viaggio. Cambia il disegno.
function ridisegnaTappa(l) {
  if (!l) return;
  const scritti = (l.via || []).map(p => p.nome).join(', ');
  const lunga = lungaQuantoRiga(l.geometry);
  modal(`<h2>\ud83e\udded Ridisegna la strada</h2>
    <p class="small muted"><b>${esc(String(l.from_name).split(',')[0])} \u2192 ${esc(String(l.to_name).split(',')[0])}</b>
      \u00b7 ${num(l.distance_km)} km veri${lunga ? ` \u00b7 la riga di adesso ne misura ${num(lunga, 0)}` : ''}.
      Il tracker registra quanto si \u00e8 percorso, <b>non per dove</b>: questa riga \u00e8 ricostruita.</p>
    <form id="f" class="stack">
      <div><label class="f">Per dove siete passati davvero?</label>
        <input name="via" maxlength="300" value="${esc(scritti)}" placeholder="Es. Vidor, Pieve di Soligo" autocomplete="off">
        <div class="small muted" style="margin-top:4px">I posti attraversati, <b>nell\u2019ordine</b>, separati da virgola. Fino a otto.
          Lascia vuoto e rifaccio il conto da solo, scegliendo la strada che misura pi\u00f9 vicino ai ${num(l.distance_km)} km veri.</div></div>
      <div><label class="f">Avete fatto l’autostrada?</label>
        ${[['', 'Non lo so', `scelgo io la strada che misura più vicino ai ${num(l.distance_km)} km veri`],
           ['si', 'Sì', 'prendo la più rapida, che è quella che usa l’autostrada'],
           ['no', 'No', 'chiedo la strada che evita i pedaggi']].map(([v, titolo, spiega]) =>
          `<label class="riga-scelta"><input type="radio" name="pedaggi" value="${v}" ${(l.pedaggi_dichiarati || '') === v ? 'checked' : ''}> ${titolo}
            <span class="small muted">— ${spiega}</span></label>`).join('')}</div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Ridisegna</button></div>
    </form>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const nomi = $('[name=via]', el).value;
        const pedaggi = $('[name=pedaggi]:checked', el)?.value ?? '';
        toast(pedaggi === 'no' ? 'Cerco la strada che evita i pedaggi\u2026'
          : nomi.trim() ? 'Cerco i posti e rifaccio la strada\u2026' : 'Cerco la strada che misura quei chilometri\u2026');
        const r = await api(`/legs/${l.id}/via`, { method: 'POST', body: { nomi, pedaggi } });
        close();
        if (r.troppi > 0) toast(`Ne tengo ${r.via.length}: gli altri ${r.troppi} li ho lasciati fuori, perch\u00e9 ogni posto costa una ricerca e un pezzo di strada da calcolare.`, true);
        // L'autostrada dichiarata contro quella che e' venuta fuori. Disegnare
        // un'autostrada dopo un \u00abniente autostrada\u00bb senza dirlo e' la direzione
        // rassicurante dell'errore, cioe' quella che questo lavoro chiude.
        if (r.pedaggi_avviso === 'ne_fa_comunque')
          toast(`Fra quei posti non ho trovato una strada senza pedaggi: questa ne fa ${num(r.pedaggio_km)} km. La riga l\u2019ho disegnata comunque.`, true);
        else if (r.pedaggi_avviso === 'non_ne_fa')
          toast('Hai detto autostrada, ma su questa strada non ce n\u2019\u00e8: di pedaggi non ne fa nemmeno un chilometro.', true);
        else if (r.pedaggi_avviso === 'non_chiedibile')
          toast('La strada senza pedaggi non l\u2019ho potuta chiedere: il servizio dei percorsi non ha risposto. Ho disegnato la pi\u00f9 rapida, che l\u2019autostrada la usa.', true);
        if (r.non_trovati?.length) toast(`Non ho trovato: ${r.non_trovati.join(', ')}. Il nome resta scritto: provane uno pi\u00f9 preciso.`, true);
        else if (r.ridisegnata === false) toast('La riga non si \u00e8 rifatta: riprova fra poco.', true);
        else if (r.stimata) toast('Il servizio dei percorsi non ha risposto: la riga \u00e8 una stima in linea d\u2019aria, non una strada.', true);
        else toast(nomi.trim() ? 'Ridisegnata passando di l\u00ec.' : 'Ridisegnata.');
        restaQui();
      });
    });
}

// Il percorso vero di una tappa sola. Il file di CarLock copre mesi: qui si
// guardano solo i tragitti intorno al giorno di questa tappa, e se ne sceglie
// uno — o piu' d'uno, se quel giorno si e' viaggiato a pezzi.
function carlockPerTappa(trip, leg) {
  let tratte = [];
  modal(`<h2>\ud83d\udce1 Percorso reale di questa tappa</h2>
    <p class="small muted"><b>${esc(String(leg.from_name).split(',')[0])} \u2192 ${esc(String(leg.to_name).split(',')[0])}</b>${leg.date ? ` \u00b7 ${fdate(leg.date)}` : ''} \u00b7 ora ${num(leg.distance_km)} km.
      Da <b>my.carlock.co</b> \u2192 Trips \u2192 icona <b>CSV</b>. La tappa prende i chilometri e gli orari veri; le altre non si toccano.</p>
    <form id="f" class="stack">
      <input type="file" name="file" accept=".csv,.xls,.xlsx,text/csv,text/plain,application/csv" required>
      <div class="form-grid">
        <div><label class="f">Giorni intorno alla tappa</label><select name="giorni">${[0, 1, 3, 7, 30].map(g => `<option value="${g}" ${g === 1 ? 'selected' : ''}>${g === 0 ? 'solo quel giorno' : '\u00b1 ' + g + (g === 1 ? ' giorno' : ' giorni')}</option>`).join('')}</select></div>
        <div><label class="f">Unisci soste pi\u00f9 brevi di (min)</label><input type="number" name="merge_gap_min" value="30"></div>
      </div>
      <div id="tratte"></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary" id="applica" disabled>Porta nella tappa</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = close;
    const leggi = safe(async () => {
      if (!$('[name=file]', el).files[0]) return;
      $('#tratte', el).innerHTML = '<div class="muted small">Leggo il file\u2026</div>';
      const fd = new FormData($('#f', el));
      const r = await api(`/legs/${leg.id}/carlock?preview=1`, { method: 'POST', body: fd });
      tratte = r.tratte;
      if (!tratte.length) { $('#tratte', el).innerHTML = `<div class="empty">Nessun tragitto in questo periodo (${r.nel_file} nel file). Allarga i giorni intorno alla tappa.</div>`; $('#applica', el).disabled = true; return; }
      $('#tratte', el).innerHTML = `<div class="small muted">Scegli il tragitto \u2014 pi\u00f9 d\u2019uno diventa una tappa sola</div>
        <div class="quali-tappe" style="margin-top:6px">${tratte.map((t, i) => `<label><input type="checkbox" class="una-tratta" value="${i}">
          <span>${fdate(t.date)} ${t.start}\u2013${t.end} \u00b7 ${esc(t.from)} \u2192 ${esc(t.to)}
          <span class="muted">\u00b7 ${num(t.km)} km${t.merged > 1 ? ` \u00b7 ${t.merged} tratte` : ''}</span></span></label>`).join('')}</div>`;
      const spunte = $$('.una-tratta', el);
      spunte.forEach(c => c.onchange = () => { $('#applica', el).disabled = !$$('.una-tratta:checked', el).length; });
      // Con un solo candidato la scelta e' gia' fatta
      if (spunte.length === 1) { spunte[0].checked = true; $('#applica', el).disabled = false; }
    });
    $('[name=file]', el).onchange = leggi;
    $('[name=giorni]', el).onchange = leggi;
    $('[name=merge_gap_min]', el).onchange = leggi;
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const scelte = $$('.una-tratta:checked', el).map(c => tratte[+c.value].external_id);
      if (!scelte.length) return toast('Scegli almeno un tragitto', true);
      $('#applica', el).disabled = true; $('#applica', el).textContent = 'Porto nella tappa\u2026';
      const fd = new FormData($('#f', el));
      fd.set('scelte', scelte.join('\n'));
      const r = await api(`/legs/${leg.id}/carlock`, { method: 'POST', body: fd });
      close();
      toast(`Tappa aggiornata: ${num(r.km)} km reali${r.tratte > 1 ? ` da ${r.tratte} tratte` : ''}`);
      restaQui();
    });
  });
}

function carlockImport(trip, openTrips = [], sostituisciDefault = false) {
  // Le tappe previste sono quelle senza identificativo CarLock: se ce ne sono,
  // si puo' scegliere di lasciargli il posto invece di affiancarle
  const previste = (trip?.legs || []).filter(l => !l.external_id);
  modal(`<h2>\ud83d\udce1 ${sostituisciDefault ? 'Sostituisci con il percorso reale' : 'Importa da CarLock'}</h2>
    <p class="small muted">Su <b>my.carlock.co</b> → Trips → scegli le date → icona <b>CSV</b> (va bene anche l'XLS). Ogni tragitto diventa una tappa con i km reali percorsi; il gasolio viene calcolato su quelli.</p>
    <form id="f" class="stack">
      <input type="file" name="file" accept=".csv,.xls,.xlsx,text/csv,text/plain,application/csv" required>
      ${trip ? '' : `<div><label class="f">In quale viaggio</label><select id="dest"><option value="new">➕ Nuovo viaggio (date prese dal file)</option>${openTrips.map(t => `<option value="${t.id}">${esc(nomeViaggio(t))} (${dateViaggio(t)})</option>`).join('')}</select></div>`}
      <div class="form-grid"><div><label class="f">Ignora tratte sotto (km)</label><input type="number" step="0.5" name="min_km" value="3"></div><div><label class="f">Unisci soste più brevi di (min)</label><input type="number" name="merge_gap_min" value="30"></div></div>
      ${previste.length ? `<label class="row small" style="align-items:flex-start;gap:8px;flex-wrap:nowrap"><input type="checkbox" id="sost" ${sostituisciDefault ? 'checked' : ''} style="flex:0 0 auto;margin-top:2px">
        <span class="grow">Sostituisci le <b>tappe previste</b> con quelle davvero percorse<br><span class="muted">Le tappe scelte e il loro gasolio stimato spariscono; restano le spese che hai scritto tu.</span></span></label>
      <div class="quali-tappe" id="quali" ${sostituisciDefault ? '' : 'hidden'}>
        <div class="small muted">Quali sostituire \u2014 togli la spunta a quelle che vuoi tenere</div>
        ${previste.map((l, i) => `<label><input type="checkbox" class="una-tappa" value="${l.id}" checked>
          <span>${i + 1}. ${esc(String(l.from_name).split(',')[0])} \u2192 ${esc(String(l.to_name).split(',')[0])}
          <span class="muted">\u00b7 ${l.date ? fdate(l.date) : 'senza data'} \u00b7 ${num(l.distance_km)} km</span></span></label>`).join('')}
        <div class="row" style="gap:6px"><button type="button" class="btn sm ghost" id="tutte">Tutte</button><button type="button" class="btn sm ghost" id="nessuna">Nessuna</button></div>
      </div>` : ''}
      <label class="row small" id="datesRow" ${trip ? '' : 'style="display:none"'}><input type="checkbox" name="only_trip_dates" checked style="width:auto"> Solo le date del viaggio${trip ? ` (${trip.start_date ? fdate(trip.start_date) : '…'} → ${trip.end_date ? fdate(trip.end_date) : 'oggi'})` : ''}</label>
      <div class="row"><label class="row small" style="flex:0 0 auto"><input type="checkbox" id="splitChk" ${trip ? '' : 'checked'} style="width:auto"> Dividi in viaggi separati (casa → casa)</label><div class="grow"><input name="split_home" value="Susegana" placeholder="Nome di casa (es. Susegana)"></div></div>
      <div id="prev"></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button type="button" class="btn" id="pv">Anteprima</button><button class="btn primary" id="go" disabled>Importa</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = close;
    const dest = () => trip ? String(trip.id) : $('#dest', el).value;
    $('#dest', el)?.addEventListener('change', () => { $('#datesRow', el).style.display = dest() === 'new' ? 'none' : ''; $('#go', el).disabled = true; });
    // L'elenco delle tappe da sostituire si mostra solo quando serve
    $('#sost', el)?.addEventListener('change', e => { $('#quali', el).hidden = !e.target.checked; });
    $('#tutte', el)?.addEventListener('click', () => $$('.una-tappa', el).forEach(c => c.checked = true));
    $('#nessuna', el)?.addEventListener('click', () => $$('.una-tappa', el).forEach(c => c.checked = false));
    const fd = () => { const f = new FormData($('#f', el)); f.set('only_trip_dates', dest() !== 'new' && $('[name=only_trip_dates]', el).checked ? 'true' : 'false'); if (!$('#splitChk', el).checked) f.delete('split_home'); if ($('#sost', el)?.checked) f.set('sostituisci_ids', $$('.una-tappa:checked', el).map(c => c.value).join(',')); return f; };
    let last = null;
    // per "nuovo viaggio" l'anteprima usa un viaggio aperto qualsiasi solo per leggere il file (nessun filtro date)
    const previewTrip = () => dest() === 'new' ? 'new' : dest();
    $('#pv', el).onclick = safe(async () => {
      if (!$('[name=file]', el).files[0]) return toast('Scegli il file esportato da CarLock', true);
      $('#prev', el).innerHTML = '<div class="muted small">Analizzo il file…</div>';
      const r = last = await api(`/trips/${previewTrip()}/import/carlock?preview=1`, { method: 'POST', body: fd() });
      $('#prev', el).innerHTML = `<div class="small" style="margin-bottom:6px"><b>${r.to_import} tappe</b> per <b>${num(r.km)} km</b> · ${r.total} tragitti nel file${r.out_of_range ? `, ${r.out_of_range} fuori dalle date` : ''}${r.short ? `, ${r.short} troppo brevi` : ''}${r.duplicates ? `, ${r.duplicates} già importati` : ''}</div>
        <div style="max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:10px"><table><tbody>${r.legs.map(l => `<tr><td class="small nowrap">${fdate(l.date)} ${l.start}</td><td class="small">${esc(l.from)} → ${esc(l.to)}${l.merged > 1 ? ` <span class="muted">(${l.merged} tratte)</span>` : ''}</td><td class="num small">${num(l.km)} km</td></tr>`).join('') || '<tr><td class="empty">Niente da importare</td></tr>'}</tbody></table></div>`;
      $('#go', el).disabled = !r.to_import;
    });
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault(); $('#go', el).disabled = true; $('#go', el).textContent = 'Importo… (geocodifica in corso)';
      let target = dest();
      if (target === 'new') {
        const t = await api('/trips', { method: 'POST', body: { title: `Viaggio CarLock ${last?.first_date ? fdate(last.first_date) : ''}`.trim(), start_date: last?.first_date || null, end_date: last?.last_date || null } });
        target = t.id;
      }
      const r = await api(`/trips/${target}/import/carlock`, { method: 'POST', body: fd() });
      close();
      if (r.split?.created?.length) { toast(`Importate ${r.imported} tappe, divise in ${r.split.created.length} viaggi`); location.hash = '#/'; render(); return; }
      if (!trip) location.hash = '#/trip/' + target;
      if (!r.imported && r.geocode_failed.length) modal(`<h2>Import non riuscito</h2>
        <p>${r.geocode_failed.length === 1 ? 'Non ho trovato sulla mappa questo indirizzo' : `Non ho trovato sulla mappa questi ${r.geocode_failed.length} indirizzi`}, scritti così da CarLock:</p>
        <ul class="small" style="margin:0 0 10px 18px">${r.geocode_failed.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
        ${r.geocode_errors?.length
          ? `<p class="small muted">Il servizio di ricerca ha risposto: ${esc(r.geocode_errors.join(' · '))}</p><p class="small">Qui conviene riprovare fra qualche minuto: i geocoder gratuiti limitano le richieste.</p>`
          : `<p class="small">Il servizio ha risposto senza errori: quel nome, per la mappa, non esiste. Scrivi la tappa a mano, oppure correggi l'indirizzo nel file di CarLock e riprova.</p>`}
        <div class="row" style="justify-content:flex-end"><button class="btn primary" data-x>Ok</button></div>`, (el2, close2) => $('[data-x]', el2).onclick = close2);
      else {
        toast(`Importate ${r.imported} tappe (${num(r.km)} km)`
        + (r.sostituite ? ` \u00b7 ${r.sostituite === 1 ? 'una prevista sostituita' : r.sostituite + ' previste sostituite'}` : '')
        + (r.geocode_failed.length ? ` \u00b7 ${r.geocode_failed.length} indirizzi non trovati` : ''), !!r.geocode_failed.length);
        // **Il file dei tragitti non porta la strada.** Porta orari, indirizzi
        // e chilometri; il percorso lo disegna il calcolatore di strade fra due
        // capi cercati per indirizzo, e puo' venire tutt'altra strada -- il
        // 27/12/2026 un ritorno dal Cansiglio e' uscito 48,9 km invece di 41,
        // per un'altra valle. Non si puo' fare di meglio con quel file; si puo'
        // dirlo, e dire dove sta la strada vera.
        if (r.imported) toast('Le strade sulla mappa le ha disegnate il programma: il file dei tragitti porta orari e chilometri, non il percorso. '
          + (r.rubinetto ? 'Con \u00ab\ud83d\udce1 Guarda\u00bb, nel riquadro CarLock del viaggio, prendo quelle registrate dal tracker.'
                         : 'Con \u00ab\ud83d\udccd Tracciati veri\u00bb carichi il file dei tracciati e prendono il posto di quelle disegnate.'), true);
      }
      render();
    });
  });
}

function expenseForm(trip, legs, ex = null, soste = []) {
  const cats = settings.categories || Object.keys(CAT);
  // I posti del viaggio che si conoscono gia': dove si e' dormito e dove si e'
  // arrivati. Sono suggerimenti, non una gabbia: il luogo si scrive comunque a mano
  const luoghiNoti = [...new Set([
    ...soste.map(x => x.name),
    ...legs.flatMap(l => [l.to_name, l.from_name]).map(n => String(n || '').split(',')[0].trim()),
  ].filter(Boolean))].slice(0, 40);
  modal(`<h2>${ex ? 'Modifica spesa' : 'Nuova spesa'}</h2>${ex?.auto ? '<p class="small muted">Spesa calcolata automaticamente: se la modifichi non verrà più ricalcolata (potrai ripristinarla con ↺).</p>' : ''}<form id="f" class="stack" style="margin-top:14px">
    <div class="form-grid"><div><label class="f">Categoria</label><select name="category">${cats.map(c => `<option value="${c}" ${ex?.category === c ? 'selected' : ''}>${catLabel(c)}</option>`).join('')}<option value="__nuova__">➕ Nuova tipologia…</option></select></div>
      <div><label class="f">Importo</label><input type="text" name="amount" required inputmode="decimal" value="${ex?.amount ?? ''}" placeholder="Es. 18,50"></div>
      <div><label class="f">Valuta</label>${scegliValuta('currency', ex?.currency)}</div>
      <div style="align-self:end"><div class="small muted" id="in-euro"></div></div></div>
    <div id="riga-cambio" hidden><label class="f" id="et-cambio">Cambio</label>
      <input name="rate" inputmode="decimal" placeholder="Es. 0,0085">
      <div class="small muted">Il servizio dei cambi non risponde o non conosce questa valuta: scrivi quanti euro vale un\u2019unit\u00e0 e resta scritto nella spesa.</div></div>
    <div class="form-grid"><div><label class="f">Data</label><input type="date" name="date" value="${ex?.date ? iso(ex.date) : today()}"></div>
      <div><label class="f">Tappa (opz.)</label><select name="leg_id"><option value="">—</option>${legs.map((l, i) => `<option value="${l.id}" ${ex?.leg_id === l.id ? 'selected' : ''}>${i + 1}. ${esc(l.to_name.split(',')[0])}</option>`).join('')}</select></div></div>
    <div><label class="f">Descrizione</label><input name="description" value="${esc(ex?.description || '')}" placeholder="Es. Traghetto Piombino–Portoferraio"></div>
    <div><label class="f">Luogo</label><input name="place" list="luoghi-viaggio" value="${esc(ex?.place || '')}" placeholder="Dove l\u2019hai fatta: distributore, paese, campeggio\u2026" autocomplete="off">
      <datalist id="luoghi-viaggio">${luoghiNoti.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div></form>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      // **Una tipologia nuova, scritta da lui.** Sta qui e non nelle
      // Impostazioni perche' qui e' dove uno se ne accorge di averne bisogno:
      // sta scrivendo una spesa e nella tendina non trova la voce giusta.
      //
      // Al server vanno **un nome e un simbolo**, non una chiave: quella la
      // costruisce lui, che e' anche il posto dove si decide che `gasolio` non
      // si puo' ribattezzare.
      const tendina = $('[name=category]', el);
      let ultimaBuona = tendina.value;
      tendina.onchange = safe(async () => {
        if (tendina.value !== '__nuova__') { ultimaBuona = tendina.value; return; }
        const nome = String(prompt('Come si chiama la tipologia nuova?') || '').trim();
        if (!nome) { tendina.value = ultimaBuona; return; }
        const simbolo = String(prompt(`Un simbolo per «${nome}» (anche vuoto: ne metto uno io)`) || '').trim();
        try {
          const r = await api('/settings/categorie', { method: 'PUT', body: { nome, simbolo } });
          settings.categories = r.categories; settings.categorie_mie = r.categorie_mie;
          assorbiCategorieSue();
          // La voce nuova si infila **prima** di «Nuova tipologia…», e resta
          // scelta: e' quella che stava cercando.
          const voce = document.createElement('option');
          voce.value = r.chiave; voce.textContent = catLabel(r.chiave);
          tendina.insertBefore(voce, tendina.querySelector('[value="__nuova__"]'));
          tendina.value = r.chiave; ultimaBuona = r.chiave;
          toast(`«${catLabel(r.chiave)}» aggiunta alle tipologie di spesa.`);
        } catch (err) {
          // Se c'era gia', il server torna la chiave: si sceglie quella invece
          // di lasciarlo sul «Nuova tipologia…» con un errore e nient'altro.
          const gia = err?.dati?.chiave;
          if (gia && tendina.querySelector(`[value="${gia}"]`)) { tendina.value = gia; ultimaBuona = gia; }
          else tendina.value = ultimaBuona;
          toast(String(err.message).slice(0, 140), true);
        }
      });
      // Quanto fa in euro, col cambio del giorno della spesa: si vede prima di salvare.
      // Se il servizio non risponde la spesa non si blocca: compare il campo per
      // scrivere il cambio a mano, ed e' quello a comandare.
      const rigaCambio = $('#riga-cambio', el), campoCambio = $('[name=rate]', el);
      const mostraEuro = safe(async () => {
        const valuta = $('[name=currency]', el).value;
        const importo = +String($('[name=amount]', el).value).replace(',', '.');
        const riquadro = $('#in-euro', el);
        if (valuta === 'EUR') { rigaCambio.hidden = true; return riquadro.textContent = ''; }
        $('#et-cambio', el).textContent = `Quanti euro vale 1 ${valuta}`;
        let cambio = +String(campoCambio.value).replace(',', '.');
        if (!(cambio > 0)) {
          riquadro.textContent = 'cambio\u2026';
          try {
            cambio = (await api(`/cambio?valuta=${valuta}&data=${$('[name=date]', el).value || today()}&trip=${trip.id}`)).cambio;
            rigaCambio.hidden = true;
          } catch {
            rigaCambio.hidden = false;
            return riquadro.textContent = 'cambio non disponibile: scrivilo qui sotto';
          }
        }
        riquadro.innerHTML = importo > 0
          ? `\u2248 <b>${eur(importo * cambio)}</b><br><span class="muted">1 ${valuta} = ${num(cambio, 4)} \u20ac</span>`
          : `<span class="muted">1 ${valuta} = ${num(cambio, 4)} \u20ac</span>`;
      });
      campoCambio.addEventListener('input', mostraEuro);
      // Cambiata la valuta, il cambio scritto a mano non vale piu': era di un'altra
      $('[name=currency]', el).addEventListener('change', () => { campoCambio.value = ''; });
      ['[name=currency]', '[name=amount]', '[name=date]'].forEach(sel => {
        $(sel, el).addEventListener('change', mostraEuro);
        $(sel, el).addEventListener('input', mostraEuro);
      });
      mostraEuro();
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target));
        if (ex) await api('/expenses/' + ex.id, { method: 'PUT', body });
        else await api(`/trips/${trip.id}/expenses`, { method: 'POST', body });
        close(); restaQui();
      });
    });
}

// Indicazioni stradali su Google Maps. L'indirizzo porta solo le coordinate:
// il percorso lo calcola Google nel momento in cui ci si clicca sopra, quindi
// traffico, cantieri e chiusure sono quelli di allora e non di quando abbiamo
// creato la tappa. Sul telefono si apre l'app, se c'e'.
// Il formato e' quello documentato da Google (Maps URLs, api=1) e non vuole chiavi.
const MAX_TAPPE_MAPS = 9;                       // il limite di Google per i punti intermedi
// Sull'iPhone questo indirizzo apre l'app Mappe, non il browser: e' quella che
// si usa in viaggio, e finora non c'era da nessuna parte.
const linkMappeApple = (lat, lon, nome = '') => `https://maps.apple.com/?daddr=${(+lat).toFixed(6)},${(+lon).toFixed(6)}${nome ? `&q=${encodeURIComponent(nome)}` : ''}&dirflg=d`;

// La riga per farsi portare in un posto: Google Maps e Mappe. Senza coordinate
// non si disegna - un tasto che non sa dove mandarti e' peggio di nessun tasto.
const tastiPortami = (lat, lon, nome = '', classe = 'btn sm') => {
  if (lat == null || lon == null) return '';
  // Dove la riga e' gia' piena - l'elenco delle soste - restano le sole icone
  const solo = /soloico/.test(classe);
  return `<a class="${classe}" href="${mapsIndicazioni({ lat, lon }, { lat, lon })}" target="_blank" rel="noopener" title="Indicazioni su Google Maps">🗺️${solo ? '' : ' Maps'}</a>`
    + `<a class="${classe}" href="${linkMappeApple(lat, lon, nome)}" target="_blank" rel="noopener" title="Apri in Mappe">🧭${solo ? '' : ' Mappe'}</a>`;
};

// Come Google deve calcolare la strada. Il valore di partenza e' l'automobile,
// che e' giusto per il camper; per un giro a muscoli no, perche' la strada che
// Google da' all'automobile in bici spesso non si fa e a piedi nemmeno.
const MODO_MAPS = { bici: 'bicycling', piedi: 'walking' };
function mapsIndicazioni(da, a, intermedie = [], evita = '', modo = 'driving') {
  const punto = p => `${(+p.lat).toFixed(5)},${(+p.lon).toFixed(5)}`;
  // Partenza e arrivo coincidono quando si vuole solo «portami qui»: allora
  // l'origine si lascia decidere al telefono, che sa dov'e'
  const soloMeta = da && a && +da.lat === +a.lat && +da.lon === +a.lon;
  const q = new URLSearchParams(soloMeta
    ? { api: '1', destination: punto(a), travelmode: modo }
    : { api: '1', origin: punto(da), destination: punto(a), travelmode: modo });
  const tappe = intermedie.filter(p => p?.lat != null).slice(0, MAX_TAPPE_MAPS);
  if (tappe.length) q.set('waypoints', tappe.map(punto).join('|'));
  // Quello che la strada scelta evita, lo deve evitare anche Google: altrimenti
  // si apre la sua strada, che e' un'altra, e la scelta fatta qui non conta
  if (evita) q.set('avoid', evita);
  return `https://www.google.com/maps/dir/?${q}`;
}

// Qualche punto preso lungo la strada scelta. Google un tracciato non lo
// accetta, ma per dei punti ci passa: bastano due, presi a un terzo e a due
// terzi, per farlo andare di li' invece che per la sua strada preferita.
function puntiGuida(geometry, quanti = 2) {
  const g = Array.isArray(geometry) ? geometry.filter(p => Array.isArray(p) && p.length > 1) : [];
  if (g.length < 3) return [];
  return Array.from({ length: quanti }, (_, i) => g[Math.round(g.length * (i + 1) / (quanti + 1))])
    .filter(Boolean).map(([lat, lon]) => ({ lat, lon }));
}

// L'indirizzo di Google per la strada scelta qui: ci passa per dove passa lei,
// e le evita quello che lei evita
const mapsPerVariante = (da, a, v, intermedie = []) => mapsIndicazioni(
  da, a,
  [...intermedie, ...puntiGuida(v?.tratte?.length === 1 ? v.tratte[0].geometry : [])].slice(0, MAX_TAPPE_MAPS),
  v?.evita_pedaggi ? 'tolls' : '');

// L'indirizzo che apre park4night centrato su un punto. Sul telefono, se l'app
// e' installata, iOS e Android la aprono al posto del sito. Non serve chiedere
// niente a nessun servizio: e' un indirizzo, ed e' immediato.
// Casa: intorno non si cercano soste, e il nome si cambia nelle impostazioni
const casaNome = () => String(settings.casa || 'Susegana').trim();
const eCasa = nome => !!nome && String(nome).toLowerCase().includes(casaNome().toLowerCase());

const p4n = (lat, lon, zoom = 14) => `https://park4night.com/it/search?lat=${(+lat).toFixed(5)}&lng=${(+lon).toFixed(5)}&z=${zoom}`;

// OpenStreetMap scrive «yes» e «no»: qui dentro si legge in italiano
const tariffaPoi = f => !f ? null : f === 'yes' ? 'a pagamento' : f === 'no' ? 'gratis' : f;

function poiModal(l, trip) {
  const p = l.pois || {};
  // Finche' il viaggio si prepara, da qui si va dritti in lavagna: nome, posto
  // e collegamento ci sono gia', ed e' la via piu' veloce per riempirla
  const inCostruzione = trip?.status === 'bozza';
  modal(`<h2>All\u2019arrivo a ${esc(l.to_name.split(',')[0])}</h2><div class="muted small">Cercati intorno alla destinazione${p.warning ? ' · ⚠️ ' + p.warning : ''}</div>
    <h3 style="margin:14px 0 4px">🅿️ Aree sosta e campeggi (${(p.stops || []).length})</h3>
    ${(p.stops || []).map(s => `<div class="poi"><div class="k">${s.kind === 'area_sosta' ? '\ud83c\udd7f\ufe0f' : s.kind === 'campeggio' ? '\u26fa' : '\ud83d\udeb0'}</div>
      <div class="grow"><b>${esc(s.name)}</b> <span class="muted small">${esc(s.kind.replace('_', ' '))}</span>
      <div class="small muted">${[tariffaPoi(s.fee), (s.power && s.power !== 'no') && 'corrente', (s.drinking_water && s.drinking_water !== 'no') && 'acqua', s.capacity && s.capacity + ' posti', s.opening_hours].filter(Boolean).map(esc).join(' \u00b7 ')}</div>
      <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">
        <a class="btn sm" href="${p4n(s.lat, s.lon)}" target="_blank" rel="noopener" title="Foto, prezzi e commenti su park4night">\ud83c\udd7f\ufe0f park4night</a>
        <a class="btn sm" href="${mapsIndicazioni({ lat: s.lat, lon: s.lon }, { lat: s.lat, lon: s.lon })}" target="_blank" rel="noopener" title="Portami qui">\ud83d\uddfa\ufe0f Naviga</a>
        <a class="btn sm" href="${linkMappeApple(s.lat, s.lon, s.name)}" target="_blank" rel="noopener" title="Apri in Mappe">\ud83e\udded Mappe</a>
        ${inCostruzione ? `<button type="button" class="btn sm ghost" data-in-lavagna="${esc(JSON.stringify({ nome: s.name, lat: s.lat, lon: s.lon, kind: s.kind }))}">\ud83d\uddd2\ufe0f In lavagna</button>` : ''}
        ${s.website ? `<a class="btn sm ghost" href="${esc(s.website)}" target="_blank" rel="noopener">\ud83c\udf10 Sito</a>` : ''}
      </div></div></div>`).join('') || `<div class="muted small">Nessuna area censita su OpenStreetMap entro ${(p.raggio || 5000) / 1000} km. Prova ad allargare il raggio, oppure guarda su park4night: loro ne conoscono di piu\u2019.</div>`}
    <div class="row between" style="margin-top:14px"><div class="row" style="gap:8px;align-items:center">
        <label class="small muted">Raggio</label>
        <select id="poi-raggio" style="width:auto">${[5, 10, 15, 25].map(k => `<option value="${k * 1000}" ${k * 1000 === (p.raggio || 5000) ? 'selected' : ''}>${k} km</option>`).join('')}</select></div>
      <div class="row"><button class="btn" data-x>Chiudi</button><button class="btn ghost" data-r>Cerca di nuovo</button></div></div>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      $$('[data-in-lavagna]', el).forEach(b2 => b2.onclick = safe(async () => {
        const x = JSON.parse(b2.dataset.inLavagna);
        await api(`/trips/${trip.id}/proposte`, { method: 'POST', body: {
          nome: x.nome, lat: x.lat, lon: x.lon,
          tipo: x.kind === 'camper_service' ? 'sosta' : 'pernotto',
          tipo_p4n: x.kind === 'campeggio' ? 'Campeggio' : null,
        } });
        close();
        toast(`${x.nome} e\u2019 sulla lavagna`);
        restaQui();
      }));
      const rifai = safe(async () => {
        toast('Cerco\u2026');
        l.pois = await api(`/legs/${l.id}/pois?raggio=${$('#poi-raggio', el).value}`, { method: 'POST' });
        close(); poiModal(l, trip);
      });
      $('[data-r]', el).onclick = rifai;
      $('#poi-raggio', el).onchange = rifai;
    });
}

// ---------- Allenamenti ----------
// Filtri dell'elenco allenamenti: periodo e viaggio, ricordati fra una schermata e l'altra
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const DISCIPLINE = [['tapis', '🏃 Tapis roulant'], ['camminata', '🚶 Camminata'], ['corsa', '🏃 Corsa'], ['trekking', '🥾 Trekking'],
  ['nuoto', '🏊 Nuoto'], ['ciclismo', '🚴 Ciclismo'], ['neve', '🎿 Sci e neve'], ['altro', '🏅 Altro']];
const elenco = {
  discipline: [],               // elenco vuoto = tutte
  tendinaDiscipline: false,
  tapis: '',                    // '' tutti, '1' solo tapis roulant, '0' escludilo
  periodo: 'mese',              // scorciatoia attiva, oppure 'scelta'
  trips: [],                    // elenco vuoto = tutti i viaggi
  scelta: { tipo: 'giorno', giorno: today(), mese: new Date().getMonth(), anno: new Date().getFullYear(), from: null, to: null },
  tendinaAperta: false,
};
const ultimoGiorno = (anno, mese) => iso(new Date(anno, mese + 1, 0));

function intervallo(periodo) {
  const oggi = new Date();
  if (periodo === 'giorno') return [today(), today()];
  if (periodo === 'settimana') return [iso(oggi - 6 * 864e5), today()];
  if (periodo === 'mese') return [iso(new Date(oggi.getFullYear(), oggi.getMonth(), 1)), today()];
  if (periodo === 'anno') return [`${oggi.getFullYear()}-01-01`, today()];
  if (periodo === 'scelta') {
    const c = elenco.scelta;
    if (c.tipo === 'giorno') return [c.giorno, c.giorno];
    if (c.tipo === 'mese') return [iso(new Date(c.anno, c.mese, 1)), ultimoGiorno(c.anno, c.mese)];
    if (c.tipo === 'anno') return [`${c.anno}-01-01`, `${c.anno}-12-31`];
    return [c.from, c.to];
  }
  return [null, null];
}

// Dal dettaglio si torna all'elenco dell'atleta a cui l'allenamento appartiene
const tornaAllenamenti = w => `#/allenamenti/${w.user_id || (user && user.id) || ''}`;

// Media oraria: se la sorgente non l'ha fornita la ricaviamo da distanza e durata,
// cosi' compare anche sugli allenamenti di Salute, che non la mandano mai
const mediaKmh = w => w.speed_avg_kmh ? +w.speed_avg_kmh
  : (w.distance_m && w.duration_s ? (w.distance_m / 1000) / (w.duration_s / 3600) : null);
// Metri di salita all'ora: ha senso solo dove c'e' dislivello, cioe' in bici e a piedi
// in montagna. Sul piano vale zero e il riquadro non compare.
const dislivelloOrario = w => (w.elevation_up_m > 0 && w.duration_s > 0)
  ? w.elevation_up_m / (w.duration_s / 3600) : null;

// Colonna destra della riga d'elenco: distanza, durata e le due medie, visibili
// senza dover aprire la scheda
const numeriRiga = w => `<b>${num((w.distance_m || 0) / 1000)} km</b> · ${dur(w.duration_s)}${mediaKmh(w) ? ' · ' + num(mediaKmh(w)) + ' km/h' : ''}<br>
  <span class="muted">${w.hr_avg ? '❤️ ' + w.hr_avg + ' bpm ' : ''}${w.calories ? '🔥 ' + w.calories + ' ' : ''}${w.elevation_up_m ? '⛰️ ' + w.elevation_up_m + ' m' + (dislivelloOrario(w) ? ' · ' + num(dislivelloOrario(w), 0) + ' m/h' : '') : ''}${pesoRiga(w)}</span>`;

// Un colore per disciplina, sulla mappa del viaggio. Quelle che si fanno in
// camper — le tappe — restano nel verde della dashboard; le attivita' prendono
// ciascuna il suo, e chi non e' in elenco ne riceve uno stabile ricavato dal
// nome, cosi' lo scialpinismo non cambia tinta a ogni apertura.
const COLORE_CAMPER = '#0f766e';
// Le tappe fatte con un mezzo altrui: un colore solo per tutte, tanto a dire
// quale mezzo e' ci pensa l'icona nel riquadro che si apre
const COLORE_ALTRI_MEZZI = '#6366f1';
// Chi va a muscoli ha un colore a testa: sulla mappa un giro in bici e una
// camminata si distinguono senza aprire niente. I due colori hanno anche una
// luminosita' diversa, non solo una tinta diversa, cosi' restano due anche per
// chi non distingue il rosso dal verde.
const COLORE_BICI = '#be123c';
const COLORE_PIEDI = '#ca8a04';
// Il tratto di chi va a muscoli: una strada vera, percorsa, ma non guidata.
// Si distingue dal `10 8` del traghetto e dell'aereo, che vuol dire «questa
// non e' una strada», e dal `2 7` a punti della strada ricostruita, che vuol
// dire «la strada non l'ha misurata nessuno». Qui la strada c'e' ed e' stata
// misurata: quello che cambia e' chi l'ha percorsa, e con cosa.
const TRATTO_A_MUSCOLI = '6 4';
const COLORE_MEZZO = { bici: COLORE_BICI, piedi: COLORE_PIEDI };
// Dove si dorme: un blu che non si confonde ne' col teal del camper, ne' col
// giallo delle aree sosta cercate, ne' coi colori dei giri.
const COLORE_SOSTA = '#2563eb';
// Come si disegna la riga di una tratta: colore, spessore e tratto.
//
// In un posto solo perche' le mappe che disegnano le tappe sono due, e prima
// una delle due - quella della pianificazione - le disegnava **tutte** col
// colore del camper, mezzo o non mezzo. Un giro in bici ci compariva come un
// pezzo di strada percorsa in camper: la direzione rassicurante dell'errore,
// disegnata. Due posti che decidono la stessa cosa sono due posti dove
// dimenticarsene.
// Una strada che si sta ancora confrontando: grigia e tratteggiata. E' lo stesso
// segno delle strade possibili fuori mappa, perche' vuol dire la stessa cosa --
// non un settimo significato del tratteggio, lo stesso.
const COLORE_MESSA_DA_PARTE = '#64748b';
const TRATTO_MESSA_DA_PARTE = '8 7';
const stileTratta = l => !tappaScelta(l)
  ? { color: COLORE_MESSA_DA_PARTE, weight: 3, opacity: .75, dashArray: TRATTO_MESSA_DA_PARTE }
  : inCamper(l)
  ? { color: COLORE_CAMPER, weight: 5, opacity: .9, ...(stradaDedotta(l) ? { dashArray: TRATTO_RICOSTRUITO } : {}) }
  : aMuscoli(l)
  ? { color: COLORE_MEZZO[mezzoDi(l)], weight: 4, opacity: .9, dashArray: TRATTO_A_MUSCOLI }
  : { color: COLORE_ALTRI_MEZZI, weight: 4, opacity: .9, dashArray: '10 8' };
// Il tratto di una strada **ricostruita**: una tappa di CarLock, dove i
// chilometri e gli orari sono veri ma la strada no -- il tracker manda solo
// partenza e arrivo, e la riga fra i due la sceglie il navigatore.
//
// A punti e non a trattini perche' il tratteggio e' gia' occupato sei volte su
// questa mappa: quattro tracce di atleti (`TRATTI`), il traghetto e l'aereo
// (`10 8`), le strade alternative fuori mappa (`8 7`). Un settimo significato
// che riusasse un tratto gia' preso non sarebbe una spiegazione.
//
// `2 7` e' lo stesso tratto che l'altra app di questo progetto usa per il ramo
// **dedotto** della figura delle batterie: un vocabolario solo per due
// programmi vale piu' di due vocabolari coerenti ciascuno con se'.
//
// Il colore resta quello del camper, perche' la tappa e' su gomma: sono i
// punti a dire che la strada non l'ha misurata nessuno.
const TRATTO_RICOSTRUITO = '2 7';
// Una tappa la cui strada e' dedotta: CarLock misura quanto, non per dove.
//
// **Anche il mezzo conta.** Una tappa del tracker marcata traghetto o aereo
// non ha nessuna strada ricostruita: la riga e' una linea fra due punti,
// perche' una rotta e un volo le statali non le seguono. Dirla «ricostruita»
// sarebbe falso, e dire «chilometri veri» accanto lo sarebbe pure -- li' i
// chilometri sono la distanza in linea d'aria.
//
// La legenda e la polilinea guardavano gia' il mezzo; questa no, e la
// revisione del 21/11/2026 ha trovato le due regole che dissentivano. Una
// guardia con un nome serve a questo: a non averne due.
// Una tappa che viene dal tracker: i suoi chilometri e i suoi orari sono
// misurati, e la riga sulla mappa merita una frase che lo dica.
const daCarlock = l => l?.source === 'carlock' && inCamper(l);
// Una strada **dedotta** e' quella che il programma ha ricostruito scegliendo
// fra due possibili. Col tracciato vero di CarLock non lo e' piu': il
// puntinato vorrebbe dire «questa e' una supposizione», e lasciarlo direbbe
// il falso -- nella direzione prudente, ma pur sempre il falso.
const stradaDedotta = l => daCarlock(l) && !l?.tracciato_vero;
// ---------------------------------------------------------------------------
// Quando il cartello del rubinetto ha senso
// ---------------------------------------------------------------------------
//
// Disegno: docs/superpowers/specs/2026-11-24-rubinetto-carlock-design.md
//
// **Le date di un viaggio si fissano prima di partire**, quindi la regola non
// puo' essere «c'e' una tappa che non viene dal tracker»: un viaggio futuro
// non ha nessuna tappa, e uno in corso ne acquista un giorno per volta.
//
// Il viaggio porta un segno di fin dove si e' guardato. La finestra va dal
// segno -- o dall'inizio -- al piu' piccolo fra la fine del viaggio e
// **adesso**, e dentro lo storico del piano. Se non e' vuota, il cartello
// compare. E' la stessa regola di `finestraDaChiedere` sul server, dove si
// prova sui valori: qui serve perche' la pagina deve decidere **senza
// chiamare nessuno**, e le tre cose che le servono -- le date, il segno e i
// mesi -- le ha gia' addosso.
//
// Il cartello dice che *puo'* guardare, non cosa ha trovato: saperlo prima
// vorrebbe dire chiamare CarLock a ogni apertura di un viaggio, cioe' la
// strada che il proprietario ha scartato.
//
// **Al massimo una volta al giorno.** La prima versione guardava solo se
// c'era del tempo non chiesto, e durante un viaggio il cartello tornava
// **ogni ora**: toccato a mezzogiorno, alle 13 era di nuovo li' per un'ora in
// cui magari non ci si era mossi. La sua richiesta era «ogni volta che si
// arriva a quella data», cioe' per giorno -- quindi il cartello torna quando
// il segno e' **prima della mezzanotte di oggi**.
//
// Questa regola e' solo del cartello, non della rotta: se tocca due volte
// nello stesso giorno perche' ha appena guidato, il server gli risponde. Una
// cosa e' «c'e' qualcosa da chiedere», un'altra e' «vale la pena disturbarlo».
// Un viaggio **troppo vecchio** per CarLock: il cartello che invita a
// guardare non compare -- non ci sarebbe niente da trovare -- ma «non c'e'
// piu'» e' un'informazione, e tacere la nasconde. Lo dice una riga smorzata.
//
// Non vale col rubinetto spento (zero mesi): quella e' un'altra ragione, e
// dare la colpa all'eta' del viaggio sarebbe mandarlo a cercare un file per
// niente. E non vale su un viaggio futuro: quello non e' vecchio, e' solo non
// ancora accaduto.
const carlockTroppoVecchio = (trip, legs, adesso = Date.now(), mesiStorico = 3) => {
  if (!mesiStorico) return false;
  const giorno = d => (d == null || d === '' ? null : String(d).slice(0, 10));
  const mezzanotte = g => (g ? new Date(`${g}T00:00:00`).getTime() : null);
  const datate = (legs || []).map(l => giorno(l?.date)).filter(Boolean).sort();
  const da0 = mezzanotte(giorno(trip?.start_date) || datate[0]);
  const a0 = mezzanotte(giorno(trip?.end_date) || datate[datate.length - 1]);
  if (da0 == null || a0 == null) return false;
  if (da0 > adesso) return false;
  const limite = (() => { const d = new Date(adesso); d.setMonth(d.getMonth() - mesiStorico); return d.getTime(); })();
  return (a0 + 86400000 - 1) < limite;
};
const cartelloCarlock = (trip, legs, adesso = Date.now(), mesiStorico = 3) => {
  const giorno = d => (d == null || d === '' ? null : String(d).slice(0, 10));
  const mezzanotte = g => (g ? new Date(`${g}T00:00:00`).getTime() : null);
  const datate = (legs || []).map(l => giorno(l?.date)).filter(Boolean).sort();
  const da0 = mezzanotte(giorno(trip?.start_date) || datate[0]);
  const a0 = mezzanotte(giorno(trip?.end_date) || datate[datate.length - 1]);
  if (da0 == null || a0 == null) return false;
  const limite = (() => { const d = new Date(adesso); d.setMonth(d.getMonth() - mesiStorico); return d.getTime(); })();
  const da = Math.max(da0, limite);
  const a = Math.min(a0 + 86400000 - 1, adesso);
  if (!(a > da)) return false;
  const segno = trip?.carlock_chiesto_fino_a ? Date.parse(trip.carlock_chiesto_fino_a) : null;
  if (!Number.isFinite(segno)) return true;
  // Guardato fino in fondo al viaggio: smette. Guardato oggi: basta per oggi.
  if (segno >= a) return false;
  const oggi = new Date(adesso); oggi.setHours(0, 0, 0, 0);
  return segno < oggi.getTime();
};

const COLORI_SPORT = {
  'Bicicletta': '#2563eb',
  'Escursione': '#16a34a',
  'Camminata': '#65a30d',
  'Corsa': '#f97316',
  'Nuoto': '#06b6d4',
  'Nuoto in piscina': '#06b6d4',
  'Nuoto in acque libere': '#0e7490',
  'Scialpinismo': '#a855f7',
  'Sci': '#8b5cf6',
  'Camminata su tapis': '#94a3b8',
  'Corsa su tapis': '#64748b',
};
const TAVOLOZZA = ['#db2777', '#d97706', '#7c3aed', '#0891b2', '#be123c', '#4d7c0f', '#c026d3', '#0369a1'];
const coloreSport = nome => {
  if (COLORI_SPORT[nome]) return COLORI_SPORT[nome];
  let somma = 0;
  for (const c of String(nome || '')) somma = (somma + c.codePointAt(0)) % 9973;
  return TAVOLOZZA[somma % TAVOLOZZA.length];
};

// Peso di quella giornata. Se quel giorno non ci si e' pesati non compare nulla:
// un peso preso in prestito da un altro giorno racconterebbe una cosa non vera
const pesoRiga = w => w.peso_kg == null ? ''
  : ` <span title="Pesata di quel giorno">\u2696\ufe0f ${num(w.peso_kg, 1)} kg</span>`;

// Andamento del peso: una spezzata disegnata a mano in SVG, senza librerie.
// Le coordinate stanno in un viewBox fisso e il foglio di stile la fa scalare,
// cosi' il disegno resta nitido anche sul telefono.
// Una pesata che segna mezzanotte non l'ha fatta nessuno a quell'ora: e' il
// segno che il telefono le manda gia' mediate per giorno, e allora la regola
// della pesata del mattino non ha su cosa lavorare.
const aMezzanotte = pesi => {
  const conOra = pesi.filter(p => p.ora);
  return conOra.length >= 3 && conOra.filter(p => p.ora === '00:00').length / conOra.length > 0.8;
};

function graficoPeso(pesi) {
  if (!pesi.length) return '<div class="empty">Nessuna pesata in questo periodo.</div>';
  const ultimo = pesi[pesi.length - 1], primo = pesi[0];
  const valori = pesi.map(p => p.kg);
  const minimo = Math.min(...valori), massimo = Math.max(...valori);
  const variazione = ultimo.kg - primo.kg;
  // Quanti giorni copre il periodo: dirlo accanto al numero di pesate rende
  // evidenti i giorni in cui non si e' saliti sulla bilancia, che altrimenti
  // nel grafico sono solo un tratto di linea piu' lungo
  const giorniCoperti = notti(primo.day, ultimo.day) + 1;
  const riassunto = `<div class="peso-testa">
    <div><span class="peso-ora">${num(ultimo.kg, 1)} kg</span> <span class="small muted">il ${fdate(ultimo.day)}</span></div>
    ${pesi.length > 1 ? `<div class="small ${variazione >= 0.05 ? 'in-salita' : variazione <= -0.05 ? 'in-discesa' : 'muted'}">
      ${variazione >= 0.05 ? '\u25b2 +' + num(variazione, 1) + ' kg' : variazione <= -0.05 ? '\u25bc \u2212' + num(-variazione, 1) + ' kg' : 'stabile'} <span class="muted">dal ${fdate(primo.day)}</span></div>
    <div class="small muted">min ${num(minimo, 1)} \u00b7 max ${num(massimo, 1)} kg \u00b7 ${pesi.length} pesate${giorniCoperti > pesi.length ? ` su ${giorniCoperti} giorni` : ''}</div>` : ''}
    ${aMezzanotte(pesi) ? `<div class="small muted" style="margin-top:4px">\u26a0\ufe0f Queste pesate arrivano gi\u00e0 aggregate per giorno: segnano mezzanotte, che non e\u2019 l\u2019ora in cui sali sulla bilancia. Cos\u00ec non si puo\u2019 tenere quella della mattina. In Health Auto Export, sull\u2019automazione, metti <b>Aggregazione: Nessuna</b> sul peso.</div>` : ''}
  </div>`;
  if (pesi.length < 2) return riassunto;

  const L = 640, A = 210, sx = 46, dx = 10, su = 12, giu = 26;
  const istante = g => new Date(g + 'T12:00:00').getTime();
  const t0 = istante(primo.day), t1 = istante(ultimo.day);
  // Un fondo scala tutto schiacciato renderebbe drammatico un etto: sotto il
  // chilo di escursione si allarga la scala, cosi' la linea resta leggibile
  let basso = minimo, alto = massimo;
  const respiro = Math.max(0.5, (alto - basso) * 0.18);
  basso -= respiro; alto += respiro;
  const X = g => sx + (t1 === t0 ? 0 : (istante(g) - t0) / (t1 - t0)) * (L - sx - dx);
  const Y = v => su + (1 - (v - basso) / (alto - basso)) * (A - su - giu);
  const punti = pesi.map(p => `${X(p.day).toFixed(1)},${Y(p.kg).toFixed(1)}`);
  const base = (A - giu).toFixed(1);
  const area = `M${punti[0]} L${punti.join(' L')} L${X(ultimo.day).toFixed(1)},${base} L${X(primo.day).toFixed(1)},${base} Z`;
  const tacche = [alto - respiro, (basso + alto) / 2, basso + respiro];
  const griglia = tacche.map(v => `<line x1="${sx}" y1="${Y(v).toFixed(1)}" x2="${L - dx}" y2="${Y(v).toFixed(1)}" class="griglia"/>
    <text x="${sx - 6}" y="${(Y(v) + 3.5).toFixed(1)}" class="tacca" text-anchor="end">${num(v, 1)}</text>`).join('');
  // Con tante pesate i pallini diventano una collana illeggibile: restano gli estremi
  const pallini = pesi.length <= 120
    ? pesi.map(p => `<circle cx="${X(p.day).toFixed(1)}" cy="${Y(p.kg).toFixed(1)}" r="${pesi.length > 60 ? 2 : 3}" class="punto"><title>${fdate(p.day)}: ${num(p.kg, 1)} kg</title></circle>`).join('')
    : [primo, ultimo].map(p => `<circle cx="${X(p.day).toFixed(1)}" cy="${Y(p.kg).toFixed(1)}" r="3.5" class="punto"><title>${fdate(p.day)}: ${num(p.kg, 1)} kg</title></circle>`).join('');
  // Su pochi mesi il solo mese si ripeterebbe tre volte: li' serve il giorno
  const giorni = (t1 - t0) / 86400000;
  const formato = giorni > 80 ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' };
  const mezzo = pesi[Math.floor(pesi.length / 2)];
  const date = [[primo, 'start'], [mezzo, 'middle'], [ultimo, 'end']]
    .filter(([p], i, a) => i === 0 || p.day !== a[i - 1][0].day)
    .map(([p, ancora]) => `<text x="${X(p.day).toFixed(1)}" y="${A - 8}" class="tacca" text-anchor="${ancora}">${new Date(p.day + 'T12:00:00').toLocaleDateString('it-IT', formato)}</text>`).join('');
  // Le coordinate di ogni pesata viaggiano dentro il disegno: servono al dito
  // per trovare il punto piu' vicino a dove ha toccato
  const coordinate = pesi.map(p => ({ x: +X(p.day).toFixed(1), y: +Y(p.kg).toFixed(1), day: p.day, kg: p.kg }));
  return `${riassunto}<svg class="grafico-peso" viewBox="0 0 ${L} ${A}" role="img" aria-label="Andamento del peso"
      data-larghezza="${L}" data-punti="${esc(JSON.stringify(coordinate))}">
    ${griglia}<path d="${area}" class="area"/><polyline points="${punti.join(' ')}" class="linea"/>${pallini}
    <line class="guida-scelta" y1="${su}" y2="${base}" x1="0" x2="0" hidden/>
    <circle class="punto-scelto" r="6" cx="0" cy="0" hidden/>
    ${date}<rect class="tocco" x="0" y="0" width="${L}" height="${A}" fill="transparent"/></svg>
    <div class="peso-scelto" id="peso-scelto">Tocca il grafico per vedere giorno e peso</div>`;
}

// Modifica dei dati di un allenamento, con la media che si aggiorna mentre scrivi
function modificaWorkout(w, dopo) {
  // Il peso non appartiene all'allenamento ma alla giornata: si modifica da qui
  // per comodita', e finisce nell'archivio delle pesate come una scritta a mano
  const pesoDelGiorno = w.peso_kg != null ? +w.peso_kg : '';
  const campo = (id, etichetta, valore, passo, suffisso) =>
    `<div class="field"><label class="f">${etichetta}</label><input type="number" step="${passo}" min="0" id="${id}" value="${valore ?? ''}" placeholder="${suffisso}"></div>`;
  // La disciplina la sa chi si e' allenato, non il telefono: un'uscita in casa
  // sul tapis arriva spesso come «Escursione», e da qui si rimette a posto.
  // Cambiandola cambia anche l'icona, i filtri e i conti per disciplina.
  // Nell'elenco stanno le discipline che qui si fanno davvero. Il nuoto generico
  // non serve, con la piscina e le acque libere gia' separate; lo snowboard nessuno
  // lo fa. Se un allenamento ne porta una fuori elenco, quella compare lo stesso,
  // e «Altro» resta per tutto il resto.
  const DISCIPLINE_SCELTA = ['Camminata', 'Camminata su tapis', 'Corsa', 'Corsa su tapis', 'Escursione',
    'Bicicletta', 'Nuoto in piscina', 'Nuoto in acque libere', 'Scialpinismo', 'Sci', 'Sci di fondo'];
  const sportOra = (w.sport || '').trim();
  const elenco = DISCIPLINE_SCELTA.includes(sportOra) || !sportOra ? DISCIPLINE_SCELTA : [sportOra, ...DISCIPLINE_SCELTA];
  // Non un <select>: dentro un <option> ci sta solo testo, e l'icona del tapis
  // roulant e' un disegno. Una tendina nostra le mostra tutte come sono.
  const voceSport = k => `<button type="button" class="voce-sport" data-sport="${esc(k)}">${sportIco(k)} <span>${esc(k)}</span></button>`;
  modal(`<h2>Dati dell\u2019allenamento</h2>
    <div class="row" style="margin-top:12px">
      <div class="field grow"><label class="f">Tipo di allenamento</label>
        <details class="tendina" id="m-tipo"><summary id="m-tipo-ora">${sportIco(sportOra)} ${esc(sportOra || 'Scegli')}</summary>
          <div class="tendina-corpo">${elenco.map(voceSport).join('')}
            <button type="button" class="voce-sport" data-sport="__altro">\u270f\ufe0f <span>Altro\u2026</span></button></div></details></div>
      <div class="field grow" id="m-altro-campo" hidden><label class="f">Come si chiama</label><input id="m-altro" placeholder="Es. Canoa" value=""></div>
    </div>
    <div class="row">
      ${campo('m-km', 'Distanza (km)', w.distance_m != null ? +(w.distance_m / 1000).toFixed(2) : '', '0.01', 'km')}
      ${campo('m-min', 'Durata (minuti)', w.duration_s != null ? Math.round(w.duration_s / 60) : '', '1', 'min')}
      ${campo('m-disl', 'Dislivello (m)', w.elevation_up_m, '1', 'm')}
    </div>
    <div class="row">
      ${campo('m-kcal', 'Calorie', w.calories, '1', 'kcal')}
      ${campo('m-hr', 'Battito medio', w.hr_avg, '1', 'bpm')}
      ${campo('m-hrmax', 'Battito massimo', w.hr_max, '1', 'bpm')}
    </div>
    <div class="row">
      ${campo('m-peso', 'Peso del giorno (kg)', pesoDelGiorno, '0.1', 'kg')}
      <div class="field grow"><label class="f">&nbsp;</label><div class="small muted">Vale per l\u2019intera giornata, quindi anche per gli altri allenamenti dello stesso giorno. Svuota il campo per togliere la pesata.</div></div>
    </div>
    <div class="tiles" style="margin-top:12px">
      <div class="tile"><div class="label">Media oraria</div><div class="value" id="m-media" style="font-size:22px">\u2014</div><div class="sub">da distanza e durata</div></div>
      <div class="tile"><div class="label">Dislivello orario</div><div class="value" id="m-vam" style="font-size:22px">\u2014</div><div class="sub">da dislivello e durata</div></div>
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-x>Annulla</button><button class="btn primary" id="m-salva">Salva</button></div>`,
    (el, close) => {
      const aggiornaMedia = () => {
        const km = parseFloat($('#m-km', el).value), min = parseFloat($('#m-min', el).value), disl = parseFloat($('#m-disl', el).value);
        $('#m-media', el).textContent = (km > 0 && min > 0) ? num(km / (min / 60)) + ' km/h' : '\u2014';
        $('#m-vam', el).textContent = (disl > 0 && min > 0) ? num(disl / (min / 60), 0) + ' m/h' : '\u2014';
      };
      ['#m-km', '#m-min', '#m-disl'].forEach(sel => $(sel, el).addEventListener('input', aggiornaMedia));
      let tipoScelto = sportOra;
      // Qui il pannello e' largo quanto il campo e non va spostato: ancorarlo al
      // bordo destro, dentro una finestra stretta, lo porterebbe fuori
      const tendina = $('#m-tipo', el);
      $$('.voce-sport', el).forEach(b => b.onclick = () => {
        const altro = b.dataset.sport === '__altro';
        tipoScelto = altro ? '__altro' : b.dataset.sport;
        $('#m-tipo-ora', el).innerHTML = altro ? '\u270f\ufe0f Altro\u2026' : `${sportIco(tipoScelto)} ${esc(tipoScelto)}`;
        $('#m-altro-campo', el).hidden = !altro;
        tendina.open = false;
        if (altro) $('#m-altro', el).focus();
      });
      aggiornaMedia();
      $('[data-x]', el).onclick = close;
      const sportScelto = () => tipoScelto === '__altro' ? $('#m-altro', el).value.trim() : tipoScelto;
      $('#m-salva', el).onclick = safe(async () => {
        const v = sel => { const t = $(sel, el).value.trim(); return t === '' ? null : Number(t); };
        const km = v('#m-km'), min = v('#m-min');
        await api('/workouts/' + w.id, { method: 'PUT', body: {
          distance_m: km === null ? null : Math.round(km * 1000),
          duration_s: min === null ? null : Math.round(min * 60),
          elevation_up_m: v('#m-disl'), calories: v('#m-kcal'), hr_avg: v('#m-hr'), hr_max: v('#m-hrmax'),
          ...(sportScelto() && sportScelto() !== sportOra ? { sport: sportScelto() } : {}),
        } });
        // La pesata viaggia su una strada sua: e' della giornata, non dell'allenamento
        const peso = v('#m-peso');
        if (peso !== pesoDelGiorno && !(peso === null && pesoDelGiorno === '')) {
          const giorno = iso(w.started_at);
          if (peso === null) await api(`/weights/${giorno}?user_id=${w.user_id}`, { method: 'DELETE' }).catch(() => {});
          else await api('/weights', { method: 'POST', body: { day: giorno, kg: peso, user_id: w.user_id } });
        }
        close(); toast('Dati aggiornati'); dopo?.();
      });
    });
}

// Rinomina un allenamento; usata sia dall'elenco sia dalla scheda di dettaglio
function renameWorkout(id, nome, dopo) {
  modal(`<h2>Rinomina allenamento</h2><form id="f" class="stack" style="margin-top:12px"><input name="name" value="${esc(nome || '')}" maxlength="120" required autofocus><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Salva</button></div></form>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const nuovo = String(new FormData(e.target).get('name') || '').trim();
        if (!nuovo) return;
        await api('/workouts/' + id, { method: 'PUT', body: { name: nuovo } });
        close(); toast('Rinominato'); dopo?.();
      });
    });
}

async function viewWorkouts(idAtleta) {
  const atleta = atleti.find(a => a.id === idAtleta) || { id: idAtleta, name: '' };
  const altri = atleti.filter(a => a.id !== idAtleta);
  const [da, a] = intervallo(elenco.periodo);
  const qs = new URLSearchParams();
  if (da) qs.set('from', da);
  if (a) qs.set('to', a);
  qs.set('user_id', String(idAtleta));
  if (elenco.trips.length) qs.set('trip_id', elenco.trips.join(','));
  if (elenco.tapis) qs.set('tapis', elenco.tapis);
  if (elenco.discipline.length) qs.set('disciplina', elenco.discipline.join(','));
  const qsPeso = new URLSearchParams({ user_id: String(idAtleta) });
  if (da) qsPeso.set('from', da);
  if (a) qsPeso.set('to', a);
  const [ws, trips, anni, quante, pesi, esclusi] = await Promise.all([api('/workouts?' + qs), api('/trips'), api('/workouts/anni?user_id=' + idAtleta), api('/workouts/discipline?user_id=' + idAtleta), api('/weights?' + qsPeso), api('/workouts/esclusi?user_id=' + idAtleta)]);
  const k = await api('/komoot');
  const tot = { km: ws.reduce((a, w) => a + (w.distance_m || 0), 0) / 1000, kcal: ws.reduce((a, w) => a + (w.calories || 0), 0), s: ws.reduce((a, w) => a + (w.duration_s || 0), 0) };
  $('#app').innerHTML = layout(`
    <div class="row between" style="margin-bottom:16px"><h1>Allenamenti ${esc(atleta.name)}</h1><div class="row"><button class="btn" id="sync" ${k.connected ? '' : 'disabled title="Collega Komoot nelle impostazioni"'}>🔄 Sincronizza Komoot</button><button class="btn" id="dup">🔎 Doppioni</button>${esclusi.length ? `<button class="btn" id="esclusi">\ud83d\udeab Esclusi (${esclusi.length})</button>` : ''}<button class="btn" id="gruppi">\ud83e\udde9 Raggruppa</button><label class="btn">＋ JSON Salute<input type="file" id="hjson" accept=".json,application/json" hidden></label><label class="btn primary">＋ GPX<input type="file" id="gpx" accept=".gpx,application/gpx+xml,text/xml,text/plain" hidden></label></div></div>
    <div class="card" style="margin-bottom:16px">
      <div class="chips">${[['giorno', 'Oggi'], ['settimana', '7 giorni'], ['mese', 'Questo mese'], ['anno', 'Quest\u2019anno'], ['tutto', 'Tutto'], ['scelta', 'Scegli\u2026']].map(([k2, l]) => `<span class="chip ${elenco.periodo === k2 ? 'active' : ''}" data-per="${k2}">${l}</span>`).join('')}</div>
      ${elenco.periodo === 'scelta' ? (() => { const c = elenco.scelta; return `<div class="row" style="margin-top:12px">
        <div class="field w-sm"><label class="f">Scegli per</label><select id="s-tipo">${[['giorno', 'Giorno'], ['mese', 'Mese'], ['anno', 'Anno'], ['intervallo', 'Intervallo']].map(([v, l]) => `<option value="${v}" ${c.tipo === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        ${c.tipo === 'giorno' ? `<div class="field w-md"><label class="f">Giorno</label><input type="date" id="s-giorno" value="${c.giorno || today()}"></div>` : ''}
        ${c.tipo === 'mese' ? `<div class="field w-md"><label class="f">Mese</label><select id="s-mese">${MESI.map((m, i) => `<option value="${i}" ${c.mese === i ? 'selected' : ''}>${m}</option>`).join('')}</select></div>` : ''}
        ${c.tipo === 'mese' || c.tipo === 'anno' ? `<div class="field w-sm"><label class="f">Anno</label><select id="s-anno">${(anni.length ? anni : [new Date().getFullYear()]).map(y => `<option value="${y}" ${c.anno === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>` : ''}
        ${c.tipo === 'intervallo' ? `<div class="field w-md"><label class="f">Dal</label><input type="date" id="s-dal" value="${c.from || ''}"></div>
        <div class="field w-md"><label class="f">Al</label><input type="date" id="s-al" value="${c.to || ''}"></div>` : ''}
        <div class="field" style="align-self:flex-end"><button class="btn primary" id="s-applica">Applica</button></div>
      </div>`; })() : ''}
      <div style="margin-top:12px"><label class="f">Viaggi</label>
        <details class="tendina" id="f-viaggi" ${elenco.tendinaAperta ? 'open' : ''}>
          <summary>${(() => {
            if (!elenco.trips.length) return 'Tutti i viaggi';
            if (elenco.trips.length > 1) return `${elenco.trips.length} viaggi selezionati`;
            const v = elenco.trips[0];
            return v === 'none' ? 'Senza viaggio' : esc(trips.find(t => String(t.id) === v)?.title || 'Un viaggio');
          })()}</summary>
          <div class="tendina-corpo">
            <label><input type="checkbox" data-trip="none" ${elenco.trips.includes('none') ? 'checked' : ''}> Senza viaggio</label>
            ${trips.map(t => `<label><input type="checkbox" data-trip="${t.id}" ${elenco.trips.includes(String(t.id)) ? 'checked' : ''}> ${esc(nomeViaggio(t))}</label>`).join('')}
            <button class="btn" id="v-azzera" style="margin-top:6px" ${elenco.trips.length ? '' : 'disabled'}>Mostra tutti i viaggi</button>
          </div>
        </details>
        <div class="small muted" style="margin-top:6px">Puoi spuntarne pi\u00f9 di uno: l\u2019elenco somma i viaggi scelti.</div>
      </div>
      <div style="margin-top:12px"><label class="f">Disciplina</label>
        <details class="tendina" id="f-discipline" ${elenco.tendinaDiscipline ? 'open' : ''}>
          <summary>${!elenco.discipline.length ? 'Tutte le discipline'
            : elenco.discipline.length > 1 ? `${elenco.discipline.length} discipline`
            : (DISCIPLINE.find(([k]) => k === elenco.discipline[0]) || [null, 'Una disciplina'])[1]}</summary>
          <div class="tendina-corpo">
            ${DISCIPLINE.filter(([k]) => quante[k] > 0).map(([k, l]) =>
              `<label><input type="checkbox" data-disc="${k}" ${elenco.discipline.includes(k) ? 'checked' : ''}> ${l} <span class="muted">(${quante[k]})</span></label>`).join('')}
            <button class="btn" id="d-senza-tapis" style="margin-top:6px">Tutte tranne il tapis roulant</button>
            <button class="btn" id="d-azzera" ${elenco.discipline.length ? '' : 'disabled'}>Mostra tutte</button>
          </div>
        </details>
        <div class="small muted" style="margin-top:6px">Puoi spuntarne pi\u00f9 di una. Il numero fra parentesi \u00e8 quante ne hai in archivio.</div>
      </div>
    </div>
    <div class="tiles" style="margin-bottom:16px"><div class="tile accent"><div class="label">Attività</div><div class="value">${ws.length}</div><div class="sub">${!da && !a ? 'tutto l\u2019archivio' : da && a && da === a ? fdate(da) : (da ? 'dal ' + fdate(da) : 'fino al') + (a && da ? ' al ' + fdate(a) : a ? ' ' + fdate(a) : '')}</div></div><div class="tile"><div class="label">Distanza</div><div class="value">${num(tot.km)} km</div></div><div class="tile"><div class="label">Tempo</div><div class="value">${dur(tot.s)}</div></div><div class="tile"><div class="label">Calorie</div><div class="value">${num(tot.kcal, 0)}</div></div></div>
    <div class="card" style="margin-bottom:16px"><div class="row between"><h2>⚖️ Peso nel tempo</h2><button class="btn sm" id="peso-nuovo">＋ Pesata</button></div>
      ${graficoPeso(pesi)}
      ${pesi.length ? `<details class="pesate"><summary>Tutte le pesate (${pesi.length})</summary><div class="pesate-corpo">${[...pesi].reverse().map(p => `<div class="riga-pesata">
        <span class="giorno">${fdate(p.day)}</span><b>${num(p.kg, 1)} kg</b>
        <span class="badge ${p.source === 'manual' ? '' : 'ok'}">${p.source === 'manual' ? 'a mano' : 'Salute'}</span>
        <button class="btn ghost icon" data-peso-mod="${p.day}" data-kg="${p.kg}" title="Correggi">✏️</button>
        <button class="btn ghost danger icon" data-peso-del="${p.day}" title="Elimina">🗑</button></div>`).join('')}</div></details>`
        : '<p class="small muted" style="margin-top:8px">Il peso arriva dalle metriche di Salute — nell’esportazione includi anche <span class="code">weight_body_mass</span> — oppure lo aggiungi a mano con «＋ Pesata».</p>'}</div>
    ${!k.connected ? '<div class="card small" style="margin-bottom:14px">💡 Collega Komoot in <a href="#/impostazioni">Impostazioni</a> per scaricare i percorsi automaticamente, e aggiungi i tuoi iPhone per battito e calorie.</div>' : ''}
    ${altri.length ? `<div class="card barra-selezione" id="barra-scelta" hidden style="margin-bottom:12px">
      <div class="row between"><div><b id="quanti-scelti">0</b> selezionati</div>
      <div class="row">${altri.map(a => `<button class="btn primary" data-copia="${a.id}">Copia in Allenamenti ${esc(a.name)}</button>`).join('')}
      <button class="btn" id="scelta-annulla">Annulla</button></div></div></div>` : ''}
    <div class="card pad-0 list">${ws.map(w => `<div class="item">${altri.length ? `<label class="spunta-scelta" title="Seleziona"><input type="checkbox" class="scelta" aria-label="Seleziona questo allenamento" value="${w.id}"></label>` : ''}<a class="item-main" href="#/allenamento/${w.id}"><div class="sport-ico">${sportIco(w.sport)}</div><div class="grow"><div class="title">${esc(w.name || w.sport || 'Allenamento')}</div>
      <div class="meta">${fdt(w.started_at)} · ${esc(w.athlete)} · <span class="badge">${w.source}</span>${w.trip_title ? ` · <span class="badge link" title="Collegato al viaggio">🔗 ${esc(w.trip_title)}</span>` : ''}</div></div>
      <div class="right small nowrap">${numeriRiga(w)}</div></a>
      <div class="item-actions"><button class="btn ghost icon" data-ren="${w.id}" data-name="${esc(w.name || w.sport || 'Allenamento')}" title="Rinomina">✏️</button><button class="btn ghost danger icon" data-del="${w.id}" title="Elimina">🗑</button></div></div>`).join('') || (elenco.periodo === 'tutto' && !elenco.trips.length ? '<div class="empty">Nessun allenamento ancora. Collega Komoot o carica un file GPX.</div>' : '<div class="empty">Nessun allenamento con questi filtri.</div>')}</div>`);
  // Pesata scritta a mano: vale per la giornata e prende il posto di quella di
  // Salute, che non tornera' a sovrascriverla
  const finestraPesata = (giorno, kg) => modal(`<h2>${giorno ? 'Correggi la pesata' : 'Nuova pesata'}</h2>
    <form id="fp" class="stack" style="margin-top:12px">
      <div class="field"><label class="f">Giorno</label><input type="date" name="day" value="${giorno || today()}" max="${today()}" required></div>
      <div class="field"><label class="f">Peso in chili</label><input type="text" inputmode="decimal" name="kg" value="${kg ?? ''}" placeholder="es. 69,4" required></div>
      <button class="btn primary">Salva</button></form>`,
    (el, close) => {
      $('[name=kg]', el).focus();
      $('#fp', el).onsubmit = safe(async e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.target));
        await api('/weights', { method: 'POST', body: { day: d.day, kg: +String(d.kg).replace(',', '.'), user_id: idAtleta } });
        close(); toast('Pesata salvata'); render();
      });
    });
  // Toccando il grafico si legge la pesata piu' vicina al dito: sul telefono non
  // esiste il passaggio del mouse, e i suggerimenti del disegno resterebbero muti
  const disegnoPeso = $('.grafico-peso');
  if (disegnoPeso) {
    const coordinate = JSON.parse(disegnoPeso.dataset.punti);
    const larghezza = +disegnoPeso.dataset.larghezza;
    const guida = $('.guida-scelta', disegnoPeso), segno = $('.punto-scelto', disegnoPeso), scritta = $('#peso-scelto');
    const mostra = i => {
      const p = coordinate[i], prima = coordinate[i - 1];
      guida.setAttribute('x1', p.x); guida.setAttribute('x2', p.x); guida.removeAttribute('hidden');
      segno.setAttribute('cx', p.x); segno.setAttribute('cy', p.y); segno.removeAttribute('hidden');
      const salto = prima ? p.kg - prima.kg : null;
      scritta.innerHTML = `<b>${num(p.kg, 1)} kg</b> \u00b7 ${fdate(p.day)}`
        + (salto != null ? ` <span class="${salto > 0.049 ? 'in-salita' : salto < -0.049 ? 'in-discesa' : 'muted'}">${salto > 0.049 ? '+' : salto < -0.049 ? '\u2212' : '\u00b1'}${num(Math.abs(salto), 1)} kg dalla pesata prima</span>` : '');
    };
    const cerca = e => {
      const r = disegnoPeso.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * larghezza;
      let vicino = 0;
      coordinate.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs(coordinate[vicino].x - x)) vicino = i; });
      mostra(vicino);
    };
    let premuto = false;
    disegnoPeso.addEventListener('pointerdown', e => { premuto = true; cerca(e); });
    disegnoPeso.addEventListener('pointermove', e => { if (premuto) cerca(e); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(v => disegnoPeso.addEventListener(v, () => { premuto = false; }));
  }
  $('#peso-nuovo').onclick = () => finestraPesata(null, null);
  $$('[data-peso-mod]').forEach(b => b.onclick = () => finestraPesata(b.dataset.pesoMod, b.dataset.kg));
  $$('[data-peso-del]').forEach(b => b.onclick = safe(async () => {
    if (!await confirmDlg('Eliminare la pesata del ' + fdate(b.dataset.pesoDel) + '?')) return;
    await api(`/weights/${b.dataset.pesoDel}?user_id=${idAtleta}`, { method: 'DELETE' });
    toast('Pesata eliminata'); render();
  }));
  $('#sync').onclick = safe(async () => { toast('Sincronizzazione…'); const r = await api('/komoot/sync', { method: 'POST', body: {} }); toast(`Importati ${r.imported} nuovi tour`); render(); });
  $('#gpx').onchange = safe(async e => { const fd = new FormData(); fd.append('file', e.target.files[0]); await api('/workouts/gpx', { method: 'POST', body: fd }); toast('GPX importato'); render(); });
  $('#hjson').onchange = safe(async e => {
    const fd = new FormData(); fd.append('file', e.target.files[0]);
    fd.append('user_id', String(idAtleta));
    toast('Importazione in corso\u2026');
    const r = await api('/workouts/health-json', { method: 'POST', body: fd });
    // Il riepilogo dice anche che cosa portava il file quanto a pesate: se il
    // periodo non e' quello che ci si aspettava, il problema e' nell'esportazione
    const pesi = r.letture_peso
      ? `${r.pesate} pesate su ${r.letture_peso} letture${r.periodo_pesi ? `, dal ${fdate(r.periodo_pesi.dal)} al ${fdate(r.periodo_pesi.al)}` : ''}`
      : 'nessuna pesata nel file';
    toast(`Letti ${r.letti}: ${r.saved} salvati, ${r.merged} uniti\u00a0\u2014 ${pesi}`); render();
  });
  $$('[data-per]').forEach(c => c.onclick = () => { elenco.periodo = c.dataset.per; render(); });
  if ($('#s-tipo')) $('#s-tipo').onchange = e => { elenco.scelta.tipo = e.target.value; render(); };
  if ($('#s-applica')) $('#s-applica').onclick = () => {
    const c = elenco.scelta;
    if ($('#s-giorno')) c.giorno = $('#s-giorno').value || today();
    if ($('#s-mese')) c.mese = +$('#s-mese').value;
    if ($('#s-anno')) c.anno = +$('#s-anno').value;
    if ($('#s-dal')) c.from = $('#s-dal').value || null;
    if ($('#s-al')) c.to = $('#s-al').value || null;
    render();
  };
  $('#f-discipline').ontoggle = e => { elenco.tendinaDiscipline = e.target.open; if (e.target.open) sistemaTendina(e.target); };
  $$('[data-disc]').forEach(c => c.onchange = () => {
    const v = c.dataset.disc;
    elenco.discipline = c.checked ? [...elenco.discipline, v] : elenco.discipline.filter(x => x !== v);
    render();
  });
  $('#d-senza-tapis').onclick = () => { elenco.discipline = DISCIPLINE.map(([k]) => k).filter(k => k !== 'tapis' && quante[k] > 0); render(); };
  $('#d-azzera').onclick = () => { elenco.discipline = []; render(); };
  $('#f-viaggi').ontoggle = e => { elenco.tendinaAperta = e.target.open; if (e.target.open) sistemaTendina(e.target); };
  $$('[data-trip]').forEach(c => c.onchange = () => {
    const v = c.dataset.trip;
    elenco.trips = c.checked ? [...elenco.trips, v] : elenco.trips.filter(x => x !== v);
    render();
  });
  $('#v-azzera').onclick = () => { elenco.trips = []; render(); };
  // Gli esclusi: cancellati a mano e tenuti fuori dalle sincronizzazioni.
  // Ripristinarne uno riapre solo la porta: torna quando la sorgente lo rimanda.
  $('#esclusi')?.addEventListener('click', () => modal(`<h2>Allenamenti esclusi</h2>
    <p class="small muted">Li hai cancellati tu, quindi Komoot, Strava e Salute non li riportano pi\u00f9 indietro. Ripristinandone uno torner\u00e0 alla prima sincronizzazione che lo rimanda.</p>
    <div class="stack" style="margin-top:12px;max-height:50vh;overflow:auto">${esclusi.map(e => `<div class="row between" style="gap:10px;align-items:center;border-bottom:1px solid var(--line);padding-bottom:8px">
      <div class="small"><b>${esc(e.name || e.sport || 'Allenamento')}</b><br><span class="muted">${fdt(e.started_at)} \u00b7 <span class="badge">${esc(e.source)}</span></span></div>
      <button class="btn sm" data-ripristina="${e.id}">Ripristina</button></div>`).join('')}</div>
    <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-x>Chiudi</button></div>`,
    (el, close) => {
      $('[data-x]', el).onclick = close;
      $$('[data-ripristina]', el).forEach(b => b.onclick = safe(async () => {
        await api('/workouts/esclusi/' + b.dataset.ripristina, { method: 'DELETE' });
        close(); toast('Riammesso: tornera\u2019 alla prossima sincronizzazione'); render();
      }));
    }));
  // Uscite spezzate: la stessa disciplina piu' volte nella giornata, a poca
  // distanza. Si propone di ricomporle, ma la scelta resta a chi guarda
  $('#gruppi').onclick = safe(async () => {
    const mostra = async (minuti, el, close) => {
      const { gruppi } = await api(`/workouts/gruppi?user_id=${idAtleta}&minuti=${minuti}`);
      const scelta = `<div class="row" style="gap:10px;align-items:center;margin-top:10px">
        <label class="small muted">Stacco massimo fra un tratto e l\u2019altro</label>
        <select id="g-min" style="width:auto">${[15, 30, 60, 120, 240].map(m => `<option value="${m}" ${m === minuti ? 'selected' : ''}>${m} minuti</option>`).join('')}</select></div>`;
      const corpo = !gruppi.length
        ? '<div class="empty">Nessuna uscita spezzata con questo stacco.</div>'
        : `<div class="stack" style="margin-top:12px;max-height:46vh;overflow:auto">${gruppi.map((g, i) => `<div class="card" style="padding:12px">
            <label class="row" style="gap:8px;align-items:flex-start"><input type="checkbox" class="gchk" value="${i}" checked>
              <div class="grow"><b>${sportIco(g.unione.sport)} ${esc(g.unione.name || g.unione.sport || '')}</b>
              <span class="small muted">\u00b7 ${fdate(g.unione.started_at)} \u00b7 ${g.pezzi.length} tratti</span></div></label>
            <div class="small muted" style="margin:6px 0 0 26px">${g.pezzi.map((p, k) => `${k ? `<span title="stacco">\u2007\u21b3 ${g.stacchi[k - 1]} min\u2007</span>` : ''}${fdt(p.started_at).split(', ')[1] || fdt(p.started_at)} \u00b7 ${num((p.distance_m || 0) / 1000)} km \u00b7 ${dur(p.duration_s)}${p.has_track ? ' \u00b7 \ud83d\uddfa\ufe0f' : ''}`).join('<br>')}</div>
            <div class="small" style="margin:8px 0 0 26px"><b>Unita:</b> ${num((g.unione.distance_m || 0) / 1000)} km \u00b7 ${dur(g.unione.duration_s)}${g.unione.speed_avg_kmh ? ' \u00b7 ' + num(g.unione.speed_avg_kmh) + ' km/h' : ''}${g.unione.calories ? ' \u00b7 \ud83d\udd25 ' + g.unione.calories : ''}${g.unione.hr_avg ? ' \u00b7 \u2764\ufe0f ' + g.unione.hr_avg + ' bpm medi' : ''}${g.unione.elevation_up_m ? ' \u00b7 \u26f0\ufe0f ' + g.unione.elevation_up_m + ' m' : ''}</div>
          </div>`).join('')}</div>`;
      $('#g-corpo', el).innerHTML = scelta + corpo;
      $('#g-vai', el).disabled = !gruppi.length;
      $('#g-vai', el).textContent = gruppi.length ? `Unisci i selezionati (${gruppi.length})` : 'Niente da unire';
      $('#g-min', el).onchange = e => mostra(+e.target.value, el, close);
      $('#g-vai', el).onclick = safe(async () => {
        const scelti = $$('.gchk', el).filter(c => c.checked).map(c => gruppi[+c.value].pezzi.map(p => p.id));
        if (!scelti.length) return toast('Nessun gruppo selezionato', true);
        const tratti = scelti.reduce((t, g) => t + g.length, 0);
        if (!await confirmDlg(`Unire ${scelti.length === 1 ? 'questa uscita' : scelti.length + ' uscite'}, ${tratti} tratti in tutto? I singoli tratti spariscono e non verranno piu\u2019 ricaricati.`)) return;
        const r = await api('/workouts/gruppi/unisci', { method: 'POST', body: { gruppi: scelti } });
        close();
        toast(`${r.unite === 1 ? 'Un\u2019uscita ricomposta' : r.unite + ' uscite ricomposte'}, ${r.assorbiti === 1 ? 'un tratto assorbito' : r.assorbiti + ' tratti assorbiti'}`);
        render();
      });
    };
    modal(`<h2>\ud83e\udde9 Uscite spezzate</h2>
      <p class="small muted">Stessa disciplina, stesso giorno, a poca distanza l\u2019una dall\u2019altra: probabilmente e\u2019 una sola uscita registrata a tratti. Unendole si sommano distanza, durata, dislivello e calorie, si incollano le tracce in ordine e il battito medio si pesa sulla durata.</p>
      <div id="g-corpo"><div class="empty">Cerco\u2026</div></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-x>Annulla</button><button class="btn primary" id="g-vai" disabled>Cerco\u2026</button></div>`,
      (el, close) => { $('[data-x]', el).onclick = close; mostra(60, el, close); });
  });
  $('#dup').onclick = safe(async () => {
    const { gruppi, totale_da_eliminare } = await api('/workouts/duplicates');
    if (!gruppi.length) return toast('Nessun doppione trovato');
    const riga = w => `<div class="small">${sportIco(w.sport)} <b>${esc(w.name || w.sport || 'Allenamento')}</b> · ${fdt(w.started_at)} · ${esc(w.athlete)}
      · <span class="badge">${w.source}</span> · ${num((w.distance_m || 0) / 1000)} km · ${dur(w.duration_s)}${w.has_track ? ' · 🗺️ traccia' : ''}${w.calories ? ' · 🔥 ' + w.calories : ''}${w.hr_avg ? ' · ❤️ ' + w.hr_avg : ''}</div>`;
    modal(`<h2>${gruppi.length} possibil${gruppi.length === 1 ? 'e doppione' : 'i doppioni'}</h2>
      <p class="small muted">Di ogni gruppo tengo il record pi\u00f9 completo e propongo di eliminare gli altri. Togli la spunta a quelli che vuoi conservare.</p>
      <div class="stack" style="margin-top:12px;max-height:50vh;overflow:auto">${gruppi.map((g, i) => `<div class="card" style="padding:12px">
        <div class="small muted" style="margin-bottom:6px">Gruppo ${i + 1} — tengo questo:</div>${riga(g.tieni)}
        <div class="small muted" style="margin:8px 0 6px">da eliminare:</div>
        ${g.elimina.map(w => `<label class="row" style="gap:8px;align-items:flex-start"><input type="checkbox" class="dupchk" value="${w.id}" checked>${riga(w)}</label>`).join('')}
      </div>`).join('')}</div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-x>Annulla</button><button class="btn danger" id="godup">Elimina i selezionati (${totale_da_eliminare})</button></div>`,
      (el, close) => {
        $('[data-x]', el).onclick = close;
        $('#godup', el).onclick = safe(async () => {
          const ids = $$('.dupchk', el).filter(c => c.checked).map(c => +c.value);
          if (!ids.length) return toast('Nessun allenamento selezionato', true);
          if (!await confirmDlg(ids.length === 1 ? 'Eliminare questo allenamento? L\u2019operazione non si annulla.' : `Eliminare ${ids.length} allenamenti? L\u2019operazione non si annulla.`)) return;
          const r = await api('/workouts/duplicates/remove', { method: 'POST', body: { ids } });
          close(); toast(r.eliminati === 1 ? 'Eliminato 1 allenamento' : `Eliminati ${r.eliminati} allenamenti`); render();
        });
      });
  });
  const scelti = () => $$('.scelta').filter(c => c.checked).map(c => +c.value);
  const aggiornaBarra = () => {
    const n = scelti().length, barra = $('#barra-scelta');
    if (!barra) return;
    barra.hidden = n === 0;
    $('#quanti-scelti').textContent = n;
  };
  $$('.scelta').forEach(c => c.onchange = aggiornaBarra);
  if ($('#scelta-annulla')) $('#scelta-annulla').onclick = () => { $$('.scelta').forEach(c => { c.checked = false; }); aggiornaBarra(); };
  $$('[data-copia]').forEach(b => b.onclick = safe(async () => {
    const ids = scelti();
    if (!ids.length) return;
    const nome = b.textContent.replace('Copia in Allenamenti ', '');
    if (!await confirmDlg(`Copiare ${ids.length === 1 ? 'questo allenamento' : ids.length + ' allenamenti'} negli allenamenti di ${nome}?`)) return;
    const r = await api('/workouts/copy', { method: 'POST', body: { ids, to_user_id: +b.dataset.copia } });
    toast(`${r.copiati} copiat${r.copiati === 1 ? 'o' : 'i'} per ${r.atleta}` + (r.gia_presenti ? `, ${r.gia_presenti} gi\u00e0 presenti` : ''));
    render();
  }));
  $$('[data-ren]').forEach(b => b.onclick = () => renameWorkout(b.dataset.ren, b.dataset.name, render));
  $$('[data-del]').forEach(b => b.onclick = safe(async () => {
    if (!await confirmDlg('Eliminare l\'allenamento? Non verr\u00e0 pi\u00f9 ricaricato dalle sincronizzazioni.')) return;
    await api('/workouts/' + b.dataset.del, { method: 'DELETE' });
    toast('Allenamento eliminato'); render();
  }));
}
// Il battito di un'uscita, minuto per minuto. La media e il massimo sono due
// numeri; la curva racconta dove si e' spinto e dove si e' tirato il fiato.
const mmss = s => { const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}:${String(Math.round(s % 60)).padStart(2, '0')}`; };
function graficoBattiti(serie, durataAllenamento, letture = 0) {
  if (!Array.isArray(serie) || serie.length < 2) return '';
  const bpm = serie.map(p => p[1]);
  const minimo = Math.min(...bpm), massimo = Math.max(...bpm);
  const durata = serie[serie.length - 1][0] || 1;
  const media = Math.round(serie.reduce((t, p) => t + p[1], 0) / serie.length);
  const L = 640, A = 210, sx = 40, dx = 10, su = 12, giu = 26;
  const respiro = Math.max(6, (massimo - minimo) * 0.12);
  const basso = Math.max(30, minimo - respiro), alto = massimo + respiro;
  const X = t => sx + (t / durata) * (L - sx - dx);
  const Y = v => su + (1 - (v - basso) / (alto - basso)) * (A - su - giu);
  const punti = serie.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`);
  const base = (A - giu).toFixed(1);
  const area = `M${punti[0]} L${punti.join(' L')} L${X(durata).toFixed(1)},${base} L${sx},${base} Z`;
  const tacche = [massimo, media, minimo];
  const griglia = tacche.map(v => `<line x1="${sx}" y1="${Y(v).toFixed(1)}" x2="${L - dx}" y2="${Y(v).toFixed(1)}" class="griglia"/>
    <text x="${sx - 6}" y="${(Y(v) + 3.5).toFixed(1)}" class="tacca" text-anchor="end">${v}</text>`).join('');
  const orari = [0, durata / 2, durata].map((t, i) => `<text x="${X(t).toFixed(1)}" y="${A - 8}" class="tacca" text-anchor="${i === 0 ? 'start' : i === 1 ? 'middle' : 'end'}">${mmss(t)}</text>`).join('');
  const coordinate = serie.map(p => ({ x: +X(p[0]).toFixed(1), y: +Y(p[1]).toFixed(1), t: p[0], bpm: p[1] }));
  return `<div class="card" style="margin-top:14px"><div class="row between"><h2>\u2764\ufe0f Battito</h2>
      <div class="small muted">${serie.length} misure in ${mmss(durata)} \u00b7 min ${minimo} \u00b7 media ${media} \u00b7 max ${massimo} bpm</div></div>
    <svg class="grafico-peso grafico-battito" viewBox="0 0 ${L} ${A}" role="img" aria-label="Battito durante l\u2019allenamento"
        data-larghezza="${L}" data-battiti="${esc(JSON.stringify(coordinate))}">
      ${griglia}<path d="${area}" class="area"/><polyline points="${punti.join(' ')}" class="linea"/>
      <line class="guida-scelta" y1="${su}" y2="${base}" x1="0" x2="0" hidden/>
      <circle class="punto-scelto" r="6" cx="0" cy="0" hidden/>
      ${orari}<rect class="tocco" x="0" y="0" width="${L}" height="${A}" fill="transparent"/></svg>
    <div class="peso-scelto" id="battito-scelto">Tocca il grafico per vedere minuto e battito</div>
    ${durataAllenamento && durata > durataAllenamento * 1.1 + 300
      ? `<div class="small muted" style="margin-top:6px">L\u2019orologio ha registrato per ${mmss(durata)}, piu\u2019 della durata segnata dell\u2019uscita (${dur(durataAllenamento)}): la curva copre tutto quello che ha misurato.</div>`
      : ''}
    ${letture ? `<div class="small muted" style="margin-top:6px">Curva ricostruita da ${letture} letture della giornata, una ogni ${Math.round(durata / letture / 60) || 1} minuti circa: l\u2019orologio misurava, ma non era stato avviato nessun allenamento. Con l\u2019allenamento avviato le misure sono una ogni pochi secondi.</div>` : ''}</div>`;
}

async function viewWorkout(id) {
  const w = await api('/workouts/' + id);
  const trips = await api('/trips');
  const stat = (l, v) => `<div class="tile"><div class="label">${l}</div><div class="value">${v}</div></div>`;
  $('#app').innerHTML = layout(`<a href="${tornaAllenamenti(w)}" class="small">← Allenamenti ${esc(w.athlete || '')}</a><div class="row between" style="margin:4px 0 14px"><h1>${sportIco(w.sport)} ${esc(w.name || w.sport || 'Allenamento')}</h1><div class="row nowrap" style="gap:6px"><button class="btn" id="mod">Modifica dati</button><button class="btn ghost icon" id="ren" title="Rinomina">✏️</button><button class="btn ghost danger icon" id="del" title="Elimina">🗑</button></div></div>
    <div class="muted small" style="margin-bottom:12px">${fdt(w.started_at)}${w.luogo ? ' · 📍 ' + esc(w.luogo) : ''} · ${esc(w.athlete)} · fonte: ${w.source}${w.meta?.komoot_url ? ` · <a href="${esc(w.meta.komoot_url)}" target="_blank">apri su Komoot</a>` : ''}${w.meta?.merged_from_health ? ' · battito e calorie da iPhone' : ''}${w.meta?.battiti_da_letture ? ` · <span title="Nessun allenamento registrato sull\u2019orologio: i battiti sono le letture della giornata ritagliate su queste ore">battiti ricostruiti</span>` : ''}${w.meta?.calorie_da_letture ? ' · <span title="Somma dell\u2019energia attiva misurata in quelle ore">calorie ricavate dall\u2019energia attiva</span>' : ''}${w.trip_title ? ` · <span class="badge link" title="Collegato al viaggio">🔗 ${esc(w.trip_title)}</span>` : ''}</div>
    <div class="tiles" style="margin-bottom:14px">${stat('Distanza', num((w.distance_m || 0) / 1000) + ' km')}${stat('Durata', dur(w.duration_s))}${stat('Media oraria', mediaKmh(w) ? num(mediaKmh(w)) + ' km/h' : '—')}${stat('Dislivello', (w.elevation_up_m || 0) + ' m')}${dislivelloOrario(w) ? stat('Dislivello orario', num(dislivelloOrario(w), 0) + ' m/h') : ''}${stat('❤️ Medio', w.hr_avg ? w.hr_avg + ' bpm' : '—')}${stat('❤️ Max', w.hr_max ? w.hr_max + ' bpm' : '—')}${stat('Calorie', w.calories ? w.calories + ' kcal' : '—')}${w.peso_kg != null ? stat('Peso', `${num(w.peso_kg, 1)} kg<div class="sub">pesata del giorno</div>`) : ''}</div>
    ${w.track ? '<div class="card pad-0"><div id="map" class="map tall"></div></div>' : '<div class="card muted">Nessuna traccia GPS per questo allenamento.</div>'}
    ${w.track ? '<div class="row" style="margin-top:10px"><button class="btn sm primary" id="rivedi-uno">\u25b6 Rivedi il percorso</button></div>' : ''}
    ${graficoBattiti(w.hr_track, w.duration_s, w.meta?.battiti_da_letture || 0)}
    <div class="card" style="margin-top:14px"><div class="row"><div class="grow"><label class="f">Associato al viaggio</label>
      <select id="trip">
        <option value="auto" ${w.trip_manual ? '' : 'selected'}>Automatico, in base alle date</option>
        <option value="" ${w.trip_manual && !w.trip_id ? 'selected' : ''}>Nessun viaggio</option>
        ${trips.map(t => `<option value="${t.id}" ${w.trip_manual && w.trip_id === t.id ? 'selected' : ''}>${esc(nomeViaggio(t))}</option>`).join('')}
      </select>
      <div class="small muted" style="margin-top:6px">${w.trip_manual
        ? (w.trip_id ? 'Scelta tua: resta su questo viaggio anche se le date non coincidono.' : 'Scelta tua: resta senza viaggio, l\u2019abbinamento automatico non lo tocca.')
        : (w.trip_title ? `Abbinato da solo a «${esc(w.trip_title)}» perché la data ricade nel periodo.` : 'Nessun viaggio copre questa data.')}</div>
      </div></div></div>`);
  if (w.track) { const map = makeMap($('#map')); window.__mappaAllenamento = map; const pl = L.polyline(w.track.map(p => [p[0], p[1]]), { color: '#ec4899', weight: 4 }).addTo(map); map.fitBounds(pl.getBounds(), { padding: [20, 20] });
    L.marker(w.track[0], { icon: pin('#16a34a', '▶') }).addTo(map); L.marker(w.track[w.track.length - 1], { icon: pin('#dc2626', '■') }).addTo(map);
    // Rivedere il giro: una traccia sola, con l'icona della disciplina
    $('#rivedi-uno')?.addEventListener('click', () => riproduci(map, [{
      punti: w.track.map(p => [p[0], p[1]]),
      faccia: sportIco(w.sport),
      da: w.luogo || null,
      titolo: `Allenamento ${w.athlete || ''}`.trim(),
      nome: [w.luogo, w.name || w.sport || 'Allenamento'].filter(Boolean).join(' \u00b7 '),
      quando: fdate(w.started_at),
      numeri: numeriAllenamento(w),
    }], [], { secondi: 20 }));
  }
  $('#trip').onchange = safe(async e => {
    const v = e.target.value;
    await api('/workouts/' + id, { method: 'PUT', body: v === 'auto' ? { trip_auto: true } : { trip_id: v || null } });
    toast(v === 'auto' ? 'Torna all\u2019abbinamento automatico' : 'Salvato'); render();
  });
  // Come per il peso: sul telefono il passaggio del mouse non esiste, e i
  // suggerimenti del disegno resterebbero muti
  const disegno = $('.grafico-battito');
  if (disegno) {
    const coordinate = JSON.parse(disegno.dataset.battiti);
    const larghezza = +disegno.dataset.larghezza;
    const guida = $('.guida-scelta', disegno), segno = $('.punto-scelto', disegno), scritta = $('#battito-scelto');
    const cerca = e => {
      const r = disegno.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * larghezza;
      let vicino = 0;
      coordinate.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs(coordinate[vicino].x - x)) vicino = i; });
      const p = coordinate[vicino];
      guida.setAttribute('x1', p.x); guida.setAttribute('x2', p.x); guida.removeAttribute('hidden');
      segno.setAttribute('cx', p.x); segno.setAttribute('cy', p.y); segno.removeAttribute('hidden');
      scritta.innerHTML = `<b>${p.bpm} bpm</b> \u00b7 dopo ${mmss(p.t)}`;
    };
    let premuto = false;
    disegno.addEventListener('pointerdown', e => { premuto = true; cerca(e); });
    disegno.addEventListener('pointermove', e => { if (premuto) cerca(e); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(v => disegno.addEventListener(v, () => { premuto = false; }));
  }
  $('#mod').onclick = () => modificaWorkout(w, render);
  $('#ren').onclick = () => renameWorkout(id, w.name || w.sport || '', render);
  $('#del').onclick = safe(async () => { if (await confirmDlg('Eliminare l\'allenamento?')) { await api('/workouts/' + id, { method: 'DELETE' }); location.hash = tornaAllenamenti(w); } });
}

// ---------- Cruscotto ----------
// Ogni filtro e' un elenco: vuoto significa "nessun vincolo", piu' valori si sommano
const dash = { trips: [], stati: [], atleti: [], sport: [], fonti: [], anni: [], mesi: [], from: '', to: '', q: '', aperte: {} };
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

// I viaggi del cruscotto: quali entrano in elenco, e con quali numeri.
//
// **Due elenchi, e la differenza fra loro e' la riparazione del 21/12/2026.**
// Il proprietario: «i totali dei km in camper di Caterina devono sempre
// essere uguali a quelli di Metz, viaggiamo sempre insieme». Aveva ragione.
// Qui i viaggi nascevano dagli allenamenti **dell'atleta scelto**, e il
// riquadro «Km in camper» sommava i km dei soli viaggi finiti li' dentro:
// un viaggio in cui aveva corso soltanto uno dei due spariva dal totale
// dell'altro, e il camper quei chilometri li aveva fatti con tutti e due a
// bordo.
//
// La regola, detta una volta: il filtro dell'atleta risponde a **di chi sono
// le attivita'**, e i chilometri del camper non sono di nessuno in
// particolare. Quindi `perElenco` arriva senza quel filtro e decide **quali
// viaggi contano**; `perNumeri` ce l'ha dentro e riempie le colonne delle
// attivita'. Gli altri filtri restano in tutti e due: restringere a uno sport
// cambia i viaggi, ma li cambia uguale per tutti e due.
const viaggiDelCruscotto = (perElenco, perNumeri, inElenco = []) => {
  const r = {};
  // I viaggi entrano perche' sono viaggi, anche quando non ci si e' allenati:
  // il riquadro dice «dei viaggi in elenco», e deve restare vero.
  for (const v of inElenco) {
    r[v.id] ||= { titolo: v.titolo || 'Senza viaggio', n: 0, km: 0, kcal: 0, s: 0 };
  }
  for (const w of perElenco) {
    const k = w.trip_id || 0;
    r[k] ||= { titolo: w.trip_title || 'Senza viaggio', n: 0, km: 0, kcal: 0, s: 0 };
  }
  for (const w of perNumeri) {
    const v = r[w.trip_id || 0];
    if (!v) continue;
    v.n++;
    v.km += (w.distance_m || 0) / 1000;
    v.kcal += w.calories || 0;
    v.s += w.duration_s || 0;
  }
  return r;
};

// Come si chiama lo stato di un viaggio nella tabella del Cruscotto.
//
// Finche' i viaggi arrivavano dagli allenamenti un pianificato li' dentro era
// una rarita', e l'etichetta cavava «chiuso» da «non e' aperto». Adesso che i
// pianificati partiti entrano da soli, quella scorciatoia direbbe «chiuso» di
// un viaggio che e' in corso proprio oggi.
const etichettaStato = stato => {
  if (stato === 'open') return { classe: 'open', testo: 'aperto' };
  if (stato === 'bozza') return { classe: 'bozza', testo: 'in preparazione' };
  return { classe: 'closed', testo: 'chiuso' };
};

// Quali viaggi contano, nel Cruscotto, per i km del camper e le ore al volante.
//
// **Chiesto dal proprietario il 21/12/2026**, guardando i totali veri: «siamo
// sempre insieme in camper indipendentemente dagli allenamenti». Gli mancava
// il viaggio della cresima di Paolo, dove non si era allenato nessuno dei due:
// prima i viaggi venivano dagli allenamenti, e uno senza uscite non esisteva.
// Adesso i viaggi vengono dai viaggi, e gli allenamenti non li decidono piu'.
//
// Restano in piedi i filtri che parlano del **viaggio** -- quale, stato,
// periodo, ricerca -- e non quelli che parlano delle **attivita'**: atleta,
// sport, fonte. Un chilometro del camper non e' di nessuno e non e' di nessuno
// sport.
//
// `viaggi`: `[{ id, stato, titolo, da, a }]`, con `da` e `a` gia' risolte in
// date ISO dalla pagina -- `a` e' la fine vera, cioe' oggi per un viaggio
// aperto che non e' ancora rientrato.
//
// `oggi` si passa da fuori perche' una regola che dipende dall'orologio, se
// l'orologio se lo legge da sola, non si riesce a provare.
const viaggiCheContano = (viaggi, f = {}, oggi = (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date())) => {
  const ids = f.ids || [], stati = f.stati || [], anni = f.anni || [], mesi = f.mesi || [];
  const cerca = (f.cerca || '').trim().toLowerCase();
  const periodoScelto = !!(anni.length || mesi.length || f.dal || f.al);
  return viaggi.filter(v => {
    // Un viaggio ancora da partire ha tappe **teoriche**: sommarle direbbe di
    // aver guidato dove non si e' ancora andati, ed e' l'errore che rassicura.
    //
    // Ma dal giorno della partenza quei chilometri si stanno facendo, e un
    // pianificato non diventa «aperto» da solo: resta tale finche' non lo si
    // apre a mano. Tenerlo fuori anche dopo la partenza farebbe sparire dai
    // totali un viaggio che e' in corso. Senza data di partenza non matura
    // mai: non si sa quando quei km diventano veri, e sceglierlo noi sarebbe
    // inventarsi la data.
    if (!pianificatoMaturo(v.stato, v.da, oggi)) return false;
    if (stati.length && !stati.includes(v.stato)) return false;
    if (cerca && !(v.titolo || '').toLowerCase().includes(cerca)) return false;
    // Scegliere un viaggio per nome e' gia' scegliere il periodo: cercarlo e
    // non trovarlo sembrerebbe che non sia mai esistito.
    if (ids.length) return ids.includes(String(v.id));
    // Senza date non si sa dove collocarlo: tenerlo dentro un periodo scelto
    // sarebbe dire che c'era, e non lo sappiamo.
    if (!v.da) return !periodoScelto;
    const a = v.a || v.da;
    if (f.dal && a < f.dal) return false;
    if (f.al && v.da > f.al) return false;
    if (!anni.length && !mesi.length) return true;
    // Anni e mesi guardano tutto l'arco del viaggio: uno che parte il 28
    // dicembre e torna il 4 gennaio e' anche dell'anno dopo.
    let toccaAnno = false, toccaMese = false;
    const fine = new Date(a);
    for (let d = new Date(v.da.slice(0, 7) + '-01'); d <= fine; d.setMonth(d.getMonth() + 1)) {
      if (anni.includes(String(d.getFullYear()))) toccaAnno = true;
      if (mesi.includes(String(d.getMonth()))) toccaMese = true;
    }
    return (!anni.length || toccaAnno) && (!mesi.length || toccaMese);
  });
};

// Km guidati e minuti al volante dei viaggi in elenco. `datiViaggio` da' il
// viaggio a partire dalla sua chiave nell'elenco; una chiave che non e' un
// viaggio (le uscite senza viaggio) non porta chilometri.
//
// `contano` e' l'unico cancello, ed e' lo **stesso** che decide cosa mostrano
// le righe della tabella qui sotto. Un viaggio puo' essere in elenco per via
// di un allenamento e non portare chilometri -- un pianificato che deve
// ancora partire e' il caso -- ma allora la sua riga non li mostra nemmeno:
// un riquadro che non torna con le sue righe non si spiega a chi guarda.
const totaliDeiViaggi = (chiavi, datiViaggio, contano = () => true) => {
  let km = 0, minuti = 0;
  for (const k of chiavi) {
    const v = contano(k) ? datiViaggio(k) : null;
    if (!v) continue;
    km += v.km || 0;
    minuti += v.minuti_guida || 0;
  }
  return { km, minuti };
};

// Menu a tendina con scelta multipla, riusato da tutti i filtri del Cruscotto
function tendinaMulti(id, etichetta, voci, scelti, vuoto) {
  const testo = !scelti.length ? vuoto
    : scelti.length > 1 ? `${scelti.length} selezionate`
    : (voci.find(v => v.valore === scelti[0]) || { nome: scelti[0] }).nome;
  return `<div class="field w-md"><label class="f">${etichetta}</label>
    <details class="tendina" data-tendina="${id}" ${dash.aperte[id] ? 'open' : ''}>
      <summary>${esc(String(testo))}</summary>
      <div class="tendina-corpo">
        ${voci.map(v => `<label><input type="checkbox" data-filtro="${id}" value="${esc(v.valore)}" ${scelti.includes(v.valore) ? 'checked' : ''}> ${esc(v.nome)}${v.quanti != null ? ` <span class="muted">(${v.quanti})</span>` : ''}</label>`).join('')}
        <button class="btn" data-azzera="${id}" ${scelti.length ? '' : 'disabled'}>Tutte</button>
      </div>
    </details></div>`;
}

async function viewDashboard() {
  const [ws, trips] = await Promise.all([api('/workouts'), api('/trips')]);
  // Con piu' atleti, e con le copie di uno stesso giro su entrambi, partire da
  // "tutti" raddoppierebbe i totali. Si parte da chi e' collegato.
  if (!dash.avviato) { dash.avviato = true; if (atleti.length > 1) dash.atleti = [user.name]; }
  // Le voci di ogni menu vengono dai dati, col numero di attivita' accanto
  const conteggio = (chiave, trasforma = v => v) => {
    const m = new Map();
    ws.forEach(w => { const v = trasforma(w[chiave] ?? w); if (v != null && v !== '') m.set(v, (m.get(v) || 0) + 1); });
    return m;
  };
  const daMappa = (m, nome = v => String(v)) => [...m.entries()].sort((a, b) => b[1] - a[1])
    .map(([valore, quanti]) => ({ valore: String(valore), nome: nome(valore), quanti }));

  const annoDi = w => String(new Date(w.started_at).getFullYear());
  const meseDi = w => String(new Date(w.started_at).getMonth());

  const vociAtleti = daMappa(conteggio('athlete'));
  const vociSport = daMappa(conteggio('sport'));
  const vociFonti = daMappa(conteggio('source'));
  const vociAnni = [...conteggio(null, annoDi).entries()].sort((a, b) => b[0].localeCompare(a[0]))
    .map(([valore, quanti]) => ({ valore, nome: valore, quanti }));
  const vociMesi = [...conteggio(null, meseDi).entries()].sort((a, b) => +a[0] - +b[0])
    .map(([valore, quanti]) => ({ valore, nome: MESI_BREVI[+valore], quanti }));
  const vociViaggi = [{ valore: 'none', nome: 'Senza viaggio' }, ...trips.map(t => ({ valore: String(t.id), nome: t.title }))];
  const vociStati = [{ valore: 'open', nome: 'Aperti' }, { valore: 'closed', nome: 'Chiusi' }];

  // Filtra gli allenamenti: un elenco vuoto non vincola, piu' valori si sommano
  // `senzaAtleta` serve a una cosa sola: decidere **quali viaggi** entrano nel
  // cruscotto. I chilometri del camper non sono di un atleta, e chi ha corso
  // quel giorno non deve poterli far sparire dal totale dell'altro.
  const filtra = ({ senzaAtleta = false } = {}) => {
    const q = dash.q.trim().toLowerCase();
    const idsStato = new Set(trips.filter(t => dash.stati.includes(t.status)).map(t => t.id));
    return ws.filter(w => {
      if (dash.trips.length && !dash.trips.includes(w.trip_id ? String(w.trip_id) : 'none')) return false;
      if (dash.stati.length && !(w.trip_id && idsStato.has(w.trip_id))) return false;
      if (!senzaAtleta && dash.atleti.length && !dash.atleti.includes(w.athlete)) return false;
      if (dash.sport.length && !dash.sport.includes(w.sport)) return false;
      if (dash.fonti.length && !dash.fonti.includes(w.source)) return false;
      if (dash.anni.length && !dash.anni.includes(annoDi(w))) return false;
      if (dash.mesi.length && !dash.mesi.includes(meseDi(w))) return false;
      const d = iso(w.started_at);
      if (dash.from && d < dash.from) return false;
      if (dash.to && d > dash.to) return false;
      if (q && !`${w.name || ''} ${w.sport || ''} ${w.trip_title || ''} ${senzaAtleta ? '' : w.athlete || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  };

  $('#app').innerHTML = layout(`<div class="row between" style="margin-bottom:12px"><h1>Cruscotto</h1><button class="btn" id="reset">Azzera filtri</button></div>
    <div class="card">
      <div class="row">
        ${tendinaMulti('trips', 'Viaggio', vociViaggi, dash.trips, 'Tutti i viaggi')}
        ${tendinaMulti('stati', 'Stato', vociStati, dash.stati, 'Tutti')}
        ${tendinaMulti('atleti', 'Atleta', vociAtleti, dash.atleti, 'Tutti')}
        ${tendinaMulti('sport', 'Sport', vociSport, dash.sport, 'Tutti')}
        ${tendinaMulti('anni', 'Anno', vociAnni, dash.anni, 'Tutti')}
        ${tendinaMulti('mesi', 'Mese', vociMesi, dash.mesi, 'Tutti')}
        ${tendinaMulti('fonti', 'Fonte', vociFonti, dash.fonti, 'Tutte')}
      </div>
      <div class="row" style="margin-top:4px">
        <div class="field w-md"><label class="f">Dal</label><input type="date" id="f-from" value="${dash.from}"></div>
        <div class="field w-md"><label class="f">Al</label><input type="date" id="f-to" value="${dash.to}"></div>
        <div class="field grow" style="min-width:180px"><label class="f">Cerca</label><input id="f-q" placeholder="Nome allenamento, sport o viaggio" value="${esc(dash.q)}"></div>
      </div>
      <div class="small muted" style="margin-top:8px">In ogni menu puoi spuntare piu' voci: i valori scelti si sommano.</div>
    </div>
    <div id="out"></div>`);

  const disegna = () => {
    const f = filtra();
    const t = f.reduce((a, w) => ({ n: a.n + 1, km: a.km + (w.distance_m || 0) / 1000, s: a.s + (w.duration_s || 0), kcal: a.kcal + (w.calories || 0), up: a.up + (w.elevation_up_m || 0), hr: a.hr + (w.hr_avg || 0), hrn: a.hrn + (w.hr_avg ? 1 : 0) }),
      { n: 0, km: 0, s: 0, kcal: 0, up: 0, hr: 0, hrn: 0 });

    const perSport = {};
    f.forEach(w => { const k = w.sport || 'altro'; perSport[k] = (perSport[k] || 0) + (w.distance_m || 0) / 1000; });
    const sportOrd = Object.entries(perSport).sort((a, b) => b[1] - a[1]);
    const maxKm = Math.max(1, ...sportOrd.map(x => x[1]));

    // La fine vera di un viaggio, come la intende `giorniViaggio`: uno aperto
    // che non e' ancora rientrato dura fino a oggi.
    const fineVera = t => (t.end_date ? iso(t.end_date)
      : t.status === 'open' && t.start_date && iso(t.start_date) <= iso(new Date()) ? iso(new Date())
        : t.start_date ? iso(t.start_date) : null);
    const inElenco = viaggiCheContano(
      trips.map(t => ({ id: t.id, stato: t.status, titolo: nomeViaggio(t), da: t.start_date ? iso(t.start_date) : null, a: fineVera(t) })),
      { ids: dash.trips.filter(x => x !== 'none'), stati: dash.stati, anni: dash.anni, mesi: dash.mesi, dal: dash.from, al: dash.to, cerca: dash.q },
      iso(new Date()));
    const perTrip = viaggiDelCruscotto(filtra({ senzaAtleta: true }), f, inElenco);
    const tripOrd = Object.entries(perTrip).sort((a, b) => b[1].km - a[1].km);
    const datiViaggio = id => trips.find(x => x.id === +id);
    // I km del camper vengono dalle tappe del viaggio, non dagli allenamenti:
    // sono due grandezze diverse e vanno tenute separate.
    // Un viaggio entra in elenco anche solo perche' ci si e' allenati; i suoi
    // chilometri li porta solo se `viaggiCheContano` lo ha accettato.
    const portaKm = new Set(inElenco.map(x => String(x.id)));
    const conta = id => portaKm.has(String(id));
    const { km: kmCamper, minuti: guidaTot } = totaliDeiViaggi(tripOrd.map(([id]) => id), datiViaggio, conta);

    const MAX = 60;
    $('#out').innerHTML = `
      ${atleti.length > 1 && dash.atleti.length !== 1 ? `<div class="card small" style="margin:14px 0 0;border-left:3px solid var(--warn)">
        \u26a0\ufe0f Stai guardando ${dash.atleti.length ? 'pi\u00f9 atleti insieme' : 'tutti gli atleti insieme'}: un giro copiato su entrambi viene contato due volte.</div>` : ''}
      <div class="tiles" style="margin:14px 0">
        <div class="tile accent"><div class="label">Attività</div><div class="value">${t.n}</div><div class="sub">su ${ws.length} totali</div></div>
        <div class="tile"><div class="label">Km allenamento</div><div class="value">${num(t.km)} km</div></div>
        <div class="tile"><div class="label">Km in camper</div><div class="value">${num(kmCamper, 0)} km</div><div class="sub">dei viaggi in elenco</div></div>
        <div class="tile"><div class="label">Ore di guida</div><div class="value">${dur(guidaTot * 60)}</div><div class="sub">${guidaTot ? num(kmCamper / (guidaTot / 60), 0) + ' km/h di media' : 'dei viaggi in elenco'}</div></div>
        <div class="tile"><div class="label">Tempo</div><div class="value">${dur(t.s)}</div></div>
        <div class="tile"><div class="label">Calorie</div><div class="value">${num(t.kcal, 0)}</div></div>
        <div class="tile"><div class="label">Dislivello</div><div class="value">${num(t.up, 0)} m</div></div>
        <div class="tile"><div class="label">Battito medio</div><div class="value">${t.hrn ? Math.round(t.hr / t.hrn) + ' bpm' : '—'}</div></div>
      </div>
        <div class="card pad-0" style="margin-bottom:14px"><div style="padding:14px 16px 6px"><h2>Per viaggio</h2></div>
          <div class="table-wrap"><table><thead><tr><th>Viaggio</th><th>Date</th><th class="num">Km camper</th><th class="num">Guida</th><th class="num">Attività</th><th class="num">Km allenam.</th><th class="num">Tempo</th><th class="num">Spesa</th></tr></thead>
          <tbody>${tripOrd.map(([id, r]) => { const v = datiViaggio(id); return `<tr><td>${+id ? `<a href="#/trip/${id}">${esc(v ? nomeViaggio(v) : r.titolo)}</a>` : `<span class="muted">${esc(r.titolo)}</span>`}${v ? (e => ` <span class="badge ${e.classe}">${e.testo}</span>`)(etichettaStato(v.status)) : ''}</td>
            <td class="nowrap small">${v ? `${dateCliccabili(v)}` : '<span class="muted">\u2014</span>'}</td><td class="num">${v && conta(id) ? num(v.km, 0) : '—'}</td><td class="num nowrap" ${v?.minuti_strada > v?.minuti_guida + 5 ? `title="In strada ${dur(v.minuti_strada * 60)}, soste comprese"` : ''}>${v?.minuti_guida && conta(id) ? dur(v.minuti_guida * 60) : '—'}</td><td class="num">${r.n}</td><td class="num">${num(r.km)}</td><td class="num">${dur(r.s)}</td><td class="num">${v ? eur(v.total) : '—'}</td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">Nessun dato con questi filtri</td></tr>'}</tbody></table></div></div>
      <div class="grid due">
        <div class="card"><h2>Km di allenamento per sport</h2><div class="small muted">i km in camper sono nella tabella accanto</div>
          <div class="barre-oriz">${sportOrd.map(([k, v]) => `<div class="barra-oriz">
            <div class="riga"><span class="etichetta">${sportIco(k)} ${esc(k)}</span><b class="valore">${num(v)} km</b></div>
            <span class="traccia"><i style="width:${Math.max(2, v / maxKm * 100)}%"></i></span></div>`).join('') || '<div class="empty">Nessun dato con questi filtri</div>'}</div></div>
      <div class="card pad-0"><div class="row between" style="padding:14px 16px 6px"><h2>Allenamenti (${f.length})</h2>${f.length > MAX ? `<span class="small muted">mostrati i primi ${MAX}</span>` : ''}</div>
        <div class="list">${f.slice(0, MAX).map(w => `<div class="item"><a class="item-main" href="#/allenamento/${w.id}"><div class="sport-ico">${sportIco(w.sport)}</div><div class="grow"><div class="title">${esc(w.name || w.sport || 'Allenamento')}</div>
          <div class="meta">${fdt(w.started_at)} · ${esc(w.athlete)} · <span class="badge">${w.source}</span>${w.trip_title ? ` · <span class="badge link">🔗 ${esc(w.trip_title)}</span>` : ''}</div></div>
          <div class="right small nowrap">${numeriRiga(w)}</div></a></div>`).join('') || '<div class="empty">Nessun allenamento corrisponde ai filtri.</div>'}</div></div>
      </div>`;
  };

  const lega = (sel, chiave, evento = 'change') => { const el = $(sel); el.addEventListener(evento, () => { dash[chiave] = el.value; disegna(); }); };
  lega('#f-from', 'from'); lega('#f-to', 'to'); lega('#f-q', 'q', 'input');

  // Le tendine si aggiornano sul posto invece di ridisegnare tutta la pagina: cosi'
  // restano aperte e la ricerca testuale non perde il cursore
  const vociPer = { trips: vociViaggi, stati: vociStati, atleti: vociAtleti, sport: vociSport, anni: vociAnni, mesi: vociMesi, fonti: vociFonti };
  const vuotoPer = { trips: 'Tutti i viaggi', stati: 'Tutti', atleti: 'Tutti', sport: 'Tutti', anni: 'Tutti', mesi: 'Tutti', fonti: 'Tutte' };
  const aggiornaTendina = id => {
    const scelti = dash[id], voci = vociPer[id];
    const testo = !scelti.length ? vuotoPer[id]
      : scelti.length > 1 ? `${scelti.length} selezionate`
      : (voci.find(v => v.valore === scelti[0]) || { nome: scelti[0] }).nome;
    $(`[data-tendina="${id}"] summary`).textContent = testo;
    $(`[data-azzera="${id}"]`).disabled = !scelti.length;
  };
  $$('[data-tendina]').forEach(d => d.ontoggle = () => {
    dash.aperte[d.dataset.tendina] = d.open;
    if (d.open) sistemaTendina(d);
  });
  $$('[data-filtro]').forEach(c => c.onchange = () => {
    const id = c.dataset.filtro;
    dash[id] = c.checked ? [...dash[id], c.value] : dash[id].filter(x => x !== c.value);
    aggiornaTendina(id); disegna();
  });
  $$('[data-azzera]').forEach(b => b.onclick = () => {
    const id = b.dataset.azzera;
    dash[id] = [];
    $$(`[data-filtro="${id}"]`).forEach(x => { x.checked = false; });
    aggiornaTendina(id); disegna();
  });
  $('#reset').onclick = () => {
    ['trips', 'stati', 'atleti', 'sport', 'fonti', 'anni', 'mesi'].forEach(k => { dash[k] = []; });
    if (atleti.length > 1) dash.atleti = [user.name];   // azzerare non deve rimettere insieme gli atleti
    dash.from = ''; dash.to = ''; dash.q = ''; dash.aperte = {};
    render();
  };
  disegna();
}

// ---------- Riepiloghi ----------
const state = { period: 'month', from: null, to: null, group: 'month', atleta: null, viaggio: null, avviato: false };
// I grafici che hanno senso solo dentro un viaggio: su tutto l'archivio le
// tappe di viaggi diversi finirebbero nello stesso grafico senza voler dire
// niente. Qui invece la domanda e' «in questo viaggio, dove sono finiti i
// chilometri, le ore e i soldi».
const barreOriz = (voci, unita) => {
  if (!voci.length) return '<div class="empty">Nessun dato</div>';
  const massimo = Math.max(1, ...voci.map(v => v.valore));
  return `<div class="barre-oriz">${voci.map(v => `<div class="barra-oriz">
    <div class="riga"><span class="etichetta">${v.etichetta}</span><b class="valore">${v.testo ?? (num(v.valore) + ' ' + unita)}</b></div>
    <span class="traccia"><i style="width:${Math.max(2, v.valore / massimo * 100)}%"></i></span></div>`).join('')}</div>`;
};

// Le foto si sistemano da sole in tre modi: il giorno lo dice l'ora dello
// scatto, il luogo il GPS (o la sosta a cui appartengono), l'allenamento il
// fatto di essere state scattate mentre si camminava. Non c'e' niente da
// ordinare a mano: si carica e si trova gia' tutto diviso.
function sequenzeDiFoto(d) {
  const { photos, soste, legs, workouts, trip } = d;
  const utili = (photos || []).filter(p => !eVideo(p));
  const sostaDi = p => (soste || []).find(x => x.id === p.stop_id);
  const giornoDellaFoto = p => {
    if (p.taken_at) return iso(p.taken_at);
    const s = sostaDi(p);
    return s?.from_date ? iso(s.from_date) : null;
  };
  const luogoDellaFoto = p => p.luogo || sostaDi(p)?.name || null;
  const dentroUnAllenamento = p => {
    if (!p.taken_at) return null;
    const t = new Date(p.taken_at).getTime();
    return (workouts || []).find(w => {
      const da = new Date(w.started_at).getTime();
      return t >= da - 300000 && t <= da + (w.duration_s || 0) * 1000 + 300000;
    }) || null;
  };
  const raccogli = (chiave, etichetta) => {
    const gruppi = new Map();
    utili.forEach(p => {
      const k = chiave(p);
      if (k == null || k === '') return;
      if (!gruppi.has(k)) gruppi.set(k, []);
      gruppi.get(k).push(p);
    });
    return [...gruppi.entries()].map(([k, foto]) => ({ k, foto, ...etichetta(k, foto) }));
  };
  const numeroGiorno = g => {
    if (!trip?.start_date || !g) return null;
    const n = Math.round((new Date(g) - new Date(iso(trip.start_date))) / 86400000) + 1;
    return n > 0 && n < 400 ? n : null;
  };
  const giorni = raccogli(giornoDellaFoto, g => {
    const n = numeroGiorno(g);
    const dove = [...new Set(utili.filter(p => giornoDellaFoto(p) === g).map(luogoDellaFoto).filter(Boolean))];
    return { titolo: `${n ? `Giorno ${n} \u00b7 ` : ''}${fdate(g)}`, sotto: dove.slice(0, 3).join(' \u00b7 '), ordine: g };
  }).sort((a, b) => String(a.ordine).localeCompare(String(b.ordine)));
  const luoghi = raccogli(luogoDellaFoto, (k, foto) => ({
    titolo: k,
    sotto: (() => { const gg = [...new Set(foto.map(giornoDellaFoto).filter(Boolean))].sort(); return gg.length ? `${fdate(gg[0])}${gg.length > 1 ? ` \u2192 ${fdate(gg[gg.length - 1])}` : ''}` : ''; })(),
    ordine: -foto.length,
  })).sort((a, b) => a.ordine - b.ordine);
  const allenamenti = raccogli(p => dentroUnAllenamento(p)?.sport || null, (k, foto) => ({
    titolo: `${sportIco(k)} ${k}`,
    sotto: (() => {
      const quali = [...new Set(foto.map(p => dentroUnAllenamento(p)).filter(Boolean).map(w => w.athlete))];
      return `${foto.length} scatt${foto.length === 1 ? 'o' : 'i'}${quali.length ? ' \u00b7 ' + quali.join(' e ') : ''}`;
    })(),
    ordine: -foto.length,
  })).sort((a, b) => a.ordine - b.ordine);
  return { giorni, luoghi, allenamenti, quante: utili.length };
}

function graficiDelViaggio(d) {
  const { trip, legs, expenses, workouts, totals } = d;
  const nome = l => `${esc(String(l.from_name).split(',')[0])} \u2192 ${esc(String(l.to_name).split(',')[0])}`;
  // Il gasolio calcolato sulle tappe un luogo non ce l'ha: si consuma lungo la
  // strada, e metterlo nel mucchio del «senza luogo» faceva sparire la voce piu'
  // grossa del viaggio dentro una parola che non spiega niente
  const perLuogo = {};
  expenses.forEach(e => {
    const k = (e.place || '').trim()
      || (e.auto && e.category === 'gasolio' ? '\u26fd Gasolio delle tappe' : 'Senza luogo');
    perLuogo[k] = (perLuogo[k] || 0) + (+e.amount || 0) * (+e.rate || 1);
  });
  const luoghi = Object.entries(perLuogo).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const quanteSenzaLuogo = expenses.filter(e => !(e.place || '').trim() && !(e.auto && e.category === 'gasolio')).length;
  const perSport = {};
  workouts.forEach(w => { const k = w.sport || 'Altro'; perSport[k] = (perSport[k] || 0) + (w.distance_m || 0) / 1000; });
  const sport = Object.entries(perSport).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return `<div class="card" style="margin-top:14px"><div class="row between"><h2>\ud83d\ude90 ${esc(nomeViaggio(trip))}</h2>
      <div class="small muted">${dateViaggio(trip)} \u00b7 ${legs.length} tappe \u00b7 ${num(totals.km)} km \u00b7 ${dur(totals.minutes * 60)} di guida</div></div></div>
    <div class="grid cols-2" style="margin-top:14px">
      <div class="card"><h2>Chilometri per tappa</h2><div class="small muted">dove sono finiti i chilometri di questo viaggio</div>
        ${barreOriz(legs.map(l => ({ etichetta: nome(l), valore: +l.distance_km || 0 })), 'km')}</div>
      <div class="card"><h2>Ore di guida per tappa</h2><div class="small muted">quanto e\u2019 costata, in tempo, ogni tratta</div>
        ${barreOriz(legs.map(l => ({ etichetta: nome(l), valore: l.duration_min || 0, testo: dur((l.duration_min || 0) * 60) })), 'min')}</div>
    </div>
    <div class="grid cols-2" style="margin-top:14px">
      <div class="card"><h2>Spese per luogo</h2><div class="small muted">dove sono stati spesi i soldi${quanteSenzaLuogo ? ` \u00b7 ${quanteSenzaLuogo} ${quanteSenzaLuogo === 1 ? 'spesa non ha' : 'spese non hanno'} il luogo scritto` : ''}</div>
        ${barreOriz(luoghi.map(([k, v]) => ({ etichetta: esc(k), valore: v, testo: eur(v) })), '\u20ac')}</div>
      <div class="card"><h2>Km di allenamento per disciplina</h2><div class="small muted">le attivit\u00e0 dentro le date del viaggio</div>
        ${barreOriz(sport.map(([k, v]) => ({ etichetta: `${sportIco(k)} ${esc(k)}`, valore: v })), 'km')}</div>
    </div>`;
}

async function viewSummary() {
  const now = new Date();
  const presets = { week: [iso(now - 6 * 864e5), today(), 'day'], month: [iso(new Date(now.getFullYear(), now.getMonth(), 1)), today(), 'day'], year: [`${now.getFullYear()}-01-01`, today(), 'month'], all: ['2000-01-01', today(), 'year'], custom: null };
  if (state.period !== 'custom') [state.from, state.to, state.group] = presets[state.period];
  // Come nel Cruscotto: di partenza gli allenamenti sono quelli di chi e' collegato,
  // per non sommare le copie dello stesso giro presenti su piu' atleti
  if (!state.avviato) { state.avviato = true; if (atleti.length > 1) state.atleta = user.id; }
  const viaggi = await api('/trips');
  // Scelto un viaggio, il periodo diventa il suo: chiedere anche le date sarebbe
  // far fare due volte lo stesso lavoro, e sbagliarle nasconderebbe tutto
  const viaggio = state.viaggio ? viaggi.find(v => v.id === state.viaggio) : null;
  if (viaggio) {
    state.from = viaggio.start_date ? iso(viaggio.start_date) : state.from;
    state.to = viaggio.end_date ? iso(viaggio.end_date) : today();
    if (state.period !== 'custom') state.group = 'day';
  }
  const s = await api(`/summary?from=${state.from}&to=${state.to}&group=${state.group}${state.atleta ? '&user_id=' + state.atleta : ''}${viaggio ? '&trip_id=' + viaggio.id : ''}`);
  // Del viaggio scelto si prende tutto: tappe, spese e allenamenti servono ai
  // grafici che hanno senso solo dentro un viaggio
  const dettaglio = viaggio ? await api('/trips/' + viaggio.id) : null;
  const periods = [...new Set([...s.periods.map(p => p.period), ...s.km.map(p => p.period), ...s.workouts.map(p => p.period)])].sort();
  const fmtP = p => state.group === 'year' ? p.slice(0, 4) : state.group === 'month' ? new Date(p).toLocaleDateString('it-IT', { month: 'short', year: '2-digit' }) : new Date(p).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
  const spentBy = Object.fromEntries(periods.map(p => [p, s.periods.filter(x => x.period === p).reduce((a, b) => a + b.total, 0)]));
  const max = Math.max(1, ...Object.values(spentBy));
  const kmBy = Object.fromEntries(s.km.map(k => [k.period, k.km]));
  const woBy = Object.fromEntries(s.workouts.map(k => [k.period, k]));
  // Scale separate: i km in camper sono di un ordine di grandezza piu' grandi
  const maxKmCamper = Math.max(1, ...Object.values(kmBy));
  const maxKmSport = Math.max(1, ...Object.values(woBy).map(x => x.km || 0));
  const total = s.totals.spent || 1;
  let acc = 0; const grad = s.by_category.map(c => { const a = acc; acc += c.total / total * 100; return `${catColor(c.category)} ${a}% ${acc}%`; }).join(', ');
  $('#app').innerHTML = layout(`<h1 style="margin-bottom:12px">Riepiloghi</h1>
    <div class="card">${viaggio ? `<div class="small muted">Il periodo e’ quello del viaggio: <b>${dateViaggio(viaggio)}</b>. Per guardare un periodo qualsiasi, rimetti «Tutti i viaggi».</div>` : `<div class="chips">${[['week', '7 giorni'], ['month', 'Questo mese'], ['year', 'Quest\'anno'], ['all', 'Tutto'], ['custom', 'Periodo…']].map(([k, l]) => `<span class="chip ${state.period === k ? 'active' : ''}" data-p="${k}">${l}</span>`).join('')}</div>`}
      <div class="row" style="margin-top:12px">${viaggio ? '' : `<div class="field w-md"><label class="f">Dal</label><input type="date" id="from" value="${state.from}"></div><div class="field w-md"><label class="f">Al</label><input type="date" id="to" value="${state.to}"></div>`}
      <div class="field w-md"><label class="f">Viaggio</label><select id="f-viaggio">
        <option value="">Tutti i viaggi</option>${viaggi.map(v => `<option value="${v.id}" ${state.viaggio === v.id ? 'selected' : ''}>${esc(nomeViaggio(v))}${v.start_date ? ' \u00b7 ' + fdate(v.start_date) : ''}</option>`).join('')}</select></div>
      ${atleti.length > 1 ? `<div class="field w-sm"><label class="f">Allenamenti di</label><select id="f-atleta">
        <option value="">Tutti insieme</option>${atleti.map(a => `<option value="${a.id}" ${state.atleta === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>` : ''}
      <div class="field w-sm"><label class="f">Raggruppa</label><select id="group">${[['day', 'Giorno'], ['week', 'Settimana'], ['month', 'Mese'], ['year', 'Anno']].map(([k, l]) => `<option value="${k}" ${state.group === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${viaggio ? '' : '<div class="field" style="align-self:flex-end"><button class="btn primary" id="go">Applica</button></div>'}</div></div>
    <div class="tiles" style="margin:14px 0"><div class="tile accent"><div class="label">Speso</div><div class="value">${eur(s.totals.spent)}</div><div class="sub">${s.totals.trips} viagg${s.totals.trips === 1 ? 'io' : 'i'}</div></div><div class="tile"><div class="label">Km in camper</div><div class="value">${num(s.totals.km, 0)}</div><div class="sub" title="Gasolio e pedaggi divisi per i chilometri in camper">${s.totals.legs} tappe${s.totals.km_tutti > s.totals.km ? ` · ${num(s.totals.km_tutti - s.totals.km, 0)} km con altri mezzi` : ''}${s.totals.km_muscoli > 0 ? ` · ${num(s.totals.km_muscoli, 0)} km a muscoli` : ''}${s.totals.km ? `<br>${eur(s.totals.strada / s.totals.km)}/km di strada` : ''}</div></div><div class="tile"><div class="label">Allenamenti</div><div class="value">${s.totals.workouts}</div><div class="sub">${num(s.totals.workout_km)} km</div></div><div class="tile"><div class="label">Calorie</div><div class="value">${num(s.totals.calories, 0)}</div></div></div>
    ${dettaglio ? graficiDelViaggio(dettaglio) : ''}
    <div class="grid cols-2" style="margin-top:14px">
      <div class="card"><h2>Spese per ${({ day: 'giorno', week: 'settimana', month: 'mese', year: 'anno' })[state.group]}</h2>
        <div class="bars">${periods.map(p => `<div class="bar" data-periodo="${p}" title="${fmtP(p)}: ${eur(spentBy[p])}"><i style="height:${(spentBy[p] || 0) / max * 100}%"></i><b>${fmtP(p)}</b></div>`).join('') || '<div class="empty grow">Nessun dato nel periodo</div>'}</div></div>
      <div class="card"><h2>Per categoria</h2><div class="donut" style="margin-top:10px"><div class="ring" style="background:conic-gradient(${grad || 'var(--surface-2) 0 100%'})"><b>${eur(s.totals.spent)}</b></div>
        <div class="legend" style="flex-direction:column;gap:6px">${s.by_category.map(c => `<span><i class="dot" style="display:inline-block;background:${catColor(c.category)}"></i>${catLabel(c.category)} <b>${eur(c.total)}</b> <span class="muted">${Math.round(c.total / total * 100)}%</span></span>`).join('') || '<span class="muted">—</span>'}</div></div></div>
    </div>
    <div class="grid cols-2" style="margin-top:14px">
      <div class="card"><h2>Km in camper</h2><div class="small muted">dalle tappe del viaggio</div>
        <div class="bars">${periods.map(p => `<div class="bar" data-periodo="${p}" title="${fmtP(p)}: ${num(kmBy[p] || 0, 0)} km in camper"><i style="height:${(kmBy[p] || 0) / maxKmCamper * 100}%"></i><b>${fmtP(p)}</b></div>`).join('') || '<div class="empty grow">Nessun dato nel periodo</div>'}</div></div>
      <div class="card"><h2>Km di allenamento</h2><div class="small muted">a piedi, in bici e le altre attività</div>
        <div class="bars">${periods.map(p => `<div class="bar" data-periodo="${p}" title="${fmtP(p)}: ${num(woBy[p]?.km || 0)} km di attività"><i class="sport" style="height:${(woBy[p]?.km || 0) / maxKmSport * 100}%"></i><b>${fmtP(p)}</b></div>`).join('') || '<div class="empty grow">Nessun dato nel periodo</div>'}</div></div>
    </div>
    <div class="small muted" style="margin:6px 2px 0">I due grafici hanno scale indipendenti: le altezze non sono confrontabili fra loro.${atleti.length > 1 ? ` Gli allenamenti mostrati sono ${state.atleta ? 'di ' + esc((atleti.find(a => a.id === state.atleta) || {}).name || '') : 'di tutti gli atleti insieme'}; spese e chilometri in camper riguardano il viaggio e restano comuni.` : ''}</div>
    <div class="card pad-0" style="margin-top:14px"><div class="table-wrap"><table><thead><tr><th>Periodo</th><th class="num">Spese</th><th class="num">Km camper</th><th class="num">Allenamenti</th><th class="num">Km allenamento</th><th class="num">Calorie</th><th class="num">❤️ medio</th></tr></thead>
      <tbody>${periods.map(p => `<tr><td>${fmtP(p)}</td><td class="num"><b>${eur(spentBy[p])}</b></td><td class="num">${num(kmBy[p] || 0, 0)}</td><td class="num">${woBy[p]?.n || 0}</td><td class="num">${num(woBy[p]?.km || 0)}</td><td class="num">${num(woBy[p]?.calories || 0, 0)}</td><td class="num">${woBy[p]?.hr_avg || '—'}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nessun dato</td></tr>'}</tbody></table></div></div>`);
  // Il titolo che compare passando il mouse su una colonna, sul telefono non
  // esiste: li' il mouse non c'e', e il grafico resta un disegno muto. Toccando
  // una colonna si aprono i numeri di quel giorno - tutti, non solo quello del
  // grafico che si sta guardando, che quando si chiede «quanto?» di solito si
  // vuole sapere anche «e quanta strada?».
  const numeriDelPeriodo = p => [
    ['Spese', eur(spentBy[p] || 0)],
    ['Km in camper', num(kmBy[p] || 0, 0)],
    woBy[p]?.n ? ['Allenamenti', `${woBy[p].n} \u00b7 ${num(woBy[p].km || 0)} km`] : null,
    woBy[p]?.calories ? ['Calorie', num(woBy[p].calories, 0)] : null,
    woBy[p]?.hr_avg ? ['Battito medio', `${woBy[p].hr_avg} bpm`] : null,
  ].filter(Boolean);
  let cifre = null;
  const viaCifre = () => {
    cifre?.remove(); cifre = null;
    $$('.bars .bar.scelta').forEach(x => x.classList.remove('scelta'));
  };
  $$('.bars .bar[data-periodo]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const gia = b.classList.contains('scelta');
    viaCifre();
    if (gia) return;                                   // toccata di nuovo, si chiude
    b.classList.add('scelta');
    cifre = document.createElement('div');
    cifre.className = 'cifre-grafico';
    cifre.innerHTML = `<div class="quando">${esc(fmtP(b.dataset.periodo))}</div>`
      + numeriDelPeriodo(b.dataset.periodo).map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    $('#app').appendChild(cifre);
    // Sopra la colonna, se ci sta; sotto se la colonna e' alta e il fumetto
    // finirebbe fuori dallo schermo. E mai oltre i bordi.
    const r = b.getBoundingClientRect(), c = cifre.getBoundingClientRect();
    cifre.style.left = `${Math.min(Math.max(8, r.left + r.width / 2 - c.width / 2), innerWidth - c.width - 8)}px`;
    cifre.style.top = `${r.top - c.height - 10 > 8 ? r.top - c.height - 10 : r.bottom + 10}px`;
    setTimeout(() => document.addEventListener('click', viaCifre, { once: true }), 0);
  });
  window.addEventListener('scroll', viaCifre, { passive: true, once: true });

  $$('.chip').forEach(c => c.onclick = () => { state.period = c.dataset.p; render(); });
  if ($('#go')) $('#go').onclick = () => { state.period = 'custom'; state.from = $('#from').value; state.to = $('#to').value; state.group = $('#group').value; render(); };
  // Col viaggio scelto non c'e' un «Applica» da premere: il raggruppamento si
  // cambia e il disegno si rifa'
  if (viaggio) $('#group').onchange = e => { state.group = e.target.value; render(); };
  if ($('#f-atleta')) $('#f-atleta').onchange = e => { state.atleta = e.target.value ? +e.target.value : null; render(); };
  $('#f-viaggio').onchange = e => { state.viaggio = e.target.value ? +e.target.value : null; state.period = 'custom'; render(); };
}

// ---------- Impostazioni ----------
async function viewSettings() {
  const v = settings.vehicle || {};
  const devices = await api('/auth/devices');
  const k = await api('/komoot');
  const st = await api('/strava');
  // Messaggio di ritorno dal giro su Strava, poi ripuliamo l'indirizzo
  const esitoStrava = (location.hash.match(/[?&]strava=([^&]+)/) || [])[1];
  if (esitoStrava) {
    const messaggi = { collegato: ['Strava collegato', false], negato: ['Autorizzazione negata su Strava', true], 'stato-non-valido': ['Richiesta non valida, riprova', true], errore: ['Collegamento a Strava fallito', true] };
    const [testo, err] = messaggi[decodeURIComponent(esitoStrava)] || ['Esito sconosciuto', true];
    toast(testo, err);
    history.replaceState(null, '', '#/impostazioni');
  }
  const adm = user.role === 'admin' ? await api('/auth/users') : null;
  const condivisioni = adm ? await api('/shares') : null;
  const rubrica = adm ? await api('/rubrica') : null;
  const endpoint = location.origin + '/api/ingest/health';
  $('#app').innerHTML = layout(`<h1 style="margin-bottom:12px">Impostazioni</h1>
    <div class="card" style="margin-bottom:14px"><h2>Il programma</h2>
      <div class="small muted">Stai usando la versione <b id="mia-versione">${esc(MIA_VERSIONE || '—')}</b>.
        <span id="versione-serve"></span></div>
      <div class="row" style="margin-top:8px"><button class="btn" type="button" data-ricarica-programma>🔄 Prendi il programma nuovo</button></div>
      <div class="small muted" style="margin-top:6px">Un’app aggiunta alla schermata Home <b>non si ricarica da sola</b>: resta sospesa col programma che aveva, anche per giorni.
        Chiuderla da sola non le è permesso da iPhone e iPad, quindi questo tasto fa l’altra metà del lavoro: riscarica la pagina da capo e si riprende il programma nuovo.</div></div>
    <div class="grid cols-2">
    <div class="card"><h2>🚐 Camper</h2><form id="veh" class="form-grid" style="margin-top:12px"><div><label class="f">Lunghezza (m)</label><input type="number" step="0.1" name="length_m" value="${v.length_m ?? 6}" title="Col portabici: e\u2019 la misura che chiedono i traghetti, e le fasce di prezzo cambiano a 6 e a 8 metri"></div><div><label class="f">Altezza (m)</label><input type="number" step="0.01" name="height_m" value="${v.height_m ?? ''}" placeholder="misurala" title="Con tutto quello che hai sul tetto. E\u2019 la misura che ti ferma davvero: le sbarre dei parcheggi, i sottopassi, le gallerie. Lasciala vuota finche\u2019 non l\u2019hai misurata: meglio vuota che sbagliata"></div><div><label class="f">Consumo (km/l)</label><input type="number" step="0.1" name="km_per_liter" value="${v.km_per_liter ?? 10}"></div><div><label class="f">Prezzo gasolio predefinito (€/l)</label><input type="number" step="0.001" name="fuel_price" value="${v.fuel_price ?? 1.75}"></div><div><label class="f">Pedaggio stimato (€/km)</label><input type="number" step="0.001" name="toll_per_km" value="${v.toll_per_km ?? 0.09}" title="In Italia un camper sta in classe B: circa nove centesimi al chilometro"></div><div><label class="f">Casa</label><input name="casa" value="${esc(settings.casa || 'Susegana')}" title="Intorno a casa non si cercano aree sosta"></div><div style="align-self:end"><button class="btn primary" style="width:100%">Salva</button></div></form>
      <p class="small muted" style="margin:10px 0 0">Il prezzo si può cambiare per ogni viaggio e per ogni singola tappa. Le spese gasolio si ricalcolano finché non le modifichi a mano.</p></div>
    <div class="card"><h2>🗺️ Komoot</h2>${k.connected ? `<p>Collegato (utente ${esc(k.external_user_id)})${k.last_sync_at ? ' · ultima sincronizzazione ' + fdt(k.last_sync_at) : ''}. I tour registrati vengono scaricati ogni 6 ore e quando premi «Sincronizza».</p><div class="row"><button class="btn" id="ksync">Sincronizza ora</button><button class="btn" id="kfull">Importa tutto lo storico</button><button class="btn ghost danger" id="kdel">Scollega</button></div>`
      : `<p class="small muted">Komoot non ha un'API pubblica: la dashboard usa lo stesso accesso del sito. La password serve solo una volta per ottenere un token, che viene salvato cifrato; la password non viene mai memorizzata.</p><form id="kf" class="stack"><input name="email" type="email" placeholder="Email Komoot" required autocomplete="off"><input name="password" type="password" placeholder="Password Komoot" required autocomplete="off"><button class="btn primary">Collega Komoot</button></form>`}</div>

    <div class="card" style="margin-top:14px"><h2>🟠 Strava</h2>${!st.configurato
      ? `<p class="small muted">Per collegare Strava servono le credenziali dell\u2019applicazione. Crea un\u2019applicazione su <span class="code">strava.com/settings/api</span>, indica come dominio di richiamo <span class="code">${location.host}</span>, poi imposta su Railway le variabili <span class="code">STRAVA_CLIENT_ID</span> e <span class="code">STRAVA_CLIENT_SECRET</span>. Al riavvio il pulsante di collegamento comparir\u00e0 qui.</p>`
      : st.connected
        ? `<p>Collegato (atleta ${esc(st.external_user_id)})${st.last_sync_at ? ' · ultima sincronizzazione ' + fdt(st.last_sync_at) : ''}. Le attivit\u00e0 vengono scaricate ogni 6 ore e quando premi «Sincronizza».</p>
           <div class="row"><button class="btn" id="ssync">Sincronizza ora</button><button class="btn" id="sfull">Importa tutto lo storico</button><button class="btn ghost danger" id="sdel">Scollega</button></div>`
        : `<p class="small muted">Verrai portato su Strava per autorizzare la dashboard in sola lettura. Non viene memorizzata alcuna password: solo i token, cifrati, rinnovati da soli.</p>
           <a class="btn primary" href="/api/strava/connect">Collega Strava</a>`}</div>
    </div>
    <div class="card" style="margin-top:14px"><div class="row between"><h2>📱 iPhone e Apple Watch</h2><button class="btn primary sm" id="adddev">＋ Aggiungi dispositivo</button></div>
      <p class="small muted">Ogni iPhone riceve un token personale con cui invia allenamenti (battito, calorie, distanza) a questa dashboard. I dati restano solo qui, sul tuo server. ${user.role === 'admin' ? 'I dispositivi degli altri utenti vanno approvati da te.' : 'Il dispositivo deve essere approvato dall\'amministratore.'}</p>
      <div class="table-wrap"><table><thead><tr><th>Nome</th><th>Utente</th><th>Token</th><th>Stato</th><th>Ultimo invio</th><th></th></tr></thead><tbody>${devices.map(d => `<tr><td><b>${esc(d.name)}</b></td><td>${esc(d.owner)}</td><td class="small muted">${esc(d.token_hint)}</td><td>${d.approved ? '<span class="badge ok">autorizzato</span>' : '<span class="badge warn">in attesa</span>'}</td><td class="small">${d.last_seen_at ? fdt(d.last_seen_at) : '—'}</td>
        <td class="num">${user.role === 'admin' && !d.approved ? `<button class="btn sm" data-appr="${d.id}">Autorizza</button>` : ''}<button class="btn sm ghost danger" data-deldev="${d.id}">Revoca</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nessun dispositivo</td></tr>'}</tbody></table></div>
      <details style="margin-top:12px"><summary>Come configurare l'iPhone</summary><div class="stack small" style="margin-top:8px">
        <div><b>Opzione A – Health Auto Export</b> (app App Store, la più completa): crea un'automazione «REST API», metodo POST, URL <span class="code">${endpoint}</span>, header <span class="code">Authorization: Bearer &lt;token&gt;</span>, tipo di dati «Workouts», formato JSON, e imposta la frequenza (es. ogni ora). Includi «Route» se vuoi anche il GPS.</div>
        <div><b>Opzione B – Comandi Rapidi</b> (gratis): un comando «Trova allenamenti» (ultimi 7 giorni) → per ogni allenamento «Ottieni contenuti di URL» POST a <span class="code">${endpoint}</span> con header Authorization e corpo JSON: <span class="code">{"start": "…", "type": "…", "duration_min": …, "distance_km": …, "calories": …, "hr_avg": …}</span>. Aggiungilo a un'automazione «Fine allenamento».</div>
        <div>Gli allenamenti senza GPS che iniziano entro 15 minuti da un tour Komoot vengono uniti a quel tour: così il percorso Komoot acquista battito e calorie.</div></div></details></div>
    <div class="card" style="margin-top:14px"><h2>🔑 La mia password</h2>
      <form id="pwd" class="row" style="margin-top:12px">
        <div class="field w-md"><label class="f">Password attuale</label><input type="password" name="attuale" required autocomplete="current-password"></div>
        <div class="field w-md"><label class="f">Nuova password</label><input type="password" name="nuova" minlength="8" required autocomplete="new-password"></div>
        <div class="field" style="align-self:flex-end"><button class="btn primary">Cambia</button></div>
      </form>
      <div class="small muted" style="margin-top:8px">Almeno 8 caratteri. Viene chiesta anche quella attuale: cos\u00ec una sessione lasciata aperta non basta per prenderti l\u2019account.</div>
    </div>
    ${adm ? `<div class="card" style="margin-top:14px"><div class="row between"><h2>👥 Utenti</h2><button class="btn primary sm" id="inv">＋ Codice invito</button></div>
      <p class="small muted">Chi si registra con un codice invito entra in attesa finché non lo autorizzi. Ogni utente vede i viaggi condivisi e i propri allenamenti.</p>
      <div class="table-wrap"><table><thead><tr><th>Nome</th><th>Email</th><th>Ruolo</th><th>Stato</th><th></th></tr></thead><tbody>${adm.users.map(u => `<tr><td><b>${esc(u.name)}</b></td><td class="small">${esc(u.email)}</td><td>${u.role}</td><td>${u.approved ? '<span class="badge ok">autorizzato</span>' : '<span class="badge warn">in attesa</span>'}</td><td class="num">${u.id !== user.id ? `<button class="btn sm" data-uappr="${u.id}" data-v="${!u.approved}">${u.approved ? 'Sospendi' : 'Autorizza'}</button><button class="btn sm" data-upwd="${u.id}" data-uname="${esc(u.name)}">Reimposta password</button><button class="btn sm ghost danger" data-udel="${u.id}">Elimina</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
      ${adm.invites.filter(i => !i.used_by && new Date(i.expires_at) > Date.now()).length ? `<div class="small" style="margin-top:10px">Inviti attivi: ${adm.invites.filter(i => !i.used_by && new Date(i.expires_at) > Date.now()).map(i => `<span class="code">${i.code}</span>`).join(' ')}</div>` : ''}</div>` : ''}
    ${rubrica ? `<div class="card" style="margin-top:14px"><div class="row between"><h2>\ud83d\udcd2 Rubrica</h2><button class="btn primary sm" id="newcontatto">\uff0b Numero</button></div>
      <p class="small muted">Un link si puo\u2019 mandare solo a un numero scritto qui. Un numero sbagliato di una cifra e\u2019 un viaggio di famiglia finito a uno sconosciuto, e un indirizzo mandato non si richiama indietro: prima si scrive chi e\u2019, poi gli si manda qualcosa. Togliendo qualcuno dalla rubrica, i suoi link si spengono.</p>
      <div class="table-wrap"><table><thead><tr><th>Chi \u00e8</th><th>Numero</th><th>Nota</th><th>Link</th><th></th></tr></thead><tbody>${rubrica.map(c => `<tr>
        <td><b>${esc(c.nick)}</b></td><td class="nowrap">${esc(c.telefono)}</td><td class="small muted">${esc(c.note || '')}</td>
        <td class="small">${c.link_attivi ? `<span class="badge ok">${c.link_attivi} attiv${c.link_attivi === 1 ? 'o' : 'i'}</span>` : c.link ? `<span class="muted">${c.link} spent${c.link === 1 ? 'o' : 'i'}</span>` : '<span class="muted">\u2014</span>'}</td>
        <td class="num nowrap"><button class="btn sm ghost icon" data-mod-contatto="${c.id}" title="Modifica">\u270f\ufe0f</button><button class="btn sm ghost danger icon" data-del-contatto="${c.id}" title="Togli dalla rubrica">\ud83d\uddd1</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Rubrica vuota. Aggiungi il numero di chi deve poter guardare i viaggi: finch\u00e9 non \u00e8 qui, non gli si pu\u00f2 mandare niente.</td></tr>'}</tbody></table></div></div>` : ''}
    ${condivisioni ? (() => {
      const nomeAtleta = id => (condivisioni.atleti.find(a => a.id === +id) || {}).name || '?';
      // Cosa apre un link, detto in una riga: e' quello che si rilegge fra sei
      // mesi per decidere se quel link puo' restare acceso
      const riassunto = x => [
        !x.viaggi ? 'tutti i viaggi' : `${x.viaggi.length} viagg${x.viaggi.length === 1 ? 'io' : 'i'}`,
        x.tracciati ? 'percorsi da rivedere' : null,
        x.foto ? 'foto e video' : 'senza foto',
        x.spese ? 'con le spese' : null,
        (x.allenamenti || []).length ? 'allenamenti di ' + x.allenamenti.map(nomeAtleta).join(' e ') : null,
      ].filter(Boolean).join(' \u00b7 ');
      const stato = x => x.revoked_at ? '<span class="badge warn">spento</span>'
        : x.expires_at && new Date(x.expires_at) < Date.now() ? '<span class="badge warn">scaduto</span>'
        : '<span class="badge ok">attivo</span>';
      return `<div class="card" style="margin-top:14px"><div class="row between"><h2>\ud83d\udd17 Link di sola lettura</h2><button class="btn primary sm" id="newshare">\uff0b Nuovo link</button></div>
      <p class="small muted">Un indirizzo da mandare a chi deve solo guardare: niente registrazione, niente password, e vede soltanto quello che spunti tu. Si spegne quando vuoi, anche dopo averlo mandato.</p>
      <div class="table-wrap"><table><thead><tr><th>Per chi</th><th>Cosa apre</th><th>Scadenza</th><th>Aperture</th><th></th></tr></thead><tbody>${condivisioni.shares.map(x => `<tr>
        <td><b>${esc(x.contatto_nick || x.nome || 'Senza nome')}</b>${x.contatto_telefono ? `<div class="small muted">${esc(x.contatto_telefono)}</div>` : ''}
          <div class="small muted">${stato(x)} \u00b7 ${x.inviato_at ? 'mandato ' + fdate(x.inviato_at) : 'creato ' + fdate(x.created_at)}</div></td>
        <td class="small">${esc(riassunto(x))}</td>
        <td class="small">${x.expires_at ? fdate(x.expires_at) : 'nessuna'}</td>
        <td class="small">${x.viste || 0}${x.ultima_vista ? `<div class="muted">${fdt(x.ultima_vista)}</div>` : ''}</td>
        <td class="num nowrap">${x.contatto_telefono && !x.revoked_at ? `<button class="btn sm" data-manda-link="${x.id}" data-come="whatsapp" data-tel="${esc(x.contatto_telefono)}" data-nick="${esc(x.contatto_nick || '')}" data-token="${esc(x.token)}" title="Mandaglielo su WhatsApp">\ud83d\udcf1 WhatsApp</button><button class="btn sm" data-manda-link="${x.id}" data-come="messaggi" data-tel="${esc(x.contatto_telefono)}" data-nick="${esc(x.contatto_nick || '')}" data-token="${esc(x.token)}" title="Mandaglielo con Messaggi">\ud83d\udcac Messaggi</button>` : ''}<button class="btn sm" data-copia-link="${esc(x.token)}" title="Copia l\u2019indirizzo da mandare">\ud83d\udccb Copia</button>
          <button class="btn sm ghost" data-spegni-link="${x.id}" data-acceso="${x.revoked_at ? 0 : 1}">${x.revoked_at ? 'Riaccendi' : 'Spegni'}</button>
          <button class="btn sm ghost danger" data-elimina-link="${x.id}" title="Elimina">\ud83d\uddd1</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nessun link. Creane uno per far vedere un viaggio a chi non ha un posto qui dentro.</td></tr>'}</tbody></table></div></div>`;
    })() : ''}
    <div class="card small muted" style="margin-top:14px">Dati mappa © OpenStreetMap · percorsi OSRM · aree sosta da OpenStreetMap (Overpass). <a href="#" data-logout>Esci</a></div>`);
  // Quale versione sta servendo il server, accanto a quella che si ha in mano:
  // il numero da solo non risponde alla domanda che ci si fa davvero, cioe'
  // «sto usando l'ultimo?».
  $('[data-ricarica-programma]').onclick = () => location.reload(true);
  fetch('/api/health', { cache: 'no-store' }).then(r => r.json()).then(d => {
    const dove = $('#versione-serve');
    if (!dove || !d?.versione) return;
    dove.innerHTML = !MIA_VERSIONE ? ''
      : d.versione === MIA_VERSIONE
        ? 'È l’ultima: non c’è niente di nuovo da prendere.'
        : `Il server ne serve una più nuova (<b>${esc(d.versione)}</b>): premi qui sotto per prenderla.`;
  }).catch(() => { /* senza rete non si sa, e non si dice niente */ });
  $('#veh').onsubmit = safe(async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    // La casa non e' un dato del mezzo: viaggia per conto suo
    const { casa, ...mezzo } = d;
    settings.vehicle = await api('/settings/vehicle', { method: 'PUT', body: mezzo });
    settings.casa = (await api('/settings/casa', { method: 'PUT', body: { casa } })).casa;
    toast('Salvato');
  });
  $('#ssync')?.addEventListener('click', safe(async () => { toast('Sincronizzazione\u2026'); const r = await api('/strava/sync', { method: 'POST', body: {} }); toast(`Importate ${r.imported} attivit\u00e0`); render(); }));
  $('#sfull')?.addEventListener('click', safe(async () => { toast('Importazione storico\u2026 pu\u00f2 richiedere un minuto'); const r = await api('/strava/sync', { method: 'POST', body: { full: true } }); toast(`Importate ${r.imported} attivit\u00e0`); render(); }));
  $('#sdel')?.addEventListener('click', safe(async () => { if (await confirmDlg('Scollegare Strava? Gli allenamenti gi\u00e0 importati restano.')) { await api('/strava', { method: 'DELETE' }); toast('Strava scollegato'); render(); } }));
  $('#kf')?.addEventListener('submit', safe(async e => { e.preventDefault(); toast('Collegamento…'); const r = await api('/komoot/connect', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Komoot collegato' + (r.displayName ? ' come ' + r.displayName : '')); render(); }));
  $('#ksync')?.addEventListener('click', safe(async () => { toast('Sincronizzazione…'); const r = await api('/komoot/sync', { method: 'POST', body: {} }); toast(`Importati ${r.imported} tour`); render(); }));
  $('#kfull')?.addEventListener('click', safe(async () => { toast('Importazione storico… può richiedere un minuto'); const r = await api('/komoot/sync', { method: 'POST', body: { full: true } }); toast(`Importati ${r.imported} tour`); render(); }));
  $('#kdel')?.addEventListener('click', safe(async () => { if (await confirmDlg('Scollegare Komoot?')) { await api('/komoot', { method: 'DELETE' }); render(); } }));
  $('#adddev').onclick = () => {
    // Il dispositivo appartiene a un atleta: i suoi invii finiscono in quella
    // sezione. Chi amministra puo' quindi preparare il token anche per gli altri
    const altri = (adm?.users || []).filter(u => u.approved);
    const scelta = altri.length > 1
      ? `<label class="small muted">Allenamenti di<select name="user_id">${altri.map(u => `<option value="${u.id}"${u.id === user.id ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>`
      : '';
    modal(`<h2>Nuovo dispositivo</h2><form id="f" class="stack" style="margin-top:12px"><input name="name" placeholder="Es. iPhone di Andrea" required>${scelta}<button class="btn primary">Genera token</button></form>`, (el, close) => $('#f', el).onsubmit = safe(async e => {
    e.preventDefault(); const r = await api('/auth/devices', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); close();
    modal(`<h2>Token per «${esc(r.name)}»</h2><p class="small">Allenamenti di <b>${esc(r.owner)}</b>. Copialo ora: non sarà più visibile.${r.approved ? '' : ' Deve ancora essere autorizzato dall\'amministratore.'}</p><div class="code">${r.token}</div><p class="small muted" style="margin-top:8px">Endpoint: <span class="code">${esc(r.endpoint)}</span></p><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" id="cp">Copia</button><button class="btn primary" data-x>Fatto</button></div>`,
      (el2, close2) => { $('#cp', el2).onclick = () => { navigator.clipboard?.writeText(r.token); toast('Copiato'); }; $('[data-x]', el2).onclick = () => { close2(); render(); }; });
  }));
  };
  // ---- la rubrica ----
  const contattoForm = (c = null) => modal(`<h2>${c ? 'Modifica il contatto' : '\ud83d\udcd2 Nuovo numero in rubrica'}</h2>
    <form id="f" class="stack" style="margin-top:12px">
      <div><label class="f">Chi \u00e8</label><input name="nick" maxlength="60" required placeholder="Es. Nonna Lucia" value="${esc(c?.nick || '')}"></div>
      <div><label class="f">Numero di telefono</label><input name="telefono" required placeholder="Es. 333 1234567" value="${esc(c?.telefono || '')}">
        <div class="small muted">Senza prefisso si intende l\u2019Italia. Il numero serve a mandare il link su WhatsApp: non esce da qui.</div></div>
      <div><label class="f">Nota (facoltativa)</label><input name="note" maxlength="200" placeholder="Es. mamma di Cate" value="${esc(c?.note || '')}"></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">${c ? 'Salva' : 'Aggiungi'}</button></div>
    </form>`, (el, close) => {
    $('[data-x]', el).onclick = close;
    $('#f', el).onsubmit = safe(async e => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      await api(c ? '/rubrica/' + c.id : '/rubrica', { method: c ? 'PUT' : 'POST', body });
      close(); toast(c ? 'Contatto aggiornato' : 'Numero in rubrica'); render();
    });
  });
  $('#newcontatto')?.addEventListener('click', () => contattoForm());
  $$('[data-mod-contatto]').forEach(b => b.onclick = () => contattoForm(rubrica.find(c => c.id === +b.dataset.modContatto)));
  $$('[data-del-contatto]').forEach(b => b.onclick = safe(async () => {
    const c = rubrica.find(x => x.id === +b.dataset.delContatto);
    if (!await confirmDlg(`Togliere ${c.nick} dalla rubrica?${c.link_attivi ? ` I suoi ${c.link_attivi} link si spengono subito.` : ''}`)) return;
    const r = await api('/rubrica/' + c.id, { method: 'DELETE' });
    toast(r.spenti ? `Tolto dalla rubrica \u00b7 ${r.spenti} link spenti` : 'Tolto dalla rubrica');
    render();
  }));

  // ---- i link di sola lettura ----
  const indirizzoLink = t => `${location.origin}/v/${t}`;
  // Il messaggio con cui parte un link: due righe, il nome di chi lo riceve e
  // l'indirizzo. WhatsApp si apre gia' scritto, mandarlo resta a te.
  const messaggio = (nick, url) => `Ciao${nick ? ' ' + nick : ''}! Qui ci sono i nostri viaggi in camper, da guardare quando vuoi: ${url}`;
  const suWhatsapp = (tel, nick, url) => `https://wa.me/${String(tel).replace(/\D/g, '')}?text=${encodeURIComponent(messaggio(nick, url))}`;
  // Messaggi di Apple vuole la e commerciale prima del testo, Android il punto
  // interrogativo: scritto nell'altro modo, il messaggio si apre vuoto
  const suMessaggi = (tel, nick, url) => `sms:${tel}${/iPhone|iPad|iPod|Mac/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(messaggio(nick, url))}`;
  $$('[data-manda-link]').forEach(b => b.onclick = safe(async () => {
    const url = indirizzoLink(b.dataset.token);
    const dove = b.dataset.come === 'messaggi'
      ? suMessaggi(b.dataset.tel, b.dataset.nick, url)
      : suWhatsapp(b.dataset.tel, b.dataset.nick, url);
    // Messaggi non e' una pagina: aprirlo in una scheda nuova lascia in giro
    // una finestra vuota, e su iPhone a volte non apre affatto
    if (b.dataset.come === 'messaggi') location.href = dove;
    else window.open(dove, '_blank', 'noopener');
    await api(`/shares/${b.dataset.mandaLink}/inviato`, { method: 'POST', body: {} }).catch(() => {});
  }));
  $$('[data-copia-link]').forEach(b => b.onclick = safe(async () => {
    const url = indirizzoLink(b.dataset.copiaLink);
    try { await navigator.clipboard.writeText(url); toast('Indirizzo copiato'); }
    catch { modal(`<h2>L\u2019indirizzo da mandare</h2><div class="code" style="word-break:break-all">${esc(url)}</div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" data-x>Fatto</button></div>`, (el, close) => $('[data-x]', el).onclick = close); }
  }));
  $$('[data-spegni-link]').forEach(b => b.onclick = safe(async () => {
    const acceso = b.dataset.acceso === '1';
    if (acceso && !await confirmDlg('Spegnere questo link? Da subito non apre piu\u2019 niente, nemmeno a chi ce l\u2019ha gi\u00e0.')) return;
    await api(`/shares/${b.dataset.spegniLink}/revoca`, { method: 'POST', body: { riacceso: !acceso } });
    toast(acceso ? 'Link spento' : 'Link riacceso');
    render();
  }));
  $$('[data-elimina-link]').forEach(b => b.onclick = safe(async () => {
    if (!await confirmDlg('Eliminare questo link? Chi ce l\u2019ha non vedr\u00e0 piu\u2019 niente.')) return;
    await api('/shares/' + b.dataset.eliminaLink, { method: 'DELETE' });
    render();
  }));
  $('#newshare')?.addEventListener('click', () => {
    const viaggi = condivisioni.viaggi, atleti = condivisioni.atleti;
    modal(`<h2>\ud83d\udd17 Nuovo link di sola lettura</h2>
      <form id="f" class="stack" style="margin-top:12px">
        <div><label class="f">Per chi \u00e8 (serve solo a te, per ricordartelo)</label><input name="nome" maxlength="80" placeholder="Es. I nonni"></div>
        <div><label class="f">Quali viaggi</label>
          <label class="scelta"><input type="checkbox" id="tutti-viaggi" checked> <span><b>Tutti</b> <span class="small muted">\u2014 anche quelli che farete poi. Restano fuori quelli in costruzione.</span></span></label>
          <div id="lista-viaggi" class="lista-scelte" hidden>${viaggi.map(t => `<label class="scelta"><input type="checkbox" name="viaggi" value="${t.id}"> <span>${esc(t.title)}${t.start_date ? ` <span class="small muted">${fdate(t.start_date)}</span>` : ''}${t.status === 'bozza' ? ' <span class="badge">in costruzione</span>' : ''}</span></label>`).join('')}</div></div>
        <div><label class="f">Cosa pu\u00f2 vedere</label>
          <label class="scelta"><input type="checkbox" name="tracciati" checked> <span>I percorsi da rivedere sulla mappa</span></label>
          <label class="scelta"><input type="checkbox" name="foto" checked> <span>Le foto e i video</span></label>
          <label class="scelta"><input type="checkbox" name="spese"> <span>Le spese, i totali e i biglietti</span></label></div>
        <div><label class="f">Allenamenti</label>
          ${atleti.map(a => `<label class="scelta"><input type="checkbox" name="allenamenti" value="${a.id}"> <span>Quelli di ${esc(a.name)}</span></label>`).join('')}
          <div class="small muted">Senza spunte, degli allenamenti non vede niente.</div></div>
        <div><label class="f">A chi lo mandi</label>
          ${rubrica.length ? `<div class="lista-scelte">${rubrica.map(c => `<label class="scelta"><input type="checkbox" name="contatti" value="${c.id}"> <span>${esc(c.nick)} <span class="small muted">${esc(c.telefono)}</span></span></label>`).join('')}</div>
            <div class="small muted">Ognuno riceve il suo indirizzo: cos\u00ec vedi chi apre, e puoi spegnere quello di uno senza togliere niente agli altri. Senza spunte viene creato un indirizzo solo, da copiare a mano.</div>`
            : '<div class="small muted">La rubrica \u00e8 vuota: aggiungi un numero l\u00ec sopra per poter mandare il link. Senza, viene creato solo un indirizzo da copiare a mano.</div>'}</div>
        <div><label class="f">Scadenza</label><select name="giorni"><option value="">Nessuna, finch\u00e9 non lo spengo</option><option value="7">7 giorni</option><option value="15" selected>15 giorni</option><option value="30">30 giorni</option><option value="90">3 mesi</option><option value="365">1 anno</option></select></div>
        <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-x>Annulla</button><button class="btn primary">Crea il link</button></div>
      </form>`, (el, close) => {
      $('[data-x]', el).onclick = close;
      const tutti = $('#tutti-viaggi', el);
      tutti.onchange = () => { $('#lista-viaggi', el).hidden = tutti.checked; };
      $('#f', el).onsubmit = safe(async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const r = await api('/shares', { method: 'POST', body: {
          nome: fd.get('nome'),
          viaggi: tutti.checked ? [] : fd.getAll('viaggi').map(Number),
          tracciati: fd.get('tracciati') === 'on',
          foto: fd.get('foto') === 'on',
          spese: fd.get('spese') === 'on',
          allenamenti: fd.getAll('allenamenti').map(Number),
          contatti: fd.getAll('contatti').map(Number),
          giorni: fd.get('giorni') || null,
        } });
        close();
        const fatti = r.links.map(x => ({ ...x, url: indirizzoLink(x.token) }));
        modal(`<h2>${fatti.length === 1 ? 'Il link \u00e8 pronto' : `Pronti ${fatti.length} link`}</h2>
          <p class="small muted">Chi lo apre non deve registrarsi n\u00e9 installare niente. WhatsApp e Messaggi si aprono gi\u00e0 scritti: mandarlo resta a te.</p>
          <div class="list">${fatti.map(x => `<div class="item"><div class="item-main" style="cursor:default"><div class="grow">
            <div class="title">${esc(x.contatto_nick || 'Indirizzo da copiare')}${x.contatto_telefono ? ` <span class="small muted">${esc(x.contatto_telefono)}</span>` : ''}</div>
            <div class="meta code" style="word-break:break-all">${esc(x.url)}</div></div></div>
            <div class="item-actions">${x.contatto_telefono ? `<a class="btn sm primary" target="_blank" rel="noopener" href="${esc(suWhatsapp(x.contatto_telefono, x.contatto_nick, x.url))}" data-inviato="${x.id}">\ud83d\udcf1 WhatsApp</a>
              <a class="btn sm" href="${esc(suMessaggi(x.contatto_telefono, x.contatto_nick, x.url))}" data-inviato="${x.id}">\ud83d\udcac Messaggi</a>` : ''}
              <button class="btn sm ghost icon" data-cp="${esc(x.url)}" title="Copia l\u2019indirizzo">\ud83d\udccb</button></div></div>`).join('')}</div>
          <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" data-x>Fatto</button></div>`,
          (el2, close2) => {
            $$('[data-cp]', el2).forEach(b2 => b2.onclick = () => { navigator.clipboard?.writeText(b2.dataset.cp); toast('Copiato'); });
            $$('[data-inviato]', el2).forEach(a2 => a2.addEventListener('click', () => {
              api(`/shares/${a2.dataset.inviato}/inviato`, { method: 'POST', body: {} }).catch(() => {});
            }));
            $('[data-x]', el2).onclick = () => { close2(); render(); };
          });
      });
    });
  });

  $('#pwd')?.addEventListener('submit', safe(async e => {
    e.preventDefault();
    await api('/auth/password', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
    e.target.reset();
    toast('Password cambiata');
  }));
  document.body.onclick = safe(async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.upwd) {
      if (!await confirmDlg(`Reimpostare la password di ${b.dataset.uname}? Quella attuale smetter\u00e0 di funzionare.`)) return;
      const r = await api(`/auth/users/${b.dataset.upwd}/password`, { method: 'POST', body: {} });
      modal(`<h2>Password provvisoria per \u00ab${esc(r.name)}\u00bb</h2>
        <p class="small">Copiala ora: non sar\u00e0 pi\u00f9 visibile. Consegnagliela di persona, e falla cambiare da \u00abLa mia password\u00bb al primo accesso.</p>
        <div class="code" style="font-size:20px;text-align:center">${esc(r.password)}</div>
        <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" id="cp2">Copia</button><button class="btn primary" data-x>Fatto</button></div>`,
        (el, close) => { $('#cp2', el).onclick = () => { navigator.clipboard?.writeText(r.password); toast('Copiata'); }; $('[data-x]', el).onclick = close; });
      return;
    }
    if (b.dataset.appr) { await api(`/auth/devices/${b.dataset.appr}/approve`, { method: 'POST', body: {} }); render(); }
    if (b.dataset.deldev && await confirmDlg('Revocare il dispositivo?')) { await api('/auth/devices/' + b.dataset.deldev, { method: 'DELETE' }); render(); }
    if (b.dataset.uappr) { await api(`/auth/users/${b.dataset.uappr}/approve`, { method: 'POST', body: { approved: b.dataset.v === 'true' } }); render(); }
    if (b.dataset.udel && await confirmDlg('Eliminare l\'utente e i suoi dati?')) { await api('/auth/users/' + b.dataset.udel, { method: 'DELETE' }); render(); }
    if (b.id === 'inv') { const r = await api('/auth/invites', { method: 'POST', body: {} }); modal(`<h2>Codice invito</h2><p class="small">Valido 7 giorni, monouso. Chi lo usa dovrà poi essere autorizzato.</p><div class="code" style="font-size:24px;text-align:center">${r.code}</div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" data-x>Ok</button></div>`, (el, close) => $('[data-x]', el).onclick = () => { close(); render(); }); }
  });
}

// ---------- Router ----------
async function render(opzioni = {}) {
  document.body.onclick = null;
  const eraA = window.scrollY;
  try {
    if (!user) {
      const me = await api('/auth/me');
      if (me.user?.approved) {
        let valute;
        [settings, atleti, valute] = await Promise.all([api('/settings'), api('/athletes'), api('/valute').catch(() => null)]);
        assorbiCategorieSue();
        user = me.user;
        if (valute) VALUTE = Object.fromEntries(Object.entries(valute).map(([c, v]) => [c, `${v.segno} ${v.nome}`]));
        // Una riga sola per ogni apertura, con la versione del codice che sta
        // girando davvero: senza, davanti a un guasto non si sa nemmeno se chi
        // lo vede ha in mano l'ultima correzione o quella di ieri
        segnala('avvio', VERSIONE);
      } else return viewAuth(me.setup);
    }
    const h = location.hash || '#/';
    const m = h.match(/^#\/(trip|pianifica|allenamenti|allenamento)\/?(\d+)?/);
    if (h.startsWith('#/pianificati')) await viewPianificati();
    else if (m?.[1] === 'pianifica' && m[2]) await viewPianifica(m[2]);
    else if (m?.[1] === 'trip' && m[2]) await viewTrip(m[2]);
    else if (m?.[1] === 'allenamento' && m[2]) await viewWorkout(m[2]);
    else if (m?.[1] === 'allenamenti') await viewWorkouts(m[2] ? +m[2] : user.id);
    else if (h.startsWith('#/cruscotto')) await viewDashboard();
    else if (h.startsWith('#/riepiloghi')) await viewSummary();
    else if (h.startsWith('#/impostazioni')) await viewSettings();
    else await viewTrips();
    window.scrollTo(0, opzioni?.mantieniPosizione ? eraA : 0);
    segnaStato();                       // quello che cambi tu non e' una novita' in arrivo
  } catch (e) { $('#app').innerHTML = `<div class="loading">⚠️ ${esc(e.message)}<br><button class="btn" onclick="location.reload()">Ricarica</button></div>`; }
}
// Una tendina e' un <details>: da sola si chiude solo ricliccando il suo pulsante.
// Qui la chiudiamo anche al clic fuori e con Esc, come ci si aspetta da un menu.
// Il gestore sta sul documento, quindi sopravvive ai ridisegni della pagina; la
// chiusura fa scattare l'evento toggle, che riporta a posto lo stato ricordato.
const chiudiTendine = tranne => $$('details.tendina[open]').forEach(d => { if (d !== tranne && !d.contains(tranne)) d.open = false; });
document.addEventListener('click', e => { chiudiTendine(e.target); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') chiudiTendine(null); });

// La pagina si aggiorna da sola. Non ridisegna a intervalli fissi — sprecherebbe
// lavoro e farebbe saltare via lo scorrimento — ma chiede al server un'impronta
// di cio' che esiste e si ridisegna solo se e' cambiata. Chi sta compilando un
// campo o ha una finestra aperta non viene interrotto: l'aggiornamento aspetta.
let improntaStato = null, contiPrecedenti = null;
const leggiStato = () => api('/stato').catch(() => null);        // rete giu': si riprova dopo
// Il riferimento si prende appena la pagina e' disegnata, non al primo controllo:
// altrimenti cio' che arriva nel frattempo verrebbe assorbito senza ridisegnare
async function segnaStato() {
  const s = await leggiStato();
  if (s) { improntaStato = JSON.stringify(s); contiPrecedenti = s; }
}
async function guardaSeCambiato() {
  if (!user || document.hidden) return;
  // Mentre scorre un filmato la pagina non si rifa' da sola. Rifarla vuol dire
  // rifare la mappa, e la mappa e' quella su cui il viaggio sta scorrendo: il
  // filmato sparirebbe a meta' strada. Se intanto arriva un allenamento nuovo
  // lo si trovera' alla fine, che e' un attimo dopo.
  if (document.body.classList.contains('corsa-in-corso')) return;
  if ($('.modal-bg')) return;                                   // c'e' una finestra aperta
  if ($('.barra-selezione:not([hidden])')) return;              // sta scegliendo delle voci
  const a = document.activeElement;
  if (a && a.matches('input, textarea, select')) return;        // sta scrivendo
  const stato = await leggiStato();
  if (!stato) return;
  const impronta = JSON.stringify(stato);
  if (improntaStato === null) { improntaStato = impronta; contiPrecedenti = stato; return; }
  if (impronta === improntaStato) return;
  const nuoviAllenamenti = stato.allenamenti - (contiPrecedenti?.allenamenti ?? stato.allenamenti);
  const nuovePesate = stato.pesate - (contiPrecedenti?.pesate ?? stato.pesate);
  improntaStato = impronta; contiPrecedenti = stato;
  await render({ mantieniPosizione: true });
  if (nuoviAllenamenti > 0) toast(nuoviAllenamenti === 1 ? 'Arrivato un allenamento nuovo' : `Arrivati ${nuoviAllenamenti} allenamenti nuovi`);
  else if (nuovePesate > 0) toast(nuovePesate === 1 ? 'Arrivata una pesata nuova' : `Arrivate ${nuovePesate} pesate nuove`);
}
// Dopo aver salvato o tolto qualcosa, la pagina si rifa' ma lo sguardo resta
// dov'era: chi ha appena scritto una spesa vuole rivedere le spese, non la mappa
// del viaggio che sta in cima.
const restaQui = () => render({ mantieniPosizione: true });

setInterval(guardaSeCambiato, 45000);
// Tornando sulla scheda si controlla subito: e' il momento in cui si guarda
document.addEventListener('visibilitychange', () => { if (!document.hidden) guardaSeCambiato(); });
window.addEventListener('focus', guardaSeCambiato);

// Le date di un viaggio si toccano dovunque compaiano — elenco, intestazione,
// cruscotto — e fanno sempre la stessa cosa. Dentro una riga che e' un
// collegamento, il tocco resta alle date e non apre il viaggio.
document.addEventListener('click', e => {
  const d = e.target.closest('[data-date]');
  if (!d) return;
  e.preventDefault(); e.stopPropagation();
  dateForm({ id: +d.dataset.date, start_date: d.dataset.da || null, end_date: d.dataset.a || null }, render);
});

// Un file trascinato sulla pagina, il browser lo aprirebbe al posto della
// dashboard: il viaggio sparisce e al suo posto resta la foto, o un errore suo
// che non spiega niente. Qui il trascinamento lo prende la pagina intera, non
// un riquadro da centrare: le foto cadono dove capita e finiscono nel viaggio
// aperto.
const veloFoto = document.createElement('div');
veloFoto.className = 'velo-pagina';
veloFoto.innerHTML = '<div><b></b><span></span></div>';
// Un file trascinato che la pagina non ferma, il browser lo apre: la dashboard
// sparisce e al suo posto resta la foto, o un errore suo che non spiega niente.
// Quindi lo ferma sempre, dovunque cada — anche sopra il pulsante «Carica», che
// e' proprio dove uno punta, e che da solo non saprebbe prenderlo: il campo che
// riceve i file li' sotto e' nascosto, e un campo nascosto i file non li piglia.
// L'unica eccezione e' un campo file in vista, che sa gia' fare da se'.
const conFile = e => {
  if (![...(e.dataTransfer?.types || [])].includes('Files')) return false;
  const campo = e.target?.closest?.('input[type=file]');
  return !(campo && !campo.hidden && campo.offsetParent !== null);
};
const viaggioAperto = () => { const m = (location.hash || '').match(/^#\/trip\/(\d+)/); return m ? +m[1] : null; };
// Il velo non si conta le entrate e le uscite: un trascinamento che esce dalla
// finestra senza salutare lascerebbe il conto sbilanciato e il velo o sempre
// acceso o mai piu'. Si accende quando il trascinamento passa, e si spegne da
// solo quando smette di passare.
let spegniVelo = null;
// La riga della sosta sotto il cursore si accende: cosi' si vede dove la foto
// andra' a finire prima di lasciarla, e non dopo
let sostaMirata = null;
const miraSosta = riga => {
  if (riga === sostaMirata) return;
  sostaMirata?.classList.remove('bersaglio');
  riga?.classList.add('bersaglio');
  sostaMirata = riga;
};
const nascondiVelo = () => { clearTimeout(spegniVelo); spegniVelo = null; veloFoto.remove(); miraSosta(null); };
const nomeSosta = riga => riga?.querySelector('.title')?.firstChild?.textContent?.trim();
function mostraVelo(riga) {
  const id = viaggioAperto();
  if (!veloFoto.isConnected) { veloFoto.classList.toggle('senza-viaggio', !id); document.body.appendChild(veloFoto); }
  const nome = nomeSosta(riga);
  veloFoto.querySelector('b').textContent = id ? 'Lascia qui le foto' : 'Apri prima un viaggio';
  veloFoto.querySelector('span').textContent = !id ? 'le foto stanno dentro a un viaggio'
    : nome ? `finiscono sotto \u00ab${nome}\u00bb` : 'finiscono nel viaggio aperto';
  clearTimeout(spegniVelo);
  spegniVelo = setTimeout(nascondiVelo, 900);
}
window.addEventListener('dragenter', e => { if (!conFile(e)) return; e.preventDefault(); if (!document.querySelector('.modal-bg')) mostraVelo(); });
window.addEventListener('dragover', e => {
  if (!conFile(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = viaggioAperto() ? 'copy' : 'none';
  if (document.querySelector('.modal-bg')) return;
  const riga = e.target?.closest?.('[data-sosta-riga]');
  miraSosta(riga);
  mostraVelo(riga);
});
window.addEventListener('dragend', nascondiVelo);
// Un errore che nessuno raccoglie muore nella console di chi l'ha visto
window.addEventListener('error', e => segnala('errore', `${e.message} \u2014 ${e.filename || '?'}:${e.lineno || 0}`));
window.addEventListener('unhandledrejection', e => segnala('promessa', String(e.reason?.message || e.reason || '')));
window.addEventListener('blur', nascondiVelo);
window.addEventListener('drop', safe(async e => {
  if (window.OSPITE || !conFile(e)) return;
  e.preventDefault();
  nascondiVelo();
  const id = viaggioAperto();
  // Di ogni trascinamento resta una riga nei log: quando qualcosa non arriva,
  // e' li' che si vede se il Mac ha consegnato il file o solo la sua promessa
  segnala('trascinamento', id ? 'nel viaggio ' + id : 'nessun viaggio aperto', dettagli(e.dataTransfer));
  // Con un pannello aperto il file non e' nostro, ma fermarlo si': dentro c'e'
  // un modulo a mezzo, e lasciare che il browser apra la foto lo butterebbe via
  if (document.querySelector('.modal-bg')) return toast('Chiudi prima il pannello aperto, poi trascina le foto', true);
  if (!id) return toast('Apri il viaggio dove vuoi mettere le foto, poi trascinale qui', true);
  // Lasciate sopra una sosta, sono foto di quella sosta
  const sosta = e.target?.closest?.('[data-sosta-riga]')?.dataset.sostaRiga;
  await caricaFoto(id, e.dataTransfer.files, sosta ? { stop_id: sosta } : {});
}));

// Uno scatto copiato dall'app Foto si incolla qui: \u2318V sulla pagina di un
// viaggio lo carica. Non quando si sta scrivendo da qualche parte, pero': li'
// \u2318V vuol dire incollare testo.
document.addEventListener('paste', e => {
  const viaggio = location.hash.match(/^#\/trip\/(\d+)/);
  if (window.OSPITE || !viaggio || !e.clipboardData || document.querySelector('.modal')) return;
  if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) return;
  const foto = [...e.clipboardData.files].filter(paionoFoto);
  if (!foto.length) return;
  e.preventDefault();
  caricaFoto(+viaggio[1], foto);
});

document.addEventListener('click', e => { const a = e.target.closest('[data-logout]'); if (a) { e.preventDefault(); api('/auth/logout', { method: 'POST' }).then(() => { user = null; location.hash = '#/'; render(); }); } });
// Chi arriva da un link di sola lettura apre un'altra pagina, che pero' usa
// questa stessa mappa, queste stesse foto e lo stesso modo di rivedere un
// percorso: invece di riscriverli, glieli si passa. E l'app di casa, li', non
// si avvia nemmeno: non c'e' nessuno da far entrare.
window.Camper = { $, $$, esc, num, eur, dur, fdate, fdt, iso, notti, toast, apriLente, stradaDedotta,
  legendaViaggio, mappaDelViaggio, rottaSvg, sportIco, coloreSport, ICO_SCARPA, coloreAtleta,
  atletiDi, trattoFra, MEZZI, mezzoDi, inCamper, nomeViaggio, nomeStato, giorniViaggio,
  itinerario, stileRitaglio, eVideo, facciaMedia, datiLente };
if (window.OSPITE) {
  document.body.classList.add('pagina-ospite');
} else {
  window.addEventListener('hashchange', render);
  render();
}
})();
