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
import { sorgente, mediaDi, fettaDi, esegui } from './sorgente.js';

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

test('col dito ogni comando e\u0300 alto 44 px, anche i minuti', () => {
  // **I minuti stavano a 38, e il motivo scritto era:** «in una riga da sei
  // comandi, 44 ciascuno manderebbero la riga a capo due volte e si
  // scorrerebbe di piu' di quanto si guadagna».
  //
  // Quel motivo non vale piu'. Da quando la riga dei comandi di una tappa
  // **scorre** invece di andare a capo (la domanda sul contenitore in fondo al
  // foglio), 44 non mandano a capo niente. Misurato sul telefono a 375 il
  // 23/12/2026, portando tutti i minuti a 44: la pagina di un viaggio passa da
  // 2,9 a 3,0 schermate, la pianificazione da 16,1 a 16,5, i giri in bici
  // restano a 4,8. In cambio i comandi sotto la misura del dito passano da 147
  // a 2 sulla pianificazione e da 77 a 19 sulla pagina del viaggio.
  //
  // Mezza schermata in cambio di 223 bersagli grandi come un pollice.
  const blocco = mediaDi(css, '.btn { min-height: 44px');
  assert.match(blocco, /pointer:\s*coarse/);
  const sm = /\.btn\.sm\s*\{[^}]*min-height:\s*(\d+)px/.exec(
    css.slice(css.indexOf('.btn { min-height: 44px')));
  assert.ok(sm, 'i tasti piccoli non hanno un\u2019altezza minima');
  assert.equal(+sm[1], 44, 'i tasti piccoli non arrivano al pollice: ' + sm[1]);
});

