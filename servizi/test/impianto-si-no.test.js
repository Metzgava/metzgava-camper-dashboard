// Il cablaggio dei pannelli e' un dato del camper, non una riga di codice.
//
// Sulla Bluetti il Charger del motore entra dalla porta della continua. Se i
// pannelli a quella porta **non arrivano** -- e sul camper del proprietario
// non ci arrivano -- allora quel che entra in continua e' il Charger e si puo'
// dire. Se un giorno ci arrivassero, i due si sommerebbero e il numero non li
// distinguerebbe piu'.
//
// Quale dei due e' vero lo sa solo chi ha montato i cavi. Quindi non si
// scrive nel codice: sta fra i dati fissi dell'Impianto, accanto a Charger,
// Truma e rendimenti, dove stanno tutte le cose che cambiano quando cambi un
// pezzo di camper -- e dove il proprietario le puo' cambiare da solo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IMPIANTO, UNITA_SI_NO } from '../src/lib/impianto-fissi.js';

const riga = chiave => IMPIANTO.find(([c]) => c === chiave);
const sorgente = () => readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

test('il cablaggio dei pannelli sta fra i dati fissi, e parte da «no»', () => {
  const r = riga('pannelli_su_bluetti');
  assert.ok(r, 'manca la riga pannelli_su_bluetti');
  assert.equal(r[1], 0);
  assert.equal(r[2], UNITA_SI_NO);
});

test('la nota dice a che cosa serve, non com’è fatto', () => {
  // Una nota che dicesse «0 = no, 1 = sì» non aiuta nessuno a decidere cosa
  // scriverci: deve dire che cosa cambia nella pagina.
  const nota = riga('pannelli_su_bluetti')[3];
  assert.match(nota, /Charger|continua/i);
});

test('è un dato dichiarato, non misurato', () => {
  // `misurato` a true direbbe che qualcuno l'ha letto da un apparecchio.
  assert.equal(riga('pannelli_su_bluetti')[4], false);
});

test('la pagina Impianto disegna le righe «sì/no» come due stati, non come numero', () => {
  // Un campo numerico per un sì/no vuol dire scrivere 1 e sperare. Senza
  // questo, il dato resta cambiabile solo da chi scrive il codice -- e allora
  // la promessa «il giorno che colleghi un pannello la fascia cambia da sola»
  // sarebbe falsa.
  const vista = sorgente().slice(sorgente().indexOf('async function vistaImpianto'));
  assert.match(vista, /<select data-chiave=/);
});

test('la copia dell’unità nella pagina è identica a quella del server', () => {
  // La pagina è servita al browser e non può importare da `src/`, quindi
  // `UNITA_SI_NO` è scritta due volte. Due copie che si scostano di un
  // carattere darebbero una tabella dell'Impianto con un campo numerico dove
  // doveva esserci un sì/no, **senza che niente si lamenti**: il salvataggio
  // continuerebbe a funzionare, scrivendo numeri.
  const m = sorgente().match(/const UNITA_SI_NO = '([^']*)'/);
  assert.ok(m, 'la pagina non dichiara UNITA_SI_NO');
  assert.equal(m[1], UNITA_SI_NO);
});

test('una riga mai dichiarata non mostra «no»', () => {
  // `pannelli_su_bluetti` nullo vuol dire «nessuno l'ha detto», e il menu lo
  // mostrava come un «no» gia' scelto. Chi apre l'Impianto per cambiare
  // tutt'altro e preme Salva trasforma quel finto no in un no vero -- e da
  // quel momento la pagina chiama «dal Charger» un ramo sulla base di una
  // decisione che nessuno ha preso. E' la direzione che afferma di sapere.
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const i = app.indexOf('<select data-chiave=');
  assert.ok(i > -1, 'il menu a due stati non si trova piu’');
  const menu = app.slice(i, app.indexOf('</select>', i));
  assert.match(menu, /non dichiarato|non detto|—/,
    'il menu non ha una voce per «nessuno l’ha ancora detto»');
  // La voce vuota e' quella scelta quando il valore e' nullo.
  assert.match(menu, /r\.valore == null[^}]*selected|selected[^}]*r\.valore == null/,
    'con valore nullo il menu non si posa sulla voce «non dichiarato»');
});
