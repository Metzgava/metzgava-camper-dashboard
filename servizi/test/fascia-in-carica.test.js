// La fascia «In carica»: da dove arriva quel che entra, e come si sa.
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// Le due riserve non sanno le stesse cose, e la fascia non deve far finta di
// si'. Sulla Bluetti la 220 e la continua sono **misurate**. Sulle Ective il
// sole e l'alternatore sono misurati, ma la 220 e' un **residuo**: si ricava
// per differenza da quel che entra, e un caricatore da 50 W mentre i consumi
// ne prendono 100 da li' non si vede.
//
// Per questo `rete_w` a `null` non e' zero. Zero direbbe «la 220 l'abbiamo
// esclusa»; `null` dice «la differenza non si puo' fare». Scriverli uguali
// e' il difetto che questa prova esiste per impedire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

const presaDalSorgente = (nome, appoggi = {}) => {
  const i = app.indexOf(`function ${nome}(`);
  assert.ok(i > -1, `in app.js non c'e' ${nome}`);
  const j = app.indexOf('\n}', i);
  const nomi = Object.keys(appoggi);
  return new Function(...nomi, `${app.slice(i, j + 2)}\nreturn ${nome};`)(...nomi.map(n => appoggi[n]));
};
const esc = s => String(s ?? '');
const bollo = b => `<span class="bollo ${b}">${b}</span>`;
const fascia = () => presaDalSorgente('fasciaInCarica', { esc, bollo });

test('una riserva che non carica lo dice, invece di sparire', () => {
  // Una riga che va e viene costringe a ricordarsi che cosa c'era.
  const fuori = fascia()({ fonti_ective: { valore: 0, sole_w: 0, motore_w: 0, rete_w: null } }, null, {});
  assert.match(fuori, /Ective/);
  assert.match(fuori, /non sta caricando|niente entra/i);
});

test('la 220 delle Ective porta il bollo che dice che è un residuo', () => {
  const fuori = fascia()({ fonti_ective: { valore: 199, sole_w: 0, motore_w: 0, rete_w: 199 } }, null, {});
  assert.match(fuori, /differenza/i);
});

test('rete_w ignoto non diventa «0 W dalla 220»', () => {
  // Review Focus 2.
  const fuori = fascia()({ fonti_ective: { valore: 210, sole_w: 210, motore_w: 0, rete_w: null } }, null, {});
  assert.doesNotMatch(fuori, /0 W dalla 220/);
});

test('sole e alternatore si scrivono misurati, non dedotti', () => {
  const fuori = fascia()({ fonti_ective: { valore: 690, sole_w: 210, motore_w: 480, rete_w: 0 } }, null, {});
  assert.match(fuori, /210/);
  assert.match(fuori, /480/);
});

test('«piena fra» sta nella fascia, non più su una barra', () => {
  const fuori = fascia()({ alla_piena: { valore: 3, unita: 'h', base: 'misurato', detto: '3 h' },
    ingresso: { valore: 600, rete_w: 600, continua_w: 0 }, fonti_ective: { valore: 0 } },
    { rete_w: 600, fotovoltaico_w: 0 }, {});
  assert.match(fuori, /piena/i);
  assert.match(fuori, /3 h/);
});

test('la barra della carica non c’è più, e le due animazioni stanno sopra la fascia', () => {
  const v = app.slice(app.indexOf('function vistaAdesso'), app.indexOf('function barraCarica') > -1
    ? app.indexOf('function barraCarica') : app.indexOf('function vistaFlusso'));
  assert.doesNotMatch(v, /barraCarica\(\)/, 'la barra della carica e ancora li');
  assert.ok(v.indexOf('vistaFlusso()') > -1 && v.indexOf('vistaFlussoBluetti()') > -1,
    'le animazioni non sono due');
  assert.ok(v.indexOf('vistaFlussoBluetti()') < v.indexOf('fasciaInCarica('),
    'la fascia non sta sotto le animazioni');
});

test('le animazioni stanno subito sotto i quadranti, non in fondo alla pagina', () => {
  const v = app.slice(app.indexOf('function vistaAdesso'), app.indexOf('function vistaFlusso'));
  assert.ok(v.indexOf('vistaFlusso()') < v.indexOf('vistaTemperature()'),
    'le animazioni sono finite dopo le temperature');
});

test('un’animazione senza dati lascia una riga che dice perché, non un buco', () => {
  for (const nome of ['vistaFlusso', 'vistaFlussoBluetti']) {
    const i = app.indexOf(`function ${nome}(`);
    const v = app.slice(i, app.indexOf('\n}', i));
    assert.doesNotMatch(v, /\n  if \([^)]*\) return '';/,
      `${nome} sparisce in silenzio quando non ha dati`);
  }
});

test('le fonti che producono senza caricare non si scrivono sotto «In carica»', () => {
  // Visto dal proprietario il 21/12/2026: i pannelli davano 14 W e la fascia
  // li elencava come carica, mentre l'animazione -- che ha ragione -- non
  // mostrava niente.
  //
  // `sole_w` e' quanto **producono** i pannelli; `valore` e' quanto **entra
  // nel pacco**. Quando il pacco e' pieno, o si sta scaricando, quella
  // corrente va ai consumi del camper: scriverla sotto «In carica» dice che
  // le batterie si stanno riempiendo mentre si svuotano, ed e' l'errore nel
  // verso che tranquillizza.
  const fuori = fascia()({ fonti_ective: { valore: 0, detto: 'niente entra',
    sole_w: 14, motore_w: 0, rete_w: null } }, null, {});
  assert.doesNotMatch(fuori, /dal sole/i,
    'i pannelli sono elencati come carica mentre nel pacco non entra niente');
  assert.match(fuori, /non sta caricando|niente entra/i);
});

test('ma i watt che producono si dicono lo stesso, e si dice dove vanno', () => {
  // Il numero e' vero: sparirlo del tutto lascerebbe chi guarda a chiedersi
  // se i pannelli siano rotti. Va detto che non sta caricando **e** che quei
  // watt stanno andando da un'altra parte.
  const fuori = fascia()({ fonti_ective: { valore: 0, sole_w: 14, motore_w: 0, rete_w: null } },
    null, {});
  assert.match(fuori, /14/, 'i watt dei pannelli sono spariti del tutto');
  assert.match(fuori, /consumi/i, 'non si dice dove stanno andando');
});
