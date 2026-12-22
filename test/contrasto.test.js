// Lettere e sfondi che si leggono, col numero che lo dimostra.
//
// Disegno: docs/superpowers/specs/2026-12-22-maturita-spunta-e-contrasto-design.md
//
// **Chiesto dal proprietario il 22/12/2026**: «contrasta bene lettere e sfondi
// che si leggano bene». Un colore «si legge» o «non si legge» non e' un parere:
// e' un rapporto fra due luminanze, e le WCAG chiedono 4,5:1 per il testo. Il
// giorno della richiesta l'etichetta «bozza» stava a 2,63 e un filtro spento a
// 2,83 -- perche' l'opacita' sbiadisce insieme le lettere e il fondo, e nessuno
// dei due resta leggibile.
//
// Qui dentro ci sono anche coppie che **passano**, col loro numero: servono a
// non perderle. Il bianco sul rosso sta a 4,83 e il filtro acceso a 4,67, e
// sono quelle che cadono per prime alla prossima tinta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente } from './sorgente.js';

const css = sorgente('public/style.css');

// --- il conto delle WCAG -------------------------------------------------
const canale = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const rgb = hex => {
  const h = hex.trim().replace('#', '');
  const p = h.length === 3 ? [...h].map(c => c + c) : [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)];
  return p.map(x => parseInt(x, 16));
};
const luminanza = hex => { const [r, g, b] = rgb(hex); return 0.2126 * canale(r) + 0.7152 * canale(g) + 0.0722 * canale(b); };
const contrasto = (a, b) => {
  const [x, y] = [luminanza(a), luminanza(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
};
// `color-mix(in srgb, X p%, transparent)` steso su un fondo: la trasparenza
// lascia passare quello che sta sotto.
const mescola = (sopra, sotto, perc) => {
  const [a, b] = [rgb(sopra), rgb(sotto)];
  const p = perc / 100;
  return '#' + a.map((v, i) => Math.round(v * p + b[i] * (1 - p)).toString(16).padStart(2, '0')).join('');
};

// --- la tavolozza, letta dal foglio di stile -----------------------------
const dentro = (testo, da) => {
  const i = testo.indexOf(da);
  assert.ok(i >= 0, 'non trovo il blocco ' + da);
  return testo.slice(i, testo.indexOf('}', i));
};
const leggi = blocco => Object.fromEntries(
  [...blocco.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\b/g)].map(m => [m[1], m[2]]));

const chiaro = leggi(dentro(css, ':root {'));
const scuro = { ...chiaro, ...leggi(dentro(css, '@media (prefers-color-scheme: dark) {\n  :root {')) };
const temi = { chiaro, scuro };

// --- le coppie da misurare ------------------------------------------------
// Ogni riga: [come si chiama, il testo, il fondo]. Il fondo puo' essere una
// funzione, per le tinte mescolate.
const fondiBase = ['--bg', '--surface', '--surface-2', '--accent-soft'];
const coppie = t => {
  const v = temi[t];
  const su = (nome, colore) => fondiBase.map(f => [`${nome} su ${f}`, v[colore], v[f]]);
  return [
    ...su('testo', '--text'),
    ...su('grigio', '--muted'),
    ...su('accento', '--accent'),
    ...su('avviso', '--warn-testo'),
    ...su('conferma', '--ok-testo'),
    ...su('pericolo', '--danger-testo'),
    ['bianco su --danger pieno', '#ffffff', v['--danger']],
    ['etichetta bozza', v['--warn-testo'], mescola(v['--warn'], v['--surface'], 18)],
    ['etichetta ok', t === 'chiaro' ? '#166534' : '#bbf7d0', t === 'chiaro' ? '#dcfce7' : '#14532d'],
    ['etichetta warn', t === 'chiaro' ? '#92400e' : '#fde68a', t === 'chiaro' ? '#fef3c7' : '#78350f'],
    ['etichetta neutra', v['--muted'], v['--surface-2']],
    ['filtro spento', v['--muted'], v['--surface-2']],
    ['filtro acceso', v['--accent'], v['--accent-soft']],
    ['stelle', v['--warn-testo'], v['--surface']],
    // Il riquadro acceso: la sfumatura porta scritte bianche, e vanno misurate
    // a tutt'e due i capi. Prima il capo chiaro era --accent-2 e il bianco
    // sopra stava a 2,49: una scritta che non si leggeva, in cima alla pagina
    // del viaggio.
    ['bianco sul riquadro acceso, capo scuro', '#ffffff', v['--riquadro-acceso-da']],
    ['bianco sul riquadro acceso, capo chiaro', '#ffffff', v['--riquadro-acceso-a']],
    // Il tasto principale: nel tema scuro --accent e' chiaro, e il bianco
    // sopra stava a 1,86. Le lettere del tasto seguono il tema.
    ['tasto principale', v['--su-accento'], v['--accent']],
  ];
};

for (const t of ['chiaro', 'scuro']) {
  test(`nel tema ${t} ogni coppia di lettere e sfondo arriva a 4,5:1`, () => {
    const bocciate = coppie(t)
      .map(([nome, testo, fondo]) => [nome, contrasto(testo, fondo), testo, fondo])
      .filter(([, n]) => n < 4.5);
    assert.deepEqual(bocciate, [],
      'coppie sotto 4,5:1 (nome, rapporto, testo, fondo)');
  });
}

test('i tre colori del testo esistono nei due temi', () => {
  for (const t of ['chiaro', 'scuro'])
    for (const c of ['--warn-testo', '--ok-testo', '--danger-testo'])
      assert.ok(temi[t][c], `manca ${c} nel tema ${t}`);
});

test('nessun testo usa piu\u2019 i colori vivi', () => {
  // I colori vivi servono ai riempimenti, alle barre e ai bordi, dove un
  // rapporto di 4,5:1 non si chiede. Sulle lettere no.
  const colpevoli = [...css.matchAll(/(^|[^-\w])color:\s*var\(--(warn|ok|danger)\)/g)].map(m => m[0].trim());
  assert.deepEqual(colpevoli, [], 'i colori vivi servono ai riempimenti, non alle lettere');
});

test('il tasto principale non scrive sempre in bianco', () => {
  const i = css.indexOf('.btn.primary {');
  assert.ok(i > 0, 'il tasto principale non si trova piu\u2019');
  const regola = css.slice(i, css.indexOf('}', i));
  assert.ok(!/color:\s*#fff/.test(regola), 'scrive ancora bianco fisso');
  assert.ok(/var\(--su-accento\)/.test(regola), 'non segue il colore del tema');
  assert.notEqual(chiaro['--su-accento'], scuro['--su-accento'],
    'i due temi usano lo stesso colore: uno dei due e\u2019 sbagliato');
});

test('sul riquadro acceso nessuna scritta e\u2019 sbiadita', () => {
  // Sbiadire col bianco all'80% portava titolo e spiegazione a 4,12, e il
  // grigio --muted che ci finiva dentro a 1,17. La gerarchia la fanno il corpo
  // e il peso.
  const i = css.indexOf('.tile.accent .label');
  assert.ok(i > 0, 'le scritte del riquadro acceso non si trovano piu\u2019');
  const regola = css.slice(i, css.indexOf('}', i));
  assert.ok(!/rgba\(255,\s*255,\s*255,\s*\.?\d/.test(regola), 'il bianco e\u2019 ancora sbiadito');
  assert.ok(/\.muted/.test(regola),
    'un --muted dentro il riquadro acceso resta grigio scuro su verde');
});

test('il riquadro acceso non segue --accent', () => {
  // Nel tema scuro --accent e' un verde acqua chiaro: il bianco sopra stava a
  // 1,7. I due capi della sfumatura sono uguali nei due temi apposta.
  const i = css.indexOf('.tile.accent {');
  assert.ok(i > 0, 'il riquadro acceso non si trova piu\u2019');
  const regola = css.slice(i, css.indexOf('}', i));
  assert.ok(!/var\(--accent[-)]/.test(regola), 'la sfumatura segue ancora --accent');
  assert.ok(/--riquadro-acceso-da/.test(regola) && /--riquadro-acceso-a/.test(regola),
    'la sfumatura non usa i due colori misurati');
  assert.equal(scuro['--riquadro-acceso-da'], chiaro['--riquadro-acceso-da'],
    'il capo scuro cambia col tema');
  assert.equal(scuro['--riquadro-acceso-a'], chiaro['--riquadro-acceso-a'],
    'il capo chiaro cambia col tema');
});

test('il filtro spento non si spegne con l\u2019opacita\u2019', () => {
  // L'opacita' sbiadisce insieme le lettere e il fondo: nessuno dei due resta
  // leggibile, ed e' il motivo per cui stava a 2,83.
  const i = css.indexOf('.chip.spenta');
  assert.ok(i > 0, 'il filtro spento non si trova piu\u2019');
  const regola = css.slice(i, css.indexOf('}', i));
  assert.ok(!/opacity/.test(regola), 'il filtro spento sbiadisce ancora');
  assert.ok(/--muted/.test(regola) && /--surface-2/.test(regola),
    'il filtro spento non e\u2019 una coppia vera di colori');
});