test('la spunta della tappa ha una regola sua, e col dito un\u2019area di 44', () => {
  // Fino al 22/12/2026 `.spunta-scelta` non compariva in tutto il foglio di
  // stile: la casella usava quella di sistema, larga 13 px. E' una cosa che si
  // preme col pollice mentre si sceglie una tappa.
  assert.match(css, /\.spunta-scelta\s*\{/);
  const blocco = mediaDi(css, '.spunta-scelta { min-width: 44px');
  assert.match(blocco, /pointer:\s*coarse/);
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
  // Erano 38 come tutti i minuti, per lo stesso motivo (una riga da sei
  // comandi che andava a capo). Da quando quella riga scorre, il motivo non
  // c'e' piu' e qui va il pollice intero: 23/12/2026.
  assert.ok(r, 'le frecce non hanno un\u2019altezza minima');
  assert.equal(+r[1], 44, 'le frecce non arrivano al pollice: ' + r[1]);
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

// ---- Le correzioni della revisione del 22/12/2026 ----

test('nessun campo resta sotto i 16 px col dito, nemmeno quelli con un selettore piu\u2019 pesante', () => {
  // **Il guasto che questa prova e' nata per prendere.** Il blocco
  // `@media (pointer: coarse) { input, select, textarea { font-size: 16px } }`
  // pesa (0,0,1): un `@media` non aggiunge peso. Bastava un selettore come
  // `.lente figcaption input` -- (0,1,2) -- a battere il blocco e a tenersi i
  // suoi 15 px: e quel campo e' proprio dove si scrive la didascalia di una
  // foto, a schermo pieno, dove una pagina ingrandita e' peggio che altrove.
  //
  // La sonda sulla pagina vera non poteva trovarlo: quel campo non esiste
  // all'apertura, nasce quando si preme la matita.
  //
  // Qui si cercano tutte le regole che danno a un campo un corpo sotto i 16, e
  // per ognuna si pretende che lo stesso selettore ricompaia col dito a 16.
  const colpevoli = [];
  for (const m of css.matchAll(/([^{}]*\binput\b[^{}]*|[^{}]*\btextarea\b[^{}]*|[^{}]*\bselect\b[^{}]*)\{([^}]*)\}/g)) {
    const sel = m[1].trim().split('\n').pop().trim();
    const corpo = m[2];
    const f = /font-size:\s*([\d.]+)px/.exec(corpo);
    if (!f || +f[1] >= 16) continue;
    // Ammesso solo se il dito glielo riporta a 16 o piu'
    const rimedio = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{[^}]*font-size:\\s*(1[6-9]|[2-9]\\d)px');
    if (!rimedio.test(css)) colpevoli.push(sel + ' \u2192 ' + f[1] + 'px');
  }
  assert.deepEqual(colpevoli, [], 'campi che col dito restano sotto i 16 px');
});

test('la casella di riga degli allenamenti dice come si chiama', () => {
  // Avvolgendo l'input in un'etichetta, il `title` e' passato dall'input
  // all'etichetta. Il nome di una casella avvolta viene dal **testo**
  // dell'etichetta, non dal suo `title`: qui l'etichetta di testo non ne ha, e
  // l'input e' rimasto senza nome. Con VoiceOver ogni riga diceva «casella di
  // controllo, non selezionata» e basta: non si sapeva piu' cosa si stava per
  // scegliere. Prima diceva «Seleziona».
  const fetta = fettaDi(app, 'class="card pad-0 list">', 400);
  assert.match(fetta, /<input type="checkbox" class="scelta"[^>]*aria-label="/,
    'la casella avvolta e\u2019 rimasta senza nome');
});

test('il quadratino della spunta e\u2019 davvero 20 px, non solo dichiarato', () => {
  // `input[type=checkbox] { width: auto }` pesa (0,1,1) come `.spunta-scelta
  // input` ed e' scritta piu' sotto: vinceva lei sulla larghezza, mentre
  // l'altezza passava. Il quadratino diventava un rettangolo 13x20 - nuovo,
  // e proprio il contrario di «cresce lo spazio, non il segno».
  const r = /\.spunta-scelta input\[type=checkbox\]\s*\{([^}]*)\}/.exec(css);
  assert.ok(r, 'il selettore deve nominare il tipo, se no pesa meno di quello generico');
  assert.match(r[1], /width:\s*20px/);
  assert.match(r[1], /height:\s*20px/);
  const iNostra = css.indexOf('.spunta-scelta input[type=checkbox]');
  const iGenerica = css.indexOf('input[type=checkbox], input[type=radio] { width: auto');
  assert.ok(iGenerica < 0 || iNostra > iGenerica,
    'a pari peso vince l\u2019ultima scritta: la nostra deve venire dopo');
});

test('le due colonne nascono dove le righe dentro ci stanno', () => {
  // La ragione scritta accanto alla soglia era «a 834 px la colonna singola e'
  // 537 e due colonne da 260 non si leggono», e per un po' ha retto: a 1150 le
  // colonne vengono 420. Ma quella ragione parlava delle **righe**, non delle
  // colonne, e le righe adesso si misurano sulla colonna: in una da 345 la
  // tappa e' 158 px e la sosta 124, contro i 216 e 257 che avevano a 442.
  // Caduta la ragione, il numero scende a 980 e il calendario arriva a lato
  // anche a finestra non intera sul Mac.
  const blocco = mediaDi(css, '.banco-corpo { grid-template-columns:');
  assert.match(blocco, /min-width:\s*980px/);
});

test('nemmeno i file GPX si fidano di una sola scrittura', () => {
  // Stesso selettore dei File di iOS, stesso ragionamento del csv: un GPX
  // arrivato per posta o tirato fuori da uno zip puo' essere registrato come
  // testo o come xml, e resta grigio senza dire perche'. La prova del csv
  // guardava solo le liste che contengono «csv» e qui non sarebbe mai
  // arrivata: gli allenamenti si caricano proprio da GPX.
  const liste = [...app.matchAll(/accept="([^"]*gpx[^"]*)"/g)].map(m => m[1]);
  assert.ok(liste.length >= 2, 'i selettori di gpx trovati: ' + liste.length);
  for (const l of liste) assert.match(l, /text\/plain/, 'lista troppo stretta: ' + l);
});

test('mediaDi sbaglia a voce alta, non in silenzio', () => {
  // Queste prove si appoggiano quasi tutte a `mediaDi`, e una prova scritta
  // cosi' -- `assert.equal(mediaDi(css, ancora), '')` -- passa anche se il
  // conto delle graffe si sballa: sbagliando, `mediaDi` restituiva la stringa
  // vuota, cioe' proprio la risposta che quella prova si aspetta. Una prova
  // che passa per un guasto dell'aiutante non prova piu' niente.
  //
  // Tre costrutti CSS veri lo sballavano: una graffa dentro una stringa, un
  // commento mai chiuso, e due `@media` annidati (dove la condizione di fuori
  // spariva senza dirlo). Oggi `style.css` non ne ha nessuno: e' per domani.
  assert.equal(
    mediaDi('@media (pointer: coarse) { .a::after { content: "}" } .b { color: red } }', '.b {'),
    '@media (pointer: coarse)',
    'una graffa dentro una stringa sballava il conto');
  assert.throws(() => mediaDi('/* mai chiuso\n.b { color: red }', '.b {'),
    /commento/, 'un commento mai chiuso faceva dire allo scoperto');
  assert.throws(() => mediaDi('@media print { @media (pointer: coarse) { .b { color: red } } }', '.b {'),
    /annidat/, 'con due @media annidati la condizione di fuori spariva in silenzio');
  assert.throws(() => mediaDi('.a { color: red } } .b { color: red }', '.b {'),
    /graffe/, 'una graffa chiusa di troppo passava liscia');
});

// ---- Compito 8: la pianificazione sul telefono nasce corta ----

// **Sedici schermate e mezza.** Misurata il 23/12/2026 a 375 px, la pagina di
// pianificazione del viaggio 2 era alta 13.379 px: 16,5 schermate di telefono.
// Undici di quelle sedici stavano in quattro sezioni -- ipotesi 2,9, lavagna
// 4,0, strade 2,3, roba utile 2,0 -- che sono attrezzi: si aprono quando si
// decide qualcosa, non quando si guarda com'e' messo il viaggio.
//
// Adesso i sei attrezzi sono tendine, e sul telefono nascono chiuse. Restano in
// chiaro i riquadri, la mappa e il calendario: l'ordine che il proprietario ha
// chiesto due volte -- prima i box, poi la mappa, poi il calendario.

test('senza memoria un attrezzo nasce chiuso sul telefono e aperto sul computer', () => {
  const { attrezzoAperto } = esegui(app, ['attrezzoAperto']);
  // Mai toccato: decide lo schermo.
  assert.equal(attrezzoAperto(null, false), false, 'sul telefono nasce aperto');
  assert.equal(attrezzoAperto(null, true), true, 'sul computer nasce chiuso');
  // Toccato: comanda la mano, su qualunque schermo. Una sezione che chiudo e
  // ritrovo aperta non e' un comando, e' una decorazione.
  assert.equal(attrezzoAperto(true, false), true, 'aperta a mano sul telefono si richiude da sola');
  assert.equal(attrezzoAperto(false, true), false, 'chiusa a mano sul computer si riapre da sola');
});

test('la memoria delle tendine distingue «chiusa da me» da «mai toccata»', () => {
  // `eraAperto` cancella la chiave quando si chiude: «falso» e «mai toccata»
  // diventano la stessa cosa, e con due difetti diversi a seconda dello
  // schermo non si puo'. Serve il terzo stato.
  const memoria = {};
  const { comeEra, ricordaStato } = esegui(app, ['CHIAVE_APERTE', 'comeEra', 'ricordaStato'], {
    localStorage: {
      getItem: k => memoria[k] ?? null,
      setItem: (k, v) => { memoria[k] = v; },
    },
  });
  assert.equal(comeEra(7, 'attrezzo-lavagna'), null, 'mai toccata non e\u2019 ne\u0300 aperta ne\u0300 chiusa');
  ricordaStato(7, 'attrezzo-lavagna', false);
  assert.equal(comeEra(7, 'attrezzo-lavagna'), false, 'chiusa a mano non viene ricordata');
  ricordaStato(7, 'attrezzo-lavagna', true);
  assert.equal(comeEra(7, 'attrezzo-lavagna'), true, 'aperta a mano non viene ricordata');
});

test('i sei attrezzi della pianificazione sono tendine, non riquadri sempre aperti', () => {
  for (const chiave of ['ipotesi', 'lavagna', 'strade', 'budget', 'roba', 'sapere']) {
    assert.match(app, new RegExp("attrezzo\\('" + chiave + "'"),
      'la sezione ' + chiave + ' non e\u0300 una tendina');
  }
  // La tendina nasce aperta o chiusa secondo lo schermo, e la soglia e' **la
  // stessa** del foglio di stile: due soglie per lo stesso passaggio si
  // scordano l'una dell'altra.
  const quando = app.slice(app.indexOf('const daTelefono'), app.indexOf('const daTelefono') + 260);
  assert.match(quando, /max-width:\s*700px/, 'la soglia degli attrezzi non e\u0300 quella della tabbar');
  assert.match(quando, /pointer:\s*coarse/);
  assert.match(quando, /max-height:\s*560px/);
  // Il gancio che ricorda l'apertura deve esistere: senza, la tendina si
  // riapre a ogni visita e il telefono torna lungo.
  assert.match(app, /data-attrezzo\]/, 'nessuno ascolta l\u2019apertura degli attrezzi');
});

