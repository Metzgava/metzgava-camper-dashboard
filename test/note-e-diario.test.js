// Due campi nuovi chiesti dal proprietario il 21/12/2026, preparando la
// Scozia: le **note** del singolo giorno («segnala tutto cio' che e' utile
// sapere su un apposito campo note») e il **diario** di tutta la
// pianificazione («tutto quello che hai pensato in forma riassuntiva ma
// completa nei tempi e nelle ore di spostamento e visite»).
//
// Sono due caselle di testo, non due conti: qui si controlla che il filo non
// si spezzi in nessuno dei quattro punti dove puo' spezzarsi — la colonna
// nell'archivio, la rotta che la scrive, la rotta che la rilegge, la pagina
// che la mostra e la lascia cambiare. Un campo che esiste nell'archivio ma
// che nessuna rotta scrive e' peggio di un campo che non c'e': sembra che il
// posto per quell'informazione ci sia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leggi = f => readFileSync(new URL(f, import.meta.url), 'utf8');
const DB = leggi('../src/lib/db.js');
const ROTTE = leggi('../src/routes/pianifica.js');
const PAGINA = leggi('../public/app.js');

// Il corpo di una funzione di primo livello, dalla riga che la apre alla
// graffa in colonna zero che la chiude. Serve a non misurare una finestra di
// caratteri: quelle si accorciano ogni volta che si aggiunge una riga.
function corpo(sorgente, nome) {
  const i = sorgente.indexOf(`function ${nome}(`);
  assert.ok(i > -1, `${nome} non si trova piu’`);
  const fine = sorgente.indexOf('\n}', i);
  assert.ok(fine > i, `${nome} non finisce con una graffa in colonna zero`);
  return sorgente.slice(i, fine);
}

test('l’archivio ha le due colonne, e le aggiunge senza rifare le tabelle', () => {
  // `ADD COLUMN IF NOT EXISTS` e non `CREATE TABLE`: le tabelle esistono gia'
  // in produzione e sono piene. La migrazione gira da sola all'avvio.
  assert.match(DB, /ALTER TABLE giorni\s+ADD COLUMN IF NOT EXISTS note TEXT/i,
    'manca la colonna `note` sui giorni');
  assert.match(DB, /ALTER TABLE ipotesi\s+ADD COLUMN IF NOT EXISTS diario TEXT/i,
    'manca la colonna `diario` sulle ipotesi');
});

test('le note del giorno si scrivono quando il giorno nasce e quando cambia', () => {
  const nasce = ROTTE.slice(ROTTE.indexOf("router.post('/ipotesi/:id/giorni'"));
  const insert = nasce.slice(0, nasce.indexOf('}));'));
  assert.match(insert, /INSERT INTO giorni[^`]*\bnote\b/,
    'il giorno nasce senza un posto dove mettere le note');
  assert.match(insert, /b\.note/, 'la rotta non legge `note` da quel che le arriva');

  const cambia = ROTTE.slice(ROTTE.indexOf("router.put('/giorni/:id'"));
  const update = cambia.slice(0, cambia.indexOf('}));'));
  assert.match(update, /UPDATE giorni SET[^`]*\bnote=/,
    'cambiando un giorno le note non si salvano');
  assert.match(update, /tieni\(b\.note/,
    'le note non passano da `tieni`: un campo non mandato le cancellerebbe');
});

test('il diario si salva cambiando l’ipotesi, e non si cancella da solo', () => {
  const i = ROTTE.indexOf("router.put('/ipotesi/:id'");
  assert.ok(i > -1, 'la rotta che cambia un’ipotesi non si trova piu’');
  const update = ROTTE.slice(i, ROTTE.indexOf('}));', i));
  assert.match(update, /UPDATE ipotesi SET[^`]*\bdiario=/, 'il diario non si salva');
  // Senza `tieni`, salvare il nome dell'ipotesi da un modulo che il diario non
  // ha azzererebbe il diario. E' il modo piu' facile di perdere mille righe.
  assert.match(update, /tieni\(b\.diario/,
    'il diario non passa da `tieni`: cambiare il nome lo cancellerebbe');
});

test('la pagina mostra le note del giorno e il diario', () => {
  assert.match(PAGINA, /g\.note/, 'la scheda del giorno non mostra le note');
  assert.match(PAGINA, /\bi\.diario\b|\bipotesi\.diario\b/,
    'la pagina non mostra il diario da nessuna parte');
});

test('e li lascia scrivere: due caselle di testo, non due etichette', () => {
  const modulo = corpo(PAGINA, 'giornoForm');
  assert.match(modulo, /<textarea name="note"/,
    'nel modulo del giorno non c’e’ dove scrivere le note');
  assert.match(modulo, /note:\s*\$\('\[name=note\]'/,
    'il modulo del giorno non rimanda indietro quel che si e’ scritto');
});

test('il diario si disegna a larghezza fissa, se no la mappa si sfalda', () => {
  // Dentro al diario c’e’ una tabella allineata a spazi — la mappa dei trenta
  // giorni, transito contro permanenza. Con un font proporzionale le colonne
  // si sfaldano e la tabella smette di dire quel che diceva: i km finiscono
  // sotto le ore. `pre-wrap` tiene gli a capo e gli spazi, il monospazio
  // tiene le colonne.
  const i = PAGINA.indexOf('data-chiave="diario-');
  assert.ok(i > -1, 'il diario non si disegna piu’');
  const riga = PAGINA.slice(i, PAGINA.indexOf('\n', i));
  assert.match(riga, /white-space:pre-wrap/, 'gli a capo e gli spazi si perdono');
  assert.match(riga, /font-family:ui-monospace/, 'senza monospazio le colonne si sfaldano');
  assert.doesNotMatch(riga, /replace\(\/\\n\/g/,
    'con <br> gli spazi iniziali della tabella si perdono lo stesso');
});
