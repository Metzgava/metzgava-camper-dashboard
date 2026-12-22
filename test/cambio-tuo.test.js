// Il cambio tuo: quello a cui hai comprato i contanti.
//
// Disegno: docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md
//
// Comprate le sterline in contanti, il cambio del viaggio e' quello: la Banca
// Centrale Europea non c'entra piu'. E i numeri devono dire da dove vengono -
// un euro calcolato col cambio della BCE e uno calcolato col tuo si
// assomigliano troppo per lasciarli indistinguibili.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cambioPerSpesa } from '../src/lib/cambi.js';

const db = readFileSync('src/lib/db.js', 'utf8');
const app = readFileSync('public/app.js', 'utf8');
const tuo = { valuta: 'GBP', cambio: 1.16, data: '2027-04-14' };

test('le colonne esistono', () => {
  for (const c of ['cambio_mio NUMERIC', 'cambio_mio_valuta TEXT', 'cambio_mio_data DATE'])
    assert.ok(db.includes(`ALTER TABLE trips ADD COLUMN IF NOT EXISTS ${c}`), `manca ${c}`);
});

test('il cambio del viaggio batte la BCE', async () => {
  const c = await cambioPerSpesa({ currency: 'GBP', date: '2027-05-12', cambioViaggio: tuo });
  assert.equal(c.rate, 1.16);
  assert.equal(c.fonte, 'tuo');
});

// Quello scritto sulla singola spesa e' ancora piu' specifico: un biglietto
// pagato con la carta ha il cambio della carta, non quello del contante.
test('il cambio scritto sulla spesa batte quello del viaggio', async () => {
  const c = await cambioPerSpesa({ currency: 'GBP', rate: 1.21, date: null, cambioViaggio: tuo });
  assert.equal(c.rate, 1.21);
  assert.equal(c.fonte, 'mano');
});

// «1,16» da' NaN a Number(): senza `num` il cambio verrebbe buttato in
// silenzio e i conti tornerebbero alla BCE senza dirlo.
test('il cambio scritto con la virgola vale', async () => {
  const c = await cambioPerSpesa({ currency: 'GBP', date: null, cambioViaggio: { ...tuo, cambio: '1,16' } });
  assert.equal(c.rate, 1.16);
  assert.equal(c.fonte, 'tuo');
});

test('un cambio tuo di un\u2019altra valuta non si applica', async () => {
  const c = await cambioPerSpesa({ currency: 'CHF', date: null, cambioViaggio: tuo });
  assert.notEqual(c.fonte, 'tuo');
});

// Un cambio tuo a zero, o vuoto, non e' un cambio: e' un campo non compilato.
test('un cambio tuo vuoto o a zero non si applica', async () => {
  for (const v of [null, '', 0, '0']) {
    const c = await cambioPerSpesa({ currency: 'GBP', date: null, cambioViaggio: { ...tuo, cambio: v } });
    assert.notEqual(c.fonte, 'tuo', `cambio ${JSON.stringify(v)}`);
  }
});

test('in euro non si converte niente', async () => {
  const c = await cambioPerSpesa({ currency: 'EUR', cambioViaggio: tuo });
  assert.deepEqual({ currency: c.currency, rate: c.rate }, { currency: 'EUR', rate: 1 });
});

test('la scheda del viaggio ha il campo, e il numero dice da dove viene', () => {
  assert.match(app, /name="cambio_mio"/);
  // La tendina delle valute la disegna scegliValuta(), che il name lo mette
  // lei: cercarlo nel sorgente cercherebbe una cosa che non c'e' scritta.
  assert.match(app, /scegliValuta\('cambio_mio_valuta'/);
  assert.match(app, /name="cambio_mio_data"/);
  assert.match(app, /cambio tuo del/, 'accanto ai numeri non si dice di chi e\u2019 il cambio');
});

// Revisione finale del 22/12/2026, rilievo I2. La tendina delle valute nasce
// su Euro, quindi chi scrive «1,16» senza accorgersi di cambiarla salvava
// «1 EUR = 1,16 €»: un cambio che non si applica mai a niente, perche' i conti
// in euro non passano da nessun cambio. Il server adesso lo rifiuta - ma
// rifiutandolo cancella quello buono, quindi la tendina del cambio non deve
// nemmeno poter proporre l'euro.
test('la tendina del cambio non propone l\u2019euro', () => {
  const i = app.indexOf("scegliValuta('cambio_mio_valuta'");
  assert.notEqual(i, -1, 'il campo del cambio non c\u2019e\u2019 piu\u2019');
  assert.ok(/scegliValuta\('cambio_mio_valuta', [^)]*, *\{ *senzaEuro: *true/.test(app.slice(i, i + 200)),
    'la tendina nasce su Euro: «1 euro = 1,16 euro» si scrive per sbaglio e cancella il cambio buono');
  const s = app.indexOf('const scegliValuta');
  assert.ok(/senzaEuro/.test(app.slice(s, s + 500)), 'scegliValuta non sa togliere l\u2019euro');
});
