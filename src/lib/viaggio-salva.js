// Quali campi di un viaggio cambiano davvero quando si salva.
//
// Il 22 dicembre 2026 rinominare un viaggio gli portava via il cambio delle
// sterline, il prezzo del gasolio e le note: il tasto del titolo manda al
// server solo il titolo, e il salvataggio scriveva ogni colonna comunque,
// quindi una chiave che non arrivava diventava NULL. Subito dopo le tariffe
// gia' convertite venivano rifatte al cambio della BCE, e i totali in euro si
// muovevano senza che nessuno avesse toccato un numero.
//
// La regola, da qui in poi: una chiave **assente** vuol dire «non la sto
// cambiando», una chiave **vuota** vuol dire «toglila». Sono due cose diverse,
// e confonderle cancella roba di nascosto.
import { num } from './util.js';
import { valutaValida } from './cambi.js';

const tieni = (corpo, chiave, ora) =>
  corpo[chiave] === undefined ? (ora?.[chiave] ?? null) : (corpo[chiave] || null);

export function campiDaSalvare(corpo = {}, ora = {}) {
  const c = {
    title: corpo.title === undefined ? (ora.title ?? null) : (corpo.title || null),
    start_date: tieni(corpo, 'start_date', ora),
    end_date: tieni(corpo, 'end_date', ora),
    notes: tieni(corpo, 'notes', ora),
    fuel_price: corpo.fuel_price === undefined ? (num(ora.fuel_price, 0) || null) : (corpo.fuel_price ? num(corpo.fuel_price) : null),
    km_per_liter: corpo.km_per_liter === undefined ? (num(ora.km_per_liter, 0) || null) : (corpo.km_per_liter ? num(corpo.km_per_liter) : null),
    cambio_mio: null, cambio_mio_valuta: null, cambio_mio_data: null,
  };
  // Il cambio viaggia tutto insieme: se nessuno dei tre campi arriva, resta
  // quello che c'era.
  const arriva = ['cambio_mio', 'cambio_mio_valuta', 'cambio_mio_data'].some(k => corpo[k] !== undefined);
  const da = arriva ? corpo : ora;
  const quanto = num(da.cambio_mio, 0);
  // Meta' di un cambio non e' un cambio, e l'euro non e' un cambio verso
  // l'euro: la tendina delle valute nasce su Euro, quindi «1 EUR = 1,16 €» si
  // scrive per sbaglio - e salvato non si applicherebbe mai a niente, perche'
  // i conti in euro non passano da nessun cambio. Un comando che non comanda.
  const valuta = quanto > 0 && da.cambio_mio_valuta ? valutaValida(da.cambio_mio_valuta) : null;
  if (valuta && valuta !== 'EUR') {
    c.cambio_mio = quanto;
    c.cambio_mio_valuta = valuta;
    c.cambio_mio_data = da.cambio_mio_data || null;
  }
  return c;
}
