// Il geocoder non trovava niente fuori da otto paesi, e nessuno se n'era
// accorto perche' quegli otto sono quelli dove si va di solito.
//
// Due guasti in fila, e il secondo nascondeva il primo:
//
// 1. **Photon non accetta `lang=it`.** Risponde
//    «Language is not supported. Supported are: default, de, en, fr» e non
//    da' nessun risultato. L'app gli ha sempre chiesto l'italiano, quindi
//    **il geocoder principale non ha mai funzionato**: ogni ricerca cadeva
//    sulla riserva.
// 2. **La riserva, Nominatim, era limitata a `it,fr,at,si,hr,ch,de,es`.**
//    Cercando «Oban» o «Haarlem» non tornava niente — non «qualcosa di
//    sbagliato»: proprio niente.
//
// Il risultato e' che l'app sapeva trovare un posto in Italia e in
// Germania, e taceva su tutto il resto d'Europa. Preparando la Scozia non
// si e' trovata nemmeno Newcastle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const GEO = readFileSync(new URL('../src/lib/geo.js', import.meta.url), 'utf8');

// Quelle che Photon dichiara di sapere, parola per parola come le scrive lui
// nel messaggio d'errore.
const PHOTON_SA = ['default', 'de', 'en', 'fr'];

test('a Photon si chiede una lingua che Photon conosce', () => {
  // La riga che costruisce l'indirizzo non deve infilarci la lingua grezza:
  // se arriva 'it', Photon risponde con un errore e non con dei posti.
  const i = GEO.indexOf('const url = `${PHOTON}');
  assert.ok(i > -1, 'la chiamata a Photon non si trova piu’');
  const riga = GEO.slice(i, GEO.indexOf('\n', i));
  // Quel che conta e’ che la lingua grezza non arrivi mai a Photon: se
  // arriva «it», risponde con un errore invece che con dei posti.
  assert.doesNotMatch(riga, /lang=\$\{lang\}/,
    'la lingua grezza arriva a Photon: con «it» risponde errore');
  assert.match(GEO, /linguaPerPhoton\(lang\)/,
    'la lingua non passa mai dalla traduzione');
});

test('la traduzione della lingua rende solo lingue che Photon conosce', () => {
  const i = GEO.indexOf('const PHOTON_LINGUE');
  assert.ok(i > -1, 'l’elenco delle lingue di Photon non c’e’');
  assert.ok(GEO.indexOf('function linguaPerPhoton', i) > i,
    'la funzione deve stare sotto l’elenco che usa');
  const corpo = GEO.slice(i, GEO.indexOf('\n}', GEO.indexOf('function linguaPerPhoton', i)));
  for (const l of PHOTON_SA) {
    assert.ok(corpo.includes(`'${l}'`), `la traduzione non nomina mai «${l}»`);
  }
  assert.doesNotMatch(corpo, /'it'\s*:/,
    'l’italiano non e’ fra quelle che Photon conosce: va tradotto, non passato');
});

test('la riserva cerca in tutta Europa, non in otto paesi', () => {
  const i = GEO.indexOf('countrycodes=');
  assert.ok(i > -1, 'la riga di Nominatim non si trova piu’');
  const riga = GEO.slice(i, GEO.indexOf('\n', i));
  // I paesi di questo viaggio. Senza di loro la Scozia non si pianifica.
  for (const c of ['gb', 'nl', 'be']) {
    assert.match(riga, new RegExp(`\\b${c}\\b`),
      `«${c}» non e’ fra i paesi cercati: li’ non si trova niente`);
  }
  // E quelli di casa devono restarci.
  for (const c of ['it', 'at', 'de', 'fr']) {
    assert.match(riga, new RegExp(`\\b${c}\\b`), `«${c}» e’ sparito`);
  }
});

