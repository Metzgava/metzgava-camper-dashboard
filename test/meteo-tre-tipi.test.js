// Il meteo che guarda avanti, e che non dimentica quel che ha visto.
//
// Disegno: docs/superpowers/specs/2026-12-23-la-pagina-del-viaggio-design.md
//
// Finora il meteo guardava solo indietro: serviva ai filmati dei viaggi
// finiti, e una riga per punto-giorno bastava. Adesso un giorno puo' avere
// **tre cose diverse** da dire - quel che ha fatto davvero, quel che e'
// previsto, e quel che di solito fa in quel posto in quel mese - e sono tre
// affermazioni di valore diverso.
//
// La regola che tiene tutto: **un'osservazione non si soprascrive mai.** Una
// previsione che cancella un'osservazione scrive «il tempo di quel giorno»
// sopra un'ipotesi, che e' il bugiardo preciso contro cui il capitolo e'
// scritto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente } from './sorgente.js';

const db = sorgente('src/lib/db.js');
const meteo = sorgente('src/lib/meteo.js');

// --- la tabella -----------------------------------------------------------

test('la tabella dice di che tipo e’ ogni riga', () => {
  assert.match(db, /ALTER TABLE meteo ADD COLUMN IF NOT EXISTS tipo\b/,
    'la tabella meteo non sa dire se una riga e\u2019 un\u2019osservazione o una previsione');
});

// Senza allargare la chiave, la previsione letta l'8 maggio e l'osservazione
// che arriva dopo sono **la stessa riga**, e la seconda cancella la prima
// senza che nessuno se ne accorga.
test('la chiave distingue i tre tipi', () => {
  assert.match(db, /PRIMARY KEY \(lat, lon, giorno, tipo\)/,
    'la chiave primaria non comprende il tipo: due tipi si sovrascrivono');
});

// Le righe che c'erano prima sono tutte di viaggi passati, prese
// dall'archivio: nascono «osservazione», che e' quel che sono.
test('le righe vecchie nascono osservazioni, perche’ e’ quel che sono', () => {
  const i = db.indexOf('ADD COLUMN IF NOT EXISTS tipo');
  assert.match(db.slice(i, i + 200), /osservazione/,
    'le righe gia\u2019 scritte non ricevono un tipo: resterebbero senza');
});

// --- chi vince su chi -----------------------------------------------------

test('un’osservazione non viene soprascritta da una previsione', () => {
  const i = meteo.indexOf('ON CONFLICT');
  assert.notEqual(i, -1, 'non trovo piu\u2019 la scrittura del meteo');
  const corpo = meteo.slice(i, i + 700);
  assert.match(corpo, /WHERE\s+meteo\.tipo\s*(<>|!=)\s*'osservazione'|WHERE[\s\S]{0,120}osservazione/,
    'la scrittura sovrascrive qualunque riga, osservazioni comprese');
});

test('una previsione si riscrive solo con una previsione piu’ recente', () => {
  const i = meteo.indexOf('ON CONFLICT');
  assert.match(meteo.slice(i, i + 700), /EXCLUDED\.tipo|preso_at/,
    'niente dice quale delle due previsioni e\u2019 la piu\u2019 recente');
});

// --- che cosa si chiede, e a chi ------------------------------------------

test('un giorno futuro non va chiesto all’archivio', () => {
  assert.match(meteo, /function\s+sorgenteMeteo|const\s+sorgenteMeteo/,
    'manca la funzione che sceglie la sorgente');
  const i = meteo.indexOf('sorgenteMeteo');
  const corpo = meteo.slice(i, meteo.indexOf('\n}', i));
  assert.match(corpo, /archive-api/, 'l\u2019archivio non viene piu\u2019 usato per il passato');
  assert.match(corpo, /tipo:\s*'previsione'|'previsione'/,
    'un giorno dentro l\u2019orizzonte non viene letto come previsione');
  assert.match(corpo, /media|'media'/,
    'oltre l\u2019orizzonte non c\u2019e\u2019 niente: un giorno di maggio 2027 resterebbe muto');
});

// Il Met Office e' quel che il proprietario ha chiesto. Open-Meteo lo serve
// senza chiave attraverso il suo endpoint UKMO, che nel Regno Unito e in
// Irlanda arriva a 2 km di maglia; altrove si usa quello generale.
test('nel Regno Unito si usa il modello del Met Office', () => {
  assert.match(meteo, /ukmo/i, 'il modello del Met Office non viene mai usato');
  const i = meteo.search(/ukmo/i);
  assert.match(meteo.slice(Math.max(0, i - 600), i + 300), /lat|lon|UK|Regno/i,
    'il modello UKMO si usa ovunque, anche dove non copre');
});

// --- quel che non si sa ---------------------------------------------------

// **Mai uno zero, mai un'icona a caso.** Un servizio che non risponde deve
// lasciare il posto vuoto: zero gradi e un sole disegnato sono due
// affermazioni, e tutte e due false.
test('il servizio che non risponde lascia il posto vuoto', () => {
  // Il ripiego giusto non e' «niente» ma «quel che sapevamo gia'»: se in
  // tasca c'e' una previsione di ieri la si mostra, dicendo di quando e'. Il
  // divieto e' inventare, non ricordare.
  assert.match(meteo, /catch[\s\S]{0,260}return gia \? vestito\(gia\) : null/,
    'una chiamata fallita non ripiega su quel che si sapeva, o inventa qualcosa');
  assert.ok(!/tmax:\s*0\b|codice:\s*0\s*[,}]/.test(meteo),
    'c\u2019e\u2019 uno zero scritto a mano dove dovrebbe esserci «non lo so»');
});

// --- come si dice a parole ------------------------------------------------

// Le tre parole devono essere diverse fra loro: se una previsione e
// un'osservazione si leggono uguali, il tipo nella tabella non serve a
// niente, perche' chi guarda non lo vede.
test('le tre parole sono diverse, e dicono di che si tratta', () => {
  assert.match(meteo, /function\s+dettoMeteo|const\s+dettoMeteo/, 'manca dettoMeteo');
  const i = meteo.indexOf('dettoMeteo');
  const corpo = meteo.slice(i, meteo.indexOf('\n}', i) + 2);
  assert.match(corpo, /il tempo di quel giorno/i, 'manca la parola dell\u2019osservazione');
  assert.match(corpo, /previsione/i, 'manca la parola della previsione');
  assert.match(corpo, /non \u00e8 una previsione|non e\u2019 una previsione/i,
    'la media non dice che non e\u2019 una previsione: si legge come se lo fosse');
});
