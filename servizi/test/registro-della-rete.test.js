// Il registro racconta anche i silenzi, e cosa ha tentato la scatoletta.
//
// Il 31/12/2026 il buco va dalle 03:04 alle 11:58: nove ore senza un dato e
// senza una riga che dica perche'. Chi guardera' quel grafico fra sei mesi
// vedra' una notte piatta e non sapra' se il camper dormiva o se eravamo
// ciechi.
//
// Adesso la scatoletta, appena torna, dichiara quanto e' stata via e cosa ha
// provato a fare -- e **se il permesso di farlo non ce l'aveva**, perche'
// quello e' il guasto da andare a sistemare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fraseDellaRete } from '../src/lib/rete-scatoletta.js';

test('dice da quando, e quante letture ha messo da parte', () => {
  const f = fraseDellaRete({ giri: 268, fatto: 'riaggancio', da: '2026-12-31T03:04:00+0100' });
  assert.match(f, /tornata in rete/i, f);
  assert.match(f, /03:04/, `non dice da quando: «${f}»`);
  assert.match(f, /268/, `non dice quante letture: «${f}»`);
});

test('dice cosa ha fatto per tornarci', () => {
  const riagganciato = fraseDellaRete({ giri: 5, fatto: 'riaggancio', da: null });
  assert.match(riagganciato, /riagganciat|scheda/i, riagganciato);
  const riavviata = fraseDellaRete({ giri: 40, fatto: 'riavvio', da: null });
  assert.match(riavviata, /riavv/i, riavviata);
});

test('un permesso negato si legge come tale', () => {
  // Senza l'autorizzazione i comandi non passano: la scatoletta ha visto il
  // guasto e non ha potuto farci niente. E' la riga piu' importante di tutte.
  const f = fraseDellaRete({ giri: 300, fatto: 'riaggancio negato', da: null });
  assert.match(f, /non le \u00e8 permesso|permesso/i, f);
});

test('senza rimedi dichiarati racconta lo stesso il silenzio', () => {
  const f = fraseDellaRete({ giri: 12, fatto: null, da: null });
  assert.match(f, /12/);
  assert.doesNotMatch(f, /null|undefined|NaN/, f);
});

test('un blocco vuoto non produce una riga', () => {
  assert.equal(fraseDellaRete(null), null);
  assert.equal(fraseDellaRete({}), null);
  assert.equal(fraseDellaRete({ giri: 0 }), null);
});

test('la porta d’ingresso la scrive', async () => {
  const src = (await import('node:fs')).readFileSync(
    new URL('../src/routes/ingresso.js', import.meta.url), 'utf8');
  assert.match(src, /fraseDellaRete/, 'il blocco arriva e non lo legge nessuno');
  assert.match(src, /segna\(\s*'rete'/, 'manca la riga nel registro');
});
