// Qual e' la sosta scelta, e quali sono le riserve.
//
// Disegno: docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md
//
// Finora si distinguevano **solo dalla frase** del campo `motivo`: in
// produzione 66 righe su 110 dicono esattamente «Alternativa vicina, se il
// posto principale e' pieno.». E' prosa, e basta che qualcuno la riscriva --
// o la traduca, o ci aggiunga una virgola -- perche' la fisarmonica delle
// soste e il filmato del viaggio smettano di distinguerle.
//
// `assert.ok(re.test(src), 'messaggio')` e non `assert.match(src, re)`: su
// mezzo megabyte di sorgente `assert.match` stampa tutto il file nel
// messaggio di errore, e chi legge non trova piu' cosa non va.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const db = readFileSync('src/lib/db.js', 'utf8');
const trips = readFileSync('src/routes/trips.js', 'utf8');
const app = readFileSync('public/app.js', 'utf8');

test('la colonna esiste e nasce falsa', () => {
  assert.ok(/ALTER TABLE stops ADD COLUMN IF NOT EXISTS alternativa BOOLEAN NOT NULL DEFAULT false/.test(db),
    'manca la colonna stops.alternativa, o non nasce falsa');
});

// Il riempimento legge le frasi che ci sono adesso, e gira una volta sola:
// se poi qualcuno toglie la spunta a una riserva, al riavvio non deve tornare.
test('le riserve gia\u2019 scritte si segnano una volta sola', () => {
  assert.ok(db.includes('riserve_dal_motivo'), 'manca il segno in settings che dice che il riempimento e\u2019 gia\u2019 girato');
  assert.ok(db.includes("motivo LIKE 'Alternativa vicina%'"), 'il riempimento non legge le frasi che ci sono');
  const i = db.indexOf('riserve_dal_motivo');
  assert.ok(/ON CONFLICT \(key\) DO NOTHING/.test(db.slice(i - 400, i + 600)),
    'il riempimento non e\u2019 protetto da un segno in settings: al riavvio rimette la spunta');
});

test('le due rotte della sosta scrivono alternativa', () => {
  assert.ok(/INSERT INTO stops\([^)]*alternativa/.test(trips), 'la sosta nuova non salva alternativa');
  assert.ok(/UPDATE stops SET[^`]*alternativa=/.test(trips), 'la sosta modificata non salva alternativa');
});

test('la scheda della sosta ha la spunta', () => {
  // Dal 22/12/2026 la casella e' girata: chiede «e' questa quella scelta?» e la
  // colonna sotto resta `alternativa`, che e' lo stesso al contrario.
  assert.ok(app.includes('name="scelta"'), 'nella scheda della sosta non c\u2019e\u2019 la spunta della scelta');
  assert.ok(/alternativa: alternativaDallaScelta/.test(app),
    'la spunta non arriva piu\u2019 alla colonna alternativa');
});
