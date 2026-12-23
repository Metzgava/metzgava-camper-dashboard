import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, mediaDi, dichiarazione, esegui, fettaDi } from './sorgente.js';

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

// ---------- La riga della tappa ----------
// 307 px l'una, e 182 se ne andavano nella fila dei comandi: otto tasti
// larghi in tutto 744 px, incolonnati cinque righe in una colonna da 229.
//
// Due mosse. I due comandi di mappa se ne vanno, come nella riga della
// sosta e per la stessa ragione: il popup del giorno ha gia' «Solo questo
// giorno sulla mappa». Gli altri sei **non** se ne vanno: stanno su una
// riga sola che scorre di lato. Nessuno di loro ha un altro posto dove
// stare - park4night, CarLock, Modifica, Elimina si raggiungono solo da
// qui - e cinque righe di tasti non sono un buon motivo per toglierli.
test('nella riga della tappa i due comandi di mappa se ne vanno sul telefono', () => {
  // Ancora precisa: `[data-vaia]` da solo pesca la prima regola del foglio,
  // che sta fuori da ogni media query.
  const m = mediaDi(css, '.row:not(.between) [data-vaia],');
  assert.ok(m && /max-width:\s*700px/.test(m),
    `i comandi di mappa della tappa non sono tolti sul telefono (media: ${m || 'nessuna'})`);
  const r = css.match(/@media \(max-width: 700px\)[^@]*?\{[^]*?\[data-solo\][^}]*\{([^}]*)\}/);
  assert.ok(r && /display:\s*none/.test(r[1]), '«Solo questa» resta nella riga della tappa');
});

test('gli altri sei comandi scorrono di lato invece di sparire', () => {
  const r = css.match(/\.step\s+\.grow\s*>\s*\.row:not\(\.between\)\s*\{([^}]*)\}/);
  assert.ok(r, 'manca la regola che mette i comandi della tappa su una riga sola');
  assert.match(r[1], /flex-wrap:\s*nowrap/,
    'senza nowrap i tasti restano incolonnati su cinque righe');
  assert.match(r[1], /overflow-x:\s*auto/,
    'una riga sola senza scorrimento taglia i tasti invece di farli raggiungere');
  assert.ok(mediaDi(css, r[0].slice(0, 50)).includes('700px'),
    'lo scorrimento di lato vale solo sul telefono: sul largo i tasti ci stanno tutti');
});

// Nessuno dei sei deve sparire: se uno si nasconde non si raggiunge piu'.
test('nessuno dei comandi che restano viene nascosto', () => {
  const zona = css.slice(css.indexOf('La riga della tappa'));
  for (const chi of ['data-poi', 'data-carlock-leg', 'data-edit-leg', 'data-del-leg']) {
    assert.ok(!new RegExp(`\\[${chi}\\][^}]*display:\\s*none`).test(zona),
      `${chi} e\u2019 nascosto sul telefono: da li\u2019 non si raggiunge da nessun\u2019altra parte`);
  }
});

// **Il guaio che il foglio di stile non fa vedere.** Con `nowrap` la colonna
// prende la larghezza dei tasti - 557 px - e un figlio flex non scende sotto
// il suo contenuto se non glielo si dice. Misurato sulla pagina: la colonna
// si allargava a 605 px, piu' della finestra; la scheda, che taglia, si
// mangiava «Elimina». I tasti c'erano tutti nel DOM e la regola dello
// scorrimento c'era: non scorreva niente, perche' non c'era niente da
// scorrere. Le regole erano giuste e il risultato sbagliato.
test('la colonna della tappa pu\u00f2 stringersi sotto i suoi tasti', () => {
  const r = css.match(/\.step,\s*\.step\s+\.grow\s*\{([^}]*)\}/);
  assert.ok(r, 'manca il min-width:0 sulla catena della riga della tappa');
  assert.match(r[1], /min-width:\s*0/,
    'senza min-width:0 la riga si allarga oltre la finestra e i tasti in fondo si perdono');
  assert.ok(mediaDi(css, '.step, .step .grow {').includes('700px'),
    'il min-width:0 deve stare dentro la media query del telefono, con lo scorrimento che lo richiede');
});

