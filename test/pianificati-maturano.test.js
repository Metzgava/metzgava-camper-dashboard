// Un viaggio pianificato entra nei totali solo dal giorno in cui parte.
//
// **Chiesto dal proprietario il 21/12/2026**: «i pianificati devono entrare
// sui totali solo dopo che le date maturano». Prima della partenza le sue
// tappe sono teoriche, e sommarle dice di aver guidato dove non si e' ancora
// andati: l'errore che rassicura.
//
// La regola vive in **due posti** -- la pagina e il riepilogo lato server --
// perche' uno conta in JavaScript e l'altro in SQL. Due forme della stessa
// regola sono il modo di farle divergere senza accorgersene, quindi questa
// prova le tiene insieme: la pagina si esegue coi valori, e il frammento SQL
// si controlla che parli degli stessi campi e dello stesso confronto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOLO_VIAGGI_MATURI } from '../src/lib/viaggi-maturi.js';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

const presaDalSorgente = nome => {
  const apre = `const ${nome} = `;
  const i = app.indexOf(apre);
  assert.ok(i > 0, `${nome} non si trova piu’ nella pagina`);
  const chiude = app.indexOf('\n};', i);
  assert.ok(chiude > i, `non trovo la fine di ${nome}`);
  return new Function(`return (${app.slice(i + apre.length, chiude + 2)});`)();
};

const pianificatoMaturo = presaDalSorgente('pianificatoMaturo');

test('un pianificato conta dal giorno della partenza, non prima', () => {
  assert.equal(pianificatoMaturo('bozza', '2027-07-01', '2027-06-30'), false);
  assert.equal(pianificatoMaturo('bozza', '2027-07-01', '2027-07-01'), true, 'il giorno della partenza conta gia’');
  assert.equal(pianificatoMaturo('bozza', '2027-07-01', '2027-07-10'), true);
});

test('un pianificato senza data di partenza non matura mai', () => {
  // Non si sa quando quei km diventano veri, e sceglierla noi sarebbe
  // inventarsi la data.
  assert.equal(pianificatoMaturo('bozza', null, '2027-07-10'), false);
  assert.equal(pianificatoMaturo('bozza', '', '2027-07-10'), false);
});

test('un viaggio che non e’ pianificato conta sempre', () => {
  // La maturazione riguarda i pianificati: un viaggio fatto e' fatto.
  assert.equal(pianificatoMaturo('open', '2099-01-01', '2026-12-21'), true);
  assert.equal(pianificatoMaturo('closed', '2099-01-01', '2026-12-21'), true);
  assert.equal(pianificatoMaturo('closed', null, '2026-12-21'), true);
});

test('la regola in SQL parla degli stessi campi e dello stesso confronto', () => {
  // Non si puo' eseguire qui, ma si puo' pretendere che nomini le tre cose su
  // cui si regge: lo stato pianificato, la data di partenza assente, e la
  // partenza ancora da venire. Se una sparisce, la copia SQL e' divergente.
  assert.match(SOLO_VIAGGI_MATURI, /'bozza'/);
  assert.match(SOLO_VIAGGI_MATURI, /start_date IS NULL/);
  assert.match(SOLO_VIAGGI_MATURI, /start_date\s*>\s*CURRENT_DATE/);
});

test('il riepilogo usa il frammento, non una copia scritta a mano', () => {
  const src = readFileSync(new URL('../src/routes/trips.js', import.meta.url), 'utf8');
  const i = src.indexOf("router.get('/summary'");
  const j = src.indexOf('res.json({ from, to, group, totals', i);
  assert.ok(i > 0 && j > i, 'il riepilogo non si trova piu’');
  assert.ok(src.slice(i, j).includes('SOLO_VIAGGI_MATURI'),
    'i km del riepilogo non passano piu’ dalla regola dei pianificati');
});

test('la pagina dei viaggi non somma i pianificati non partiti', () => {
  // I riquadri in alto contano i viaggi fatti. La spesa no: una caparra
  // pagata e' uscita davvero, e nasconderla sbaglierebbe dalla parte che
  // rassicura.
  const i = app.indexOf('const totKm = ');
  assert.ok(i > 0, 'i totali della pagina dei viaggi non si trovano piu’');
  assert.match(app.slice(i - 400, i + 200), /pianificatoMaturo/,
    'i riquadri sommano ancora anche i viaggi che devono partire');
});
