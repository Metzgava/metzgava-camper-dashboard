// I totali dei viaggi contano le righe mature, e dicono cosa hanno lasciato
// fuori.
//
// Disegno: docs/superpowers/specs/2026-12-22-maturita-spunta-e-contrasto-design.md
//
// **Chiesto dal proprietario il 22/12/2026**: «i totali dei km dei viaggi in
// pianificazione non vanno sommati al totale viaggi fino a che la data non
// matura». Prima la regola era tutta del viaggio -- un pianificato entrava nei
// totali il giorno della partenza, e da quel momento **per intero**, comprese
// le tappe di tre settimane dopo. Le spese non avevano nessuna regola.
//
// Adesso conta la data della riga: una tappa dal giorno in cui e' datata, una
// spesa dalla data che porta. L'acconto pagato a dicembre conta a dicembre, i
// 4.329 km della Scozia aspettano di essere guidati.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';
import { SOLO_TAPPE_MATURE, SOLO_SPESE_MATURE, dataDellaSpesa } from '../src/lib/viaggi-maturi.js';

const app = sorgente('public/app.js');

// `totaliDeiRiquadri` usa tre cose che non dichiara: la regola dei viaggi, la
// durata di un viaggio e il formato delle date. Si passano gia' pronte.
const { totaliDeiRiquadri } = esegui(app, ['totaliDeiRiquadri'], {
  pianificatoMaturo: (stato, da, oggi) => stato !== 'bozza' ? true : !!da && da <= oggi,
  giorniViaggio: () => 1,
  iso: d => String(d).slice(0, 10),
});

test('i chilometri di un pianificato senza date non entrano nel totale', () => {
  const r = totaliDeiRiquadri([
    { status: 'bozza', start_date: null, km: 4329, km_maturi: 0, km_senza_data: 4329, total: 101.62, total_maturo: 101.62, strada: 0, strada_matura: 0 },
    { status: 'closed', start_date: '2026-10-01', km: 1200, km_maturi: 1200, km_senza_data: 0, total: 800, total_maturo: 800, strada: 300, strada_matura: 300 },
  ], '2026-12-22');
  assert.equal(r.km, 1200);
  assert.equal(r.km_fuori, 4329);
  assert.equal(r.km_senza_data, 4329, 'senza data non e\u2019 «un giorno futuro», e\u2019 «un giorno che non si sa»');
});

test('una spesa gia\u2019 uscita conta anche se il viaggio deve partire', () => {
  // L'acconto DFDS di 101,62 EUR: nasconderlo sbaglierebbe dalla parte che
  // rassicura.
  const r = totaliDeiRiquadri([
    { status: 'bozza', start_date: '2027-05-08', km: 4329, km_maturi: 0, km_senza_data: 0, total: 101.62, total_maturo: 101.62, strada: 0, strada_matura: 0 },
  ], '2026-12-22');
  assert.equal(r.spesa, 101.62);
  assert.equal(r.spesa_fuori, 0);
  assert.equal(r.km_senza_data, 0, 'qui le tappe una data ce l\u2019hanno');
});

// Trovato dalla revisione finale, sul database di prova, e il risultato era
// **esattamente rovesciato**. Il numero si contava dalla data di partenza del
// **viaggio**, ma il disegno parlava delle **tappe**: «Una tappa senza data si
// conta a parte e si dice con parole sue: non e' un giorno futuro, e' un
// giorno che non si sa».
//
// Le due cose non coincidono mai, e in produzione nemmeno: la Scozia ha una
// data di partenza e ventotto tappe senza data. I suoi 4.329 km finivano sotto
// «entrano da soli, ognuno il giorno suo» -- che e' falso, non entreranno mai
// finche' le tappe non hanno una data -- e il ramo scritto apposta per loro
// non sarebbe comparso mai.
test('i chilometri senza data sono quelli delle tappe, non dei viaggi', () => {
  // Lofoten: la data di partenza c'e', le due tappe no. Ebridi: nessuna data
  // di partenza, ma le tappe sono datate e matureranno da sole.
  const r = totaliDeiRiquadri([
    { status: 'bozza', start_date: '2027-07-04', km: 449.1, km_maturi: 0, km_senza_data: 449.1, total: 0, total_maturo: 0, strada: 0, strada_matura: 0 },
    { status: 'bozza', start_date: null, km: 76.5, km_maturi: 0, km_senza_data: 0, total: 0, total_maturo: 0, strada: 0, strada_matura: 0 },
  ], '2026-12-22');
  assert.equal(r.km_fuori, 525.6);
  assert.equal(r.km_senza_data, 449.1,
    'i chilometri che aspettano una data sono quelli di Lofoten, non quelli delle Ebridi');
});