// ---- Compito 9: dal giorno del calendario ai posti in lavagna ----

// **Chiesto.** Toccando un giorno del calendario la lavagna si apre sui soli
// posti di quel giorno; toccandone un altro si richiude e si riapre su quelli
// del giorno nuovo. Il filtro si vede nel cartellino della tendina e si toglie
// da li': un filtro che non si vede e' una pagina che nasconde roba di
// nascosto, ed e' sempre il verso peggiore in cui sbagliare.

test('un posto in lavagna sa in che giorno del calendario sta', () => {
  const { giornoDelPosto } = esegui(app, ['giornoDelPosto']);
  const daIpotesi = gid => ({ 10: 1, 11: 3 })[gid];
  const daSosta = sid => ({ 70: 5 })[sid];

  // Attaccato a un giorno d'ipotesi: vale il numero di quel giorno.
  assert.equal(giornoDelPosto({ giorno_id: 11 }, daIpotesi, daSosta), 3);
  // Diventato una sosta, comanda la sosta: quella sta nel viaggio vero, ed e'
  // il viaggio vero che il calendario disegna. Se le due dicessero giorni
  // diversi, il posto si vedrebbe sotto una cella e non sotto l'altra.
  assert.equal(giornoDelPosto({ giorno_id: 11, stop_id: 70 }, daIpotesi, daSosta), 5);
  // Ne' l'uno ne' l'altra: non sta in nessun giorno. `null`, non 1 -- un posto
  // ancora da collocare messo d'ufficio nel primo giorno e' una bugia, e sotto
  // il filtro del giorno 1 comparirebbe come se qualcuno l'avesse deciso.
  assert.equal(giornoDelPosto({}, daIpotesi, daSosta), null);
  assert.equal(giornoDelPosto({ giorno_id: 999 }, daIpotesi, daSosta), null);
  // Una sosta che il calendario non colloca non trascina il posto altrove:
  // resta quello che dice l'ipotesi.
  assert.equal(giornoDelPosto({ giorno_id: 10, stop_id: 999 }, daIpotesi, daSosta), 1);
});

