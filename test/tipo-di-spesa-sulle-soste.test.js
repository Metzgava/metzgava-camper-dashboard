// Il costo di una sosta sa in che tipo di spesa va.
//
// Disegno: docs/superpowers/specs/2026-12-22-maturita-spunta-e-contrasto-design.md
//
// **Chiesto dal proprietario il 22/12/2026**: «le soste e le visite devono
// avere le opzioni che ci sono in quelle dei viaggi gia' chiusi: tipo spesa,
// costo gasolio, ecc». Fino a ieri la categoria la decideva il programma dal
// tipo di sosta, e basta: un camping finiva sotto Campeggi anche quando quei
// dodici euro erano il biglietto del castello.
//
// Vuota, la colonna vuol dire «decidi tu»: e' il comportamento di oggi, e
// resta quello preimpostato.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { categoriaDellaSosta, categoriaSostaValida } = esegui(sorgente('src/routes/trips.js'),
  ['CATEGORIA_SOSTA', 'categoriaSostaValida', 'categoriaDellaSosta'], {});
const note = ['gasolio', 'traghetto', 'area_sosta', 'campeggio', 'visite', 'altro'];

test('senza scelta decide il programma, come prima', () => {
  assert.equal(categoriaDellaSosta({ kind: 'camping' }), 'campeggio');
  assert.equal(categoriaDellaSosta({ kind: 'appartamento' }), 'altro');
  assert.equal(categoriaDellaSosta({ kind: 'area_sosta' }), 'area_sosta');
  assert.equal(categoriaDellaSosta({ kind: 'da_vedere' }), 'visite');
  assert.equal(categoriaDellaSosta({ kind: 'camping', categoria_spesa: '' }), 'campeggio');
  assert.equal(categoriaDellaSosta({ kind: 'camping', categoria_spesa: null }), 'campeggio');
});

test('la scelta vince, gasolio compreso', () => {
  assert.equal(categoriaDellaSosta({ kind: 'area_sosta', categoria_spesa: 'gasolio' }), 'gasolio');
  assert.equal(categoriaDellaSosta({ kind: 'camping', categoria_spesa: 'visite' }), 'visite');
});

test('una categoria sconosciuta non si scrive proprio', () => {
  // Scritta, la spesa sparirebbe da ogni riepilogo e da ogni grafico senza
  // dirlo a nessuno. `null` vuol dire «decidi tu», che e\u2019 il ripiego giusto.
  assert.equal(categoriaSostaValida('inventata', note), null);
  assert.equal(categoriaSostaValida('', note), null);
  assert.equal(categoriaSostaValida(null, note), null);
  assert.equal(categoriaSostaValida('visite', note), 'visite');
});

test('la validazione guarda l\u2019elenco che le arriva, non uno suo', () => {
  // Le categorie si possono aggiungere dalle impostazioni: un elenco scritto
  // qui dentro direbbe di no a una tipologia appena creata.
  assert.equal(categoriaSostaValida('lavanderia', [...note, 'lavanderia']), 'lavanderia');
  assert.equal(categoriaSostaValida('lavanderia', note), null);
});

test('una categoria tolta dalle impostazioni non cambia la spesa da sola', () => {
  // La sosta resta con la sua: cambiarla sarebbe riscrivere la storia di una
  // spesa gia' fatta. Per questo si valida quando arriva dal modulo, non a
  // ogni lettura.
  assert.equal(categoriaDellaSosta({ kind: 'camping', categoria_spesa: 'visite' }), 'visite');
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf('async function syncSostaSpesa');
  const j = src.indexOf('\n}', i);
  assert.ok(!/categoriaSostaValida/.test(src.slice(i, j)),
    'la spesa si rivalida a ogni lettura: una tipologia tolta la farebbe saltare altrove');
  assert.ok(/'categoria_spesa' in \(req\.body/.test(src),
    'la rotta rivalida anche quando la scelta non arriva dal modulo');
});

test('la sosta salva la sua scelta, in tutte e due le rotte', () => {
  const src = sorgente('src/routes/trips.js');
  assert.ok(/INSERT INTO stops\([^)]*categoria_spesa/.test(src), 'la sosta nuova non salva il tipo di spesa');
  assert.ok(/UPDATE stops SET[^`]*categoria_spesa=/.test(src), 'la sosta modificata non salva il tipo di spesa');
  assert.ok(/categoriaDellaSosta\(/.test(src), 'syncSostaSpesa non passa dalla regola');
});

test('la colonna nasce vuota, e vuota vuol dire «decidi tu»', () => {
  const db = sorgente('src/lib/db.js');
  assert.ok(/ALTER TABLE stops ADD COLUMN IF NOT EXISTS categoria_spesa TEXT;/.test(db),
    'manca la colonna, o nasce con un valore che non e\u2019 «decidi tu»');
});

test('la scheda della sosta chiede il tipo di spesa', () => {
  const i = app.indexOf('id="riga-costo"');
  const j = app.indexOf('Numero park4night', i);
  assert.ok(i > 0 && j > i, 'il riquadro del costo non si trova piu\u2019');
  const pezzo = app.slice(i, j);
  assert.ok(/name="categoria_spesa"/.test(pezzo), 'manca la tendina del tipo di spesa');
  assert.ok(!/Nuova tipologia/.test(pezzo),
    'la tipologia nuova si crea dove si scrivono le spese, non qui');
});
