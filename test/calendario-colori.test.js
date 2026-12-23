// La fascia dei chilometri, e i dieci colori che la mostrano.
//
// Disegno: docs/superpowers/specs/2026-12-23-la-pagina-del-viaggio-design.md
//
// Le soglie sono del proprietario: oltre 500 km, da 300 a 500, da 100 a 300,
// da 20 a 100, meno di 20. I colori sono miei, scelti perche' una quantita'
// ordinata vuole **una tinta sola che va dal chiaro allo scuro**: cosi' la fila
// di celle si legge come una scala anche senza leggere i numeri, e si legge
// ancora in bianco e nero.
//
// Questo file prova due cose diverse che cadono insieme:
//
// 1. che la fascia sia quella giusta -- e in particolare che un giorno di cui
//    non si sa nulla **non** diventi un giorno fermo;
// 2. che tutti e dieci i colori si leggano (4,5:1) e che la **luminosita'
//    scenda sempre**. Il contrasto da solo non basta: cinque colori possono
//    passarlo tutti e cinque e non essere in ordine, e una scala disordinata
//    dice una cosa falsa con la stessa sicurezza con cui una ordinata ne dice
//    una vera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui, contrasto, luminanza, tavolozze } from './sorgente.js';

const app = sorgente('public/app.js');
const css = sorgente('public/style.css');
const { fasciaKm } = esegui(app, ['fasciaKm']);

// --- le soglie ------------------------------------------------------------

test('le soglie sono quelle del proprietario', () => {
  assert.equal(fasciaKm(0), 0);
  assert.equal(fasciaKm(19.9), 0);
  assert.equal(fasciaKm(20), 1);
  assert.equal(fasciaKm(99.9), 1);
  assert.equal(fasciaKm(100), 2);
  assert.equal(fasciaKm(299.9), 2);
  assert.equal(fasciaKm(300), 3);
  assert.equal(fasciaKm(500), 3);
  assert.equal(fasciaKm(500.1), 4);
});

// Il punto che conta davvero. `0` vuol dire «il camper non si e' mosso», ed e'
// uno zero che si conosce. `null` vuol dire «non lo so», e colorarlo di bianco
// lo farebbe sembrare un giorno di riposo: l'errore che rassicura, che e' il
// verso sbagliato in cui sbagliare.
test('un giorno di cui non si sa nulla non e’ un giorno da zero km', () => {
  assert.equal(fasciaKm(null), null);
  assert.equal(fasciaKm(undefined), null);
  assert.equal(fasciaKm(''), null);
  assert.equal(fasciaKm('tanti'), null);
  assert.equal(fasciaKm(NaN), null);
});

// --- i dieci colori -------------------------------------------------------

// Ogni fascia dichiara il suo sfondo e il suo testo come due proprieta'
// gemelle, cosi' il foglio di stile non puo' cambiarne una e dimenticare
// l'altra.
const FASCE = [0, 1, 2, 3, 4];
const coppia = (tema, n) => {
  const t = tavolozze(css)[tema];
  const sfondo = t['--fascia-' + n];
  const testo = t['--fascia-' + n + '-testo'];
  assert.ok(sfondo, 'manca --fascia-' + n + ' nel tema ' + tema);
  assert.ok(testo, 'manca --fascia-' + n + '-testo nel tema ' + tema);
  return [testo, sfondo];
};

test('i numeri dentro le celle si leggono, in tutti e due i temi', () => {
  const bocciati = [];
  for (const tema of ['chiaro', 'scuro']) {
    for (const n of FASCE) {
      const [testo, sfondo] = coppia(tema, n);
      const c = contrasto(testo, sfondo);
      if (c < 4.5) bocciati.push(`${tema} fascia ${n}: ${testo} su ${sfondo} = ${c}`);
    }
  }
  assert.deepEqual(bocciati, [], 'coppie sotto 4,5:1');
});

// La prova che il contrasto non fa. Nel tema chiaro la scala parte chiara e si
// fa scura; nel tema scuro parte scura e si fa chiara. In mezzo non ci sono
// gradini piatti: due fasce con la stessa luminosita' sono due fasce che a
// colpo d'occhio sono la stessa cosa.
test('la luminosita’ scende sempre, cosi’ la scala resta una scala', () => {
  const luci = tema => FASCE.map(n => luminanza(coppia(tema, n)[1]));

  const chiari = luci('chiaro');
  for (let i = 1; i < chiari.length; i++) {
    assert.ok(chiari[i] < chiari[i - 1],
      `tema chiaro: la fascia ${i} (${chiari[i].toFixed(3)}) non e’ piu’ scura della ${i - 1} (${chiari[i - 1].toFixed(3)})`);
  }

  const scuri = luci('scuro');
  for (let i = 1; i < scuri.length; i++) {
    assert.ok(scuri[i] > scuri[i - 1],
      `tema scuro: la fascia ${i} (${scuri[i].toFixed(3)}) non e’ piu’ chiara della ${i - 1} (${scuri[i - 1].toFixed(3)})`);
  }
});

// Il colore non deve essere l'unica cosa che parla, ma deve comunque staccarsi
// dal foglio: una cella della fascia piu' bassa, nel tema chiaro, e' quasi
// bianca come la pagina, e senza un bordo sparirebbe.
test('la fascia piu’ bassa ha un bordo, se no sul bianco non si vede', () => {
  // La regola che vale per la **sola** fascia 0: un gruppo che la nomina
  // insieme alle altre non direbbe niente di lei.
  const sue = [...css.matchAll(/\.fascia-0\s*\{([^}]*)\}/g)].map(m => m[1]).join(' ');
  assert.ok(sue, 'manca una regola per la sola .fascia-0');
  assert.match(sue, /box-shadow|border/,
    'la fascia 0 non dichiara ne’ bordo ne’ ombra');
});
