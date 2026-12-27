// **La pagina non torna in cima da sola.**
//
// La pagina di un viaggio aspettava le soste all'arrivo cosi': se una tappa non
// le aveva ancora, fra dodici secondi `render()` -- la pagina rifatta da capo.
// `render()` senza «mantieniPosizione» riporta lo sguardo a zero, cioe' in
// cima: chi stava leggendo a meta' pagina si ritrovava all'inizio. E il
// rifacimento ritrovava le stesse tappe senza soste e riarmava l'attesa: ogni
// dodici secondi, per sempre. Misurato il 27/12/2026 in produzione: il viaggio
// di Scozia ha 32 tappe su 32 senza soste all'arrivo, e nessuno le sta
// cercando -- il server le cerca solo quando una tappa nasce o cambia
// destinazione. L'attesa era senza fine per costruzione.
//
// Qui si prova la funzione vera, con un orologio finto: non «c'e' scritto
// restaQui», ma «chiede al server, e rifa' la pagina solo quando il numero e'
// cresciuto».
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui, fettaDi } from './sorgente.js';

const app = sorgente('public/app.js');

// Un orologio che non passa da solo: i rinvii stanno in coda e scattano
// quando glielo si dice.
const orologio = () => {
  const coda = [];
  let prossimo = 1;
  return {
    dopo(f, ms) { const t = prossimo++; coda.push({ t, f, ms }); return t; },
    ferma(t) { const i = coda.findIndex(x => x.t === t); if (i >= 0) coda.splice(i, 1); },
    async scatta() { const x = coda.shift(); if (!x) return false; await x.f(); return true; },
    get quanti() { return coda.length; },
    get attese() { return coda.map(x => x.ms); },
  };
};

const attesa = (attorno = {}) => esegui(app, ['attesaSoste', 'aspettaLeSoste'], attorno);

test('quando le soste arrivano davvero, la pagina si rifa una volta sola', async () => {
  const o = orologio();
  const chieste = [{ pronte: 0, tappe: 2 }, { pronte: 1, tappe: 2 }];
  let rifatte = 0;
  const { aspettaLeSoste } = attesa();
  aspettaLeSoste(7, 0, { chiedi: async () => chieste.shift(), ridisegna: () => { rifatte++; },
    qui: () => true, dopo: o.dopo, ferma: o.ferma });

  await o.scatta();                       // primo giro: niente di nuovo
  assert.equal(rifatte, 0, 'niente di nuovo, niente rifacimento');
  await o.scatta();                       // secondo giro: ne e' arrivata una
  assert.equal(rifatte, 1);
  assert.equal(o.quanti, 0, 'rifatta la pagina, l\u2019attesa si ferma: la riarma il disegno nuovo');
});

test('se nessuno le sta cercando, l\u2019attesa finisce e la pagina non si rifa mai', async () => {
  const o = orologio();
  let chiesto = 0, rifatte = 0;
  const { aspettaLeSoste } = attesa();
  aspettaLeSoste(7, 0, { chiedi: async () => (chiesto++, { pronte: 0, tappe: 32 }), ridisegna: () => { rifatte++; },
    qui: () => true, dopo: o.dopo, ferma: o.ferma, giri: 4 });

  for (let i = 0; i < 10; i++) await o.scatta();
  assert.equal(chiesto, 4, 'quattro giri e basta, non per sempre');
  assert.equal(rifatte, 0, 'non e\u2019 arrivato niente: la pagina non si tocca');
  assert.equal(o.quanti, 0, 'nessun rinvio appeso');
});

test('mentre scorre il filmato non si chiede niente, e il giro non si consuma', async () => {
  const o = orologio();
  let chiesto = 0, occupata = true;
  const { aspettaLeSoste } = attesa();
  aspettaLeSoste(7, 0, { chiedi: async () => (chiesto++, { pronte: 0, tappe: 2 }), ridisegna: () => {},
    qui: () => true, occupato: () => occupata, dopo: o.dopo, ferma: o.ferma, giri: 2 });

  await o.scatta(); await o.scatta(); await o.scatta();
  assert.equal(chiesto, 0, 'mentre il filmato scorre non si disturba il server');
  assert.equal(o.quanti, 1, 'ma si riprova dopo');
  occupata = false;
  await o.scatta();
  assert.equal(chiesto, 1, 'finito il filmato, riprende da dove stava');
});

test('cambiato viaggio, l\u2019attesa si spegne', async () => {
  const o = orologio();
  let chiesto = 0;
  const { aspettaLeSoste } = attesa();
  aspettaLeSoste(7, 0, { chiedi: async () => (chiesto++, { pronte: 0, tappe: 2 }), ridisegna: () => {},
    qui: () => false, dopo: o.dopo, ferma: o.ferma });

  await o.scatta();
  assert.equal(chiesto, 0, 'questa pagina non c\u2019e\u2019 piu\u2019: non si chiede e non si rifa');
  assert.equal(o.quanti, 0);
});

