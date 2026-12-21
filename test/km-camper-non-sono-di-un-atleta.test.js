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

// Le funzioni su cui quella estratta si appoggia si forniscono da fuori: cosi'
// si prova una regola per volta, e si vede subito se una di loro sparisce.
const presaDalSorgente = (nome, appoggi = {}) => {
  const apre = `const ${nome} = `;
  const i = app.indexOf(apre);
  assert.ok(i > 0, `${nome} non si trova piu’ nella pagina`);
  const chiude = app.indexOf('\n};', i);
  assert.ok(chiude > i, `non trovo la fine di ${nome}`);
  const nomi = Object.keys(appoggi);
  return new Function(...nomi, `return (${app.slice(i + apre.length, chiude + 2)});`)(...nomi.map(n => appoggi[n]));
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

// ---------------------------------------------------------------------------
// I viaggi contano anche se non si e' allenato nessuno.
//
// **Chiesto dal proprietario il 21/12/2026**, guardando i totali veri (6558
// contro 6120): «siamo sempre insieme in camper indipendentemente dagli
// allenamenti» -- e gli mancava il viaggio della cresima di Paolo, dove non
// si era allenato ne' lui ne' Cate. Con la riparazione di prima quel viaggio
// restava fuori dal conto di tutti e due: uguali, ma sbagliati uguali.
//
// Quindi i km del camper non si decidono piu' dagli allenamenti per niente:
// si decidono dai viaggi. Il filtro dell'atleta, lo sport e la fonte
// riguardano le attivita' e non li toccano; viaggio, stato, periodo e ricerca
// sono del viaggio e restano.
const pianificatoMaturo = presaDalSorgente('pianificatoMaturo');
const viaggiCheContano = presaDalSorgente('viaggiCheContano', { pianificatoMaturo });

const v = (id, da, a, extra = {}) => ({ id, stato: 'closed', titolo: `Viaggio ${id}`, da, a, ...extra });
const idsDi = r => r.map(x => x.id);

test('un viaggio senza uscite di nessuno conta lo stesso', () => {
  // E' il caso della cresima: in camper ci sono andati, allenarsi no.
  const viaggi = [v(1, '2026-06-01', '2026-06-10'), v(2, '2026-09-01', '2026-09-05')];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, {})), [1, 2]);
});

test('un viaggio ancora da partire non conta: quei km non sono stati guidati', () => {
  // I pianificati hanno tappe teoriche. Sommarle prima della partenza direbbe
  // di aver guidato dove non si e' ancora andati: e' l'errore che rassicura.
  const viaggi = [v(1, '2026-06-01', '2026-06-10'), v(9, '2027-07-01', '2027-07-20', { stato: 'bozza' })];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, {}, '2026-12-21')), [1]);
});

test('un pianificato conta da quando matura la data di partenza', () => {
  // **Chiesto dal proprietario il 21/12/2026.** Un pianificato non diventa
  // «aperto» da solo: resta tale finche' non lo si apre a mano. Ma dal giorno
  // della partenza quei chilometri si stanno facendo, e tenerli fuori farebbe
  // sparire un viaggio in corso dai totali.
  const viaggi = [v(9, '2027-07-01', '2027-07-20', { stato: 'bozza' })];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, {}, '2027-06-30')), []);
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, {}, '2027-07-01')), [9], 'il giorno della partenza conta gia’');
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, {}, '2027-07-10')), [9]);
});

test('un pianificato senza data di partenza non matura mai', () => {
  // Non si sa quando comincia, quindi non si sa quando quei km diventano
  // veri: dire di si’ sarebbe inventarsi la data.
  const viaggi = [v(9, null, null, { stato: 'bozza' })];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, {}, '2027-07-10')), []);
});

test('i viaggi normali non li tocca la data di oggi', () => {
  // La maturazione riguarda i pianificati: un viaggio fatto conta sempre,
  // anche se e' nel futuro per un orologio sbagliato.
  const viaggi = [v(1, '2099-01-01', '2099-01-10')];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, {}, '2026-12-21')), [1]);
});

test('fuori dalle date scelte un viaggio non conta', () => {
  const viaggi = [v(1, '2026-06-01', '2026-06-10'), v(2, '2026-09-01', '2026-09-05')];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, { dal: '2026-08-01', al: '2026-12-31' })), [2]);
});

test('un viaggio a cavallo del periodo conta', () => {
  // Mezzo viaggio dentro e' comunque viaggio: scartarlo toglierebbe km veri.
  const viaggi = [v(1, '2026-07-28', '2026-08-04')];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, { dal: '2026-08-01', al: '2026-08-31' })), [1]);
});

test('anni e mesi guardano tutto l’arco del viaggio, non solo il giorno di partenza', () => {
  const capodanno = [v(1, '2026-12-28', '2027-01-04')];
  assert.deepEqual(idsDi(viaggiCheContano(capodanno, { anni: ['2027'] })), [1]);
  assert.deepEqual(idsDi(viaggiCheContano(capodanno, { mesi: ['0'] })), [1]);
  assert.deepEqual(idsDi(viaggiCheContano(capodanno, { mesi: ['5'] })), []);
});

