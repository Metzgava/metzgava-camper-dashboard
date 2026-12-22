// Rinominare un viaggio non gli porta via il resto.
//
// Revisione finale del 22/12/2026, rilievo C2. Il tasto che rinomina il
// viaggio manda al server solo il titolo; quello che cambia le date manda solo
// le date. Il salvataggio scriveva ogni colonna comunque, quindi una chiave
// che non arrivava diventava NULL: il cambio delle sterline, il prezzo del
// gasolio e le note sparivano a chi aveva solo corretto il titolo. E subito
// dopo le tariffe gia' convertite venivano riscritte al cambio della BCE, coi
// totali in euro che si muovevano da soli. La direzione rassicurante: nessun
// avviso, e il numero nuovo sembra preciso quanto quello di prima.
import test from 'node:test';
import assert from 'node:assert/strict';
import { campiDaSalvare } from '../src/lib/viaggio-salva.js';

const ora = {
  title: 'Scozia 2027', start_date: '2027-05-10', end_date: '2027-06-02',
  fuel_price: 1.75, km_per_liter: 10, notes: 'le note di prima',
  cambio_mio: 1.16, cambio_mio_valuta: 'GBP', cambio_mio_data: '2027-04-14',
};

test('una chiave che non arriva vuol dire «non la sto cambiando»', () => {
  const c = campiDaSalvare({ title: 'Scozia e Ebridi' }, ora);
  assert.equal(c.title, 'Scozia e Ebridi');
  assert.equal(c.cambio_mio, 1.16);
  assert.equal(c.cambio_mio_valuta, 'GBP');
  assert.equal(c.cambio_mio_data, '2027-04-14');
  assert.equal(c.fuel_price, 1.75);
  assert.equal(c.notes, 'le note di prima');
});

test('cambiare le date non tocca il resto', () => {
  const c = campiDaSalvare({ start_date: '2027-05-11', end_date: '2027-06-03' }, ora);
  assert.equal(c.start_date, '2027-05-11');
  assert.equal(c.fuel_price, 1.75);
  assert.equal(c.cambio_mio, 1.16);
});

// Chi vuole togliere un valore manda il campo vuoto: la scheda del viaggio
// manda sempre tutti i suoi campi, quindi svuotarne uno resta possibile.
test('un campo che arriva vuoto si svuota davvero', () => {
  const c = campiDaSalvare({ cambio_mio: '', cambio_mio_valuta: 'GBP', cambio_mio_data: '', notes: '' }, ora);
  assert.equal(c.cambio_mio, null);
  assert.equal(c.cambio_mio_valuta, null);
  assert.equal(c.notes, null);
});

test('il cambio scritto con la virgola arriva come numero', () => {
  const c = campiDaSalvare({ cambio_mio: '1,16', cambio_mio_valuta: 'gbp', cambio_mio_data: '2027-04-14' }, {});
  assert.equal(c.cambio_mio, 1.16);
  assert.equal(c.cambio_mio_valuta, 'GBP');
});

// Rilievo I2. La tendina delle valute nasce su Euro, quindi chi scrive 1,16
// senza accorgersi di cambiarla salvava «1 EUR = 1,16 €»: un cambio che non si
// applica mai a niente, perche' i conti in euro non passano da nessun cambio.
// Salvato, riaperto, sembra a posto - e ogni spesa in sterline continua a
// usare la BCE. Un comando che non comanda.
test('«1 euro = 1,16 euro» non e\u2019 un cambio e non si salva', () => {
  const c = campiDaSalvare({ cambio_mio: '1,16', cambio_mio_valuta: 'EUR', cambio_mio_data: '2027-04-14' }, {});
  assert.equal(c.cambio_mio, null);
  assert.equal(c.cambio_mio_valuta, null);
  assert.equal(c.cambio_mio_data, null);
});

// Meta' di un cambio non e' un cambio: il numero senza la valuta non dice
// verso cosa, e applicarlo vorrebbe dire inventare la valuta.
test('meta\u2019 cambio non si salva', () => {
  assert.equal(campiDaSalvare({ cambio_mio: '1,16' }, {}).cambio_mio, null);
  assert.equal(campiDaSalvare({ cambio_mio_valuta: 'GBP' }, {}).cambio_mio_valuta, null);
});
