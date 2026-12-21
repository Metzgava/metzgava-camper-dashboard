// Le note scendono in fondo alla pagina; i «perche'» restano dove sono.
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// La differenza fra i due non e' la lunghezza, e' a che cosa sono attaccati.
// Un `.nota` spiega come si legge la pagina: vale ovunque stia. Un `.perche`
// e' la derivazione del numero che ha sopra -- «misurato su 6 h» -- e
// staccato da quel numero non vuole piu' dire niente. Per questo i primi si
// raccolgono e i secondi no.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { raccogliInFondo, comprimiNelTesto, CHIAVE_IN_FONDO } from '../public/note.js';

test('le note vanno in fondo, nell’ordine in cui stavano', () => {
  const html = '<div class="nota">prima</div><p>numero</p><div class="nota">seconda</div>';
  const fuori = raccogliInFondo(html);
  assert.ok(fuori.indexOf('numero') < fuori.indexOf('prima'), 'la prima nota non e scesa');
  assert.ok(fuori.indexOf('prima') < fuori.indexOf('seconda'), 'ordine invertito');
});

test('i perche non si toccano', () => {
  const html = '<div class="cifra">89%</div><div class="perche">misurato su 6 h</div>';
  assert.equal(raccogliInFondo(html), html);
});

test('anche le note gia chiuse scendono', () => {
  // Review Focus 4: le due passate si compongono. Sono proprio le note lunghe
  // -- quelle che `comprimiNelTesto` ha trasformato in <details> -- a dare
  // piu' fastidio: se restassero su, la raccolta non servirebbe a niente.
  const html = comprimiNelTesto('<div class="nota">' + 'x'.repeat(200) + '</div><p>fine</p>');
  const fuori = raccogliInFondo(html);
  assert.ok(fuori.indexOf('fine') < fuori.indexOf('details'), 'la nota chiusa e rimasta su');
});

test('una pagina senza note non guadagna un blocco vuoto', () => {
  // Review Focus 3.
  const html = '<div class="cifra">89%</div>';
  assert.equal(raccogliInFondo(html), html);
});

test('il blocco dice quante sono', () => {
  const html = '<div class="nota">a</div><div class="nota">b</div>';
  assert.match(raccogliInFondo(html), /2 spiegazioni/);
});

test('una nota che ne contiene un’altra si lascia stare', () => {
  // Meglio una nota non spostata che una pagina rotta: e' la stessa prudenza
  // che `comprimiNelTesto` usa gia' li' accanto.
  const html = '<div class="nota">fuori <div class="nota">dentro</div> coda</div><p>x</p>';
  const fuori = raccogliInFondo(html);
  assert.ok(fuori.indexOf('coda') < fuori.indexOf('<p>x</p>'),
    'la nota annidata e stata spostata lo stesso, e la pagina e sbilanciata');
  assert.match(fuori, /dentro/);
});

test('la pagina raccoglie dopo aver compresso, non prima', () => {
  // **Si guarda l'annidamento, non l'ordine nel testo.** Composte, la
  // chiamata che gira **dopo** e' quella scritta **prima**: in
  // `raccogliInFondo(comprimiNelTesto(...))` la compressione e' l'argomento,
  // quindi passa per prima. Cercare «comprimi prima di raccogli» nel sorgente
  // accetterebbe proprio il caso sbagliato.
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const d = app.slice(app.indexOf('async function disegna'));
  assert.match(d, /raccogliInFondo\(\s*comprimiNelTesto\(/,
    'si raccoglie prima di comprimere: le note lunghe resterebbero su');
});

test('il blocco sta dentro il corpo, non dopo la barra di navigazione', () => {
  // Visto il 21/12/2026: in fondo alla stringa il blocco finisce **dopo** il
  // <main>, e li' lo copre la barra fissa in basso. Non si vedeva affatto.
  const html = '<main><div class="nota">a</div><p>x</p></main><nav>barra</nav>';
  const fuori = raccogliInFondo(html);
  assert.ok(fuori.indexOf('note-in-fondo') < fuori.indexOf('</main>'),
    'il blocco e finito fuori dal corpo: la barra fissa lo copre');
  assert.ok(fuori.indexOf('<p>x</p>') < fuori.indexOf('note-in-fondo'),
    'il blocco non e in fondo al corpo');
});

test('il blocco aperto resta aperto quando la pagina si rifà', () => {
  // La pagina si rifa' ogni due secondi e mezzo sostituendo tutto. Senza
  // chiave letta, il blocco si richiude in faccia: un tasto rotto, non una
  // scelta. Stesso inciampo della calcolatrice, 28/11/2026.
  const html = '<main><div class="nota">a</div></main>';
  assert.doesNotMatch(raccogliInFondo(html), /note-in-fondo"[^>]* open/,
    'nasce aperto anche quando nessuno l’ha aperto');
  const fuori = raccogliInFondo(html, { aperte: new Set([CHIAVE_IN_FONDO]) });
  assert.match(fuori, /note-in-fondo"[^>]* open/, 'il blocco aperto si richiude da solo');
});

test('la pagina passa al blocco le note aperte', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const d = app.slice(app.indexOf('async function disegna'));
  assert.match(d, /raccogliInFondo\([^;]*aperte:/,
    'il blocco non sa quali note sono aperte: si richiudera a ogni giro');
});
