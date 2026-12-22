// **Il telefono, la tavoletta e il computer.**
//
// Il foglio di stile decide quale interfaccia mostrare. Fino al 22/12/2026 lo
// decideva da una cosa sola -- quanto sei largo -- e sbagliava due volte:
// l'iPhone girato di lato e' largo 852 px e si riprendeva la colonna laterale
// del computer su 393 px di altezza; l'iPad mini in verticale e' largo 744 e
// prendeva la barra del telefono, quando la colonna ci sarebbe stata.
//
// Queste prove leggono il foglio di stile. Una regola CSS non si puo' eseguire
// qui dentro: quello che si puo' fare, e che queste prove fanno, e' pretendere
// che la condizione sia scritta e che sia la stessa nei punti che governano lo
// stesso passaggio. Quel che succede davvero sullo schermo lo dice la sonda
// del compito 6, misurando sulla pagina vera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, mediaDi, fettaDi } from './sorgente.js';

const css = sorgente('public/style.css');
const app = sorgente('public/app.js');

// ---- Compito 1: la soglia guarda la forma dello schermo ----

test('il passaggio a interfaccia da telefono guarda anche la forma dello schermo', () => {
  const blocco = mediaDi(css, '.tabbar { display: flex');
  assert.match(blocco, /max-width:\s*700px/);
  assert.match(blocco, /pointer:\s*coarse/);
  assert.match(blocco, /max-height:\s*560px/);
  assert.ok(!/max-width:\s*800px/.test(blocco),
    'la vecchia soglia da 800 px non governa piu\u2019 il passaggio: a 852 px un iPhone girato di lato la superava');
});

test('la colonna laterale sparisce nella stessa condizione in cui compare la barra in basso', () => {
  // Se le due condizioni divergono si finisce con tutte e due le barre, o con
  // nessuna: per questo si pretende che siano la stessa stringa.
  assert.equal(mediaDi(css, '.sidebar { display: none'), mediaDi(css, '.tabbar { display: flex'));
});

test('i blocchi che parlano davvero di larghezza restano a larghezza', () => {
  // La tabella delle spese che diventa righe, le due colonne che diventano
  // una: quelle non sono questioni di dito, sono questioni di spazio. Se
  // qualcuno le trascinasse nella soglia nuova, un iPhone girato di lato --
  // largo 852 -- si ritroverebbe la tabella a cinque colonne.
  assert.match(mediaDi(css, '.ex-table thead { display: none'), /max-width:\s*800px/);
  assert.match(mediaDi(css, '.grid.due { grid-template-columns: 1fr'), /max-width:\s*800px/);
});

test('su uno schermo basso la mappa non si prende tutta l\u2019altezza', () => {
  // 300 px fissi su un telefono girato di lato, alto 393, sono tre quarti
  // dello schermo: resta posto per il titolo e niente altro.
  const blocco = mediaDi(css, '.map { height: min(');
  assert.match(blocco, /max-height:\s*560px/);
  assert.match(fettaDi(css, '.map { height: min(', 90), /dvh/);
});

// ---- Compito 2: nessun campo fa saltare la pagina ----

test('dove si tocca, i campi sono di 16 px: sotto, Safari ingrandisce la pagina', () => {
  // Il corpo del documento e' 15 px e i campi lo ereditano. Sotto i 16, iOS
  // ingrandisce la pagina appena tocchi un campo -- e non torna indietro da
  // solo. Non e' una questione di larghezza: e' una questione di dito.
  const blocco = mediaDi(css, 'input, select, textarea { font-size: 16px');
  assert.match(blocco, /pointer:\s*coarse/);
  assert.ok(!/max-width/.test(blocco),
    'anche una finestra larga, se si tocca col dito, ingrandisce la pagina');
});

test('ingrandire la pagina resta permesso', () => {
  // La via corta sarebbe «maximum-scale=1»: toglie l'ingrandimento invece di
  // toglierne il motivo, e con quello toglie a chi non ci vede bene l'unico
  // modo di leggere la pagina.
  for (const f of ['public/index.html', 'public/ospite.html']) {
    const h = sorgente(f);
    assert.ok(!/maximum-scale/.test(h), f + ': maximum-scale');
    assert.ok(!/user-scalable/.test(h), f + ': user-scalable');
  }
});

// ---- Compito 3: i bersagli si prendono col pollice ----

test('col dito i comandi principali sono alti 44 px, i minuti almeno 38', () => {
  const blocco = mediaDi(css, '.btn { min-height: 44px');
  assert.match(blocco, /pointer:\s*coarse/);
  const sm = /\.btn\.sm\s*\{[^}]*min-height:\s*(\d+)px/.exec(
    css.slice(css.indexOf('.btn { min-height: 44px')));
  assert.ok(sm, 'i tasti piccoli non hanno un\u2019altezza minima');
  assert.ok(+sm[1] >= 38, 'i tasti piccoli restano sotto i 38 px: ' + sm[1]);
});

