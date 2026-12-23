// I difetti trovati dalla revisione finale, uno per prova.
//
// Ciascuna di queste e' nata da un guasto vero: la prova esiste perche' il
// guasto c'era, non perche' sembrava prudente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, dichiarazione, esegui, mediaDi } from './sorgente.js';

const app = sorgente('public/app.js');
const css = sorgente('public/style.css');

// Il corpo di una funzione dichiarata col `function`, dalla sua riga alla
// graffa che la chiude in colonna zero.
const fettaDellaFunzione = nome => {
  const i = app.indexOf('function ' + nome + '(');
  if (i === -1) throw new Error('non trovo la funzione ' + nome);
  return app.slice(i, app.indexOf('\n}', i) + 2);
};

const attrezzi = {
  esc: s => String(s ?? ''), num: n => String(n), eur: n => n + ' \u20ac',
  fdate: d => d, dur: s => s + 's',
  MEZZI: { camper: ['\ud83d\ude90'], bici: ['\ud83d\udeb2'], piedi: ['\ud83e\uddb6'] },
  MEZZO_ICONA: { camper: '\ud83d\ude90', traghetto: '\u26f4\ufe0f', treno: '\ud83d\ude86' },
  A_MUSCOLI: new Set(['bici', 'piedi']),
};

// --- 11. un chilometraggio ignoto non e' uno zero --------------------------

// `(Number(l.distance_km) || 0)` faceva sommare come zero una tappa senza
// distanza: `km` restava un numero, `fasciaKm` non tornava mai `null`, e la
// cella prendeva la fascia 0 - «meno di 20 km», cioe' giorno fermo.
//
// **Onesta' su quanto vale questa prova.** `legs.distance_km` e'
// `NOT NULL DEFAULT 0` (`src/lib/db.js:223`): dal database quella riga non
// arriva, e provato in locale l'aggiornamento viene rifiutato. Quindi qui non
// si stava chiudendo un guasto vivo - si sta fissando il contratto della
// funzione, che gira anche su dati montati dalla pagina. Il guaio vero sta
// nello schema, dove `DEFAULT 0` fa di «non lo so» e «zero» la stessa riga:
// e' di prima di questo lavoro e non lo tocca.
test('una tappa senza distanza non diventa un giorno di riposo', () => {
  const g = esegui(app, ['fasciaKm', 'mezzoDi', 'aMuscoli',
    'giornoDelViaggio', 'dataDelGiornoViaggio', 'giorniDelViaggio'], attrezzi).giorniDelViaggio(
    { id: 1, start_date: '2026-05-01', end_date: '2026-05-01' },
    [{ id: 1, giorno: 1, mezzo: 'camper', scelta: true, distance_km: null,
       from_name: 'A', to_name: 'B' }], []);
  assert.equal(g[0].km, null,
    'una tappa in camper senza distanza viene sommata come zero: il giorno si legge fermo');
  assert.equal(g[0].fascia, null,
    'la fascia e\u2019 0 («meno di 20 km») su un giorno di cui non si sa quanto si guida');
});

test('un giorno col camper davvero fermo resta uno zero conosciuto', () => {
  const g = esegui(app, ['fasciaKm', 'mezzoDi', 'aMuscoli',
    'giornoDelViaggio', 'dataDelGiornoViaggio', 'giorniDelViaggio'], attrezzi).giorniDelViaggio(
    { id: 1, start_date: '2026-05-01', end_date: '2026-05-01' }, [], []);
  assert.equal(g[0].km, 0, 'un giorno senza tappe deve dare uno zero, non «non lo so»');
  assert.equal(g[0].fascia, 0);
});

test('la cella distingue «fermo» da «non lo so»', () => {
  const c = fettaDellaFunzione('calendarioDelViaggio');
  assert.match(c, /fermo|non si sa|\?\?\s*'/,
    'la cella scrive «\\u2014» sia per il camper fermo sia per i km ignoti: due cose diverse');
  assert.ok(!/fascia-\$\{g\.fascia \?\? 0\}/.test(c),
    'una fascia ignota viene disegnata come 0: il giorno si colora «riposo»');
});

