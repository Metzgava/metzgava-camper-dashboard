// L'altezza del camper.
//
// Fra le misure del mezzo c'era solo la lunghezza. L'altezza non esisteva
// da nessuna parte - non nel modulo, non nella rotta che salva, non fra i
// valori di partenza - e **l'altezza e' la misura che ti ferma davvero**:
// le sbarre dei parcheggi, i sottopassi, le gallerie. La lunghezza al
// massimo ti costa di piu' sul traghetto; l'altezza ti fa tornare
// indietro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const DB = leggi('../src/lib/db.js');
const ROTTE = leggi('../src/routes/trips.js');
const PAGINA = leggi('../public/app.js');

function rottaDelMezzo() {
  const i = ROTTE.indexOf("router.put('/settings/vehicle'");
  assert.ok(i > -1, 'la rotta del mezzo non si trova piu’');
  return ROTTE.slice(i, ROTTE.indexOf('}));', i));
}

test('l’altezza si puo’ salvare', () => {
  // La rotta copia `cur` e poi riscrive campo per campo: un campo che non
  // e' nominato li' non si salva, anche se il modulo lo manda.
  assert.match(rottaDelMezzo(), /height_m:/,
    'la rotta non legge l’altezza: il modulo la manderebbe e lei la butterebbe');
  assert.match(rottaDelMezzo(), /req\.body\.height_m/,
    'la rotta nomina l’altezza ma non la prende dal modulo');
});

test('l’altezza si puo’ scrivere nel modulo del mezzo', () => {
  assert.match(PAGINA, /name="height_m"/,
    'nel modulo del camper non c’e’ la casella dell’altezza');
  // Chi compila il modulo deve sapere perche' gliela si chiede: una misura
  // senza motivo si scrive a caso.
  const i = PAGINA.indexOf('name="height_m"');
  const intorno = PAGINA.slice(Math.max(0, i - 400), i + 400);
  assert.match(intorno, /sbarr|sottopass|galler|barrier/i,
    'la casella dell’altezza non dice a cosa serve');
});

test('l’altezza che non si sa resta vuota, non diventa un numero a caso', () => {
  // **Qui zero sarebbe la bugia peggiore di tutte.** Un camper alto zero
  // passa sotto qualunque sbarra. E anche un valore di partenza inventato
  // e' pericoloso: meglio una casella vuota, che si vede, di un 2,50 che
  // sembra misurato e non lo e'.
  assert.doesNotMatch(DB, /"height_m":\s*[0-9]/,
    'c’e’ un’altezza di partenza inventata: nessuno l’ha misurata');
  assert.doesNotMatch(rottaDelMezzo(), /height_m:[^,\n]*num\([^)]*,\s*[0-9]/,
    'l’altezza casca su un numero inventato invece che restare vuota');
});

test('una casella svuotata non salva un camper alto zero', () => {
  // **La trappola vera.** Il modulo manda '' per una casella vuota, e
  // `Number('')` fa 0, che e' finito: `num` lo prende per buono. Un
  // camper alto zero passa sotto qualunque sbarra, ed e' esattamente
  // l'errore che rassicura. Il vuoto va riconosciuto prima di `num`.
  const corpo = rottaDelMezzo();
  const i = corpo.indexOf('height_m:');
  const riga = corpo.slice(i, corpo.indexOf('\n', corpo.indexOf('\n', i) + 1));
  assert.match(riga, /===\s*''/,
    'la stringa vuota non viene riconosciuta: si salverebbe un’altezza di zero');
  assert.match(riga, /null/,
    'il vuoto non diventa «non lo so»: dovrebbe essere null');
});
