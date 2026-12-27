// «Solo questa»: una tappa sola sulla mappa, coi suoi numeri.
//
// Disegno: docs/superpowers/specs/2026-12-22-interfaccia-che-non-fa-scrollare-design.md
//
// Sono due tasti diversi e devono restare due. «Dov'e'» inquadra una cosa
// lasciando acceso tutto il resto: serve a capire dove sta rispetto al
// viaggio. «Solo questa» spegne tutto il resto: serve a guardarla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');

// `numeriTappa` ritorna null in camper, per scelta: nel filmato il camper ha
// il suo cartellino finale, che dice i totali del viaggio. Qui serve il
// contrario: una tappa in camper guardata da sola deve dire i suoi numeri.
test('la targa dice i numeri anche di una tappa in camper', () => {
  const { targaTappa } = esegui(app, ['targaTappa'], {
    num: (n, d = 1) => String(n), dur: s => `${Math.round(s / 60)} min`, esc: s => String(s ?? ''),
    inCamper: l => (l.mezzo || 'camper') === 'camper', aMuscoli: () => false,
    mezzoDi: l => l.mezzo || 'camper', DURATA_MEZZO: { camper: 'di guida', treno: 'di treno' },
    biglietto: () => null, compagniaDi: l => l.compagnia || null,
  });
  const t = targaTappa({ mezzo: 'camper', distance_km: 67.6, duration_min: 85 });
  assert.ok(t.length >= 2, 'una tappa in camper non ha nessun numero da mostrare');
  assert.ok(JSON.stringify(t).includes('67.6'));
});

// Il dislivello mai misurato non diventa zero: uno zero misurato esiste
// davvero - Howmore ha dieci metri - e scrivere zero al posto di un buco
// sarebbe dire di sapere una cosa che non si sa.
test('un dislivello mai misurato si dice, non si inventa', () => {
  const { targaTappa } = esegui(app, ['targaTappa'], {
    num: (n, d = 1) => String(n), dur: s => `${Math.round(s / 60)} min`, esc: s => String(s ?? ''),
    inCamper: () => false, aMuscoli: () => true, mezzoDi: l => l.mezzo,
    DURATA_MEZZO: { bici: 'in bici' }, biglietto: () => null, compagniaDi: () => null,
  });
  const t = targaTappa({ mezzo: 'bici', distance_km: 40, salita_m: null });
  assert.ok(JSON.stringify(t).includes('non misurato'));
});

