// Un tasto che lancia un lavoro si spegne per non farsi premere due volte.
// **Il punto e' che si riaccenda anche quando il lavoro fallisce.**
//
// Il 21/12/2026 «metti tutta in mappa» rispondeva 400 - le strade non
// avevano le loro tratte - e il tasto restava spento per sempre: il
// messaggio d'errore arrivava, ma per riprovare bisognava ricaricare la
// pagina. Spegnere stava nel ramo felice, riaccendere non stava da nessuna
// parte.
//
// `public/app.js` e' uno script del browser dentro una IIFE, quindi non si
// importa. Invece di cercare parole nel sorgente - che vedono una riga
// cancellata ma non una condizione storta - qui la funzione si **estrae e
// si esegue**: la prova chiama quella vera, con un bottone finto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

function estrai(nome) {
  const i = app.indexOf('async function ' + nome + '(');
  assert.notEqual(i, -1, 'manca la funzione ' + nome + ' in public/app.js');
  const fine = app.indexOf('\n}', i);
  assert.notEqual(fine, -1, 'non trovo la fine di ' + nome);
  return new Function(app.slice(i, fine + 2) + '; return ' + nome + ';')();
}

const bottoneFinto = () => ({ disabled: false });

test('mentre lavora, il tasto e spento', async () => {
  const mentreLavora = estrai('mentreLavora');
  const b = bottoneFinto();
  let eraSpento = null;
  await mentreLavora(b, async () => { eraSpento = b.disabled; });
  assert.equal(eraSpento, true, 'durante il lavoro il tasto deve essere spento');
});

test('finito bene, il tasto torna acceso', async () => {
  const mentreLavora = estrai('mentreLavora');
  const b = bottoneFinto();
  const r = await mentreLavora(b, async () => 'fatto');
  assert.equal(b.disabled, false);
  assert.equal(r, 'fatto', 'deve restituire quello che torna il lavoro');
});

test('finito MALE, il tasto torna acceso lo stesso', async () => {
  const mentreLavora = estrai('mentreLavora');
  const b = bottoneFinto();
  await assert.rejects(
    () => mentreLavora(b, async () => { throw new Error('400 dal server'); }),
    /400 dal server/,
    'l errore deve continuare a salire, se no nessuno lo mostra');
  assert.equal(b.disabled, false,
    'dopo un errore il tasto deve riaccendersi: se no si puo solo ricaricare');
});

test('senza bottone non si rompe', async () => {
  const mentreLavora = estrai('mentreLavora');
  assert.equal(await mentreLavora(null, async () => 'ok'), 'ok');
});

test('i due tasti della mappa passano di li, nessuno spegne a mano', () => {
  for (const chiave of ['data-in-mappa', 'data-ipotesi-mappa']) {
    const i = app.indexOf("$$('[" + chiave + "]')");
    assert.notEqual(i, -1, 'non trovo il gestore di ' + chiave);
    const corpo = app.slice(i, app.indexOf('\n  }));', i));
    assert.match(corpo, /mentreLavora\(/, chiave + ' deve usare mentreLavora');
    assert.doesNotMatch(corpo, /disabled\s*=\s*true/,
      chiave + ' non deve spegnere il tasto a mano: cosi non lo riaccende nessuno');
  }
});