test('la lavagna filtrata sul giorno lo dice e lo si puo\u2019 togliere', () => {
  const f = app.slice(app.indexOf('const lavagnaSulGiorno'));
  const corpo = f.slice(0, f.indexOf('\nconst ', 10));
  assert.match(corpo, /data-giorno-n/, 'i posti non portano addosso il loro giorno');
  assert.match(corpo, /hidden/, 'il filtro non nasconde niente');
  assert.match(corpo, /data-lavagna-via/, 'il filtro non si puo\u2019 togliere');
  // Si richiude e si riapre: chiesto, ed e' anche l'unico modo di accorgersi
  // che il contenuto e' cambiato quando la tendina era gia' aperta.
  assert.match(corpo, /\.open = false/, 'cambiando giorno la tendina non si richiude');
  assert.match(app, /lavagnaSulGiorno\(/, 'nessuno chiama la regola');
});

// ---- Compito 10: la barra in basso ha spazio per poche lettere ----

// **Chiesto.** Nella barra in basso «Allenamenti Metz» e «Allenamenti Cate»
// sono le due voci piu' lunghe di sette, e la barra scorre di lato per
// contenerle: le altre cinque finiscono fuori dallo schermo e per arrivare a
// «Impostazioni» bisogna sapere che la barra si trascina. Nella colonna del
// computer lo spazio c'e', e li' «Allenamenti Metz» si legge meglio: la voce
// porta due nomi, non uno solo accorciato per tutti.

test('la barra in basso accorcia gli allenamenti, la colonna del computer no', () => {
  const { nav } = esegui(app, ['COLORI_ATLETA', 'coloreAtleta', 'nav'], {
    atleti: [{ id: 1, name: 'Metz' }, { id: 2, name: 'Cate' }],
    ICO_SCARPA: () => '<svg></svg>',
  });
  const voci = nav();
  const allenamenti = voci.filter(v => v[0].startsWith('#/allenamenti/'));
  assert.equal(allenamenti.length, 2, 'gli atleti non sono due');
  assert.deepEqual(allenamenti.map(v => v[2]), ['Allenamenti Metz', 'Allenamenti Cate']);
  assert.deepEqual(allenamenti.map(v => v[3]), ['All.Metz', 'All.Cate']);
  // Le altre voci sono gia' corte e non hanno un secondo nome: la barra usa
  // quello lungo. Un nome corto uguale al lungo sarebbe una riga da tenere
  // allineata a mano per sempre.
  for (const v of voci.filter(v => !v[0].startsWith('#/allenamenti/')))
    assert.equal(v[3], undefined, `«${v[2]}» ha un nome corto che non serve`);
});

test('il nome corto sta solo nella barra in basso', () => {
  const f = app.slice(app.indexOf('function layout('));
  const corpo = f.slice(0, f.indexOf('\n}'));
  assert.match(corpo, /class="tabbar">\$\{barra\(true\)\}/, 'la barra in basso non chiede il nome corto');
  assert.match(corpo, /class="nav">\$\{barra\(false\)\}/, 'la colonna del computer non chiede il nome lungo');
  // La fascia in cima dice dove sei, e li' lo spazio c'e': nome lungo.
  assert.match(corpo, /esc\(dove \|\| qui\[2\]\)/, 'la fascia in cima e\u0300 passata al nome corto');
});

// ---- Compito 11: rivedere il tracciato di un viaggio che si sta preparando ----

// **Chiesto.** Il tasto «▶ Rivedi il tracciato» stava solo nella pagina del
// viaggio; adesso sta anche sotto la mappa della pianificazione, che e' dove si
// guarda il giro mentre lo si decide.
//
// Il pezzo rischioso e' l'ordine. Un viaggio in preparazione **non ha date
// sulle tratte**: ha i numeri dei giorni. Ordinandole per data finirebbero
// tutte a pari merito e il filmato seguirebbe l'ordine del database -- cioe'
// nessun ordine. E' gia' successo una volta, sulle Ebridi.

test('i pezzi del filmato si mettono in fila per giorno anche senza date', () => {
  const { pezziDelleTratte } = esegui(app, ['MEZZI', 'mezzoDi', 'A_MUSCOLI', 'aMuscoli', 'inCamper',
    'iso', 'giornoDelViaggio', 'dataDelGiornoViaggio', 'tappaScelta', 'tratteDelFilmato', 'pezziDelleTratte'], {
    tragittoDisegnato: () => [[0, 0], [1, 1]],
    MEZZO_ICONA: { camper: '🚐' },
    titoloTratta: l => l.from_name,
    compagniaDi: () => null,
    orariTappa: () => '',
    numeriTappa: () => null,
    fdate: d => String(d),
  });
  const trip = { start_date: '2027-07-04' };
  const tappa = (id, giorno) => ({ id, giorno, date: null, mezzo: 'camper', position: 0,
    from_name: `da ${giorno}`, to_name: `a ${giorno}` });
  // Nel database stanno in disordine: 3, 1, 2.
  const pezzi = pezziDelleTratte('camper', [tappa(30, 3), tappa(10, 1), tappa(20, 2)], trip)
    .sort((a, b) => a.ordine - b.ordine);
  assert.deepEqual(pezzi.map(p => p.legId), [10, 20, 30], 'il filmato non segue i giorni');
  assert.deepEqual(pezzi.map(p => p.giorno), [1, 2, 3]);
  // La data si ricava dalla partenza, com\u2019e\u0300 nel calendario: due conti diversi
  // prima o poi direbbero due giorni diversi per la stessa tratta.
  assert.deepEqual(pezzi.map(p => p.data), ['2027-07-04', '2027-07-05', '2027-07-06']);

  // Una tratta senza data **e** senza giorno non ha posto nel racconto: va in
  // fondo, e lo dice. Prima prendeva ordine 0 e apriva il filmato, cioe' si
  // spacciava per l'inizio del viaggio.
  const persa = { ...tappa(40, null), giorno: null };
  const conPersa = pezziDelleTratte('camper', [persa, tappa(10, 1)], trip)
    .sort((a, b) => a.ordine - b.ordine);
  assert.deepEqual(conPersa.map(p => p.legId), [10, 40]);
  assert.equal(conPersa[1].quando, 'giorno da fissare');
  assert.equal(conPersa[1].data, null, 'una tratta senza giorno si e\u0300 inventata una data');
});

test('sotto la mappa della pianificazione c\u2019e\u0300 il tasto per rivedere', () => {
  const i = app.indexOf('const rivediGiro');
  const blocco = app.slice(i, app.indexOf('const sezioneGiro'));
  assert.match(blocco, /data-rivedi-giro="camper"/, 'il tasto non c\u2019e\u0300');
  assert.match(blocco, /rivedi-sezioni/, 'il tasto non sta nel riquadro di sotto la mappa');
  // Sotto la mappa, non sopra: il filmato si guarda dopo aver visto il giro,
  // e un tasto prima della mappa si tocca per sbaglio cercando la mappa.
  const giro = app.slice(app.indexOf('const sezioneGiro'), app.indexOf('const sezioneGiro') + 1200);
  const mappa = giro.indexOf('id="mappa-giro"'), tasto = giro.indexOf('${rivediGiro}');
  assert.ok(mappa > 0 && tasto > 0, 'non trovo la mappa o il riquadro nella sezione del giro');
  assert.ok(tasto > mappa, 'il riquadro per rivedere sta sopra la mappa');
  // E qualcuno lo deve accendere, con la mappa del giro in mano.
  const f = app.slice(app.indexOf('function disegnaGiro('));
  assert.match(f.slice(0, f.indexOf('\nfunction ', 10)), /data-rivedi-giro\]/,
    'il tasto prometterebbe un filmato che nessuno fa partire');
});

