import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// `versione` e' l'impronta dei file di public/: non cambia quando la modifica
// tocca solo il server. Il 24/11/2026 questo ha reso impossibile verificare da
// fuori che una pubblicazione dei Servizi fosse arrivata davvero, e li' hanno
// aggiunto `commit`. Il 21/12/2026 ho sbattuto contro lo stesso muro sui
// Viaggi: la produzione non sapeva dire quale codice stesse girando.
//
// Railway mette lo sha in RAILWAY_GIT_COMMIT_SHA. In locale resta null, che e'
// la verita' - non gira nessun commit pubblicato - e non un ripiego.
test('i Viaggi dicono quale commit stanno girando', () => {
  const src = readFileSync('src/server.js', 'utf8');
  assert.match(src, /RAILWAY_GIT_COMMIT_SHA/,
    'la salute dei Viaggi non sa dire quale codice gira in produzione');
  const i = src.indexOf("'/api/health'");
  assert.notEqual(i, -1);
  assert.match(src.slice(i, i + 220), /commit/,
    'il commit si calcola ma /api/health non lo dice');
});

test('senza Railway il commit e\' null, non una bugia', () => {
  const src = readFileSync('src/server.js', 'utf8');
  // La riga del codice, non quella del commento qui sopra che lo nomina.
  const riga = src.split('\n').find(r => /^const COMMIT\s*=/.test(r.trim()));
  assert.ok(riga, 'non trovo la riga che calcola il commit');
  const COMMIT = Function('process', `return ${riga.replace(/^.*?=\s*/, '').replace(/;.*$/, '')}`)({ env: {} });
  assert.equal(COMMIT, null, 'fuori da Railway deve dire null, non una stringa vuota');
  const vero = Function('process', `return ${riga.replace(/^.*?=\s*/, '').replace(/;.*$/, '')}`)({ env: { RAILWAY_GIT_COMMIT_SHA: 'abcdef1234567890' } });
  assert.equal(vero, 'abcdef1', 'sette caratteri, come li scrive git');
});
