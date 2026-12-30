// Il registro racconta il camper, non solo quel che gli diciamo noi.
//
// Il 30/12/2026 il registro diceva «100 voci, l'ultima il 29/12». Era vero, ed
// era il problema: nelle quarantotto ore precedenti la radio della scatoletta
// era rimasta spenta dalle 17:41 del 29, sette apparecchi muti per un giorno
// intero, e nel registro non c'era **una riga**. Ci finivano i rinnovi del
// gettone Bluetti, i comandi dati dall'app, i valori cambiati a mano: le cose
// che facciamo noi. Il guasto piu' grosso dell'anno, no.
//
// Adesso il server lo sa, perche' la scatoletta glielo dichiara. Due righe:
// quando comincia e quando finisce, con quanto e' durato.
//
// **Due paletti.** La scatoletta bussa ogni due minuti: una riga a ogni
// pacchetto farebbe settecento righe al giorno e seppellirebbe tutto il
// resto -- si scrive solo quando lo stato **cambia**. E un server appena
// ripartito non sa niente: passare da «non so» ad «accesa» non e' una buona
// notizia, e' l'assenza di notizie, e non si annota.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archivio } from './aiuto/archivio-finto.js';

process.env.INGEST_TOKEN = 'chiave-di-prova';
const { router } = await import('../src/routes/ingresso.js');
const { segnaRadio, dimenticaRadio, fraseDelCambio } = await import('../src/lib/radio-scatoletta.js');

const SPENTA = { accesa: false, dal: '2026-12-29T17:41:54+0100', riaccesa: false };

test('il primo «spenta» e’ un cambio, i successivi no', () => {
  dimenticaRadio();
  assert.ok(segnaRadio(SPENTA, '2026-12-29T17:44:00+0100'), 'il guasto non viene annotato');
  for (const m of ['17:46', '17:48', '19:00'])
    assert.equal(segnaRadio(SPENTA, `2026-12-29T${m}:00+0100`), null,
      'una riga a ogni pacchetto: settecento al giorno');
});

test('il ritorno e’ un cambio, e sa quanto e’ durato', () => {
  dimenticaRadio();
  segnaRadio(SPENTA, '2026-12-29T17:44:00+0100');
  const c = segnaRadio(null, '2026-12-30T18:00:00+0100');
  assert.ok(c);
  assert.equal(c.a, 'accesa');
  assert.equal(c.dal, '2026-12-29T17:41:54+0100');
  // Dalle 17:41:54 del 29 alle 18:00 del 30: poco piu’ di 24 ore.
  assert.ok(c.fermaMinuti > 24 * 60 && c.fermaMinuti < 25 * 60, `durata strana: ${c.fermaMinuti}`);
});

test('un giro buono dopo l’altro non annota niente', () => {
  dimenticaRadio();
  segnaRadio(null, '2026-12-30T18:00:00+0100');   // il primo: si sapeva «non so»
  assert.equal(segnaRadio(null, '2026-12-30T18:02:00+0100'), null);
  assert.equal(segnaRadio(null, '2026-12-30T18:04:00+0100'), null);
});

test('da «non so» ad «accesa» non e’ una notizia', () => {
  // Il server riparte a ogni pubblicazione: se questo fosse un cambio, ogni
  // rilascio scriverebbe «la radio e’ tornata» senza che sia tornato niente.
  dimenticaRadio();
  assert.equal(segnaRadio(null, '2026-12-30T18:00:00+0100'), null);
});

test('da «non so» a «spenta» invece lo e’', () => {
  // Qui il guasto c’e’ davvero, e lo stiamo scoprendo adesso.
  dimenticaRadio();
  const c = segnaRadio(SPENTA, '2026-12-30T18:00:00+0100');
  assert.ok(c);
  assert.equal(c.a, 'spenta');
});

test('le frasi dicono l’ora e la durata, non il gergo', () => {
  const guasto = fraseDelCambio({ a: 'spenta', dal: '2026-12-29T17:41:54+0100', riaccesa: false });
  assert.match(guasto, /radio/i);
  assert.match(guasto, /17:41/, `non dice da quando: «${guasto}»`);
  const ritorno = fraseDelCambio({ a: 'accesa', dal: '2026-12-29T17:41:54+0100', fermaMinuti: 1459 });
  assert.match(ritorno, /tornata/i);
  assert.match(ritorno, /24/, `non dice quanto e’ durato: «${ritorno}»`);
});

test('senza l’ora la frase si scrive lo stesso', () => {
  const f = fraseDelCambio({ a: 'spenta', dal: null, riaccesa: null });
  assert.match(f, /radio/i);
  assert.doesNotMatch(f, /null|undefined|Invalid|NaN/, `frase rotta: «${f}»`);
});

test('la porta d’ingresso scrive la riga nel registro', async () => {
  // Una funzione perfetta e scollegata non salva nessuno.
  const src = (await import('node:fs')).readFileSync(
    new URL('../src/routes/ingresso.js', import.meta.url), 'utf8');
  assert.match(src, /fraseDelCambio/, 'il cambio si calcola e non si scrive da nessuna parte');
  assert.match(src, /segna\(\s*'radio'/, 'manca la riga nel registro');
});

test('e la scrive davvero, una sola volta', async () => {
  dimenticaRadio();
  const fatte = archivio([]);
  const gestore = (() => {
    for (const s of router.stack)
      if (s.route && s.route.path === '/' && s.route.methods.post)
        return s.route.stack[s.route.stack.length - 1].handle;
    throw new Error('non trovo il gestore');
  })();
  const manda = async body => {
    const res = { json: () => {}, status() { return this; } };
    await gestore({ body, get: () => 'Bearer chiave-di-prova' }, res, e => { throw e; });
  };
  await manda({ fonte: 'scatoletta', quando: '2026-12-29T17:44:00+0100', apparecchi: [], radio: SPENTA });
  await manda({ fonte: 'scatoletta', quando: '2026-12-29T17:46:00+0100', apparecchi: [], radio: SPENTA });
  const righe = fatte.filter(f => f.s.includes('INSERT INTO eventi')
    && String(f.parametri[0]) === 'radio');
  assert.equal(righe.length, 1, `${righe.length} righe nel registro invece di una`);
  assert.match(String(righe[0].parametri[1]), /radio/i);
});

test('le durate si scrivono in italiano', () => {
  // Lette nel registro vero, in locale, il 30/12/2026: «dopo 1 ore e 29
  // minuti». Il registro lo rilegge una persona mesi dopo, a caccia di un
  // guasto: che sia scritto bene non e' civetteria.
  const f = m => fraseDelCambio({ a: 'accesa', dal: '2026-12-30T21:51:30+0100', fermaMinuti: m });
  assert.match(f(89), /1 ora e 29 minuti/, f(89));
  assert.match(f(1), /1 minuto\b/, f(1));
  assert.match(f(120), /2 ore\b/, f(120));
  assert.doesNotMatch(f(89), /1 ore/, 'plurale su uno');
});

test('gli accenti sono accenti, non apostrofi', () => {
  // Nel resto della pagina «e'» sta nei commenti e «è» nei testi che si
  // leggono. Il registro e' un testo che si legge.
  const guasto = fraseDelCambio({ a: 'spenta', dal: '2026-12-30T21:51:30+0100', riaccesa: false });
  assert.doesNotMatch(guasto, /se’|e’ riuscito/, `apostrofi al posto degli accenti: «${guasto}»`);
  assert.match(guasto, /sé/);
});
