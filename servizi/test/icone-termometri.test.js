// Tre termometri, tre posti: dentro, fuori, nel freezer.
//
// In elenco stanno uno sotto l'altro con tre nomi che cominciano uguale --
// «bait interno», «bait esterno», «bait freezer» -- e per sapere quale si sta
// guardando bisogna leggere la parola finale di ognuno. Un'icona davanti si
// legge prima del nome, e a colpo d'occhio dice qual e' quale.
//
// **L'icona si deduce dal nome, e il nome lo decidi tu** nel `config.json`
// della scatoletta: e' li' che si chiamano, ed e' giusto che resti un posto
// solo. Quindi: nessuna tabella di indirizzi qui, e nessuna invenzione -- un
// nome che non si riconosce prende il termometro generico, che non afferma
// niente. L'alternativa (indovinare «interno» per esclusione) scriverebbe
// «dentro» accanto a un sensore che sta chissa' dove.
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
const icona = presaDalSorgente('iconaTermometro');

const DENTRO = '\u{1F690}';           // camper: la cellula
const FUORI = '\u{1F333}';            // albero: la piazzola
const FREDDO = '\u{2744}\u{FE0F}';    // fiocco
const GENERICO = '\u{1F321}\u{FE0F}'; // termometro: non dice dove

test('i tre termometri del camper prendono tre icone diverse', () => {
  assert.equal(icona('bait interno'), DENTRO);
  assert.equal(icona('bait esterno'), FUORI);
  assert.equal(icona('bait freezer'), FREDDO);
  assert.equal(new Set(['bait interno', 'bait esterno', 'bait freezer'].map(icona)).size, 3);
});

test('«bait tetto» resta fuori anche col nome vecchio', () => {
  // Il sensore di fuori si e' chiamato «bait tetto» fino al 30/12/2026. Il
  // nome vive nel `config.json` della scatoletta e cambia quando si riesce a
  // metterci le mani: fino ad allora, e in ogni istantanea gia' in archivio,
  // in pagina si legge ancora quello.
  assert.equal(icona('bait tetto'), FUORI);
});

test('un nome che non si riconosce non prende un posto a caso', () => {
  // Il verso rassicurante e' il piu' pericoloso: un letto accanto a un
  // sensore appeso al gancio del traino direbbe una cosa falsa, e nessuno
  // andrebbe a controllare.
  assert.equal(icona('bait garage'), GENERICO);
  assert.equal(icona('termometro 3'), GENERICO);
  assert.equal(icona(''), GENERICO);
  assert.equal(icona(null), GENERICO);
  assert.equal(icona(undefined), GENERICO);
});

test('le maiuscole e gli accenti non contano', () => {
  assert.equal(icona('Bait Esterno'), FUORI);
  assert.equal(icona('  FREEZER  '), FREDDO);
  assert.equal(icona('cellula'), DENTRO);
});

test('il freddo vince sul posto', () => {
  // «freezer interno» e' il freezer, non la cellula.
  assert.equal(icona('freezer interno'), FREDDO);
  assert.equal(icona('frigo di dentro'), FREDDO);
});

test('fuori si dice in piu’ modi', () => {
  for (const n of ['bait esterno', 'bait tetto', 'sensore fuori', 'termometro esterno'])
    assert.equal(icona(n), FUORI, n);
});

test('dentro si dice in piu’ modi', () => {
  for (const n of ['bait interno', 'cellula', 'dentro al camper', 'interno camper'])
    assert.equal(icona(n), DENTRO, n);
});

test('il riquadro Temperature la usa davvero', () => {
  // Una funzione perfetta e scollegata e' il difetto piu' facile da scrivere
  // e il piu' difficile da vedere.
  const i = app.indexOf('function vistaTemperature');
  assert.ok(i > -1);
  const vista = app.slice(i, app.indexOf('\n}\n', i));
  assert.match(vista, /iconaTermometro\(/,
    'l’icona non compare nel riquadro: in elenco restano tre nomi quasi uguali');
});