test('la spunta della tappa ha una regola sua, e col dito un\u2019area di 44', () => {
  // Fino al 22/12/2026 `.spunta-scelta` non compariva in tutto il foglio di
  // stile: la casella usava quella di sistema, larga 13 px. E' una cosa che si
  // preme col pollice mentre si sceglie una tappa.
  assert.match(css, /\.spunta-scelta\s*\{/);
  const blocco = mediaDi(css, '.spunta-scelta { min-width: 44px');
  assert.match(blocco, /pointer:\s*coarse/);
});

test('cresce lo spazio intorno, non il quadratino', () => {
  // Un quadratino da 44 px sarebbe un francobollo in mezzo alla riga. Quel che
  // deve crescere e' l'area che risponde al dito: l'etichetta intorno.
  const glifo = /\.spunta-scelta input\s*\{([^}]*)\}/.exec(css);
  assert.ok(glifo, 'manca la regola del quadratino');
  const lato = /(?:width|height):\s*(\d+)px/.exec(glifo[1]);
  assert.ok(lato && +lato[1] <= 24, 'il quadratino non deve diventare enorme: ' + (lato && lato[1]));
});

test('anche la casella di riga degli allenamenti ha la sua area, e resta trovabile', () => {
  // Le caselle selezionate si raccolgono per classe: se l'involucro gliela
  // portasse via, «Copia in Allenamenti» non troverebbe piu' niente e il tasto
  // resterebbe spento senza dire perche'.
  const fetta = fettaDi(app, 'class="card pad-0 list">', 400);
  assert.match(fetta, /class="spunta-scelta"/, 'la casella di riga non ha un\u2019area toccabile');
  assert.match(fetta, /<input type="checkbox" class="scelta"/, 'la classe che la rende trovabile e\u2019 sparita');
  assert.match(css, /\.item\s+\.scelta\s*\{/, 'la regola deve valere anche dentro l\u2019involucro');
});

// ---- Compito 5: il file CarLock si lascia scegliere ----

test('il selettore del file non si fida di una sola scrittura del csv', () => {
  // `accept=".csv,text/csv"` sembra giusto e su iOS non basta: un csv arrivato
  // per posta, tirato fuori da uno zip o salvato da un'altra app puo' essere
  // registrato come testo semplice, e nel selettore dei File resta grigio --
  // si vede, non si puo' scegliere, e non c'e' scritto da nessuna parte
  // perche'. Allargare la lista non costa niente: il file lo legge comunque il
  // server, che guarda dentro e non si fida dell'etichetta.
  const liste = [...app.matchAll(/accept="([^"]*csv[^"]*)"/g)].map(m => m[1]);
  assert.ok(liste.length >= 3, 'i selettori di csv trovati: ' + liste.length);
  for (const l of liste) {
    assert.match(l, /text\/plain/, 'lista troppo stretta: ' + l);
  }
});

// ---- Compito 6: quel che hanno trovato le misure sulla pagina vera ----
//
// La sonda a 393x852, con la pagina che si tocca davvero, ha trovato quattro
// comandi sotto i 38 px che nessuna lettura del foglio di stile aveva segnalato.
// I segnaposti della mappa (24-26 px) non contano: sono spilli su una mappa,
// non tasti, e portarli a 44 coprirebbe la mappa che servono a leggere.

test('le frecce che spostano una tappa si prendono col pollice', () => {
  // Undici pixel di carattere e due di respiro: venivano alte 15 px, e stanno
  // una sopra l'altra. Sbagliare mira qui sposta la tappa dalla parte
  // sbagliata, e non c'e' modo di accorgersene se non rileggendo l'ordine.
  const blocco = mediaDi(css, '.step .freccia { min-height:');
  assert.match(blocco, /pointer:\s*coarse/);
  const r = /\.step \.freccia \{\s*min-height:\s*(\d+)px/.exec(css);
  assert.ok(r && +r[1] >= 38, 'le frecce restano sotto i 38 px');
});

test('sulle foto di una sosta la croce che cancella non copre la foto', () => {
  // Il francobollo di una sosta e' 62x62. Una croce da 44 ne coprirebbe meta':
  // si cancellerebbe una foto senza piu' vedere quale. Qui 28, che e' il
  // massimo che lascia vedere il soggetto e tiene la croce lontana dalla
  // stella accanto.
  const blocco = mediaDi(css, '.foto-sosta .del, .foto-sosta .copertina-scelta { width: 28px');
  assert.match(blocco, /pointer:\s*coarse/);
  assert.match(css, /\.foto-sosta figure \{[^}]*width:\s*62px/,
    'se il francobollo cambia misura, il 28 va rifatto');
});

test('nella raccolta grande i comandi sulle foto sono piu\u2019 grandi', () => {
  // Li' il riquadro e' almeno 120 px: 36 ci stanno senza coprire niente.
  const blocco = mediaDi(css, '.photos .del, .photos .copertina-scelta { width: 36px');
  assert.match(blocco, /pointer:\s*coarse/);
});

test('una riga che si apre si prende col pollice', () => {
  // Un <summary> nudo e' alto quanto la sua riga di testo: 22 px.
  const blocco = mediaDi(css, 'summary { min-height: 38px');
  assert.match(blocco, /pointer:\s*coarse/);
});

test('la forbice del ritaglio sta su una copertina grande: li 38 non copre niente', () => {
  const blocco = mediaDi(css, '.copertina .ritaglia { min-height: 38px');
  assert.match(blocco, /pointer:\s*coarse/);
});