// --- 5. il nome del posto nella cella --------------------------------------

// E' la ragione per cui questa forma di calendario e' stata scelta al posto
// della striscia: «ci sta dentro il nome del posto senza aprire niente». Nel
// solo `title` col dito non esiste, e sapere dove si dorme torna a costare un
// tocco - uno dei fallimenti elencati nel disegno.
test('la cella porta il nome del posto, non solo nel suggerimento', () => {
  const c = fettaDellaFunzione('calendarioDelViaggio');
  const a = c.indexOf('class="giorno');
  // Cercare </button> dall'inizio pescherebbe quello del tasto «fissa la
  // partenza», che sta nella fascia prima delle celle.
  const cella = c.slice(a, c.indexOf('</button>', a));
  assert.match(cella, /class="posto-giorno"|g\.dove/,
    'il nome del posto sta solo nel title: col dito non esiste');
});

test('sul telefono il nome del posto cade, ma la cella resta', () => {
  // La classe si chiamava «dove», come l'intestazione sticky dell'app, e ne
  // ereditava posizione e margini negativi: adesso ha un nome suo.
  assert.ok(/\.giorno \.posto-giorno/.test(css), 'manca la regola del nome nella cella');
  const m = mediaDi(css, '.giorno .posto-giorno { display: none');
  assert.ok(m && /max-width/.test(m), `il nome non cade mai: media «${m}»`);
});

// --- 8. dove si dorme, per intero ------------------------------------------

// Una sosta scelta ma `da_confermare` si leggeva identica a una certa. Tutto
// il resto dell'app le mette accanto un cartellino: su quella che adesso e'
// la superficie principale, un letto in forse si leggeva come sicuro.
test('un letto da confermare non si legge come un letto sicuro', () => {
  const a = app.indexOf('function apriGiorno');
  const corpo = app.slice(a, app.indexOf('\n}\n', a));
  assert.match(corpo, /da_confermare/,
    'il popup non guarda da_confermare: una sosta in forse si legge come certa');
});

test('dove si dorme dice anche che cos’e’ e perche’', () => {
  const a = app.indexOf('function apriGiorno');
  const corpo = app.slice(a, app.indexOf('\n}\n', a));
  assert.match(corpo, /kind_label|\.kind\b/, 'manca il tipo del posto');
  assert.match(corpo, /motivo/, 'manca il perche\u2019 di quel posto');
});

// --- 6. una tendina vuota si vede ------------------------------------------

// «Sparire e' il modo piu' veloce per far credere che una cosa non si possa
// fare» - commento del progetto stesso, su cartellinoTendina.
test('nel popup una tendina vuota non sparisce', () => {
  const a = app.indexOf('const sezione = (');
  assert.notEqual(a, -1, 'non trovo piu\u2019 il costruttore delle tendine del popup');
  const riga = app.slice(a, app.indexOf('\n\n', a));
  assert.ok(!/quante \|\| dentro \?/.test(riga),
    'una tendina senza niente dentro torna stringa vuota: sparisce');
  assert.match(riga, /cartellinoTendina/,
    'la tendina vuota non porta il suo «nessuna»');
});

// --- 3. il budget si vede, e il suo conto e’ vero --------------------------

// `d.budget` e' `{voci, totale, speso}`: `.length` e' `undefined`, quindi
// `|| 0`. Su un viaggio con zero spese e otto voci di preventivo la tendina
// diceva «nessuna» - la frase che il disegno scrive come fallimento.
test('il conto della tendina delle spese vede le voci del preventivo', () => {
  assert.ok(!/d\.budget\?\.length/.test(app),
    'il conto usa .length su un oggetto: le voci del preventivo valgono zero');
  const i = app.indexOf("cartellinoTendina(expenses.length");
  assert.notEqual(i, -1, 'non trovo piu\u2019 il conto della tendina delle spese');
  assert.match(app.slice(i, i + 120), /budget\?\.voci/,
    'il conto non legge le voci del preventivo');
});