test('il filmato prende tutto lo schermo anche partendo dalla pianificazione', () => {
  // La regola che lo manda a pieno schermo era scritta per `.map`, e la mappa
  // della pianificazione si chiama `.mappa-giro`: il filmato partiva davvero,
  // ma dentro la scatola -- 260 px di altezza sul telefono, dove di un viaggio
  // non si vede niente. La prova sul sorgente qui, la misura sulla pagina vera.
  const r = fettaDi(css, '.map.in-corsa, ', 400);
  assert.match(r, /\.mappa-giro\.in-corsa/, 'la mappa del giro resta dentro la sua scatola');
  assert.match(r, /position:\s*fixed/);
  for (const a of ['.map.in-corsa .corsa-barra', '.map.in-corsa .corsa-data'])
    assert.match(css, new RegExp(a.replace(/[.]/g, '\\.') + ',\\s*\\.mappa-giro\\.in-corsa'),
      'i cartellini del filmato restano al posto della scatola: ' + a);
});

// **Compito 12: uscire da un giorno aperto, sul telefono.**
//
// Un giorno del calendario si apre a tutto schermo: 375x812 misurati, cioe'
// il popup copre lo sfondo tutto quanto. Le due uscite scritte in `modal` --
// toccare fuori ed Esc -- sul telefono non esistono: fuori non c'e' (ho
// sondato i quattro angoli e i due bordi: in ogni punto si tocca il popup) e
// la tastiera nemmeno. Resta la \u2715, che c'e' ed e' giusta.
//
// Quello che manca e' il gesto che su un telefono si prova per primo:
// l'indietro. Misurato con il giorno 2 aperto: la pagina sotto diventava la
// pianificazione e **il popup restava li'**, un giorno del viaggio sopra
// un'altra pagina.
test('il gesto indietro chiude il giorno invece di cambiare pagina', () => {
  const finestra = {
    ascoltatori: {},
    addEventListener(e, f) { (this.ascoltatori[e] ||= []).push(f); },
    removeEventListener(e, f) { this.ascoltatori[e] = (this.ascoltatori[e] || []).filter(x => x !== f); },
    indietro() { (this.ascoltatori.popstate || []).slice().forEach(f => f()); },
  };
  const passi = [];
  // Il `back` finto fa scattare `popstate`, come quello vero: se l'uscita non
  // staccasse il suo ascoltatore prima di chiamarlo, qui si vedrebbe il giro
  // a vuoto invece di una prova verde.
  const storia = { pushState: () => passi.push('aggiunta'), back: () => { passi.push('indietro'); finestra.indietro(); } };
  const { popupConIndietro } = esegui(app, ['popupConIndietro'], {
    history: storia, window: finestra, location: { href: '#/trip/2' },
  });

  // Chiudendo con la \u2715: la voce finta aggiunta all'apertura va consumata,
  // o resterebbe li' a mangiarsi il primo indietro di dopo.
  let chiuso = 0;
  const via = popupConIndietro(() => chiuso++);
  assert.deepEqual(passi, ['aggiunta'], 'senza una voce in cronologia l\u2019indietro cambia pagina');
  via();
  assert.equal(chiuso, 1);
  assert.deepEqual(passi, ['aggiunta', 'indietro']);
  assert.equal((finestra.ascoltatori.popstate || []).length, 0,
    'l\u2019ascoltatore resta attaccato: se ne accumula uno per ogni giorno aperto');

  // Col gesto indietro: si chiude, e **non** si torna indietro un'altra volta.
  // Quello porterebbe fuori dalla pagina, che e' il difetto di partenza al
  // contrario.
  passi.length = 0; chiuso = 0;
  const via2 = popupConIndietro(() => chiuso++);
  finestra.indietro();
  assert.equal(chiuso, 1, 'il gesto indietro non ha chiuso il giorno');
  assert.deepEqual(passi, ['aggiunta'], 'due indietro di fila portano fuori dalla pagina');
  via2();
  assert.deepEqual(passi, ['aggiunta'], 'la \u2715 toccata dopo l\u2019indietro fa un indietro di troppo');
});

test('tutte le uscite dal giorno passano dalla stessa porta', () => {
  const f = fettaDi(app, 'return modal(corpo,', 1800);
  assert.match(f, /popupConIndietro\(chiudi\)/, 'il giorno aperto non mette la voce in cronologia');
  // Il clic fuori lo chiude `modal` per conto suo: se quella strada non passa
  // dall'uscita, la voce finta resta in cronologia e il primo indietro di dopo
  // non fa niente.
  assert.match(f, /e\.target === bg\) via\(\)/, 'chiudendo col clic fuori la voce finta resta appesa');
});