test('quello che aspetta una data non puo\u2019 essere piu\u2019 di quello che e\u2019 rimasto fuori', () => {
  // Prima, un viaggio concluso senza data di partenza portava tutti i suoi
  // chilometri qui dentro pur essendo maturo: la pagina diceva «non ancora nei
  // totali: 100 km... di quei chilometri 1200 aspettano una data».
  const r = totaliDeiRiquadri([
    { status: 'closed', start_date: null, km: 1200, km_maturi: 1200, km_senza_data: 0, total: 0, total_maturo: 0, strada: 0, strada_matura: 0 },
    { status: 'bozza', start_date: '2027-05-08', km: 100, km_maturi: 0, km_senza_data: 100, total: 0, total_maturo: 0, strada: 0, strada_matura: 0 },
  ], '2026-12-22');
  assert.equal(r.km_fuori, 100);
  assert.ok(r.km_senza_data <= r.km_fuori,
    `${r.km_senza_data} km aspettano una data ma fuori dai totali ce ne sono solo ${r.km_fuori}`);
});

test('il numero arriva dal database, non si rifa\u2019 nel browser', () => {
  const i = app.indexOf('const totaliDeiRiquadri');
  const corpo = app.slice(i, app.indexOf('\n};', i));
  const riga = corpo.split('\n').find(l => /km_senza_data:/.test(l));
  assert.ok(riga, 'il campo non si somma piu\u2019');
  assert.ok(/somma\(/.test(riga), 'non si somma come gli altri numeri del database');
  assert.ok(!/start_date/.test(riga),
    'i chilometri senza data si contano ancora dalla data di partenza del viaggio');
  // start_date resta, ma per i riquadri «Viaggi» e «Giorni»: quelli contano
  // viaggi, e la regola della partenza e' la loro.
  assert.ok(/start_date/.test(corpo), 'i riquadri dei viaggi non guardano piu\u2019 la partenza');
});

test('la rotta chiede al database i chilometri senza data', () => {
  const rotte = sorgente('src/routes/trips.js');
  const i = rotte.indexOf('AS km_senza_data');
  assert.ok(i > 0, 'elencoViaggi non chiede i chilometri delle tappe senza data');
  // La sottoquery intera: dentro ce n'e' un'altra, quella del viaggio
  // concluso, quindi non basta risalire all'ultima parentesi aperta.
  const sotto = rotte.slice(i - 420, i);
  assert.ok(/date IS NULL/.test(sotto), 'non guarda le tappe senza data');
  assert.ok(/SOLO_TAPPE_SCELTE/.test(sotto), 'conta anche le tappe messe da parte');
  assert.ok(/closed/.test(sotto),
    'dentro un viaggio concluso una tappa senza data e\u2019 gia\u2019 matura: non aspetta niente');
});

test('l\u2019euro al chilometro usa due numeri della stessa misura', () => {
  const r = totaliDeiRiquadri([
    { status: 'open', start_date: '2026-12-01', km: 1000, km_maturi: 400, total: 500, total_maturo: 200, strada: 250, strada_matura: 100 },
  ], '2026-12-22');
  assert.equal(r.km, 400);
  assert.equal(r.al_km, 0.25, 'strada_matura / km_maturi, non strada / km');
});

test('senza chilometri maturi l\u2019euro al chilometro non si inventa', () => {
  const r = totaliDeiRiquadri([
    { status: 'bozza', start_date: null, km: 4329, km_maturi: 0, total: 101.62, total_maturo: 101.62, strada: 0, strada_matura: 0 },
  ], '2026-12-22');
  assert.equal(r.al_km, null);
});

test('quello che e\u2019 rimasto fuori nasce da due numeri del database, non da un confronto nel browser', () => {
  // Il database sta su Railway e il telefono in Italia: a cavallo della
  // mezzanotte «oggi» non e' lo stesso giorno. Se la riga confrontasse le date
  // da se', direbbe un numero che il riquadro smentisce.
  const i = app.indexOf('const totaliDeiRiquadri');
  const j = app.indexOf('\n};', i);
  assert.ok(i > 0 && j > i, 'totaliDeiRiquadri non si trova piu\u2019');
  const corpo = app.slice(i, j);
  assert.ok(/km_maturi/.test(corpo) && /total_maturo/.test(corpo));
  assert.ok(!/rigaMatura|CURRENT_DATE|new Date\(\)/.test(corpo),
    'i numeri maturi arrivano dal database: qui si sommano e basta');
});

test('elencoViaggi chiede al database anche i numeri maturi', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf('export async function elencoViaggi');
  const j = src.indexOf('FROM trips t JOIN users u', i);
  assert.ok(i > 0 && j > i, 'elencoViaggi non si trova piu\u2019');
  const q = src.slice(i, j);
  for (const campo of ['km_maturi', 'total_maturo', 'strada_matura']) {
    assert.ok(q.includes(campo), 'manca ' + campo);
  }
  assert.ok(q.includes('SOLO_TAPPE_MATURE') && q.includes('SOLO_SPESE_MATURE'),
    'i numeri maturi non passano dai frammenti condivisi');
});

test('il riepilogo passa dal frammento nuovo', () => {
  const src = sorgente('src/routes/trips.js');
  const i = src.indexOf("router.get('/summary'");
  const j = src.indexOf('res.json({ from, to, group, totals', i);
  assert.ok(i > 0 && j > i, 'il riepilogo non si trova piu\u2019');
  assert.ok(src.slice(i, j).includes('SOLO_TAPPE_MATURE'),
    'i km del riepilogo non maturano piu\u2019 per riga');
});

