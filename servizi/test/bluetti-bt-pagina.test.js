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

test('il quadrante e la cifra della carica usano il numero della fonte scelta', () => {
  // **Trovato dalla revisione.** La scheda scriveva «· Bluetooth» accanto a
  // «Carica residua» e poi mostrava `b.carica`, cioè il numero del cloud.
  // Col cloud vecchio di venti minuti al 100% e il Bluetooth fresco all'88%,
  // la pagina mostrava un quadrante al **100%** etichettato Bluetooth: un
  // numero attribuito a una fonte che dice altro.
  //
  // È esattamente l'incidente del 19/11 da cui nasce tutto questo lavoro —
  // «quadrante fermo al 100% mentre erogava 400 W» — rifatto da me.
  assert.doesNotMatch(app, /pct: b\.carica/,
    'il quadrante usa ancora il numero del cloud invece di quello scelto');
  assert.match(app, /pct: f\.carica/,
    'il quadrante non usa il numero della fonte scelta');
});

test('anche la cifra sotto il quadrante segue la fonte scelta', () => {
  const i = app.indexOf('Carica residua$');
  assert.ok(i > 0, 'non trovo il riquadro della carica');
  assert.match(app.slice(i, i + 260), /f\.carica/,
    'la cifra della carica viene ancora dal cloud mentre l’etichetta dice un’altra fonte');
});

test('accanto a un numero del Bluetooth c’è la SUA età, non quella del cloud', () => {
  // La scheda appendeva a tutti e tre i riquadri l'età della lettura del
  // cloud, anche quando il numero veniva dalla scatoletta: «Esce · 20
  // minuti · Bluetooth → 1207 W», dove i venti minuti sono di una lettura
  // che è stata **scartata**.
  //
  // Sbaglia verso il pessimismo, ma la regola del disegno è «si mostra il
  // più fresco, con la **sua** età scritta». Questa ne scriveva un'altra.
  assert.match(app, /f\.eta_minuti/,
    'l’età accanto a un numero del Bluetooth è ancora quella del cloud');
});

test('anche senza cloud collegato i numeri della scatoletta si vedono', () => {
  // **Visto dal vivo il 02/12/2026.** Il collegamento al cloud di Bluetti
  // era saltato: la pagina mostrava il quadrante vuoto e il tasto «Collega
  // la Bluetti», mentre la scatoletta leggeva carica 100%, entra 0, esce 0
  // ogni due minuti. Il numero c'era e non si vedeva.
  //
  // Il ramo «solo Bluetooth» stava **dopo** il controllo `collegato`, quindi
  // non veniva mai raggiunto proprio nel caso in cui la riserva serve. Il
  // cartello per ricollegare resta — serve — ma sopra ci vanno i numeri.
  const i = app.indexOf('!dati.bluetti?.collegato');
  assert.ok(i > 0, 'non trovo il ramo del cloud non collegato');
  assert.match(app.slice(i, i + 700), /soloBluetooth/,
    'senza cloud collegato la lettura della scatoletta resta invisibile');
});
