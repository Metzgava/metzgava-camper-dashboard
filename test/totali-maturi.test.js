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
import { SOLO_TAPPE_MATURE, SOLO_SPESE_MATURE } from '../src/lib/viaggi-maturi.js';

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
    { status: 'bozza', start_date: null, km: 4329, km_maturi: 0, total: 101.62, total_maturo: 101.62, strada: 0, strada_matura: 0 },
    { status: 'closed', start_date: '2026-10-01', km: 1200, km_maturi: 1200, total: 800, total_maturo: 800, strada: 300, strada_matura: 300 },
  ], '2026-12-22');
  assert.equal(r.km, 1200);
  assert.equal(r.km_fuori, 4329);
  assert.equal(r.km_senza_data, 4329, 'senza data di partenza non e\u2019 «un giorno futuro», e\u2019 «un giorno che non si sa»');
});

test('una spesa gia\u2019 uscita conta anche se il viaggio deve partire', () => {
  // L'acconto DFDS di 101,62 EUR: nasconderlo sbaglierebbe dalla parte che
  // rassicura.
  const r = totaliDeiRiquadri([
    { status: 'bozza', start_date: '2027-05-08', km: 4329, km_maturi: 0, total: 101.62, total_maturo: 101.62, strada: 0, strada_matura: 0 },
  ], '2026-12-22');
  assert.equal(r.spesa, 101.62);
  assert.equal(r.spesa_fuori, 0);
  assert.equal(r.km_senza_data, 0, 'questo viaggio una data di partenza ce l\u2019ha');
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