test('un\u2019attesa sola per volta: le vecchie si spengono', async () => {
  // Ogni rifacimento della pagina ne armava una nuova senza spegnere la
  // vecchia, e nessuna veniva mai fermata: piu' tenevi aperta l'app, piu'
  // spesso saltava.
  const o = orologio();
  const { aspettaLeSoste } = attesa();
  const comuni = { chiedi: async () => ({ pronte: 0, tappe: 2 }), ridisegna: () => {}, qui: () => true,
    dopo: o.dopo, ferma: o.ferma };
  aspettaLeSoste(7, 0, comuni);
  aspettaLeSoste(7, 0, comuni);
  aspettaLeSoste(7, 0, comuni);
  assert.equal(o.quanti, 1, 'tre disegni, un\u2019attesa');
});

test('l\u2019attesa non martella: dodici secondi fra un giro e l\u2019altro', () => {
  const o = orologio();
  const { aspettaLeSoste } = attesa();
  aspettaLeSoste(7, 0, { chiedi: async () => ({ pronte: 0, tappe: 2 }), ridisegna: () => {},
    qui: () => true, dopo: o.dopo, ferma: o.ferma });
  assert.deepEqual(o.attese, [12000]);
});

test('la pagina del viaggio non si rifa piu alla cieca', () => {
  const coda = fettaDi(app, 'if (legs.some(l => !l.pois))', 1200);
  assert.ok(/aspettaLeSoste\(/.test(coda), 'l\u2019attesa passa dalla funzione che chiede prima');
  assert.ok(!/setTimeout\([\s\S]{0,400}?\brender\(\)/.test(coda),
    'niente piu\u2019 «fra dodici secondi rifai tutto», che riportava in cima');
});

test('e quando rifa, mantiene lo sguardo dov\u2019era', () => {
  const coda = fettaDi(app, 'if (legs.some(l => !l.pois))', 1200);
  // «rifai» non si puo' nominare qui dentro: una prova di dicembre sorveglia
  // che viewTrip non chiami quella variabile, che e' della pianificazione e
  // qui non esiste. La chiave si chiama `ridisegna`.
  assert.ok(/ridisegna:\s*restaQui/.test(coda), 'si rifa senza riportare in cima');
});

test('non si dice «cerco aree sosta» quando nessuno le sta cercando', () => {
  // Era una bugia rassicurante: la tappa senza soste diceva «cerco aree
  // sosta...» e non le cercava nessuno, ne' allora ne' mai.
  assert.ok(!/cerco aree sosta/.test(app), 'niente attesa finta');
  assert.ok(/soste non cercate|non cercate|Cerca le soste/i.test(app),
    'si dice come stanno le cose, e si offre di cercarle');
});

// ---- le due rotte che reggono l'attesa ----
const trips = sorgente('src/routes/trips.js');

test('il server sa dire quante tappe hanno gia le soste', () => {
  const r = fettaDi(trips, "router.get('/trips/:id/soste-pronte'", 700);
  assert.ok(/trip_id=\$1/.test(r), 'si contano le tappe di quel viaggio, non tutte');
  assert.ok(/pois IS NOT NULL/.test(r), 'pronte = quelle che le soste ce le hanno');
  assert.ok(/count\(\*\)/.test(r), 'e quante sono in tutto, per sapere quando non manca piu\u2019 niente');
});

test('cercarle davvero tocca solo le tappe che non le hanno', () => {
  const r = fettaDi(trips, "router.post('/trips/:id/soste-arrivo'", 1400);
  assert.ok(/pois IS NULL/.test(r), 'chi le ha gia\u2019 non si ricerca: sarebbe una richiesta buttata');
  assert.ok(/to_lat IS NOT NULL/.test(r), 'senza coordinate non c\u2019e\u2019 niente intorno a cui cercare');
  assert.ok(/trip_id=\$1/.test(r));
});

test('le soste si cercano una alla volta, con una pausa', () => {
  // Il servizio che le trova e' pubblico e gratuito: trentadue richieste in
  // fila non si fanno. La rotta risponde subito e il lavoro continua dietro.
  const r = fettaDi(trips, "router.post('/trips/:id/soste-arrivo'", 1400);
  assert.ok(/setTimeout\(r, 3000\)|setTimeout\(res, 3000\)/.test(r), 'tre secondi fra una tappa e l\u2019altra');
  assert.ok(/res\.json\(\{\s*avviate/.test(r), 'si risponde subito quante ne sono partite');
});

test('la pagina offre di cercarle, e lo fa sulle tappe del viaggio', () => {
  // Due punti con lo stesso nome: il pulsante disegnato e il gestore che lo
  // ascolta. Qui si guarda il gestore, che e' dove sta il lavoro.
  assert.ok(/data-cerca-soste\b[^]{0,200}Cerca le soste/.test(app), 'il pulsante c\u2019e\u2019 e dice cosa fa');
  const f = fettaDi(app, "$('[data-cerca-soste]')", 1400);
  assert.ok(/soste-arrivo/.test(f), 'il pulsante chiama la rotta che le cerca');
  assert.ok(/aspettaLeSoste\(/.test(f), 'e da\u2019 il via all\u2019attesa: adesso qualcuno le sta cercando davvero');
});
