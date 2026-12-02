// Le grandezze della Bluetti letta via Bluetooth passano la porta.
//
// Piano: docs/superpowers/plans/2026-11-28-bluetti-via-bluetooth.md
//
// `/api/ingresso` scarta le grandezze che non conosce e scrive una riga negli
// eventi **a ogni giro**. È successo per settimane con l'umidità dei
// termometri: nessun errore, nessun grafico, e nessuno se ne era accorto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './aiuto/archivio-finto.js';

const { AMMESSE } = await import('../src/routes/ingresso.js');

const NUOVE = ['bt_carica', 'bt_entra_w', 'bt_esce_w'];

test('le tre grandezze del Bluetooth passano la porta', () => {
  for (const g of NUOVE)
    assert.ok(AMMESSE[g], `«${g}» verrebbe scartata a ogni giro con una riga negli eventi`);
});

test('i nomi non si sovrappongono a quelli del cloud', () => {
  // `/storia` disegna **una linea per apparecchio**: due serie della stessa
  // grandezza per la stessa batteria fisica rifarebbero nel grafico l'anti
  // obiettivo numero uno — due numeri della stessa cosa senza dire quale.
  for (const g of NUOVE) assert.ok(!['carica', 'watt'].includes(g));
});

test('la carica sta nella sua scala', () => {
  assert.deepEqual(AMMESSE.bt_carica, [0, 100]);
});

test('i watt hanno un tetto che lascia fuori un blocco letto storto', () => {
  // L'Elite 300 prende al massimo circa 1800 W dalla 220 e ne eroga 2400.
  // Quattromila lascia margine senza accettare assurdità: 9000 W in ingresso
  // vuol dire blocco letto storto, non una Bluetti veloce.
  for (const g of ['bt_entra_w', 'bt_esce_w']) {
    const [min, max] = AMMESSE[g];
    assert.equal(min, 0, `«${g}» accetta valori negativi`);
    assert.ok(max >= 2400, `«${g}» taglierebbe l’erogazione massima: ${max}`);
    assert.ok(max < 9000, `«${g}» accetterebbe 9000 W: ${max}`);
  }
});

test('i watt non accettano un negativo: il verso sta in due grandezze diverse', () => {
  // Entrata e uscita sono due numeri, non uno con il segno. Un negativo qui
  // vorrebbe dire che qualcuno ha confuso i due registri.
  assert.ok(AMMESSE.bt_esce_w[0] >= 0);
});
