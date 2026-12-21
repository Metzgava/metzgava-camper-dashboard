import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Su un database che esiste gia' - la produzione - un ALTER TABLE che viene
// prima del CREATE della sua tabella funziona lo stesso: la tabella c'e'
// perche' l'ha creata un avvio precedente. Su un database vuoto no, e li' la
// migrazione si pianta e l'applicazione non parte affatto.
//
// Non e' un caso di scuola: e' il giorno in cui si ripristina un salvataggio
// in un database nuovo, o si clona la produzione in una copia di prova. Quel
// giorno si scopre il guasto nel momento peggiore.
//
// Visto davvero il 21/12/2026, con un database vuoto:
//   Migrazione fallita error: relation "materiali" does not exist
const src = readFileSync('src/lib/db.js', 'utf8');

// Le righe di SQL che contano, in ordine, senza i commenti.
const righe = src.split('\n').map(r => r.replace(/--.*$/, '').trim());

const primaOccorrenza = re => righe.findIndex(r => re.test(r));

test('nessun ALTER TABLE arriva prima del CREATE della sua tabella', () => {
  const create = new Map();
  righe.forEach((r, i) => {
    const m = /^CREATE TABLE (?:IF NOT EXISTS )?([a-z_]+)/i.exec(r);
    if (m && !create.has(m[1])) create.set(m[1], i);
  });

  const storti = [];
  righe.forEach((r, i) => {
    // Non solo gli ALTER: anche un CREATE INDEX su una tabella che non c'e'
    // ancora fa piantare la migrazione allo stesso modo.
    const m = /^ALTER TABLE (?:IF EXISTS )?([a-z_]+)/i.exec(r)
      || /^CREATE (?:UNIQUE )?INDEX (?:IF NOT EXISTS )?[a-z_]+ ON ([a-z_]+)/i.exec(r);
    if (!m) return;
    const nasce = create.get(m[1]);
    // Una tabella che il file non crea viene da un'altra parte: non la giudico.
    if (nasce != null && i < nasce) storti.push(`${m[1]}: ALTER alla riga ${i + 1}, CREATE alla ${nasce + 1}`);
  });

  assert.deepEqual(storti, [],
    'su un database vuoto questi ALTER falliscono e l\'applicazione non parte:\n  ' + storti.join('\n  '));
});

test('materiali, il caso che ha fatto scoprire la cosa', () => {
  const nasce = primaOccorrenza(/^CREATE TABLE (?:IF NOT EXISTS )?materiali\b/i);
  const cambia = primaOccorrenza(/^ALTER TABLE materiali\b/i);
  assert.notEqual(nasce, -1, 'la tabella materiali non si crea piu\'');
  assert.notEqual(cambia, -1, 'gli ALTER su materiali sono spariti: aggiorna questa prova');
  assert.ok(nasce < cambia, `materiali si modifica alla riga ${cambia + 1} ma nasce alla ${nasce + 1}`);
});