// ---------- Il calendario che non si trovava ----------
// Il calendario sta sulla pagina del viaggio. Un viaggio in preparazione
// pero' si apre da «Pianificati», e ogni scheda li' porta a `#/pianifica/N`:
// la pagina della pianificazione, che il calendario non ce l'ha. L'unico
// passaggio di la' era una freccia «← nome del viaggio», che si legge
// «torna indietro» e non dice che dall'altra parte ci sono i giorni.
// Risultato: chi prepara un viaggio il calendario non lo vede mai, e sembra
// che si sia bloccato qualcosa.
test('dalla pianificazione si arriva ai giorni, e si capisce che ci sono', () => {
  const i = app.indexOf('<h1 style="margin-top:8px">\ud83e\udded Pianificazione</h1>');
  assert.ok(i > 0, 'non trovo l\u2019intestazione della pagina della pianificazione');
  const intorno = app.slice(i - 700, i + 400);
  const tasto = intorno.match(/<a[^>]*href="#\/trip\/\$\{trip\.id\}"[^>]*>([^<]*\ud83d\udcc5[^<]*)</);
  assert.ok(tasto,
    'manca un passaggio ai giorni che si veda: la freccia «\u2190 nome» si legge «indietro», non «qui c\u2019e\u2019 il calendario»');
  assert.match(tasto[1], /giorni/i,
    `il passaggio dice «${tasto[1].trim()}»: deve nominare i giorni, se e\u2019 li\u2019 che si va`);
});

// L'ordine della pagina del viaggio, chiesto e riconfermato dal
// proprietario: **prima i riquadri, poi la mappa, poi il calendario.**
// Misurato sulla pagina vera a 375 px su un viaggio di 29 giorni:
// riquadri a 316, mappa a 682, calendario a 1322.
test('la pagina del viaggio tiene l\u2019ordine: riquadri, mappa, calendario', () => {
  const i = app.indexOf('async function viewTrip(');
  const corpo = app.slice(i, app.indexOf('\n}', i) + 2);
  const banco = corpo.indexOf('banco-viaggio');
  const mappa = corpo.indexOf('data-mappa-viaggio');
  const cal = corpo.indexOf('calendarioDelViaggio(');
  assert.ok(banco > 0 && mappa > 0 && cal > 0, 'non trovo le tre parti nella pagina del viaggio');
  assert.ok(mappa < cal,
    'il calendario viene prima della mappa: l\u2019ordine chiesto e\u2019 riquadri, mappa, calendario');
  const riquadri = corpo.indexOf('totals');
  assert.ok(riquadri > 0 && riquadri < banco,
    'i riquadri non vengono prima del banco che contiene mappa e calendario');
});

