// Leggere il sorgente e **eseguirne un pezzo**.
//
// Una prova che cerca parole in un file vede una cancellazione, non una
// condizione storta: `salita_m: 0` al posto di `null` passa qualunque ricerca
// di «salita_m». Questi aiutanti prendono una dichiarazione dal sorgente vero e
// la fanno girare, cosi' la prova guarda quello che il codice fa, non quello
// che c'e' scritto.
//
// Non e' un file di prove: non finisce in `test/*.test.js` e non viene
// eseguito da solo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export const sorgente = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// La dichiarazione `const NOME = ...;` dal suo inizio fino al punto e virgola
// che la chiude davvero: contando parentesi e graffe, e saltando quello che sta
// dentro una stringa, perche' un punto e virgola dentro un testo non chiude
// niente.
export function dichiarazione(src, nome) {
  const re = new RegExp('^(?:export )?(?:const|function|async function) ' + nome + '\\b', 'm');
  const m = re.exec(src);
  assert.ok(m, 'manca la dichiarazione di ' + nome);
  const funzione = /function/.test(m[0]);
  let prof = 0, virg = null, aperta = false;
  for (let i = m.index; i < src.length; i++) {
    const c = src[i];
    if (virg) { if (c === '\\') i++; else if (c === virg) virg = null; continue; }
    // I commenti vanno saltati, non letti. Questo progetto scrive in italiano:
    // «e'», «piu'», «perche'» sono pieni di apostrofi, e un apostrofo preso per
    // l'inizio di una stringa si mangia il codice fino al successivo, sballando
    // il conto delle graffe. La dichiarazione finirebbe nel punto sbagliato e la
    // prova direbbe «SyntaxError» invece di dire cosa non va.
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (c === '"' || c === "'" || c === '`') { virg = c; continue; }
    if ('({['.includes(c)) { prof++; if (c === '{') aperta = true; }
    else if (')}]'.includes(c)) {
      prof--;
      // Una funzione dichiarata finisce con la graffa che chiude il corpo, non
      // con un punto e virgola.
      if (funzione && aperta && prof === 0) return src.slice(m.index, i + 1);
    } else if (!funzione && c === ';' && prof === 0) return src.slice(m.index, i + 1).replace(/^export /, '');
  }
  assert.fail('non trovo la fine di ' + nome);
}

// Le dichiarazioni chieste, estratte nell'ordine dato ed eseguite insieme.
// `attorno` sono i nomi che quel pezzo di codice usa e che non dichiara: si
// passano gia' pronti, invece di tirarsi dietro mezzo file.
export function esegui(src, nomi, attorno = {}) {
  const chiavi = Object.keys(attorno);
  const corpo = nomi.map(n => dichiarazione(src, n)).join('\n');
  return new Function(...chiavi, corpo + '\nreturn {' + nomi.join(', ') + '};')(
    ...chiavi.map(k => attorno[k]));
}

// **In che blocco `@media` sta una regola.**
//
// Si cammina in avanti tenendo una pila delle intestazioni: a ogni graffa
// aperta si impila quel che c'e' scritto prima, a ogni graffa chiusa si toglie.
// Arrivati all'ancora, l'intestazione che comincia per `@media` e' quella che
// la governa; se non ce n'e' nessuna la regola sta allo scoperto, e si
// restituisce la stringa vuota.
//
// I commenti si saltano: questo progetto ci scrive dentro in italiano, e una
// graffa dentro una spiegazione sballerebbe il conto. Si saltano anche le
// stringhe, per la stessa ragione: `content: "}"` e' CSS buono.
//
// **E quando il conto non torna, si protesta.** Restituire la stringa vuota
// sbagliando sarebbe il modo peggiore: e' la stessa risposta che si da' a una
// regola allo scoperto, cioe' quella che qualche prova si aspetta. Una prova
// che passa per un guasto di questo aiutante non prova piu' niente. Quindi:
// commento mai chiuso, graffa chiusa di troppo e `@media` annidati sono errori
// che fermano la prova, non risposte.
export function mediaDi(testo, ancora) {
  const meta = testo.indexOf(ancora);
  assert.ok(meta >= 0, 'nel sorgente non c\u2019e\u2019: ' + ancora);
  const pila = [];
  let da = 0;
  for (let i = 0; i < meta; i++) {
    if (testo[i] === '/' && testo[i + 1] === '*') {
      const fine = testo.indexOf('*/', i);
      assert.ok(fine >= 0, 'commento mai chiuso prima di: ' + ancora);
      i = fine + 1; da = i + 1; continue;
    }
    if (testo[i] === '"' || testo[i] === "'") {
      const fine = testo.indexOf(testo[i], i + 1);
      assert.ok(fine >= 0, 'stringa mai chiusa prima di: ' + ancora);
      i = fine; continue;
    }
    if (testo[i] === '{') { pila.push(testo.slice(da, i).trim()); da = i + 1; }
    else if (testo[i] === '}') {
      assert.ok(pila.length, 'graffe sbilanciate prima di: ' + ancora);
      pila.pop(); da = i + 1;
    }
  }
  const medie = pila.filter(x => x.startsWith('@media'));
  assert.ok(medie.length < 2, '@media annidati intorno a ' + ancora + ': '
    + medie.join(' dentro ') + ' \u2014 questo aiutante ne sa leggere uno solo');
  return medie[0] || '';
}

// Il pezzo di sorgente che comincia all'ancora. `dichiarazione` qui non serve:
// prende solo le dichiarazioni di primo livello, e le sezioni di una pagina
// stanno dentro la funzione che la disegna.
export const fettaDi = (src, ancora, quanto = 3000) => {
  const i = src.indexOf(ancora);
  assert.ok(i >= 0, 'nel sorgente non c\u2019e\u2019: ' + ancora);
  return src.slice(i, i + quanto);
};
