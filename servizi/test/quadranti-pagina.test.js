// I tre quadranti del primo schermo.
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// Si apre l'app in camper, in piazzola, spesso al buio, per sapere come si
// sta messi. Fino a oggi il primo schermo di un telefono era preso da un
// manometro solo -- la Bluetti -- e le Ective, che fanno camminare il
// camper, stavano sotto la piega.
//
// Qui si prova quel che si puo' sbagliare senza accorgersene: un'ora che
// ripiega in silenzio su un altro conto, uno zero disegnato dove non si sa
// niente, un quadrante che sparisce proprio quando la riserva serve.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frazioneFlusso, FONDO_SCALA_W } from '../public/quadrante.js';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

// Il corpo di `vistaAdesso`, dalla sua intestazione alla graffa a colonna
// zero che la chiude. Prima questa fetta finiva su `function barraCarica`:
// la barra e' sparita il 21/12/2026 e la fetta si allargava a mezzo file.
const vistaAdesso = () => {
  const i = app.indexOf('function vistaAdesso() {');
  assert.ok(i > -1, 'vistaAdesso non si trova piu’');
  return app.slice(i, app.indexOf('\n}', i));
};

// Una funzione di livello superiore estratta dal sorgente della pagina ed
// eseguita qui, con le sue dipendenze iniettate. La pagina non si puo'
// importare -- tocca il `document` appena caricata -- ma le sue funzioni
// pure si possono provare una per una.
const presaDalSorgente = (nome, appoggi = {}) => {
  const i = app.indexOf(`function ${nome}(`);
  assert.ok(i > -1, `in app.js non c'e' ${nome}`);
  const j = app.indexOf('\n}', i);
  assert.ok(j > -1, `${nome} non finisce con una graffa a colonna zero`);
  const nomi = Object.keys(appoggi);
  return new Function(...nomi, `${app.slice(i, j + 2)}\nreturn ${nome};`)(...nomi.map(n => appoggi[n]));
};

const esc = s => String(s ?? '');
const dilloInOre = ore => (ore < 1 ? `${Math.round(ore * 60)} min`
  : ore < 10 ? `${Math.floor(ore)} h ${Math.round((ore - Math.floor(ore)) * 60)} min` : `${Math.round(ore)} ore`);
const ore = () => presaDalSorgente('oreSotto', { esc, dilloInOre });
const quadrante = () => presaDalSorgente('quadranteFlusso', { esc, frazioneFlusso, FONDO_SCALA_W });

test('le ore si leggono dal conto che le porta', () => {
  assert.match(ore()({ valore: 5.17, unita: 'h', base: 'misurato' }), /5 h/);
});

test('ore che mancano: una parola che dice perché, non un trattino muto', () => {
  // **E non un ripiego silenzioso sull'altro conto.** Delle due ore della
  // Bluetti si prende la misurata, perche' e' l'unico tipo che esiste anche
  // per le Ective: due numeri letti insieme a colpo d'occhio devono essere
  // ricavati allo stesso modo. Ripiegare sull'altra darebbe un numero
  // diverso senza avvertire.
  const detto = ore()({ valore: null, unita: 'h', base: 'incompleto', mancano: ['i watt in uscita'] });
  assert.ok(detto && detto.trim() && !/^—$/.test(detto.trim()), 'non dice perche');
  assert.match(detto, /watt|manca/i);
});

test('il quadrante del flusso mette lo zero al centro', () => {
  const q = quadrante();
  assert.notEqual(q({ watt: 0 }), q({ watt: 500 }));
  assert.notEqual(q({ watt: -500 }), q({ watt: 500 }));
});

test('senza netto il quadrante dice che non si sa, e non disegna uno zero', () => {
  // Review Focus 1: Bluetti del tutto muta. Un quadrante fermo al centro
  // direbbe «non sta succedendo niente», che e' un'altra cosa.
  const fuori = quadrante()({ watt: null });
  assert.ok(fuori.includes('<svg'), 'il quadrante sparisce invece di dire «non so»');
  assert.doesNotMatch(fuori, />\s*0\s*</, 'disegna uno zero su un «non so»');
  assert.match(fuori, /—|non si sa/);
});

test('i tre quadranti vengono prima di tutto il resto, nella vista Adesso', () => {
  const v = vistaAdesso();
  const q = v.indexOf('quadranteFlusso(');
  assert.ok(q > -1, 'il quadrante del flusso non e in vistaAdesso');
  assert.ok(q < v.indexOf('vistaFlusso()'), 'il flusso non sta sul primo schermo');
});

test('le ore di tutte e due le riserve stanno sul primo schermo', () => {
  const v = vistaAdesso();
  assert.match(v, /tempo_residuo_bluetti_misurato/);
  assert.match(v, /tempo_residuo_ective/);
  assert.doesNotMatch(v, /tempo_residuo_bluetti[^_]/,
    'il primo schermo usa anche l’altra ora della Bluetti: due numeri ricavati in modi diversi');
});

test('il conto alla rovescia non sta più appeso a un manometro', () => {
  const man = app.slice(app.indexOf('function manometro'), app.indexOf('function rigaConto'));
  assert.doesNotMatch(man, /id="conto"/);
  const testata = app.slice(app.indexOf('function guscio'), app.indexOf('function guscio') + 900);
  assert.match(testata, /id="conto"/, 'il conto alla rovescia non e finito nella testata');
});

test('la carica delle Ective non si mostra nuda quando mezzo pacco tace', () => {
  // `carica_pacco` e' una media semplice: con una batteria sola viva e' la
  // percentuale di quella. Il numero si mostra -- e' l'unico che c'e' -- ma
  // l'avviso che lo qualifica deve salire accanto al quadrante, adesso che
  // e' la seconda cosa piu' grande dello schermo.
  const v = vistaAdesso();
  const i = v.indexOf('carica_pacco');
  assert.ok(i > -1, 'il quadrante delle Ective non usa carica_pacco');
  assert.match(v.slice(i, i + 900), /avviso/, 'la carica del pacco si mostra senza il suo avviso');
});
