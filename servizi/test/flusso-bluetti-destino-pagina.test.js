// Quel che la pagina dice della scomposizione per destinazione.
//
// Queste prove leggono il sorgente di `public/app.js`, che e' una prova
// debole e il progetto lo sa: vedono se una riga c'e', non se il disegno
// esce giusto. Coprono le due cose che un refuso farebbe sparire in
// silenzio -- la frase col metodo, e il disegno che regge tre rami invece
// di due.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

test('la figura regge tre rami per colonna', () => {
  // Con il passo fisso di 52 px il ramo di sopra e quello di sotto finivano
  // fuori dal riquadro, etichette comprese: un ramo tagliato a meta' non
  // dice «tre rami», dice «figura rotta».
  assert.match(app, /const PASSO = quanti =>/,
    'il passo verticale non si adatta al numero dei rami');
});

test('la pagina dice con che metodo ha ricavato i tre numeri', () => {
  // Nessuno dei tre e' misurato: due sono sottrazioni e il terzo viene da un
  // rendimento di targa. Tre numeri secchi accanto a tre rami verdi
  // direbbero «misurato» senza scriverlo.
  assert.match(app, /f\.uscita\.destinazione/,
    'la pagina non distingue il lato scomposto da quello alla presa');
  assert.match(app, /per differenza/);
  assert.match(app, /rendimento di targa/);
});

test('i rami non misurati si vedono diversi da quelli misurati', () => {
  // La stessa grammatica della figura delle Ective, dove il ramo dedotto ha
  // i puntini piu' fitti: due rami identici per un numero misurato e per una
  // sottrazione sono la figura che aggiunge certezza che non c'e'.
  const colonna = app.match(/const colonna = \(lato, rami, verso\)[\s\S]{0,1400}?\n  \}\)\.join/);
  assert.ok(colonna, 'non trovo il disegno dei rami della Bluetti');
  assert.match(colonna[0], /certezza/,
    'i rami della Bluetti si disegnano uguali, misurati o dedotti');
});
