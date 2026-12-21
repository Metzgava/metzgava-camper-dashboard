// I km in camper non appartengono a un atleta.
//
// **Chiesto dal proprietario il 21/12/2026**: «i totali dei km in camper di
// Caterina devono sempre essere uguali a quelli di Metz, viaggiamo sempre
// insieme». Avevano ragione, e il guasto era uno solo in tutta l'app.
//
// Nel cruscotto delle attivita' l'elenco dei viaggi nasceva **dagli
// allenamenti filtrati**, e il riquadro «Km in camper» sommava i km dei soli
// viaggi finiti li' dentro. Quindi un viaggio in cui aveva corso soltanto uno
// dei due spariva dal totale dell'altro -- e il camper quei chilometri li
// aveva fatti con tutti e due a bordo.
//
// La regola, detta una volta: il filtro dell'atleta risponde a **di chi sono
// le attivita'**, e i chilometri del camper non sono di nessuno in
// particolare. Quindi decide i numeri delle attivita', non quali viaggi
// contano.
//
// La funzione si **estrae dal sorgente e si esegue** coi valori: cercare una
// parola in una finestra di caratteri passa anche sopra una condizione
// rovesciata, e in questo progetto ci siamo gia' cascati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

const presaDalSorgente = nome => {
  const apre = `const ${nome} = `;
  const i = app.indexOf(apre);
  assert.ok(i > 0, `${nome} non si trova piu’ nella pagina`);
  const chiude = app.indexOf('\n};', i);
  assert.ok(chiude > i, `non trovo la fine di ${nome}`);
  return new Function(`return (${app.slice(i + apre.length, chiude + 2)});`)();
};

const viaggiDelCruscotto = presaDalSorgente('viaggiDelCruscotto');

// Due viaggi fatti insieme. Sul primo hanno corso tutti e due, sul secondo
// solo Metz -- Caterina era in camper lo stesso, perche' viaggiano insieme.
const uscita = (atleta, trip, km) => ({
  athlete: atleta, trip_id: trip, trip_title: `Viaggio ${trip}`,
  distance_m: km * 1000, duration_s: 3600, calories: 500,
});
const tutte = [uscita('Metz', 1, 10), uscita('Caterina', 1, 8), uscita('Metz', 2, 12)];
const sue = chi => tutte.filter(w => w.athlete === chi);

test('un viaggio dove ha corso solo uno dei due entra in elenco per tutti e due', () => {
  const diMetz = viaggiDelCruscotto(tutte, sue('Metz'));
  const diCaterina = viaggiDelCruscotto(tutte, sue('Caterina'));
  assert.deepEqual(Object.keys(diCaterina).sort(), Object.keys(diMetz).sort(),
    'i due vedono viaggi diversi, quindi km in camper diversi');
  assert.ok(diCaterina[2], 'il viaggio 2 manca a Caterina: era in camper lo stesso');
});

test('i numeri delle attivita’ restano quelli dell’atleta scelto', () => {
  // Togliere l'atleta dalla scelta dei viaggi non deve togliertelo dai
  // numeri: altrimenti il filtro non filtra piu' niente.
  const diCaterina = viaggiDelCruscotto(tutte, sue('Caterina'));
  assert.equal(diCaterina[1].n, 1);
  assert.equal(diCaterina[1].km, 8);
  assert.equal(diCaterina[2].n, 0, 'le attivita’ di Metz sono finite nel conto di Caterina');
  assert.equal(diCaterina[2].km, 0);
});

test('un viaggio senza attivita’ di nessuno dei due non entra', () => {
  // Il totale resta «dei viaggi in elenco», e l'elenco e' quello delle
  // attivita' della coppia: uguale per tutti e due, che e' il punto.
  assert.equal(viaggiDelCruscotto(tutte, sue('Metz'))[3], undefined);
});

test('le uscite senza viaggio stanno insieme, e non diventano un viaggio', () => {
  const senza = [{ athlete: 'Metz', trip_id: null, distance_m: 5000, duration_s: 600, calories: 100 }];
  const r = viaggiDelCruscotto(senza, senza);
  assert.equal(r[0].titolo, 'Senza viaggio');
  assert.equal(r[0].n, 1);
});

test('il cruscotto sceglie i viaggi senza guardare l’atleta', () => {
  // La funzione giusta chiamata con gli stessi due elenchi non riparerebbe
  // niente: il primo deve venire da un filtro che l'atleta non lo guarda.
  const i = app.indexOf('const disegna = () => {');
  const j = app.indexOf('viaggiDelCruscotto(', i);
  assert.ok(i > 0 && j > i, 'il cruscotto non usa viaggiDelCruscotto');
  // Il primo argomento della chiamata: e' li' che deve stare il filtro senza
  // atleta, perche' e' quello che decide quali viaggi contano.
  const chiamata = app.slice(j, app.indexOf(';', j));
  assert.match(chiamata, /^viaggiDelCruscotto\(filtra\(\{\s*senzaAtleta:\s*true\s*\}\)/,
    'l’elenco dei viaggi nasce ancora dal filtro con l’atleta dentro');
});
