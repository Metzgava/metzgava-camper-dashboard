// La migrazione deve partire anche da un database vuoto.
//
// `CREATE TABLE IF NOT EXISTS meteo` dichiarava `PRIMARY KEY (lat, lon,
// giorno, tipo)` mentre la colonna `tipo` arrivava dopo, con un ALTER. Su un
// database che la tabella ce l'ha gia' il CREATE viene saltato e non se ne
// accorge nessuno - ed e' il solo caso che era stato provato. Da vuoto, no:
//
//   column "tipo" named in key does not exist
//
// E siccome tutto il DDL sta in una chiamata sola, Postgres lo esegue in una
// transazione: **non veniva creata nessuna tabella**, e `src/server.js` esce
// con 1 se `migrate()` cade. Ambiente nuovo, database ricreato, un nuovo
// collaboratore: l'applicazione non partiva e basta.
//
// Questa prova legge il sorgente, che qui basta: la regola e' una proprieta'
// del testo del DDL, non una condizione a tempo d'esecuzione.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente } from './sorgente.js';

const db = sorgente('src/lib/db.js');

// Ogni CREATE TABLE del file, col suo corpo.
const tabelle = [...db.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(([\s\S]*?)\n  \);/g)]
  .map(m => ({ nome: m[1], corpo: m[2] }));

test('il sorgente contiene le tabelle che ci aspettiamo', () => {
  assert.ok(tabelle.length > 10, `trovate solo ${tabelle.length} tabelle: la lettura del DDL non funziona`);
  assert.ok(tabelle.some(t => t.nome === 'meteo'), 'non trovo la tabella meteo');
});

// **La regola:** ogni colonna nominata in una chiave primaria dev'essere
// dichiarata dentro quello stesso CREATE TABLE. Una colonna aggiunta dopo con
// un ALTER arriva troppo tardi: il CREATE cade prima.
for (const t of tabelle) {
  const chiave = (t.corpo.match(/PRIMARY KEY\s*\(([^)]*)\)/) || [])[1];
  if (!chiave) continue;
  test(`${t.nome}: la chiave primaria nomina solo colonne dichiarate li' dentro`, () => {
    for (const col of chiave.split(',').map(x => x.trim()).filter(Boolean)) {
      assert.match(t.corpo, new RegExp('^\\s*' + col + '\\s+[A-Za-z]', 'm'),
        `${t.nome}: la chiave nomina «${col}», che non e\u2019 dichiarata nel CREATE TABLE: `
        + 'su un database vuoto il CREATE cade e con lui tutta la migrazione');
    }
  });
}

// Il vincolo vecchio si butta solo se c'e' ancora: senza la guardia veniva
// rifatto a ogni avvio, e ogni riavvio ricostruiva l'indice prendendosi un
// lucchetto esclusivo sulla tabella.
test('rifare la chiave di meteo non e’ un rito di ogni avvio', () => {
  const i = db.indexOf("conname = 'meteo_pkey'");
  assert.notEqual(i, -1, 'niente controlla se la chiave vecchia c\u2019e\u2019 ancora');
  assert.match(db.slice(Math.max(0, i - 300), i + 300), /DROP CONSTRAINT meteo_pkey/,
    'la guardia non protegge il DROP della chiave');
});
