// Quanto dura la Bluetti, sulla media misurata e non sull'istante.
//
// Piano: docs/superpowers/plans/2026-11-28-bluetti-via-bluetooth.md
//
// La lezione è del 21/11/2026 e vale identica qui: fino a quel giorno la
// durata delle Ective divideva i Wh residui per i watt **letti in quel
// momento**. Aperta la pagina mentre parte il compressore del frigo,
// l'autonomia crollava a poche ore; un minuto dopo, a frigo spento, diceva
// quaranta. Nessuno dei due è sbagliato come misura, e tutti e due sono
// inutili come durata.
//
// Con la Bluetti è peggio, perché il carico è la Truma: accesa 1800 W,
// spenta zero, e a sentire l'istante l'autonomia salta fra una e dieci ore.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { consumoRecenteDiUno } from '../src/lib/consumo.js';

const T0 = new Date('2026-12-02T10:00:00Z');
const FINESTRA = { da: T0, a: new Date(T0.getTime() + 120 * 60000), apparecchio: 'bt', grandezza: 'bt_esce_w' };

// Letture ogni due minuti per due ore, come le manda la scatoletta.
const letture = valoreDi => Array.from({ length: 60 }, (_, i) => ({
  quando: new Date(T0.getTime() + i * 2 * 60000),
  apparecchio: 'bt', grandezza: 'bt_esce_w', valore: valoreDi(i),
}));

test('la media sta fra i due estremi, non su uno dei due', () => {
  // La Truma accesa e spenta a metà: 1800 e 0. L'istante direbbe una delle
  // due, e tutte e due sarebbero bugie sulla durata.
  const r = consumoRecenteDiUno(letture(i => (i % 2 ? 1800 : 0)), FINESTRA);
  assert.ok(r.watt > 0 && r.watt < 1800, `media: ${r.watt}`);
});

test('si media sui soli intervalli in cui qualcosa usciva', () => {
  // Stessa regola del pacco: contare come zero gli intervalli in cui non
  // esce niente allungherebbe la durata, e il vincolo di casa è **mai una
  // durata più lunga del vero**.
  const r = consumoRecenteDiUno(letture(i => (i < 30 ? 900 : 0)), FINESTRA);
  assert.ok(Math.abs(r.watt - 900) < 50, `media: ${r.watt}`);
});

test('con pochi campioni non si dà una media', () => {
  // Tre letture non sono una media: chi chiama ricade sull'istante e lo
  // dichiara.
  const poche = letture(() => 500).slice(0, 3);
  assert.equal(consumoRecenteDiUno(poche, FINESTRA).watt, null);
});

test('con una finestra scoperta a metà non si dà una media', () => {
  // La scatoletta può aver taciuto: una finestra con un buco non è
  // affidabile qualunque cosa ci fosse dentro.
  const mezze = letture(() => 500).slice(0, 12);  // soltanto i primi 24 minuti
  const r = consumoRecenteDiUno(mezze, FINESTRA);
  assert.ok(r.copertura < 0.5, `copertura: ${r.copertura}`);
  assert.equal(r.watt, null);
});

test('se non esce mai niente non c’è una velocità da misurare', () => {
  // Zero non è una velocità di svuotamento: dividere per zero darebbe
  // un'autonomia infinita, cioè la bugia più grossa possibile.
  assert.equal(consumoRecenteDiUno(letture(() => 0), FINESTRA).watt, null);
});

test('le letture di un altro apparecchio non entrano nel conto', () => {
  const altre = letture(() => 900).map(r => ({ ...r, apparecchio: 'ective-1' }));
  assert.equal(consumoRecenteDiUno(altre, FINESTRA).watt, null);
});

test('le letture di un’altra grandezza non entrano nel conto', () => {
  // `bt_entra_w` è quel che entra: contarlo come uscita raddoppierebbe il
  // consumo e dimezzerebbe la durata.
  const altre = letture(() => 900).map(r => ({ ...r, grandezza: 'bt_entra_w' }));
  assert.equal(consumoRecenteDiUno(altre, FINESTRA).watt, null);
});

test('la finestra si può raccontare: dice su quanto è fatta la media', () => {
  // La frase in pagina deve corrispondere al conto. Dire «media delle ultime
  // due ore» quando la media è su dieci minuti di erogazione sarebbe una
  // spiegazione che non corrisponde.
  const r = consumoRecenteDiUno(letture(i => (i < 15 ? 900 : 0)), FINESTRA);
  assert.equal(r.finestra_minuti, 120);
  assert.ok(r.in_scarica_minuti > 0 && r.in_scarica_minuti < 120,
    `in scarica: ${r.in_scarica_minuti}`);
});

test('niente letture, niente numeri inventati', () => {
  const r = consumoRecenteDiUno([], FINESTRA);
  assert.equal(r.watt, null);
  assert.equal(r.campioni, 0);
});

test('in pagina le due durate si distinguono, e non sono due risposte alla stessa domanda', () => {
  // «Col consumo di adesso» e «sulla media misurata» rispondono a due
  // domande diverse: quanto dura se resta così, e quanto dura al ritmo vero
  // delle ultime due ore. Con la Truma di mezzo la differenza è enorme.
  // Scritte con lo stesso nome sarebbero il divieto della casa: due risposte
  // alla stessa domanda senza dire quale è quale.
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /tempo_residuo_bluetti_misurato/,
    'la durata sulla media misurata non si vede in pagina');
  assert.match(app, /col consumo di adesso/i);
  assert.match(app, /sulla media misurata/i);
});
