// Il gasolio gia' scritto nei viaggi da fare se ne va da solo, una volta.
//
// Revisione finale del 22/12/2026, rilievo I3. Smettere di creare le spese non
// toglie quelle che ci sono: il ricalcolo gira solo quando qualcuno tocca una
// tappa, e nessuno lo chiama all'avvio. Senza una riscrittura una tantum, il
// viaggio di maggio 2027 avrebbe continuato a dire 974 € di gasolio gia'
// speso, e niente avrebbe suggerito di andare a toccarlo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const db = readFileSync('src/lib/db.js', 'utf8');
const i = db.indexOf('async function gasolioDeiViaggiDaFare');
const corpo = i === -1 ? '' : db.slice(i, db.indexOf('\n}', i));

test('c\u2019e\u2019 una riscrittura che le toglie', () => {
  assert.notEqual(i, -1, 'le 974 \u20ac restano li\u2019 finche\u2019 qualcuno non tocca una tappa');
  assert.ok(/DELETE FROM expenses/.test(corpo), 'la riscrittura non cancella niente');
  assert.ok(/chiamata|gasolioDeiViaggiDaFare\(\)/.test(db.slice(db.indexOf('spesePerSosteGiaScritte();'))),
    'la riscrittura esiste ma non viene mai chiamata');
});

// La stessa regola di gasolioAncoraPreventivo, scritta in SQL: una riscrittura
// che cancellasse ogni gasolio «non vero» passerebbe sopra ai viaggi passati
// battuti a mano, e quello e' denaro speso davvero. Irreversibile.
test('tocca solo i viaggi ancora da fare', () => {
  assert.ok(/status\s*=\s*'bozza'/.test(corpo),
    'cancella anche nei viaggi conclusi: li\u2019 il gasolio e\u2019 speso davvero');
  assert.ok(/CURRENT_DATE|> *now\(\)/.test(corpo),
    'dentro un viaggio in corso cancella anche le tappe gia\u2019 fatte');
  assert.ok(/NOT e\.edited/.test(corpo), 'cancella anche le spese corrette a mano');
  assert.ok(/carlock/.test(corpo), 'cancella anche il gasolio dei tragitti registrati');
});

// Una spunta tolta non deve tornare al riavvio: il segno in settings e' la
// serratura, e l'INSERT che fallisce per conflitto e' il modo di girarla una
// volta sola.
test('gira una volta sola', () => {
  assert.ok(/ON CONFLICT .*DO NOTHING/.test(corpo), 'si rifa\u2019 a ogni avvio');
  assert.ok(/rowCount/.test(corpo), 'il segno c\u2019e\u2019 ma non chiude niente');
});
