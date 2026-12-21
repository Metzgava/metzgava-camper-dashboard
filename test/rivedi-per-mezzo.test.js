// «Rivedi il tracciato» rifa' il viaggio sulla mappa: l'icona avanza sulla
// strada fatta e a ogni tappa si ferma a dire i suoi numeri. C'erano tre
// filmati - il camper, le foto, gli allenamenti - e quello del camper si tirava
// dentro **tutte** le tappe, qualunque mezzo avessero.
//
// Con bici e piedi quel «tutte» diventa una bugia: il camper, durante un giro
// ad anello, sta fermo. Un anello di quaranta chilometri a Vatersay infilato
// dentro il filmato del viaggio racconta un pezzo di strada che il camper non
// ha mai percorso.
//
// Il traghetto invece resta dentro: il camper ci sale sopra, e togliere la
// traversata per Newcastle spezzerebbe il racconto a meta'. La riga di
// divisione non e' «camper o no», e' «il camper si e' spostato o no».
import test from 'node:test';
import assert from 'node:assert/strict';
import { sorgente, esegui } from './sorgente.js';

const app = sorgente('public/app.js');
const { tratteDelFilmato, allenamentiDelFilmato, titoloTratta } = esegui(app,
  ['MEZZI', 'mezzoDi', 'inCamper', 'A_MUSCOLI', 'aMuscoli', 'compagniaDi',
   'tratteDelFilmato', 'allenamentiDelFilmato', 'titoloTratta']);

const tappa = (mezzo, da = 'Oban', a = 'Craignure') =>
  ({ mezzo, from_name: da + ', Scozia', to_name: a + ', Scozia', distance_km: 10 });

test('il filmato del viaggio non si tira dentro i giri', () => {
  const legs = [tappa('camper'), tappa('bici'), tappa('piedi')];
  const t = tratteDelFilmato('camper', legs);
  assert.equal(t.length, 1);
  assert.equal(t[0].mezzo, 'camper');
});

// Il camper sale sul traghetto: quella traversata e' spostamento, e toglierla
// spezzerebbe il racconto fra Newcastle e Amsterdam.
test('ma il traghetto resta dentro: il camper ci sale sopra', () => {
  const legs = [tappa('camper'), tappa('traghetto'), tappa('bici')];
  const t = tratteDelFilmato('camper', legs);
  assert.equal(t.length, 2);
  assert.deepEqual(t.map(l => l.mezzo), ['camper', 'traghetto']);
});

test('«bici» prende solo la bici', () => {
  const legs = [tappa('camper'), tappa('bici'), tappa('piedi'), tappa('traghetto')];
  assert.deepEqual(tratteDelFilmato('bici', legs).map(l => l.mezzo), ['bici']);
  assert.deepEqual(tratteDelFilmato('piedi', legs).map(l => l.mezzo), ['piedi']);
});

test('il filmato di un atleta non prende nessuna tappa', () => {
  assert.deepEqual(tratteDelFilmato('atleta:Metz', [tappa('camper'), tappa('bici')]), []);
});

// Gli allenamenti sono quello che si e' **pedalato davvero**; un giro proposto e
// un giro fatto restano due cose, e mescolarli direbbe di aver fatto due volte
// lo stesso percorso.
test('un filmato di giri proposti non mostra gli allenamenti', () => {
  const w = [{ athlete: 'Metz', track: [1, 2] }, { athlete: 'Caterina', track: [1, 2] }];
  assert.deepEqual(allenamentiDelFilmato('camper', w), []);
  assert.deepEqual(allenamentiDelFilmato('bici', w), []);
  assert.deepEqual(allenamentiDelFilmato('piedi', w), []);
  assert.equal(allenamentiDelFilmato('atleta:Metz', w).length, 1);
  // Senza filtro per atleta, tutti quelli con una traccia.
  assert.equal(allenamentiDelFilmato('tutti', w).length, 2);
});

test('un allenamento senza traccia non entra in nessun filmato', () => {
  const w = [{ athlete: 'Metz', track: null }, { athlete: 'Metz', track: [1] }];
  assert.deepEqual(allenamentiDelFilmato('atleta:Metz', w), []);
});

// Review Focus 3: un anello. Partenza e arrivo sono lo stesso posto, e
// «Vatersay → Vatersay» non e' il nome di niente.
test('un anello non si intitola «A → A»', () => {
  const anello = tappa('bici', 'Vatersay', 'Vatersay');
  const t = titoloTratta(anello);
  assert.doesNotMatch(t, /Vatersay.*Vatersay/, 'l\'anello si intitola ancora due volte');
  assert.match(t, /Vatersay/, 'l\'anello ha perso il nome del posto');
});

test('una tratta normale si intitola coi due capi', () => {
  assert.equal(titoloTratta(tappa('camper', 'Oban', 'Craignure')), 'Oban \u2192 Craignure');
  assert.equal(titoloTratta(tappa('bici', 'Scourie', 'Kylesku')), 'Scourie \u2192 Kylesku');
});

// Un traghetto si presenta con la compagnia: fra due anni il nome dei due porti,
// da solo, non dice con chi si e' passata la notte in mare.
test('un traghetto si intitola con la compagnia', () => {
  // Il mezzo e poi la compagnia: «Traghetto \u00b7 CalMac». Il nome del mezzo da
  // solo non basterebbe, la compagnia da sola nemmeno.
  assert.equal(titoloTratta({ ...tappa('traghetto'), compagnia: 'CalMac' }), 'Traghetto \u00b7 CalMac');
});

