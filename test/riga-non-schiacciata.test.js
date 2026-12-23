import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, mediaDi, dichiarazione, esegui } from './sorgente.js';

const css = sorgente('public/style.css');

// **Lo scroll infinito dell'iPhone, misurato.** Su un viaggio con la forma
// dell'Ebridi - 29 giorni, 29 tappe, 98 soste - aprire «Tappe e soste» a
// 375 px dava una sezione alta **20.099 px: venticinque schermate**. Non era
// la lunghezza dell'elenco: era l'altezza della singola riga, 371 px.
//
// La causa sta in due righe di CSS che da sole sono giuste:
//   .item .item-main { flex: 1; min-width: 0; }   <- base zero
//   .item.sosta      { flex-wrap: wrap; }         <- la riga va a capo
// `flex: 1` vuol dire base zero: quando si decide dove spezzare la riga, il
// nome del posto dichiara di volere **zero** spazio, cosi' la fila dei tasti
// resta sulla prima riga coi suoi 236 px pieni e al nome ne restano 31. A 31
// px il nome va a capo quasi una lettera per riga: 264 px di altezza per
// scrivere «Posto 1 del giorno 1».
//
// Una base vera manda i tasti sotto invece di schiacciare il nome.
test('il nome del posto ha una base sua, non zero', () => {
  const r = css.match(/\.item\.sosta\s+\.item-main\s*\{([^}]*)\}/);
  assert.ok(r, 'manca la regola che da\u2019 una base al nome nelle righe che vanno a capo');
  const base = r[1].match(/flex-basis:\s*([^;]+)/);
  assert.ok(base, 'la regola non dichiara flex-basis: senza base il nome torna a zero');
  const px = Number(String(base[1]).trim().replace('px', ''));
  assert.ok(px >= 180,
    `base ${base[1].trim()}: sotto i 180 px i tasti restano accanto al nome e lo schiacciano`);
});

// **La stessa regola, per la fila dei tasti.** Perche' i tasti vadano a capo
// non basta che il nome chieda spazio: devono poter stare su una riga loro.
test('la fila dei tasti puo\u2019 andare sotto al nome', () => {
  const r = css.match(/\.item\.sosta\s+\.item-actions\s*\{([^}]*)\}/);
  assert.ok(r, 'manca la regola che manda i tasti a capo nelle righe delle soste');
  assert.match(r[1], /margin-left:\s*auto/,
    'senza margin-left:auto i tasti si incollano al nome invece di andare a destra');
});

// **Il banco stringe a 214 px quello che la finestra credeva largo 442.**
// `.grid.due` torna a una colonna sotto gli 800 px **di finestra**. Nel banco
// la colonna di fianco alla mappa e' larga 442 px anche con la finestra a
// 1194: la media query non scatta, le due colonne restano, e ogni riga finisce
// larga 186 px - meno che su un telefono. Misurato: 12.420 px di sezione, 15
// schermate di iPad.
test('nel banco la sezione sta su una colonna sola', () => {
  const r = css.match(/\.banco-lato[^{]*\.grid\.due\s*\{([^}]*)\}/);
  assert.ok(r, 'nel banco .grid.due resta a due colonne: 186 px per riga');
  assert.match(r[1], /grid-template-columns:\s*(1fr|minmax\(0,\s*1fr\))/,
    'la regola non riporta la griglia a una colonna');
});

// La soglia degli 800 px resta dov'e': fuori dal banco la pagina e' larga
// quanto la finestra, e li' due colonne ci stanno davvero.
test('fuori dal banco la soglia degli 800 px non si tocca', () => {
  assert.equal(mediaDi(css, '.grid.due { grid-template-columns: 1fr; }'),
    '@media (max-width: 800px)',
    'la soglia di .grid.due e\u2019 cambiata: fuori dal banco si vuole ancora due colonne sopra gli 800 px');
});

// ---------- L'elenco che arriva tutto addosso ----------
// Sistemate le righe, un viaggio di 29 giorni restava a 21 schermate: 29
// tappe piu' 24 gruppi di soste, tutti in chiaro insieme. Le prime otto
// restano fuori, il resto va dietro la stessa linguetta delle riserve - che
// dice quante sono e si **ricorda** se l'hai aperta, cosi' chi le vuole
// tutte le apre una volta sola.
const app = sorgente('public/app.js');

test('gli elenchi lunghi escono a scaglioni, non tutti insieme', () => {
  const f = dichiarazione(app, 'aScaglioni');
  assert.ok(f, 'manca aScaglioni: gli elenchi escono ancora interi');
  const { aScaglioni } = esegui(app, ['A_SCAGLIONI', 'aScaglioni'],
    { eraAperto: () => false, esc: s => String(s) });

  const corte = ['<i>1</i>', '<i>2</i>', '<i>3</i>'];
  assert.equal(aScaglioni(corte, 'tappe', 1, 'x'), '<i>1</i><i>2</i><i>3</i>',
    'un elenco corto non va spezzato: la linguetta sarebbe solo un tocco in piu\u2019');

  const lunghe = Array.from({ length: 29 }, (_, i) => `<i>${i}</i>`);
  const r = aScaglioni(lunghe, 'tappe', 1, 'tappe');
  assert.ok(r.includes('<i>0</i>') && r.includes('<i>7</i>'),
    'le prime otto devono restare in chiaro');
  assert.ok(r.includes('<i>28</i>'),
    'nessuna riga pu\u00f2 sparire: devono esserci tutte, anche quelle dietro la linguetta');
  assert.match(r, /altre 21 tappe/,
    'la linguetta deve dire quante ne tiene: nascondere senza dirlo e\u2019 il difetto, non il rimedio');
  assert.match(r, /data-riserve="tappe"/,
    'senza la chiave la linguetta non si ricorda di essere stata aperta');
});

