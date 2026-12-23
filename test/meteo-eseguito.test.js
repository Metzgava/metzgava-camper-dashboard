// Il meteo, eseguito.
//
// Le prove di `meteo-tre-tipi.test.js` leggono il sorgente: vedono una
// cancellazione, non una condizione storta. Queste **eseguono** le funzioni
// pure, ed e' per questo che esistono: due difetti veri erano passati sotto
// le regex.
import test from 'node:test';
import assert from 'node:assert/strict';

// `meteo.js` tira dentro `db.js`, che al caricamento pretende un
// DATABASE_URL. Non serve nessun database: la connessione e' pigra e queste
// prove chiamano solo funzioni pure. Un indirizzo finto basta a far caricare
// il modulo, e lo mettiamo prima dell'import perche' gli import veri vengono
// risolti tutti insieme all'inizio.
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://nessuno@localhost:1/nessuno';
const { sorgenteMeteo, dettoMeteo, mediaDegliAnni } = await import('../src/lib/meteo.js');

// --- la media di «di solito qui in questo periodo» -------------------------

// L'archivio, chiesto fra due date, torna **tutti i giorni in mezzo**: per il
// 15 maggio 2027 sono 1462 giorni, inverni compresi. Mediarli tutti dava 7/12
// gradi su Skye invece degli 8/16 dei soli 15 maggio: quattro gradi di massima
// in meno, e l'icona pescata dalla stagione sbagliata. Chi legge «di solito
// qui in questo periodo» si attrezza per quei numeri.
test('la media prende solo lo stesso giorno degli anni passati, non tutto il periodo', () => {
  // Cinque 15 maggio caldi dentro un mare di giorni freddi.
  const time = [], tmax = [], tmin = [], code = [];
  for (let a = 2022; a <= 2026; a++) {
    for (let g = 1; g <= 20; g++) {
      const d = `${a}-05-${String(g).padStart(2, '0')}`;
      time.push(d);
      const eIlGiorno = g === 15;
      tmax.push(eIlGiorno ? 16 : 2);
      tmin.push(eIlGiorno ? 8 : -4);
      code.push(eIlGiorno ? 0 : 71);
    }
  }
  const m = mediaDegliAnni({ daily: { time, weather_code: code, temperature_2m_max: tmax, temperature_2m_min: tmin } }, '2027-05-15');
  assert.equal(m.tmax, 16, `media sbagliata: ha preso tutto il periodo (${m.tmax} invece di 16)`);
  assert.equal(m.tmin, 8, 'la minima viene da tutto il periodo, non dai 15 maggio');
  assert.equal(m.codice, 0, 'l\u2019icona viene dalla stagione sbagliata: la neve dei giorni intorno');
});

test('senza nemmeno un giorno che combaci, niente da dire', () => {
  const m = mediaDegliAnni({ daily: { time: ['2022-01-01'], weather_code: [3],
    temperature_2m_max: [4], temperature_2m_min: [1] } }, '2027-05-15');
  assert.equal(m, null, 'inventa una media da giorni che non c\u2019entrano');
});

test('l’archivio vuoto non diventa uno zero', () => {
  assert.equal(mediaDegliAnni({ daily: { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [] } }, '2027-05-15'), null);
  assert.equal(mediaDegliAnni(null, '2027-05-15'), null);
});

// --- quale sorgente, e che nome prende -------------------------------------

const ADESSO = Date.parse('2026-12-23T15:00:00Z');
const giornoDa = n => new Date(ADESSO + n * 864e5).toISOString().slice(0, 10);

test('un giorno oltre l’orizzonte e’ una media, e l’URL chiede l’archivio', () => {
  const s = sorgenteMeteo(57.12, -6.08, '2027-05-15', ADESSO);
  assert.equal(s.tipo, 'media');
  assert.match(s.url, /archive-api/);
});

test('un giorno dentro l’orizzonte e’ una previsione', () => {
  const s = sorgenteMeteo(57.12, -6.08, giornoDa(3), ADESSO);
  assert.equal(s.tipo, 'previsione');
  assert.match(s.url, /v1\/forecast/);
});

// **Il giorno di oggi non e' ancora un fatto.** Il confine stava a mezzogiorno
// UTC: dopo le 12 il giorno in corso risultava «passato», e quel che tornava
// dall'endpoint delle previsioni - che per oggi e' in buona parte previsione -
// veniva salvato come osservazione. E un'osservazione non si riscrive mai:
// restava li' per sempre a dire «il tempo di quel giorno».
test('oggi non viene ancora chiamato osservazione, nemmeno nel pomeriggio', () => {
  const oggi = new Date(ADESSO).toISOString().slice(0, 10);
  assert.equal(sorgenteMeteo(57.12, -6.08, oggi, ADESSO).tipo, 'previsione',
    'il tempo di oggi pomeriggio viene congelato come fatto compiuto');
});

test('un giorno finito davvero e’ un’osservazione', () => {
  assert.equal(sorgenteMeteo(57.12, -6.08, giornoDa(-3), ADESSO).tipo, 'osservazione');
});

test('nel Regno Unito la previsione usa il modello del Met Office, fuori no', () => {
  assert.match(sorgenteMeteo(57.12, -6.08, giornoDa(3), ADESSO).url, /ukmo/i);
  assert.ok(!/ukmo/i.test(sorgenteMeteo(45.9, 12.3, giornoDa(3), ADESSO).url),
    'il modello UKMO viene usato anche dove non copre');
});

// --- come si dice a parole --------------------------------------------------

test('le tre parole si distinguono, e l’ora e’ quella di casa', () => {
  assert.equal(dettoMeteo('osservazione'), 'il tempo di quel giorno');
  assert.match(dettoMeteo('media'), /non \u00e8 una previsione/);
  // Il server gira con l'orologio su UTC: senza dire il fuso, l'ora della
  // lettura arriva al proprietario indietro di un'ora o due.
  const detto = dettoMeteo('previsione', '2026-12-23T11:16:00Z');
  assert.match(detto, /previsione/);
  assert.match(detto, /12:16/, `l\u2019ora non e\u2019 quella italiana: "${detto}"`);
});