test('il tasto «dagli un giorno» e’ cablato, non un ornamento', () => {
  assert.match(app, /\[data-dai-giorno\]/,
    'il tasto c\u2019e\u2019 nel disegno ma nessuno lo ascolta: premerlo non fa niente');
});

// **`rifai` e' della pianificazione, non di questa pagina.** Copiato di la',
// il gestore moriva su `rifai is not defined` al primo tocco: il tasto c'era,
// si premeva, e non succedeva niente. Qui ci si ridisegna con `render()`.
test('i tasti nuovi della pagina del viaggio si ridisegnano come gli altri', () => {
  const i = app.indexOf('async function viewTrip(');
  // La graffa che chiude in colonna zero: cercare la prossima `async function`
  // sconfinava di duemila righe e pescava i `rifai` della pianificazione.
  const corpo = app.slice(i, app.indexOf('\n}', i) + 2);
  assert.ok(!/\brifai\b/.test(corpo),
    'viewTrip chiama rifai, che non esiste qui: il tasto muore con un ReferenceError');
  assert.match(corpo, /partenzaForm\([^)]*render\)|partenzaForm\([^)]*render\b/,
    'il tasto della partenza non dice a nessuno di ridisegnare');
});

// `budgetDi` torna `{voci, totale, speso}`: le sei query in piu' che
// `datiViaggio` fa adesso non servivano a niente, perche' il preventivo non
// veniva disegnato da nessuna parte nella pagina del viaggio.
test('il preventivo si vede dentro la tendina delle spese', () => {
  const i = app.indexOf('data-tendina="spese"');
  const corpo = app.slice(i, app.indexOf('</details>', i));
  assert.match(corpo, /budget/,
    'il corpo della tendina «Spese e budget» contiene solo le spese: del preventivo nessuna traccia');
  assert.match(app, /rigaBudget|elencoBudget/,
    'manca la funzione che disegna una voce di preventivo');
});

// --- 9 e 10. due fasce che spiegano e non fanno ----------------------------

test('da «da collocare» si puo’ dare un giorno', () => {
  const corpo = fettaDellaFunzione('daCollocare');
  assert.match(corpo, /data-dai-giorno/,
    'la fascia elenca le cose senza giorno ma non permette di dargliene uno');
  assert.match(corpo, /legs|stops/, 'il tasto non dice a quale rotta scrivere il giorno');
});

test('la fascia senza data di partenza porta il tasto per fissarla', () => {
  const i = app.indexOf('Il calendario arriva con la data di partenza');
  const corpo = app.slice(Math.max(0, i - 300), i + 900);
  assert.match(corpo, /fissa-partenza|partenzaForm/,
    'la fascia spiega come fissare la partenza ma non da\u2019 il modo di farlo');
});

// --- minore ri-graduato: lo scorrimento sotto la fascia appiccicata --------

// `scroll-margin-top: 52px` viveva fra le regole delle vecchie schede ed e'
// morto con loro: ogni `scrollIntoView` verso la mappa - compreso quello di
// «solo questo giorno», che e' l'azione nuova del popup - lascia i primi
// 52 px di mappa sotto la fascia appiccicata.
test('scorrendo verso la mappa, la fascia appiccicata non la copre', () => {
  assert.match(css, /\.banco-viaggio\s*\{[^}]*scroll-margin-top/,
    'manca lo scroll-margin: la mappa finisce sotto la fascia in cima');
});

// --- minore ri-graduato: l'ascoltatore di Esc ------------------------------

test('chiudendo il popup, l’ascoltatore di Esc se ne va', () => {
  const a = app.indexOf('function apriGiorno');
  const corpo = app.slice(a, app.indexOf('\n}\n', a));
  const i = corpo.indexOf("'[data-chiudi]'");
  assert.match(corpo.slice(i, i + 200), /removeEventListener|via\(\)|chiudiTutto/,
    'chiudendo con la \u2715 l\u2019ascoltatore di Esc resta attaccato per sempre');
});
