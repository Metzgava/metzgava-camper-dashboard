// Un viaggio pianificato entra nei totali solo dal giorno in cui parte.
//
// **Chiesto dal proprietario il 21/12/2026**: «i pianificati devono entrare
// sui totali solo dopo che le date maturano». Prima della partenza le sue
// tappe sono teoriche, e sommarle dice di aver guidato dove non si e' ancora
// andati: l'errore che rassicura.
//
// Dal 22/12/2026 questa regola riguarda **i viaggi**, non le righe: conta
// quanti viaggi sono stati fatti e quanti giorni sono durati, cioe' i due
// riquadri che non si possono spezzare a meta' -- un viaggio e' uno o nessuno.
// I chilometri e le spese maturano invece riga per riga, in SQL, e stanno in
// `test/totali-maturi.test.js`.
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

test('i riquadri dei viaggi e dei giorni passano di qui', () => {
  // La caparra della Scozia, 101,62 EUR pagati a dicembre per una traversata di
  // maggio, conta lo stesso: e' datata al giorno in cui e' uscita, non a quello
  // a cui si riferisce. A maturare per data non e' il soldo speso, e' la riga.
  const i = app.indexOf('const totaliDeiRiquadri');
  assert.ok(i > 0, 'i totali della pagina dei viaggi non si trovano piu\u2019');
  const corpo = app.slice(i, app.indexOf('\n};', i));
  assert.ok(/pianificatoMaturo/.test(corpo),
    'i riquadri «Viaggi» e «Giorni» non passano piu\u2019 dalla regola dei pianificati');
  assert.ok(/giorniViaggio/.test(corpo), 'i giorni non si contano piu\u2019 sui viaggi maturi');
});
