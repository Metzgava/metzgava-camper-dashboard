// La pagina dice quando non sa piu' niente.
//
// Il 31/12/2026 la scatoletta ha perso il Wi-Fi alle 03:04 e l'ha ripreso
// nove ore dopo. Per tutte e nove ha letto regolarmente -- 268 pacchi messi
// da parte, uno ogni due minuti -- ma al server non arrivava niente, e **la
// pagina non ha detto una parola**: mostrava i numeri delle tre di notte
// come se fossero di adesso. Il proprietario se n'e' accorto da se',
// guardandoli fermi.
//
// Le due fasce che gia' c'erano parlano **solo se la scatoletta bussa**:
// quella del codice confronta le impronte che dichiara, quella della radio
// legge il blocco `radio` che manda. Se tace del tutto non parla nessuno --
// e il silenzio totale e' il guasto piu' grosso dei tre.
//
// La misura e' l'ultima istantanea arrivata: il server la timbra con l'ora
// in cui l'ha ricevuta, quindi la sua eta' e' esattamente «da quanto non
// bussa».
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

const ADESSO = Date.parse('2026-12-31T12:04:00+01:00');  // 540 min dopo le 03:04

// La soglia si legge dal sorgente, non si ricopia: se un giorno cambia, le
// prove parlano ancora del codice vero e non di un numero di comodo.
const MUTA_MINUTI = Number((app.match(/const MUTA_MINUTI = (\d+)/) || [])[1]);
assert.ok(MUTA_MINUTI > 0, 'in app.js non c\'e\' piu\' MUTA_MINUTI');

// `fasciaMuta` si appoggia alle due funzioni qui sotto: il pattern di
// estrazione ne prende una per volta, quindi gliele si passa.
const conAppoggi = (istantanee) => presaDalSorgente('fasciaMuta', {
  dati: istantanee === null ? null : { istantanee },
  esc: s => s,
  MUTA_MINUTI,
  etaContatto: presaDalSorgente('etaContatto'),
  dettoIlSilenzio: presaDalSorgente('dettoIlSilenzio'),
});
const riga = (minutiFa, fonte = 'scatoletta') =>
  ({ apparecchio: 'x', fonte, quando: new Date(ADESSO - minutiFa * 60_000).toISOString() });

test('conta i minuti dall’ultima istantanea arrivata', () => {
  const eta = presaDalSorgente('etaContatto');
  assert.equal(eta([riga(540), riga(600)], ADESSO), 540, 'prende la piu’ recente');
  assert.equal(eta([riga(3)], ADESSO), 3);
});

test('senza istantanee non inventa un silenzio', () => {
  // Impianto nuovo, database vuoto: non e’ un guasto, e’ l’inizio.
  const eta = presaDalSorgente('etaContatto');
  assert.equal(eta([], ADESSO), null);
  assert.equal(eta(null, ADESSO), null);
  assert.equal(eta([{ apparecchio: 'x', quando: 'non una data' }], ADESSO), null);
});

test('guarda solo quel che manda la scatoletta', () => {
  // I valori messi a mano nell’impianto non dicono niente sulla sua salute.
  const eta = presaDalSorgente('etaContatto');
  assert.equal(eta([riga(1, 'impianto'), riga(500)], ADESSO), 500,
    'una riga scritta a mano fa sembrare viva una scatoletta morta');
});

test('un giro saltato non e’ un guasto', () => {
  // Bussa ogni due minuti e un giro puo’ durarne tre: sotto il quarto d’ora
  // si tace. Un avviso che lampeggia per niente insegna a ignorarlo.
  assert.equal(conAppoggi([riga(8)])(ADESSO), '');
  assert.equal(conAppoggi([riga(14)])(ADESSO), '', 'un minuto prima della soglia parla gia’');
});

test('oltre il quarto d’ora lo dichiara, e dice da quando', () => {
  const f = conAppoggi([riga(540)])(ADESSO);
  assert.match(f, /non si fa sentire/i, f);
  assert.match(f, /9 ore/, `non dice da quanto: ${f}`);
  // L'ora esatta dipende dal fuso di chi fa girare le prove: si chiede che
  // ci sia un orario, non quale.
  assert.match(f, /\b\d{1,2}:\d{2}\b/, `non dice l’ora dell’ultima notizia: ${f}`);
  assert.doesNotMatch(f, /undefined|NaN|Invalid/);
});

test('tace quando non ha mai saputo niente', () => {
  assert.equal(conAppoggi([])(ADESSO), '');
  assert.equal(conAppoggi(null)(ADESSO), '');
});

test('la fascia sta in tutte le stanze, non solo in Adesso', () => {
  // Come quella della radio: il guasto riguarda ogni numero della pagina.
  const i = app.indexOf('function guscio(');
  assert.ok(i > -1);
  const testa = app.slice(i, i + 1400);
  assert.match(testa, /fasciaMuta\(\)/, 'il guscio non la mostra');
  assert.doesNotMatch(testa, /adesso.*fasciaMuta/, 'mostrata solo in una stanza');
});

test('muta e radio non parlano sopra a vicenda', () => {
  // Se non bussa, anche quel che diceva della radio e’ vecchio: una sola voce.
  const src = app.slice(app.indexOf('function fasciaRadio('), app.indexOf('function fasciaRadio(') + 900);
  assert.match(src, /etaContatto|muta|MUTA_MINUTI/,
    'la fascia della radio non si fa da parte quando la scatoletta tace');
});
