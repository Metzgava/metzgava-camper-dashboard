// In pagina si vede da dove viene il numero della Bluetti.
//
// Piano: docs/superpowers/plans/2026-11-28-bluetti-via-bluetooth.md
//
// Il 02/12/2026 il riquadro «Esce» era vuoto mentre la Bluetti erogava
// 1207 W: il cloud rispondeva ma non mandava quel campo. Adesso lo riempie la
// scatoletta — e la pagina **deve dire da dove viene**, perché un numero
// senza provenienza, su una scheda che ha due fonti, è il guasto del 21/11
// che torna.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

test('il riquadro «Esce» usa anche la lettura della scatoletta', () => {
  // Senza questo il lavoro intero resta invisibile: il numero arriva fino al
  // server e si ferma lì.
  assert.match(app, /bluetti_fonte/,
    'la pagina non guarda la fonte per campo: «Esce» resta vuoto come il 02/12');
});

test('la scheda dichiara da dove viene, e non solo quando è il Bluetooth', () => {
  // Dire «Bluetooth» solo nel caso strano e tacere nel caso normale lascia
  // credere che il silenzio significhi «cloud». La frase si scrive sempre —
  // `f.perche` vale anche quando la fonte è il cloud — e cambia colore solo
  // quando il numero non viene dalla strada solita.
  assert.match(app, /f\.perche/,
    'la provenienza non viene scritta sotto la scheda');
  assert.match(app, /f\.fonte === 'cloud' \? '' :/,
    'la frase non distingue il caso normale da quello insolito');
});

test('la fonte Bluetooth si distingue a colpo d’occhio', () => {
  // Non basta che sia scritto: su un telefono, in camper, deve saltare
  // all'occhio che quel numero non viene dalla strada solita.
  const i = app.indexOf('bluetti_fonte');
  assert.match(app.slice(i - 200, i + 1600), /bluetooth/i);
});

test('i rami 220 V e 12 V restano quelli del cloud, e non si inventano', () => {
  // **La riga che protegge dal peggio.** Il Bluetooth dà il totale che esce,
  // non la sua divisione: riempire «220 V» col totale gonfierebbe il ramo di
  // tutto il 12 V. Restano `b.uscita_ac_w` e `b.uscita_dc_w`, e se il cloud
  // non li manda restano vuoti — che è la verità.
  assert.match(app, /220 V \$\{forse\(b\.uscita_ac_w/);
  assert.match(app, /12 V \$\{forse\(b\.uscita_dc_w/);
});

test('col cloud muto del tutto, i numeri della scatoletta si vedono lo stesso', () => {
  // **Il caso che il disegno promette e che stavo per non consegnare.** La
  // scheda disegnava i riquadri Entra/Esce solo se il cloud aveva mandato un
  // apparecchio: senza cloud mostrava «da collegare» e basta, e la lettura
  // Bluetooth restava invisibile proprio quando è l'unica che c'è.
  //
  // È il caso del permesso scaduto in viaggio: quello in cui la riserva
  // serve davvero.
  assert.match(app, /senzaCloud|soloBluetooth/,
    'senza cloud la lettura della scatoletta non viene disegnata');
});
