// La spunta dice chi e' quella scelta, non chi e' la riserva.
//
// Disegno: docs/superpowers/specs/2026-12-22-maturita-spunta-e-contrasto-design.md
//
// **Chiesto dal proprietario il 22/12/2026**: «devo avere la possibilita' su
// tappe e soste di poter fleggare quella che sceglierò». Sulle soste la casella
// c'era gia', ma rovesciata: diceva «questa e' una riserva», e per dire «questa
// e' quella buona» bisognava lasciarla vuota -- cioe' non fare niente, che e'
// anche quello che fa chi non ha ancora deciso. Sulle tappe non c'era affatto.
//
// Sotto la casella la colonna resta `alternativa`: girare il significato nel
// database avrebbe voluto dire riscrivere 60 righe per cambiare delle parole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');

test('la scheda della sosta chiede chi e\u2019 quella scelta, non chi e\u2019 la riserva', () => {
  const i = app.indexOf('function sostaForm');
  const j = app.indexOf('\nfunction ', i + 10);
  assert.ok(i > 0 && j > i, 'sostaForm non si trova piu\u2019');
  const scheda = app.slice(i, j);
  assert.ok(/Questa \u00e8 quella scelta/.test(scheda), 'manca la casella in positivo');
  assert.ok(!/Riserva: un/.test(scheda), 'la casella rovesciata e\u2019 ancora l\u00ec');
});

test('una sosta nuova nasce scelta, e togliendo la spunta diventa una riserva', () => {
  const { alternativaDallaScelta } = esegui(app, ['alternativaDallaScelta']);
  assert.equal(alternativaDallaScelta(true), false);
  assert.equal(alternativaDallaScelta('on'), false, 'FormData manda «on», non true');
  assert.equal(alternativaDallaScelta(undefined), true, 'una spunta tolta non compare affatto in FormData');
});

test('la colonna nasce gia\u2019 a s\u00ec, cos\u00ec le tappe di oggi sono quelle scelte', () => {
  const db = sorgente('src/lib/db.js');
  assert.ok(/ALTER TABLE legs\s+ADD COLUMN IF NOT EXISTS scelta BOOLEAN NOT NULL DEFAULT true/.test(db),
    'senza DEFAULT true tutte e 92 le tappe di oggi direbbero «non \u00e8 questa»');
});

test('la rotta della spunta c\u2019\u00e8, e rif\u00e0 il gasolio di quella tappa', () => {
  const src = sorgente('src/routes/pianifica.js');
  const i = src.indexOf('/legs/:id/scelta');
  assert.ok(i > 0, 'manca la rotta');
  const pezzo = src.slice(i, i + 900);
  assert.ok(/404/.test(pezzo), 'una tappa che non c\u2019\u00e8 deve dare 404');
  assert.ok(/costiTappa|syncFuelExpense|rifaiSpeseTappa/.test(pezzo),
    'togliendo la spunta il gasolio automatico deve rifarsi');
});

test('in Pianificati ogni tappa ha la sua casella', () => {
  const i = app.indexOf('const spuntaScelta =');
  const j = app.indexOf('const percorsi =', i);
  assert.ok(i > 0 && j > i, 'la sezione del giro non si trova piu\u2019');
  const pezzo = app.slice(i, j);
  assert.ok(/data-tappa-scelta="legs:\$\{l\.id\}/.test(pezzo), 'la casella non porta l\u2019id della tappa');
  assert.ok(/\$\{spuntaScelta\(l\)\}/.test(pezzo), 'la riga della tappa non la disegna');
  assert.ok(/l\.scelta === false \? '' : 'checked'/.test(pezzo),
    'la casella non riflette quello che c\u2019\u00e8 nel database');
});

// Trovato dalla revisione finale, premendo il tasto sul server locale: ogni
// clic sulla casella mostrava un toast rosso con «invalid input syntax for
// type integer: "legs"». L'attributo data-scelta era gia' occupato dai tasti
// delle varianti di strada, nella stessa pagina, e $$ interroga tutto il
// documento: il loro onclick finiva anche sulle caselle nuove e partiva per
// primo. La scrittura giusta andava comunque a buon fine, ma chi la provava
// vedeva un errore di Postgres grezzo e non aveva modo di sapere che aveva
// funzionato.
// Non basta che due ganci cerchino lo stesso attributo: due righe che
// accendono la stessa cosa sullo stesso gruppo vanno bene (data-scheda-vai lo
// fa apposta). Quello che non va bene e' che l'attributo della casella sia
// anche di qualcun altro: li' il gancio dell'altro le arriva addosso.
test('la casella della tappa ha un attributo tutto suo', () => {
  const scritti = [...app.matchAll(/data-tappa-scelta=/g)].length;
  assert.equal(scritti, 1, 'l\u2019attributo della casella lo scrive anche qualcun altro');
  const cercati = [...app.matchAll(/\[data-tappa-scelta\]/g)].length;
  assert.equal(cercati, 1, 'piu\u2019 di un gancio cerca la casella della tappa');
  assert.ok(!/data-scelta="legs:/.test(app),
    'la casella usa ancora data-scelta, che e\u2019 dei tasti delle varianti di strada');
  // E le varianti restano padrone del loro: se un giorno la casella tornasse
  // li' dentro, il loro gancio la ritroverebbe.
  const i = app.indexOf("$$('[data-scelta]')");
  assert.ok(i > 0, 'il gancio delle varianti di strada non si trova piu\u2019');
  assert.ok(/percorsi/.test(app.slice(i, i + 220)),
    'data-scelta non e\u2019 piu\u2019 quello dei percorsi: ricontrolla chi altro lo usa');
});

// Trovato dalla revisione finale: mettendo da parte una tappa, la riga sopra
// l'elenco passava da «7 tappe · 77 km» a «7 tappe · 58 km». Stesso numero di
// tappe, diciannove chilometri in meno, nessuna parola -- che e' proprio
// l'anti-obiettivo scritto nel disegno: «un totale piu' piccolo senza che
// nessuno dica perche' non si puo' nemmeno mettere in dubbio». La casella
// vuota li' accanto e' un indizio, non una spiegazione.
//
// Il server il numero lo contava gia' (messe_da_parte), e non lo leggeva
// nessuno.
test('un totale piu\u2019 piccolo dice da quante tappe in meno viene', () => {
  const i = app.indexOf('const sezioneGiro');
  const j = app.indexOf('<div id="mappa-giro"', i);
  assert.ok(i > 0 && j > i, 'l\u2019intestazione del giro non si trova piu\u2019');
  const pezzo = app.slice(i, j);
  assert.ok(/legs\.length === 1 \? 'a' : 'e'/.test(pezzo),
    'la riga che conta le tappe non si trova piu\u2019');
  assert.ok(/messe_da_parte/.test(pezzo),
    'il numero delle tappe messe da parte lo conta il server e non lo legge nessuno');
});

test('il riquadro dei chilometri del giro dice lo stesso', () => {
  const i = app.indexOf("riquadro('Km del giro'");
  assert.ok(i > 0, 'il riquadro dei chilometri non si trova piu\u2019');
  assert.ok(/messe_da_parte/.test(app.slice(i, i + 320)),
    'il riquadro cala senza dire perche\u2019');
});