test('una linguetta gia\u2019 aperta nasce aperta', () => {
  const { aScaglioni } = esegui(app, ['A_SCAGLIONI', 'aScaglioni'],
    { eraAperto: (t, k) => k === 'soste', esc: s => String(s) });
  const lunghe = Array.from({ length: 20 }, (_, i) => `<i>${i}</i>`);
  assert.match(aScaglioni(lunghe, 'soste', 7, 'soste'), /<details[^>]*\sopen/,
    'chi apre l\u2019elenco una volta se lo ritrova aperto: altrimenti lo riapre a ogni visita');
  assert.ok(!/<details[^>]*\sopen/.test(aScaglioni(lunghe, 'tappe', 7, 'tappe')),
    'una linguetta mai aperta deve nascere chiusa');
});

test('i due elenchi lunghi della pagina ci passano dentro', () => {
  const i = app.indexOf('async function viewTrip(');
  const corpo = app.slice(i, app.indexOf('\n}', i) + 2);
  assert.match(corpo, /id="legs">\$\{[^]*?aScaglioni\(/,
    'l\u2019elenco delle tappe esce ancora intero');
  assert.match(corpo, /id="soste">\$\{[^]*?aScaglioni\(/,
    'l\u2019elenco delle soste esce ancora intero');
});

// ---------- Le due fasce di troppo, sul telefono ----------
// Sistemata la riga restavano 256 px a sosta, e 110 se ne andavano in due
// fasce intere: «📍 Dov'è / 🔍 Solo questa» e la casella «📷 Foto» vuota.
// Il proprietario ha chiesto di toglierle dal telefono.
//
// La prima va via: e' un comando di mappa, e per il giorno intero lo stesso
// comando sta nel popup («Solo questo giorno sulla mappa»).
//
// La seconda **non puo' andare via**: la scheda della sosta non ha un campo
// per le foto (`sostaForm` non ne parla), quindi quella casella e' l'unico
// modo di attaccare la prima foto a un posto. Toglierla dal telefono vuol
// dire non poter piu' mettere una foto a una sosta dal telefono. Allora si
// toglie la **fascia**, non il tasto: senza foto dentro diventa un'icona che
// sta in riga con gli altri comandi.
test('sul telefono i comandi di mappa non prendono una fascia a testa', () => {
  const m = mediaDi(css, '.item.sosta .dove-sosta { display: none; }');
  assert.ok(m && /max-width:\s*700px/.test(m),
    `«Dov\u2019e\u0300 / Solo questa» non e\u2019 tolto sul telefono (media: ${m || 'nessuna'})`);
});

test('la casella delle foto si stringe invece di sparire', () => {
  // La guardia deve guardare la casella, non quel che ci sta dentro: la
  // scritta «Foto» sotto l'icona sparisce ed e' giusto cosi'.
  assert.ok(!/\.foto-sosta(:not\(:has\(figure\)\))?\s*\{[^}]*display:\s*none/.test(css),
    'la casella e\u2019 nascosta del tutto: dal telefono non si potrebbe piu\u2019 mettere la prima foto a una sosta');
  const r = css.match(/\.item\.sosta\s+\.foto-sosta:not\(:has\(figure\)\)\s*\{([^}]*)\}/);
  assert.ok(r, 'manca la regola che stringe la casella vuota');
  assert.match(r[1], /width:\s*auto/,
    'senza width:auto la casella resta larga quanto la riga e si tiene la sua fascia');
  assert.equal(mediaDi(css, r[0].slice(0, 60)).includes('700px'), true,
    'la stretta deve valere solo sul telefono: sul largo la casella va bene com\u2019e\u2019');
});

// Una sosta che le foto ce l'ha le fa vedere anche sul telefono: si stringe
// solo quella vuota.
test('le foto che ci sono restano visibili', () => {
  const r = css.match(/\.item\.sosta\s+\.foto-sosta:not\(:has\(figure\)\)/);
  assert.ok(r, 'la regola deve valere solo per la casella senza figure dentro');
});

// Stretta, ma non sotto il dito: 44 px e' la misura che questo progetto si
// impone sui comandi del telefono, e un tasto che resta deve rispettarla.
test('il tasto delle foto resta grande quanto un dito', () => {
  const r = css.match(/\.item\.sosta\s+\.foto-sosta:not\(:has\(figure\)\)\s+\.aggiungi\s*\{([^}]*)\}/);
  assert.ok(r, 'manca la regola che stringe il tasto');
  const w = Number((r[1].match(/width:\s*(\d+)px/) || [])[1]);
  const h = Number((r[1].match(/height:\s*(\d+)px/) || [])[1]);
  assert.ok(w >= 44 && h >= 44, `tasto ${w}x${h}: sotto i 44 px col dito si sbaglia`);
});