test('tappe e soste hanno il tasto, accanto a Dov\u2019e\u2019', () => {
  assert.ok(/data-solo="\$\{/.test(app), 'il tasto non porta nessuna chiave');
  assert.ok(app.includes('[data-solo]'), 'nessuno ascolta il tasto');
  assert.ok(app.includes("tastoSoloQuesta('tappa'"), 'le tappe non hanno il tasto');
  assert.ok(app.includes("tastoSoloQuesta('sosta'"), 'le soste non hanno il tasto');
  assert.ok(app.includes("tastoVaiA('sosta'"), '\u00abDov\u2019e\u2019\u00bb e\u2019 sparito: erano due tasti diversi');
});

// Senza questa riga i numeri della targa si leggono come i numeri del viaggio:
// e' esattamente la bugia tranquilla che questo progetto rifiuta.
test('la targa dice in chiaro che sta nascondendo il resto', () => {
  assert.ok(/una tappa sola/i.test(app) && /una sosta sola/i.test(app),
    'la targa non dice che il resto del viaggio e\u2019 spento');
  assert.ok(app.includes('data-rivedi-tutto'), 'manca il tasto per riaccendere tutto');
  // E la si deve vedere. Messa dopo la legenda nasceva a 1059 px dal bordo di
  // una finestra alta 681: i numeri erano sotto gli occhi e la riga che li
  // spiega stava due schermate piu' giu'. Misurato in locale.
  const card = app.indexOf('id="map" class="map tall"');
  const targa = app.indexOf('id="targa-tappa"', card);
  assert.ok(targa !== -1 && targa < app.indexOf('legendaViaggio(d)', card),
    'la targa sta sotto la legenda: nessuno la vede');
  // Scorrere non basta: la mappa prende tutta la finestra, e sotto di lei non
  // avanza niente. Misurato in locale: targa da 597 a 757 px su una finestra
  // alta 681, con la barra in basso che ne copre gli ultimi 69. La mappa si
  // stringe di quanto serve.
  // Si legge la funzione intera, non i suoi primi 1600 caratteri: un commento
  // in piu' le spostava la riga fuori dalla fetta, e la prova diceva che il
  // codice era sparito quando era solo piu' in basso.
  const i = app.indexOf('function adattaAltezzaMappa');
  assert.match(app.slice(i, app.indexOf('\n}', i)), /targa-tappa/,
    'la mappa non lascia posto alla targa: la targa resta fuori schermo');
});

// La pagina si rifa' da sola per prendere i punti d'interesse arrivati in
// sottofondo - e rifare la pagina vuol dire rifare la mappa. Guardando una
// tappa sola, dopo dodici secondi tornava tutto il viaggio acceso, senza che
// nessuno avesse toccato niente. Visto in locale.
//
// Il 27/12/2026 quel rinvio e' cambiato -- prima si rifaceva alla cieca e
// riportava in cima, adesso chiede al server se c'e' davvero qualcosa di
// nuovo -- e con lui l'ancora di questa prova: non piu' `const fraPoco`, ma il
// punto dove l'attesa si arma. La ragione resta la stessa: mentre si guarda
// una cosa sola, la pagina non si tocca.
test('il ridisegno in sottofondo aspetta, se si guarda una cosa sola', () => {
  // L'attesa si arma in due punti -- all'apertura della pagina e quando si
  // chiede di cercarle davvero -- e tutti e due devono aspettare.
  const punti = [...app.matchAll(/aspettaLeSoste\(id, legs\.filter/g)];
  assert.ok(punti.length >= 2, `trovati ${punti.length} punti dove l\u2019attesa si arma`);
  for (const p of punti)
    assert.match(app.slice(p.index, p.index + 900), /una-sola-in-mappa/,
      'il ridisegno in sottofondo spegne \u00abSolo questa\u00bb');
  assert.ok(/classList\.(add|toggle)\('una-sola-in-mappa'/.test(app),
    'nessuno segna che si sta guardando una cosa sola');
});

// Una tappa pianificata puo' non avere geometria: isolarla lascerebbe la mappa
// vuota senza spiegare perche'.
test('senza tracciato il tasto lo dice invece di svuotare la mappa', () => {
  const i = app.indexOf('soloQuestoSullaMappa = chiave');
  assert.notEqual(i, -1, 'manca soloQuestoSullaMappa');
  assert.match(app.slice(i, i + 1200), /return false/,
    'una chiave senza punti non viene rifiutata');
  assert.ok(/non ha ancora un tracciato/i.test(app),
    'niente avvisa che quella tappa non ha un percorso da mostrare');
});

// Revisione finale del 22/12/2026, rilievi I1 e M1. La targa e' il posto dove
// i numeri si leggono senza la mappa sotto gli occhi: un'unita' sbagliata li'
// e' peggio di un numero mancante, perche' niente segnala il dubbio.
const targaSorgente = (() => {
  const i = app.indexOf('const mostraTarga');
  return app.slice(i, app.indexOf('targa.querySelector(\'[data-rivedi-tutto]\']'.slice(0, 40), i) + 200);
})();

// `stops.cost` e' il costo dell'intera sosta, non di una notte: la spesa che
// ne nasce si chiama «Portree Campsite (3 notti)» e vale quella cifra in
// tutto. Scritto «a notte», un campeggio da 54 € per tre notti si legge 162 €.
test('il costo di una sosta non si etichetta «a notte»', () => {
  assert.ok(!/'a notte'/.test(targaSorgente),
    'la targa chiama «a notte» il costo di tutta la sosta: 54 € per tre notti si leggono 162 €');
});

// La stessa targa serve tappe e soste. «Stai guardando \$\{cosaSto\}» su
// Portree Campsite e' una parola che non c'entra.
test('la targa dice «tappa» o «sosta» secondo quel che stai guardando', () => {
  assert.ok(/tipo === 'sosta' \? 'sosta' : 'tappa'|cosaSto|una \$\{/.test(targaSorgente),
    'la targa dice sempre «tappa», anche quando stai guardando una sosta');
});
