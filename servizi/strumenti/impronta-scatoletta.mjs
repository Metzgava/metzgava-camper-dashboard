#!/usr/bin/env node
// Rigenera `src/impronta-scatoletta.json`: l'impronta del codice che la
// scatoletta **dovrebbe** eseguire.
//
// Si lancia dopo aver toccato un file di `scatoletta/`:
//
//     node strumenti/impronta-scatoletta.mjs
//
// Non serve ricordarselo: se non lo si fa, `test/impronta-scatoletta.test.js`
// diventa rossa e lo dice. Un elenco generato che nessuno rigenera **e'** il
// guasto del 02/12/2026, e per questo la prova esiste.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { impronta } from '../src/lib/impronta-scatoletta.js';

// Lo stesso elenco di `scatoletta/impronta_codice.py`, letto **da li'** e non
// ricopiato: due elenchi in due file divergono, ed e' esattamente il modo in
// cui questa rete di sicurezza smetterebbe di coprire un file nuovo.
const PY = new URL('../../scatoletta/impronta_codice.py', import.meta.url);
const dentro = readFileSync(PY, 'utf8').match(/PEZZI = \(([^)]*)\)/s);
if (!dentro) {
  console.error('non trovo PEZZI in scatoletta/impronta_codice.py');
  process.exit(1);
}
const pezzi = [...dentro[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);

const dove = new URL('../../scatoletta/', import.meta.url);
const file = {};
for (const nome of pezzi.sort()) {
  let byte = null;
  try { byte = readFileSync(new URL(nome, dove)); } catch { byte = null; }
  file[nome] = byte === null ? null
    : createHash('sha256').update(byte).digest('hex').slice(0, 12);
}
const fuori = { impronta: impronta(file), file };
writeFileSync(new URL('../src/impronta-scatoletta.json', import.meta.url),
  JSON.stringify(fuori, null, 2) + '\n');
console.log('impronta attesa:', fuori.impronta);
for (const [n, v] of Object.entries(file)) console.log(` ${v ?? '  (manca)  '}  ${n}`);