// Il riquadro di un giro: quanto si sale e quanto e' ripido, non il biglietto.
test('i numeri di un giro parlano di dislivello, non di biglietti', () => {
  const { numeriTappa } = esegui(app,
    ['MEZZI', 'mezzoDi', 'inCamper', 'A_MUSCOLI', 'aMuscoli', 'DURATA_MEZZO', 'numeriTappa'],
    { dur: () => '2h', num: (v, d) => String(v), esc: String, biglietto: () => null });
  const n = numeriTappa({ mezzo: 'bici', duration_min: 120, distance_km: 40, salita_m: 140, pendenza_max: 8.5 });
  const testo = JSON.stringify(n);
  assert.match(testo, /dislivello/, 'il riquadro di un giro non dice quanto si sale');
  assert.match(testo, /140/);
  assert.match(testo, /8\.5|8,5/, 'il riquadro non dice la pendenza massima');
  assert.match(testo, /pedalata/, 'la durata di un giro non dice che si e pedalato');
});

test('un dislivello non misurato non diventa zero metri', () => {
  const { numeriTappa } = esegui(app,
    ['MEZZI', 'mezzoDi', 'inCamper', 'A_MUSCOLI', 'aMuscoli', 'DURATA_MEZZO', 'numeriTappa'],
    { dur: () => '2h', num: (v, d) => String(v), esc: String, biglietto: () => null });
  const testo = JSON.stringify(numeriTappa({ mezzo: 'bici', duration_min: 120, distance_km: 40, salita_m: null }));
  assert.doesNotMatch(testo, /\[\s*"0"\s*,\s*"m di dislivello"/, 'un dislivello mai misurato si legge «0 m»');
});

test('il riquadro del mezzo compare solo se ci sono sue tratte', () => {
  // La fila dei riquadri si costruisce dai mezzi che il viaggio ha davvero:
  // un riquadro «In bici» su un viaggio senza nessun giro sarebbe un tasto che
  // apre un filmato vuoto.
  assert.match(app, /\.filter\(m => legs\.some\(l => mezzoDi\(l\) === m\)\)[\s\S]{0,400}data-rivedi="\$\{m\}"/,
    'i riquadri dei giri non nascono dai mezzi che il viaggio ha');
});

// Alla fine del filmato del camper arriva la scheda del viaggio: chilometri,
// ore, consumi, spese. Un filmato di giri finiva e basta, senza dire niente -
// e «i soliti box riepilogativi» sono proprio quello che il proprietario ha
// chiesto.
test('un filmato di giri finisce con la sua scheda', () => {
  const { finaleAMuscoli } = esegui(app,
    ['MEZZI', 'mezzoDi', 'A_MUSCOLI', 'finaleAMuscoli'],
    { num: (v, d) => String(v), esc: String, dur: () => '6h' });
  const totals = { a_muscoli: { n: 3, km: 77, minuti: 360, salita_m: 425, salita_ignota: 0,
    per_mezzo: { bici: { n: 2, km: 65, minuti: 300, salita_m: 425, salita_ignota: 0 },
                 piedi: { n: 1, km: 12, minuti: 60, salita_m: 0, salita_ignota: 0 } } } };
  const f = finaleAMuscoli('bici', totals);
  assert.ok(f, 'il filmato dei giri non ha nessuna scheda finale');
  const testo = JSON.stringify(f);
  assert.match(testo, /65/, 'la scheda non dice i chilometri in bici');
  assert.match(testo, /dislivello|sale/, 'la scheda non dice quanto si sale');
  // La scheda del filmato della bici parla di bici, non del totale di tutti i giri.
  assert.doesNotMatch(testo, /\b77\b/, 'la scheda della bici conta anche i giri a piedi');
});

test('senza nessun giro non c e nessuna scheda', () => {
  const { finaleAMuscoli } = esegui(app,
    ['MEZZI', 'mezzoDi', 'A_MUSCOLI', 'finaleAMuscoli'],
    { num: (v, d) => String(v), esc: String, dur: () => '6h' });
  assert.equal(finaleAMuscoli('bici', { a_muscoli: null }), null);
  assert.equal(finaleAMuscoli('camper', { a_muscoli: { per_mezzo: {} } }), null);
});

// Se qualche giro non e' misurato, il dislivello sommato non e' il dislivello di
// tutti: dirlo come se lo fosse e' la direzione rassicurante dell'errore.
test('un dislivello incompleto lo dice', () => {
  const { finaleAMuscoli } = esegui(app,
    ['MEZZI', 'mezzoDi', 'A_MUSCOLI', 'finaleAMuscoli'],
    { num: (v, d) => String(v), esc: String, dur: () => '6h' });
  const totals = { a_muscoli: { n: 2, km: 80, minuti: 300, salita_m: 425, salita_ignota: 1,
    per_mezzo: { bici: { n: 2, km: 80, minuti: 300, salita_m: 425, salita_ignota: 1 } } } };
  assert.match(JSON.stringify(finaleAMuscoli('bici', totals)), /non misurat/,
    'la scheda somma un dislivello parziale senza dire che e parziale');
});
