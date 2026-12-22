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
import { sorgente } from './sorgente.js';

const css = sorgente('public/style.css');
const app = sorgente('public/app.js');

// **In che blocco `@media` sta una regola.**
//
// Si cammina in avanti tenendo una pila delle intestazioni: a ogni graffa
// aperta si impila quel che c'e' scritto prima, a ogni graffa chiusa si toglie.
// Arrivati all'ancora, l'intestazione che comincia per `@media` e' quella che
// la governa; se non ce n'e' nessuna la regola sta allo scoperto, e si
// restituisce la stringa vuota.
//
// I commenti si saltano: questo progetto ci scrive dentro in italiano, e una
// graffa dentro una spiegazione sballerebbe il conto.
export function mediaDi(testo, ancora) {
  const meta = testo.indexOf(ancora);
  assert.ok(meta >= 0, 'nel sorgente non c\u2019e\u2019: ' + ancora);
  const pila = [];
  let da = 0;
  for (let i = 0; i < meta; i++) {
    if (testo[i] === '/' && testo[i + 1] === '*') {
      const fine = testo.indexOf('*/', i);
      if (fine < 0) break;
      i = fine + 1; da = i + 1; continue;
    }
    if (testo[i] === '{') { pila.push(testo.slice(da, i).trim()); da = i + 1; }
    else if (testo[i] === '}') { pila.pop(); da = i + 1; }
  }
  return pila.filter(x => x.startsWith('@media')).pop() || '';
}

// Il pezzo di sorgente che comincia all'ancora. `dichiarazione` qui non serve:
// prende solo le dichiarazioni di primo livello, e le sezioni di una pagina
// stanno dentro la funzione che la disegna.
export const fettaDi = (src, ancora, quanto = 3000) => {
  const i = src.indexOf(ancora);
  assert.ok(i >= 0, 'nel sorgente non c\u2019e\u2019: ' + ancora);
  return src.slice(i, i + quanto);
};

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