test('scegliere un viaggio per nome vince sul periodo', () => {
  // Cercarlo e non trovarlo sembrerebbe che non sia mai esistito.
  const viaggi = [v(1, '2026-06-01', '2026-06-10'), v(2, '2026-09-01', '2026-09-05')];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, { ids: ['1'], dal: '2026-08-01', al: '2026-12-31' })), [1]);
});

test('un viaggio senza date entra solo finche’ non si sceglie un periodo', () => {
  // Senza date non si sa dove collocarlo: tenerlo dentro un periodo scelto
  // sarebbe dire che c'era, e non lo sappiamo.
  const viaggi = [v(1, null, null)];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, {})), [1]);
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, { anni: ['2026'] })), []);
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, { dal: '2026-01-01' })), []);
});

test('lo stato e la ricerca restano, perche’ sono del viaggio', () => {
  const viaggi = [v(1, '2026-06-01', '2026-06-10', { stato: 'open', titolo: 'Cresima Paolo' }),
                  v(2, '2026-09-01', '2026-09-05', { titolo: 'Lofoten' })];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, { stati: ['open'] })), [1]);
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, { cerca: 'cresima' })), [1]);
});

test('un viaggio aperto senza rientro arriva fino a oggi', () => {
  // `a` lo risolve la pagina come fa `giorniViaggio`; qui si prova che un
  // viaggio aperto che e' cominciato prima del periodo ci rientra.
  const oggi = new Date().toISOString().slice(0, 10);
  const viaggi = [v(1, '2020-01-01', oggi, { stato: 'open' })];
  assert.deepEqual(idsDi(viaggiCheContano(viaggi, { dal: oggi, al: oggi })), [1]);
});

// ---------------------------------------------------------------------------
// I totali: km guidati e ore al volante dei viaggi in elenco.
const totaliDeiViaggi = presaDalSorgente('totaliDeiViaggi');

test('i totali sommano esattamente i viaggi in elenco', () => {
  // Il riquadro e le righe della tabella devono dire la stessa cosa: chi entra
  // lo decide `viaggiCheContano`, qui non si scarta piu' niente. Un viaggio
  // tolto solo dal totale farebbe un riquadro che non torna con le sue righe.
  const dati = { 1: { km: 476, minuti_guida: 600 }, 2: { km: 449, minuti_guida: 320 } };
  const r = totaliDeiViaggi(['1', '2', '0'], id => dati[id]);
  assert.equal(r.km, 925);
  assert.equal(r.minuti, 920);
});

test('un viaggio in elenco che non conta non porta chilometri', () => {
  // Il caso vero: un pianificato che deve ancora partire, finito in elenco
  // perche' ci si era attaccato un allenamento. In tabella la sua riga mostra
  // «—», quindi il riquadro e le righe continuano a dire la stessa cosa.
  const dati = { 1: { km: 476, minuti_guida: 600 }, 2: { km: 449, minuti_guida: 320 } };
  const r = totaliDeiViaggi(['1', '2'], id => dati[id], id => id === '1');
  assert.deepEqual(r, { km: 476, minuti: 600 });
});

test('una chiave che non e’ un viaggio non porta chilometri', () => {
  // «Senza viaggio» sta in elenco con le sue uscite, ma non ha tappe.
  assert.deepEqual(totaliDeiViaggi(['0'], () => undefined), { km: 0, minuti: 0 });
});

test('il cruscotto passa i viaggi ai totali, non gli allenamenti', () => {
  const i = app.indexOf('const disegna = () => {');
  const j = app.indexOf('viaggiCheContano(', i);
  assert.ok(i > 0 && j > i, 'il cruscotto non chiede piu’ quali viaggi contano');
  const k = app.indexOf('viaggiDelCruscotto(', i);
  assert.ok(k > 0 && app.slice(k, app.indexOf(';', k)).split(',').length >= 3,
    'i viaggi non arrivano all’elenco del cruscotto');
});

// ---------------------------------------------------------------------------
// L'etichetta dello stato, nella tabella del Cruscotto.
//
// Finche' i viaggi arrivavano dagli allenamenti, un pianificato li' dentro era
// una rarita'. Adesso che i pianificati partiti entrano da soli, l'etichetta
// si legge tutti i giorni -- e diceva «chiuso» di un viaggio che e' in corso.
const etichettaStato = presaDalSorgente('etichettaStato');

test('un pianificato non si chiama ne’ aperto ne’ chiuso', () => {
  assert.deepEqual(etichettaStato('bozza'), { classe: 'bozza', testo: 'in preparazione' });
});

test('aperto e chiuso restano quelli di prima', () => {
  assert.deepEqual(etichettaStato('open'), { classe: 'open', testo: 'aperto' });
  assert.deepEqual(etichettaStato('closed'), { classe: 'closed', testo: 'chiuso' });
});