test('i frammenti SQL parlano dei campi giusti e del confronto giusto', () => {
  // Non si possono eseguire qui, ma si puo' pretendere che nominino le cose su
  // cui si reggono: la data della riga, il confronto con oggi, e l'uscita di
  // sicurezza dei viaggi conclusi.
  for (const [nome, sql, tabella] of [['tappe', SOLO_TAPPE_MATURE, 'legs'], ['spese', SOLO_SPESE_MATURE, 'expenses']]) {
    assert.ok(/CURRENT_DATE/.test(sql), nome + ': manca il confronto con oggi');
    assert.ok(new RegExp(tabella + '\\.date').test(sql), nome + ': non guarda la data della riga');
    assert.ok(/'closed'/.test(sql), nome + ': manca l\u2019uscita di sicurezza dei viaggi conclusi');
  }
  assert.ok(/legs\.date IS NOT NULL/.test(SOLO_TAPPE_MATURE), 'una tappa senza data deve restare fuori');
});

// ---- La data di una spesa nata da sola ----

test('la spesa di una tappa senza data prende il giorno del viaggio, non oggi', () => {
  // **Trovato il 23/12/2026 toccando una tappa del viaggio in preparazione.**
  // Le tappe di un viaggio che si sta preparando non hanno `date`: hanno il
  // numero del giorno. Le quattro scritture automatiche di `trips.js`
  // dicevano `leg.date || new Date()`, e `expenses.date` non ammette il nulla:
  // la spesa nasceva **datata oggi**.
  //
  // Oggi e' una data matura (`expenses.date <= CURRENT_DATE`), quindi quei
  // soldi entravano nei totali all'istante, per un viaggio che non e' ancora
  // partito. Sul database di prova: una tappa di «Lofoten 2027» toccata il
  // 23/12/2026 ha fatto comparire 18,90 EUR di pedaggi nella spesa totale.
  // E' l'errore che rassicura al contrario -- dice speso quel che non si e'
  // ancora speso -- e contraddice la regola chiesta il 22/12.
  const oggi = new Date('2026-12-23T12:00:00Z');
  const viaggio = { start_date: '2027-05-08', status: 'bozza' };

  // Ha la sua data: quella, e basta.
  assert.equal(dataDellaSpesa({ date: '2027-05-10' }, viaggio, oggi), '2027-05-10');

  // Ha solo il giorno: si conta dalla partenza, come fa il calendario.
  assert.equal(dataDellaSpesa({ giorno: 1 }, viaggio, oggi), '2027-05-08');
  assert.equal(dataDellaSpesa({ giorno: 2 }, viaggio, oggi), '2027-05-09');
  assert.equal(dataDellaSpesa({ giorno: 29 }, viaggio, oggi), '2027-06-05');

  // Non ha ne' l'una ne' l'altro: il giorno della partenza e' la prima data
  // onesta che il viaggio possiede. Non matura finche' il viaggio non parte.
  assert.equal(dataDellaSpesa({}, viaggio, oggi), '2027-05-08');

  // In nessuno di questi casi esce la data di oggi.
  for (const tappa of [{ date: '2027-05-10' }, { giorno: 2 }, {}]) {
    assert.notEqual(dataDellaSpesa(tappa, viaggio, oggi), '2026-12-23');
  }
});

test('su un viaggio in corso o senza date la spesa resta datata oggi', () => {
  const oggi = new Date('2026-12-23T12:00:00Z');
  // Un viaggio in corso: una tappa senza data la si sta guidando adesso, e
  // oggi e' la risposta giusta -- non un'invenzione.
  assert.equal(dataDellaSpesa({}, { start_date: '2026-12-20', status: 'open' }, oggi), '2026-12-23');
  // Un viaggio senza nessuna data (i giri in bici delle Ebridi non ne hanno):
  // non c'e' niente da cui contare. Resta oggi, ed e' una lacuna nota.
  assert.equal(dataDellaSpesa({ giorno: 3 }, { start_date: null, status: 'bozza' }, oggi), '2026-12-23');
});

test('le quattro scritture automatiche non datano piu\u0300 a oggi', () => {
  // La regola sta in un file che si prova senza database; questa prova guarda
  // che le rotte la **usino**, perche' una regola giusta che nessuno chiama
  // non corregge niente.
  const src = sorgente('src/routes/trips.js');
  assert.ok(!/leg\.date \|\| new Date\(\)/.test(src),
    'una spesa automatica si data ancora a oggi');
  assert.equal((src.match(/dataDellaSpesa\(leg,/g) || []).length, 4,
    'le scritture automatiche di una tappa sono quattro: gasolio, pedaggi, biglietto, importo a mano');
  // Senza la partenza del viaggio la regola non puo' contare i giorni: le
  // letture della tappa devono portarsela dietro.
  assert.equal((src.match(/t\.start_date AS trip_start/g) || []).length, 4,
    'una lettura della tappa non porta la partenza del viaggio');
});
