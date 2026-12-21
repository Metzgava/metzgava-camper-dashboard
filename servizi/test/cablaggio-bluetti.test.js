// In continua, sulla Bluetti, che cosa entra: lo dice il cablaggio.
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// Il Charger del motore entra nella Bluetti dalla porta della continua, la
// stessa a cui si attaccherebbero dei pannelli. Fino a oggi la pagina, i
// conti e la figura dicevano tutti e tre che i due non si distinguono -- e
// sul camper del proprietario e' falso: alla Bluetti i pannelli non
// arrivano. Dire «non lo so» di una cosa che si sa e' un difetto, non una
// prudenza.
//
// Ma vale solo quando il cablaggio e' **dichiarato**. Se il dato manca, non
// si sa, e allora si torna a dire che i due non si distinguono: e' il caso
// in cui la prudenza e' vera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { archivio } from './aiuto/archivio-finto.js';

const { ramiDellaBluetti } = await import('../src/lib/flusso.js');
const { tuttiIConti } = await import('../src/lib/conti.js');

const BLUETTI_B = { sn: 'EL300', nome: 'Elite 300', carica: 72,
  fotovoltaico_w: 340, rete_w: 0, uscita_ac_w: 0, uscita_dc_w: 0 };
const inContinua = rami => rami.entrata.rami.find(r => r.id === 'fotovoltaico' || r.id === 'continua');

test('senza pannelli sulla Bluetti, il ramo in continua si chiama Charger', () => {
  const r = inContinua(ramiDellaBluetti(BLUETTI_B, null, { pannelliSuBluetti: 0 }));
  assert.match(r.nome, /Charger/);
  assert.doesNotMatch(r.nome, /Fotovoltaico/);
});

test('coi pannelli collegati, il ramo dice che i due non si distinguono', () => {
  const r = inContinua(ramiDellaBluetti(BLUETTI_B, null, { pannelliSuBluetti: 1 }));
  assert.match(r.nome, /[Ss]ole|Fotovoltaico/);
  assert.match(r.nome, /Charger/);
});

test('cablaggio non dichiarato: si torna a dire che non si distinguono', () => {
  // **Il caso che la prudenza serve davvero.** Un dato che manca non e' un
  // «no»: chiamarlo Charger qui vorrebbe dire affermare un cablaggio che
  // nessuno ha dichiarato, che e' lo stesso errore al contrario.
  const r = inContinua(ramiDellaBluetti(BLUETTI_B, null, {}));
  assert.match(r.nome, /Charger/);
  assert.match(r.nome, /[Ss]ole|Fotovoltaico/);
});

const RIGHE_BASE = [
  { chiave: 'bluetti_wh', valore: 2764, unita: 'Wh', nota: '', misurato: true },
  { chiave: 'ective_v', valore: 12.8, unita: 'V', nota: '', misurato: true },
];
const contiCon = async pannelli => {
  archivio([
    ['FROM impianto', pannelli == null ? RIGHE_BASE
      : [...RIGHE_BASE, { chiave: 'pannelli_su_bluetti', valore: pannelli, unita: 'sì/no', nota: '', misurato: false }]],
    ['FROM istantanee', []],
    ['FROM misure', []],
  ]);
  return tuttiIConti({ apparecchi: [BLUETTI_B] });
};

test('la frase dei conti segue lo stesso dato', async () => {
  const c = await contiCon(0);
  assert.match(c.ingresso.perche, /Charger/);
});

test('e torna prudente quando il dato non c’è', async () => {
  const c = await contiCon(null);
  assert.doesNotMatch(c.ingresso.perche, /dal Charger/);
});

test('la pagina non scrive più quella frase incondizionatamente', () => {
  // Il piano chiedeva di cancellarla. Il disegno dice un'altra cosa, e ha
  // ragione: la frase **resta vera** il giorno che un pannello venisse
  // collegato. Quel che non deve piu' succedere e' che la pagina la dica
  // sempre, anche quando il cablaggio dichiarato la smentisce.
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const i = app.indexOf('stessa porta');
  assert.ok(i > -1, 'la frase e sparita del tutto: cosi non e piu vera quando i pannelli ci sono');
  // La frase vive nella fascia «In carica», ed e' appesa a `soloCharger` --
  // il parametro che la fascia riceve. Che quel parametro venga dal dato
  // dichiarato lo controlla l'asserzione dopo: sono due anelli della stessa
  // catena, e se si rompe uno dei due la pagina torna a dire sempre la
  // stessa cosa.
  assert.match(app.slice(Math.max(0, i - 700), i), /soloCharger/,
    'la frase non e legata al cablaggio: la pagina la dice comunque');
  assert.match(app, /fasciaInCarica\([^)]*pannelli_su_bluetti/,
    'alla fascia non arriva il cablaggio dichiarato');
});
