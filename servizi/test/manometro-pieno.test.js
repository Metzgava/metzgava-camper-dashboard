// «Ferma» su una batteria piena e' un'informazione sprecata.
//
// Chiesto il 31/12/2026: il manometro della Bluetti diceva «ferma, negli
// ultimi 7 h» mentre in camper si stavano caricando le Ective. La riga era
// **vera** -- guarda la percentuale di carica, e al 100% quella non si muove
// -- ma si legge come «non sta succedendo niente» proprio mentre succede
// qualcosa, e manda a cercare un guasto che non c'e'.
//
// Al pieno la tendenza non ha niente da dire: una batteria al 100% non sale.
// Quel che conta li' e' un'altra cosa -- che sia piena, e se le stia passando
// corrente attraverso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const PIENA_PCT = Number((app.match(/const PIENA_PCT = (\d+)/) || [])[1]);

const presa = (nome, appoggi = {}) => {
  const i = app.indexOf(`function ${nome}(`);
  assert.ok(i > -1, `in app.js non c'e' ${nome}`);
  const j = app.indexOf('\n}', i);
  const nomi = Object.keys(appoggi);
  return new Function(...nomi, `${app.slice(i, j + 2)}\nreturn ${nome};`)(...nomi.map(n => appoggi[n]));
};

// Il quadrante disegna un arco: gli servono anche le due funzioni di
// geometria che stanno fuori dalla sua definizione.
const ANG = p => 180 - 1.8 * Math.max(0, Math.min(100, p));
const PT = (cx, cy, r, g) => [cx + r * Math.cos(g * Math.PI / 180), cy - r * Math.sin(g * Math.PI / 180)];

const quadrante = (opzioni) => presa('manometro', {
  esc,
  num: (n, d = 0) => Number(n).toFixed(d),
  dilloInOre: o => `${Math.round(o)} h`,
  PIENA_PCT, ANG, PT, VERSO_W: 5,
})(opzioni);

const FERMA = { verso: 'fermo', finestra_ore: 7, ritmo: 0.1 };

// **Si cerca la riga nuova, non la parola.** «piena» compare gia' nella frase
// della salita («se continua cosi', piena fra 2 h»): cercarla e basta
// darebbe per buono un quadrante che non e' cambiato.
const DICE_PIENA = /class="perche">piena/;

test('la soglia del pieno sta nel sorgente', () => {
  assert.ok(PIENA_PCT >= 95 && PIENA_PCT <= 100, `soglia strana: ${PIENA_PCT}`);
});

test('al pieno dice piena, non ferma', () => {
  const v = quadrante({ pct: 100, nome: 'Bluetti', tendenza: FERMA });
  assert.match(v, DICE_PIENA, v);
  assert.doesNotMatch(v, /ferma, negli ultimi/i,
    'al 100% la tendenza non ha niente da dire: non e’ una notizia');
});

test('e se le entra corrente lo dice', () => {
  // E’ l’unica cosa che quel riquadro non stava dicendo: piena **e**
  // attaccata, cioe’ la corrente passa senza toccare la batteria.
  const v = quadrante({ pct: 100, nome: 'Bluetti', tendenza: FERMA, carica: true });
  assert.match(v, /class="perche">piena[^<]*corrente/, v);
});

test('ferma a mezza carica resta ferma', () => {
  // Il caso utile non si tocca: li’ «ferma» vuol dire davvero che non
  // succede niente, ed e’ quel che si vuole sapere.
  const v = quadrante({ pct: 54, nome: 'Bluetti', tendenza: FERMA });
  assert.match(v, /ferma, negli ultimi/i, v);
  assert.doesNotMatch(v, DICE_PIENA);
});

test('che sale o scende lo dice come prima', () => {
  const sale = quadrante({ pct: 100, nome: 'Ective',
    tendenza: { verso: 'sale', ritmo: 3.2, ore_alla_meta: 2, finestra_ore: 4 } });
  assert.match(sale, /se continua cos/i, sale);
  assert.doesNotMatch(sale, DICE_PIENA,
    'una lettura in salita e’ una notizia, anche a ridosso del pieno');
});

test('senza percentuale non si inventa il pieno', () => {
  const v = quadrante({ pct: null, nome: 'Bluetti', tendenza: FERMA });
  assert.doesNotMatch(v, DICE_PIENA);
});

test('una lettura vecchia continua a vincere su tutto', () => {
  // La regola del quadrante: se quel che mostra e’ vecchio, lo dice e basta.
  const v = quadrante({ pct: 100, nome: 'Bluetti', tendenza: FERMA, eta: '3 ore' });
  assert.match(v, /non e&rsquo; di adesso|non e’ di adesso/, v);
  assert.doesNotMatch(v, DICE_PIENA);
});
