// **«I numeri sono vecchi» non dice perche'.**
//
// Dal 29/12/2026 alle 17:41 al 30/12 il chip Bluetooth del Raspberry e' stato
// fermo: `hardware error 0x00`, reset del kernel in timeout, adattatore
// `Powered: no`. Sono spariti insieme i tre termometri, le due Ective e i due
// Victron -- tutto cio' che passa dalla radio -- mentre la Bluetti, che si
// legge dal cloud, continuava tranquilla. La scatoletta lo sapeva e lo
// scriveva nel suo registro ogni due minuti. Al server non e' arrivato niente:
// un giro senza apparecchi non spediva.
//
// Cosi' la pagina ha potuto dire soltanto «non e' di adesso», per
// ventiquattro ore. E un numero vecchio, da solo, sembra sempre un po' colpa
// del caso: della rete, del telefono, di chi guarda. Adesso la scatoletta
// manda il giro cieco con dentro lo stato della radio, e la pagina lo scrive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archivio } from './aiuto/archivio-finto.js';

process.env.INGEST_TOKEN = 'chiave-di-prova';
const { router } = await import('../src/routes/ingresso.js');
const { segnaRadio, ultimaRadio, dimenticaRadio } = await import('../src/lib/radio-scatoletta.js');

function manoDellaRotta() {
  for (const strato of router.stack) {
    if (strato.route && strato.route.path === '/' && strato.route.methods.post) {
      return strato.route.stack[strato.route.stack.length - 1].handle;
    }
  }
  throw new Error('non trovo il gestore del POST');
}

const chiama = async body => {
  const gestore = manoDellaRotta();
  const req = { body, get: () => 'Bearer chiave-di-prova' };
  let risposta = null, codice = 200;
  const res = { json: d => { risposta = d; }, status(c) { codice = c; return this; } };
  await gestore(req, res, e => { throw e; });
  return { risposta, codice };
};

const PACCO_CIECO = {
  fonte: 'scatoletta',
  apparecchi: [],
  radio: { accesa: false, dal: '2026-12-29T17:41:54+0100', riaccesa: false },
};

// ---------------------------------------------------------------------------
// Il ricordo, in memoria come quello dell'impronta
// ---------------------------------------------------------------------------

test('prima che la scatoletta bussi non si sa niente della radio', () => {
  dimenticaRadio();
  // «Non so» non afferma niente, e dura un paio di giri dopo una
  // ripubblicazione. Dire «spenta» qui sarebbe inventare un guasto.
  assert.equal(ultimaRadio().stato, 'non_so');
});

test('una radio spenta si ricorda con l’ora da cui lo e’', () => {
  dimenticaRadio();
  segnaRadio({ accesa: false, dal: '2026-12-29T17:41:54+0100', riaccesa: false });
  const r = ultimaRadio();
  assert.equal(r.stato, 'spenta');
  assert.equal(r.dal, '2026-12-29T17:41:54+0100');
  assert.equal(r.riaccesa, false);
});

test('un giro che legge cancella il guaio di prima', () => {
  // La scatoletta non manda `radio` quando ha letto: quel silenzio **e'** la
  // buona notizia, e va interpretato, se no la pagina terrebbe l'avviso acceso
  // per sempre -- e un avviso che non si spegne mai si impara a ignorare.
  dimenticaRadio();
  segnaRadio({ accesa: false, dal: '2026-12-29T17:41:54+0100' });
  segnaRadio(null);
  assert.equal(ultimaRadio().stato, 'accesa');
});

test('una dichiarazione malfatta non diventa un guasto', () => {
  dimenticaRadio();
  segnaRadio({ accesa: 'forse' });
  assert.equal(ultimaRadio().stato, 'non_so', 'accesa: «forse» non e’ una risposta');
});

// ---------------------------------------------------------------------------
// La porta d'ingresso
// ---------------------------------------------------------------------------

test('un pacco senza apparecchi che dichiara la radio viene accolto', async () => {
  dimenticaRadio();
  archivio([]);
  const { risposta, codice } = await chiama(PACCO_CIECO);
  assert.equal(codice, 200, 'rifiutato: e’ di nuovo un giorno di silenzio');
  assert.ok(risposta?.ok);
  assert.equal(ultimaRadio().stato, 'spenta');
  assert.equal(ultimaRadio().dal, '2026-12-29T17:41:54+0100');
});

test('un pacco vuoto che non dichiara niente resta un errore', async () => {
  // Senza questo, un agente rotto che manda buste vuote ogni due minuti
  // sembrerebbe un camper che sta benissimo.
  dimenticaRadio();
  archivio([]);
  const { codice } = await chiama({ fonte: 'scatoletta', apparecchi: [] });
  assert.equal(codice, 400);
});

test('un giro con apparecchi dichiara la radio accesa, senza doverlo dire', async () => {
  dimenticaRadio();
  segnaRadio({ accesa: false, dal: '2026-12-29T17:41:54+0100' });
  archivio([]);
  await chiama({
    fonte: 'scatoletta',
    apparecchi: [{ id: 'bait-tetto', nome: 'bait tetto', tipo: 'termometro',
                   dati: { gradi: 4.5 }, misure: { gradi: 4.5 } }],
  });
  assert.equal(ultimaRadio().stato, 'accesa', 'ha letto un termometro: la radio c’e’');
});

// ---------------------------------------------------------------------------
// E la pagina lo deve dire
// ---------------------------------------------------------------------------

test('lo stato della radio arriva alla pagina', async () => {
  const src = await import('node:fs').then(fs =>
    fs.readFileSync(new URL('../src/routes/stato.js', import.meta.url), 'utf8'));
  assert.match(src, /scatoletta_radio:\s*ultimaRadio\(\)/,
    'la pagina non riceve lo stato della radio: resta col solo «non e’ di adesso»');
});

test('la pagina scrive a parole che la radio non risponde', async () => {
  const app = await import('node:fs').then(fs =>
    fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'));
  assert.match(app, /scatoletta_radio/, 'la pagina non guarda nemmeno lo stato della radio');
  assert.match(app, /radio del camper/i,
    'niente che spieghi il silenzio: «vecchi» senza «perche’» e’ il guasto del 29/12');
});