// ---------- La pianificazione, 17 schermate ----------
// Passata in rassegna l'app a 375 px, tutte le pagine stanno fra 1 e 4,9
// schermate tranne una: `#/pianifica/N` su un viaggio di 29 giorni, **17**.
// Dentro, «🧭 Il giro» da solo vale 10.082 px su 13.804, e di quelli 6.761
// sono le **98 soste tutte in chiaro**, una sotto l'altra.
//
// Stessa cura della pagina del viaggio: le prime otto fuori, il resto dietro
// la linguetta che dice quante sono e si ricorda di essere stata aperta.
// Non tocco il **modo** in cui le alternative si presentano qui: e' la
// pagina dove le si confronta, e nasconderle dietro «altre N qui vicino»
// sarebbe una decisione sua, non mia.
test('anche «Il giro» della pianificazione esce a scaglioni', () => {
  const i = app.indexOf('<div class="banco-lista">');
  assert.ok(i > 0, 'non trovo la lista del giro nella pianificazione');
  const corpo = app.slice(i, i + 2600);
  assert.match(corpo, /aScaglioni\(legs\.map/,
    'le tappe del giro escono ancora tutte insieme');
  assert.match(corpo, /aScaglioni\(soste\.map/,
    'le 98 soste del giro escono ancora tutte insieme: 6.761 px, otto schermate');
  const chiavi = [...corpo.matchAll(/aScaglioni\([^,]+,\s*'([^']+)'/g)].map(m => m[1]);
  assert.equal(new Set(chiavi).size, chiavi.length,
    `le due linguette condividono la chiave (${chiavi.join(', ')}): aprirne una aprirebbe l\u2019altra`);
  for (const k of chiavi) {
    assert.ok(!['tappe', 'soste'].includes(k),
      `la chiave «${k}» e\u2019 la stessa della pagina del viaggio: le due pagine si ricorderebbero a vicenda`);
  }
});

// La linguetta promette di ricordarsi: la promessa vale solo se qualcuno
// scrive il ricordo. Nella pagina del viaggio il cablaggio c'era gia'; qui
// no, e la linguetta si sarebbe riaperta da chiusa a ogni visita mentendo
// sul proprio comportamento.
test('anche nella pianificazione la linguetta si ricorda', () => {
  const i = app.indexOf('async function viewPianifica(');
  // Non `\n}`: dentro i template literal ci sono graffe in colonna zero, e
  // la fetta finirebbe prima di arrivare ai gestori.
  const corpo = app.slice(i, app.indexOf('\nasync function ', i + 10));
  assert.match(corpo, /\[data-riserve\][^]*ricordaAperto/,
    'nella pianificazione nessuno scrive il ricordo: la linguetta si richiude a ogni visita');
});

// **Questa prova esiste per un errore che la prova di sopra non vedeva.**
// Al primo colpo avevo lasciato il `.join('')` dentro la chiamata, cosi'
// `aScaglioni` riceveva **il testo gia' incollato** invece delle righe:
// `righe.length` contava i caratteri e `righe.slice(0,8).join` non era una
// funzione. La pagina della pianificazione restava **bianca**, e la prova
// di sopra - che cerca solo la chiamata - era verde lo stesso.
test('ad aScaglioni vanno le righe, non il testo gia\u2019 incollato', () => {
  for (const m of app.matchAll(/aScaglioni\(([^]*?),\s*'[^']+',\s*[^,]+,\s*'[^']+'\)/g)) {
    assert.ok(!/\.join\(''\)\s*$/.test(m[1].trim()),
      `aScaglioni riceve una stringa, non un elenco: ${m[1].trim().slice(-40)}`);
  }
  const quante = [...app.matchAll(/aScaglioni\(/g)].length;
  assert.ok(quante >= 4, `mi aspetto almeno quattro usi, ne trovo ${quante}`);
});

// ---------- I giorni sotto il nome sbagliato ----------
// Misurato sul viaggio corto a 375 px: l'intestazione «lun mar mer...» ha
// sette colonne uguali da 40,1 px, il calendario sotto ne ha sette storte
// (44 / 30,5 / 30,5 / 44 / 44 / 44 / 44). Il giorno 1 cadeva a x=152, fra
// «mer» (122) e «gio» (167).
//
// Causa: tutte e due dichiarano `repeat(7, 1fr)`, ma `1fr` e' `minmax(auto,
// 1fr)` e il minimo automatico e' il contenuto. `.giorno` chiede
// `min-width: 44px`, cosi' le colonne che contengono una cella si allargano
// a 44 e le altre si stringono; l'intestazione, che non ha quel minimo,
// resta a 40,1. Le due griglie non possono piu' combaciare.
//
// **E' l'errore nella direzione che rassicura**: il calendario sembra a
// posto e dice il giorno della settimana sbagliato.
test('l\u2019intestazione e i giorni stanno sulle stesse colonne', () => {
  const r = fettaDi(css, '.calendario-testa, .calendario {', 400);
  assert.match(r, /grid-template-columns:\s*repeat\(7,\s*minmax\(0,\s*1fr\)\)/,
    '`1fr` da solo lascia che il contenuto allarghi la colonna: le due griglie si sfasano');
  // Ancora unica: in questo foglio c'e' un altro `.giorno {`, nel grafico
  // del peso, e arriva prima. L'ancora deve restare unica **anche nei
  // commenti**: scrivendo «min-height: 54px» dentro una spiegazione piu'
  // in alto, `fettaDi` prende quella e la prova fallisce per un motivo
  // che non c'entra niente. E' gia' successo.
  const g = fettaDi(css, 'min-height: 54px', 200);
  assert.match(g, /min-width:\s*0/,
    '`.giorno` impone ancora una larghezza minima: e\u2019 lei che storce le colonne');
  // Il dito resta servito: sotto i 420 px si stringono bordo e spazi, cosi'
  // la cella torna sopra i 44 px **senza** rompere l'allineamento.
  const stretto = mediaDi(css, '.calendario-testa, .calendario { padding: 0 4px;');
  assert.match(stretto, /max-width:\s*420px/,
    'senza stringere il bordo sul telefono la cella scende a 40 px: sotto la misura del dito');
});

// ---------- Il nome del posto che rubava le regole dell'intestazione ----------
// Sul Mac le celle del calendario erano illeggibili: il numero del giorno
// tagliato a meta' e il nome del posto stampato sopra, una lettera per riga,
// fuori dai bordi della cella.
//
// Causa: il nome dentro la cella usava `class="dove"`, **lo stesso nome
// dell'intestazione sticky dell'app** (style.css:84). `.giorno .dove` vince
// solo sulle proprieta' che dichiara; `position: sticky`, `z-index: 40`, i
// margini negativi (-24 px sopra, -40 ai lati) e il padding arrivavano tutti
// dall'intestazione. Per questo il nome saliva sopra il numero e sbordava.
//
// Sul telefono non si vedeva: sotto i 700 px il nome e' nascosto. Il difetto
// viveva solo dove non lo si guardava.
test('il nome del posto nella cella non eredita l\u2019intestazione dell\u2019app', () => {
  const intestazione = app.match(/<div class="dove">/g) || [];
  assert.equal(intestazione.length, 1, 'l\u2019intestazione dell\u2019app deve restare una sola');
  const celle = app.match(/<span class="dove">/g) || [];
  assert.equal(celle.length, 0,
    'la cella del calendario usa ancora «dove»: si porta dietro sticky, z-index e i margini negativi dell\u2019intestazione');
  // E il nuovo nome deve avere davvero le sue regole, se no la cella resta nuda.
  assert.match(app, /<span class="posto-giorno">/,
    'il nome dentro la cella deve avere una classe sua');
  assert.match(css, /\.giorno \.posto-giorno \{/,
    'manca la regola per il nome dentro la cella');
  assert.doesNotMatch(css, /\.giorno \.dove/,
    'restano regole appese al vecchio nome');
});

// ---------- Il calendario anche dove si pianifica ----------
// Stava solo sulla pagina del viaggio perche' la richiesta di dicembre
// descriveva quella pagina. Ma i giorni **sono** il piano: il colore dice i
// chilometri di quel giorno, e serve mentre si decide, non dopo. La
// pianificazione e' la pagina che si apre ogni volta.
//
// Va dopo «Il giro», che e' dove sta la mappa: cosi' anche li' l'ordine
// resta riquadri, mappa, calendario.
test('la pianificazione mostra il calendario, dopo «Il giro»', () => {
  const i = app.indexOf('async function viewPianifica(');
  const corpo = app.slice(i, app.indexOf('\nasync function ', i + 10));
  const giro = corpo.indexOf('${sezioneGiro}');
  const cal = corpo.indexOf('${calendarioQui}');
  assert.ok(giro > 0, 'non trovo «Il giro» nella pagina');
  assert.ok(cal > 0, 'la pianificazione non mostra il calendario');
  assert.ok(cal > giro,
    'il calendario viene prima della mappa del giro: l\u2019ordine e\u2019 riquadri, mappa, calendario');
  assert.match(corpo, /calendarioDelViaggio\(trip,\s*giorniDelViaggio\(trip, legs, soste\)\)/,
    'il calendario va costruito con gli stessi giorni della pagina del viaggio, non con un conto a parte');
});

// Un viaggio in preparazione spesso la data di partenza non ce l'ha ancora:
// il calendario lo dice gia' da se' («arriva con la data di partenza», col
// tasto per fissarla), e quella e' la ragione per cui si puo' mettere qui
// senza inventare una settimana che nessuno ha deciso.
test('senza data di partenza il calendario dice che manca, non la indovina', () => {
  const f = dichiarazione(app, 'calendarioDelViaggio');
  assert.match(f, /if \(!trip\?\.start_date\) return/,
    'senza data il calendario proverebbe a disporre i giorni: inventerebbe i giorni della settimana');
  assert.match(f, /partenzaForm|Fissa la partenza/,
    'la fascia spiega come fare ma non da\u2019 il modo di farlo');
});

// Due significati per lo stesso attributo. Nel calendario la cella e'
// `data-giorno="5"` (il numero del giorno); nella pianificazione
// `data-giorno="legs:123"` e' il tasto «che giorno e' questa tappa?». Il
// gestore della pianificazione prende **ogni** `[data-giorno]`: con il
// calendario in pagina, toccare un giorno avrebbe aperto «Che giorno del
// viaggio e'?» con dove="5" e quale=undefined.
test('nella pianificazione i due «giorno» non si pestano i piedi', () => {
  const i = app.indexOf('async function viewPianifica(');
  const corpo = app.slice(i, app.indexOf('\nasync function ', i + 10));
  assert.doesNotMatch(corpo, /\$\$\('\[data-giorno\]'\)/,
    'il gestore prende ogni [data-giorno]: cattura anche le celle del calendario');
  assert.match(app, /data-giorno-quale=/,
    'il tasto «che giorno e\u2019 questa tappa?» deve avere un attributo suo');
});

// Il popup del giorno legge spese, giornate e percorsi. La pianificazione
// non li carica: aprirlo con quello che ha in mano direbbe «nessuna spesa»
// dove le spese non sono state nemmeno chieste - la bugia che rassicura.
// Quindi la cella, da qui, si prende prima i dati veri del viaggio.
test('dalla pianificazione il popup del giorno usa i dati veri', () => {
  const i = app.indexOf('async function viewPianifica(');
  const corpo = app.slice(i, app.indexOf('\nasync function ', i + 10));
  const g = corpo.match(/\.calendario \[data-giorno\][^]{0,600}/);
  assert.ok(g, 'le celle del calendario non hanno un gestore: sarebbero tasti che non fanno niente');
  assert.match(g[0], /api\('\/trips\/' \+ id\)|api\(`\/trips\/\$\{id\}`\)/,
    'il popup verrebbe aperto coi dati della pianificazione, che non portano le spese');
});

// ---------- La striscia dei comandi si regola sulla colonna ----------
// La cura di dicembre (striscia che scorre invece di otto tasti a capo)
// scattava sotto i **700 px di finestra**. Ma dentro il banco la colonna e'
// stretta mentre la finestra e' larga: misurato a 1194, cioe' l'iPad di
// traverso, la colonna e' 442 e la riga di tappa **216 px**, con la fila di
// tasti che va a capo su tre righe. A 1000 px (due colonne da 345) sarebbe
// 278.
//
// Quindi la regola va letta sulla **colonna**, non sulla finestra: la
// colonna del banco diventa un contenitore e le stesse regole scattano
// quando e' lei a essere stretta.
test('la striscia dei comandi guarda la colonna, non la finestra', () => {
  assert.match(css, /\.banco-lato\s*\{[^}]*container-type:\s*inline-size/,
    'la colonna del banco non e\u2019 un contenitore: le sue regole continuerebbero a guardare la finestra');
  const i = css.indexOf('@container');
  assert.ok(i > 0, 'nessuna regola che guardi la larghezza della colonna');
  const dentro = css.slice(i, css.indexOf('\n}\n', i) + 3);
  assert.match(dentro, /flex-wrap:\s*nowrap/, 'nella colonna stretta i tasti vanno ancora a capo');
  assert.match(dentro, /overflow-x:\s*auto/, 'senza scorrimento i tasti in fondo si perdono');
  assert.match(dentro, /min-width:\s*0/,
    'senza questa riga la colonna si allarga oltre il banco e gli ultimi tasti finiscono tagliati');
});

// La soglia delle due colonne. Il conto scritto nel foglio sceglieva 1150 e
// scartava il mille dicendo che le colonne da 345 erano troppo strette.
// Quel conto parlava della **lista**: con la striscia che adesso si regola
// sulla colonna, una colonna da 345 regge, e il calendario a lato compare
// anche a finestra non intera.
test('le due colonne arrivano da 980 px', () => {
  assert.match(css, /@media \(min-width: 980px\)/,
    'la soglia e\u2019 ancora quella vecchia: a finestra non intera il calendario resta sotto la mappa');
  assert.doesNotMatch(css, /@media \(min-width: 1150px\)/,
    'restano regole appese alla vecchia soglia: le due meta\u2019 del banco si sfaserebbero');
});

// Anche la riga di sosta ha le sue due fasce sprecate, e anche quelle
// scattavano solo sotto i 700 px di finestra. Misurato in una colonna da
// 345: riga 279 px, di cui 62 il nome (che sta gia' scritto nella riga) e
// 62 la casella foto **vuota**, larga quanto tutta la riga.
test('nella colonna stretta la sosta perde le due fasce sprecate', () => {
  const i = css.indexOf('@container colonna');
  const dentro = css.slice(i);
  assert.match(dentro, /\.item\.sosta \.dove-sosta \{[^}]*display:\s*none/,
    'il nome si ripete e si prende una fascia intera');
  assert.match(dentro, /\.item\.sosta \.foto-sosta:not\(:has\(figure\)\)/,
    'la casella foto vuota occupa una fascia larga quanto la riga');
  // La casella si stringe, non sparisce: e' l'unico modo di attaccare la
  // prima foto a una sosta, perche' il modulo della sosta non ce l'ha.
  // `[^{]*` prenderebbe anche `.foto-sosta ... .aggiungi span { display: none }`,
  // che e' un'altra regola: la fetta deve fermarsi alla graffa della stessa.
  assert.doesNotMatch(dentro, /\.item\.sosta \.foto-sosta(:not\(:has\(figure\)\))?\s*\{[^}]*display:\s*none/,
    'la casella foto e\u2019 sparita: era l\u2019unico modo di attaccare la prima foto');
  assert.match(dentro, /44px/, 'il tasto della foto deve restare grande come un dito');
});

// ---------- La pianificazione legge come la pagina del viaggio ----------
// Chiesto: aprendo un viaggio in preparazione si deve vedere subito quello
// che c'e' sulla pagina del viaggio. I riquadri qui ci sono gia' - nove,
// tarati sul preparare - e anche la mappa: ma stava in fondo, dopo ipotesi,
// lavagna e strade possibili, e il calendario ancora piu' giu'.
//
// Non si duplica niente: si cambia l'ordine. Prima quello che dice **com'e'
// il viaggio** (mappa, giorni), poi gli strumenti per cambiarlo (ipotesi,
// lavagna, strade). Stesso ordine della pagina del viaggio: riquadri,
// mappa, calendario.
test('nella pianificazione mappa e calendario vengono prima degli strumenti', () => {
  const i = app.indexOf('async function viewPianifica(');
  const corpo = app.slice(i, app.indexOf('\nasync function ', i + 10));
  const dove = n => corpo.indexOf(n);
  const giro = dove('${sezioneGiro}'), cal = dove('${calendarioQui}');
  const ipotesi = dove('${sezioneIpotesi}'), lavagna = dove("attrezzo('lavagna'"), strade = dove('${sezioneStrade}');
  for (const [nome, v] of [['il giro', giro], ['calendario', cal], ['ipotesi', ipotesi], ['lavagna', lavagna], ['strade', strade]])
    assert.ok(v > 0, `non trovo «${nome}» nella pagina`);
  assert.ok(giro < cal, 'il calendario viene prima della mappa');
  assert.ok(cal < ipotesi && cal < lavagna && cal < strade,
    'mappa e calendario stanno ancora dopo gli strumenti: aprendo il viaggio non si vede com\u2019e\u2019, si vede come lo si cambia');
});

// ---------- Il tragitto del giorno, dentro il popup ----------
// Il popup diceva i chilometri e le ore, e offriva «il percorso su Google
// Maps» (che porta fuori) e «solo questo giorno sulla mappa» (che chiude il
// popup e filtra la mappa grande). Per **vedere** dove si va bisognava
// uscire dal popup in tutti e due i casi.
//
// Adesso il tragitto si disegna li' dentro, con la stessa funzione della
// mappa grande: non un disegno a parte, che prima o poi mostrerebbe una
// strada diversa da quella della pagina.
test('il popup del giorno disegna il tragitto di quel giorno', () => {
  const f = dichiarazione(app, 'apriGiorno');
  assert.match(f, /id="mappa-giorno"/, 'nel popup non c\u2019e\u2019 posto per la mappa');
  assert.match(f, /mappaDelViaggio\(/,
    'il tragitto non usa la funzione della mappa grande: due disegni che prima o poi divergono');
  // Un giorno fermo non ha tragitto: si dice, non si mostra una mappa vuota
  // che sembra un guasto.
  assert.match(f, /scelte\.length/, 'un giorno fermo mostrerebbe una mappa vuota');
});

// Nel popup si disegnano **le tratte scelte di quel giorno**, non tutto il
// viaggio: e le soste di quel giorno, non le 98 del viaggio.
test('nel popup ci va il giorno, non tutto il viaggio', () => {
  const f = dichiarazione(app, 'apriGiorno');
  const c = f.match(/mappaDelViaggio\([^)]*\)/);
  assert.ok(c, 'non trovo la chiamata');
  assert.match(c[0], /legs:\s*scelte/, 'disegnerebbe tutte le tappe del viaggio');
  assert.match(c[0], /soste(:\s*soste)?/, 'disegnerebbe tutte le soste del viaggio');
});

// La mappa dentro il popup nasceva alta **31 px**: l'altezza di `.map`
// (`min(300px, 52dvh)`) dentro il popup non arriva, e il riquadro collassa
// sul suo contenuto. Disegnava giusto - due segnalini, quattro tracciati -
// ma in una striscia dove non si vedeva niente. L'altezza qui e' sua.
test('la mappa del giorno ha una sua altezza', () => {
  const r = fettaDi(css, '.mappa-giorno {', 300);
  assert.match(r, /height:/, 'senza altezza propria il riquadro collassa a una striscia');
  assert.match(r, /min-height:\s*(1[89]\d|2\d\d)px/,
    'serve un fondo: su uno schermo basso `dvh` da\u2019 una mappa inguardabile');
});


// ---------- «Rivedi il tracciato» su un viaggio ancora da fare ----------
// Il filmato ordinava le tratte per `date`. In un viaggio **gia' fatto**
// le date ci sono; in uno **in preparazione** no: le tratte portano il
// numero del giorno, e la data arriva dalla partenza. Sul viaggio vero
// (Ebridi, 38) tutte e 29 le tratte scelte hanno `date` nullo.
//
// Con `ordine: l.date ? ... : 0` finivano tutte e 29 a pari merito, e il
// filmato le mostrava **nell'ordine del database**: partiva da Fort
// William, poi Mallaig, poi saltava a Susegana. Da qui «non lo fa vedere
// tutto»: le tratte c'erano tutte, ma raccontate in disordine - e
// cambiando tratte e soste l'ordine del database cambia ancora.
test('il filmato lo costruisce una funzione sola, non due copie', () => {
  // L'ordine, la data e il cartellino «giorno da fissare» adesso stanno in
  // `pezziDelleTratte`, e la prova che li **esegue** sta in
  // telefono-e-tavoletta.test.js: li' si vede cosa fa il codice, non cosa c'e'
  // scritto. Qui resta la cosa che quella prova non puo' vedere -- che la
  // pagina del viaggio e la pianificazione chiamino la stessa funzione invece
  // di rifarsi ognuna il suo conto.
  const f = fettaDi(app, "$$('[data-rivedi]').forEach", 2600);
  assert.match(f, /pezziDelleTratte\(quale, legs, trip\)/,
    'la pagina del viaggio si e\u2019 rifatta i pezzi per conto suo');
  assert.doesNotMatch(f, /const ordineTratta =/,
    'l\u2019ordine e\u0300 tornato dentro la pagina: fra poco le due copie diranno giorni diversi');
  const g = fettaDi(app, "$$('[data-rivedi-giro]').forEach", 2200);
  assert.match(g, /pezziDelleTratte\(quale, legs, d\.trip\)/,
    'la pianificazione si e\u2019 rifatta i pezzi per conto suo');
});


// ---------- Le ipotesi: colonne strette in una riga larga ----------
// La riga di un giorno d'ipotesi usava `class="giorno"`, **la stessa classe
// della cella del calendario**. Da quando il calendario e' arrivato in
// questa pagina, la riga ne ereditava `align-items: center`,
// `padding: 6px 2px`, `min-height: 54px`, `border-radius` e il cursore a
// manina: misurato a 1440, una riga larga 1100 px con tutto il contenuto
// incolonnato e centrato in mezzo, alta 226 px.
//
// E' lo stesso guasto di «dove», due settimane fa: una classe generica che
// due parti dell'app si contendono. La cura e' la stessa: un nome suo.
test('la riga di un giorno d\u2019ipotesi non usa la classe della cella del calendario', () => {
  assert.doesNotMatch(app, /class="giorno" data-giorno-riga/,
    'la riga eredita le regole della cella del calendario: centrata, stretta e alta');
  assert.match(app, /class="giorno-ipotesi" data-giorno-riga/, 'manca la classe sua');
  assert.match(css, /\.giorno-ipotesi\s*\{[^}]*padding/, 'la riga non ha piu\u2019 regole proprie');
  // E niente deve essere rimasto indietro col nome vecchio.
  assert.doesNotMatch(css, /\.giorno:last-child/, 'una regola della riga porta ancora il nome generico');
  assert.doesNotMatch(css, /\.giorno select/, 'la tendina della riga porta ancora il nome generico');
});

// **In orizzontale.** Chiesto esplicitamente: su uno schermo largo il
// contenuto di un giorno deve usare la larghezza, non incolonnarsi.
// `flex-basis` e non una griglia a colonne fisse: cosi' sul telefono le
// voci tornano una per riga da sole, senza una seconda soglia da tenere.
test('il contenuto di un giorno d\u2019ipotesi si dispone in orizzontale', () => {
  assert.match(app, /class="corpo-giorno"/, 'il contenuto del giorno non ha un contenitore suo');
  const r = fettaDi(css, '.corpo-giorno {', 400);
  assert.match(r, /flex-wrap:\s*wrap/, 'senza wrap una riga stretta taglierebbe fuori le voci');
  assert.match(r, /display:\s*flex/, 'il contenuto resta incolonnato');
  assert.match(css, /\.corpo-giorno > \*[^}]*flex:\s*1 1 \d+px/,
    'senza una base le voci non si affiancano');
});

// **La sezione si chiude.** Chiesto. Sullo schermo largo parte aperta, perche'
// e' l'attrezzo principale di questa pagina; sul telefono no, perche' da sola
// faceva tre schermate su sedici. Quello che si ricorda e' lo stato vero: con
// due difetti diversi a seconda dello schermo, ricordare la sola chiusura
// -- com'era fino al 23/12/2026 -- non distingue piu' «chiusa da me» da «mai
// toccata», e sul computer una sezione mai toccata nascerebbe chiusa.
test('«Le ipotesi» si apre e si chiude, e si ricorda com\u2019era', () => {
  const i = app.indexOf('const sezioneIpotesi');
  const corpo = app.slice(i, i + 1400);
  assert.match(corpo, /attrezzo\('ipotesi'/, 'la sezione non si chiude');
  const f = app.slice(app.indexOf('async function viewPianifica('));
  const dentro = f.slice(0, f.indexOf('\nasync function ', 10));
  assert.match(dentro, /attrezzoAperto\(comeEra\(/,
    'ricordando un booleano, su uno dei due schermi la sezione nasce dal verso sbagliato');
  assert.match(dentro, /ricordaStato\(id, 'attrezzo-'/,
    'la sezione prometterebbe un ricordo che nessuno scrive');
});


// ---------- La testa del popup, e la strada per tornare indietro ----------
// Sul telefono la fascia colorata in cima al popup non arrivava ai bordi:
// misurata a 375, era larga 287 con 44 px di bianco per lato. La causa sta
// nel modale, che e' una colonna con `align-items: center`: un figlio senza
// larghezza propria si stringe sul contenuto e si mette in mezzo. Il corpo
// sotto invece era largo 375, e la fascia sembrava sbordare.
test('la fascia in cima al popup prende tutta la larghezza', () => {
  const r = fettaDi(css, '.giorno-testa {', 600);
  assert.match(r, /align-self:\s*stretch/,
    'dentro un modale centrato la fascia si stringe sul suo contenuto');
});

// Dal calendario si entra in un giorno, e si deve poterci tornare. Chiuso
// il popup si resta dove si era, che sulla pagina della pianificazione puo'
// essere lontano dal calendario.
test('dal popup si torna al calendario', () => {
  const f = dichiarazione(app, 'apriGiorno');
  assert.match(f, /data-al-calendario/, 'manca il modo di tornare al calendario');
  assert.match(f, /\.calendario['"]\)\?\.scrollIntoView|querySelector\('\.calendario'\)\?\.scrollIntoView/,
    'il tasto non riporta al calendario');
});

// **Un tasto che non fa niente e' peggio di un tasto che non c'e'.** Il
// popup si apre anche da dove un calendario non c'e': li' il tasto sparisce
// invece di restare li' a non fare niente.
test('senza calendario in pagina il tasto non resta a vuoto', () => {
  const f = dichiarazione(app, 'apriGiorno');
  const i = f.indexOf('data-al-calendario');
  const dopo = f.slice(i);
  assert.match(dopo, /remove\(\)/,
    'senza calendario il tasto resterebbe in pagina a non fare niente');
});

// ---------- I giorni di un'ipotesi: una scansia, non una colonna ----------
// Un'ipotesi di viaggio ha quindici o venti giorni, e ogni giorno occupava
// una striscia larga quanto tutta la pagina per dire tre righe corte.
// Misurato a 1440 su un'ipotesi da 18 giorni: 3090 px, 3,4 schermate, con
// strisce da 1068x117 in cui il contenuto stava in tre colonnine da 341 e il
// resto era vuoto. La larghezza c'era: era l'altezza a non finire mai.
//
// `auto-fill` e non `auto-fit`: con `auto-fit` l'ultima scheda rimasta sola
// si allargherebbe su tutta la riga, e il giorno 18 sembrerebbe diverso dai
// diciassette prima di lui senza esserlo.
test('i giorni di un\u2019ipotesi si affiancano, non si incolonnano', () => {
  const r = fettaDi(css, '.giorni-ipotesi {', 400);
  assert.match(r, /display:\s*grid/, 'i giorni restano uno sotto l\u2019altro');
  assert.match(r, /repeat\(auto-fill,\s*minmax\(min\(\d+px,\s*100%\),\s*1fr\)\)/,
    'senza una misura minima le schede non sanno quante ne stanno in una riga, e senza il `min(...)` sbordano');
  // Misurato a 375: il riquadro dell'ipotesi arriva a 343 px e la scheda del
  // giorno a 362. Il minimo di 330 vince sulla larghezza che c'e' davvero
  // (311) e la scheda esce dalla scatola che la contiene. `min(330px, 100%)`
  // dice alla traccia di arrendersi quando lo spazio non c'e'.
  assert.doesNotMatch(fettaDi(css, '.giorno-ipotesi {', 300), /border-bottom:\s*1px/,
    'la riga di separazione e\u0300 di una colonna: in una scansia taglia a met\u00e0 lo spazio fra due schede');
});
