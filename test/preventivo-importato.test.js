// Quel che un file usa, quel file deve importarlo.
//
// Estraendo `comeVaIlCamper`, `budgetDi` e `percorsiDi` da `pianifica.js` in
// `src/lib/preventivo.js` l'import non e' stato aggiunto: le chiamate sono
// rimaste, e la pagina dei viaggi in pianificazione si apriva su
// «budgetDi is not defined».
//
// **Nessuna prova sul sorgente lo vedeva, e nemmeno il caricamento dei
// moduli**: importare un file non chiama le sue rotte. Si e' visto aprendo la
// pagina. Questa prova e' il ricordo di quel buco.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente } from './sorgente.js';

const USCITE = ['comeVaIlCamper', 'budgetDi', 'percorsiDi'];

// I file che potrebbero usarle. Aggiungere qui chi ne usa in futuro.
const CHI = ['src/routes/pianifica.js', 'src/routes/trips.js'];

for (const file of CHI) {
  test(`${file}: quel che chiama da preventivo.js, lo importa`, () => {
    const src = sorgente(file);
    const riga = (src.match(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*preventivo\.js['"]/) || [, ''])[1];
    const importati = riga.split(',').map(x => x.trim()).filter(Boolean);
    for (const nome of USCITE) {
      // Chiamata vera: il nome seguito da una parentesi, non dentro l'import.
      const usata = new RegExp('(?<!\\w)' + nome + '\\s*\\(').test(src.replace(/import[\s\S]*?from[^\n]*\n/g, ''));
      if (!usata) continue;
      assert.ok(importati.includes(nome),
        `${file} chiama ${nome} ma non la importa da preventivo.js: la pagina si apre su «${nome} is not defined»`);
    }
  });
}
