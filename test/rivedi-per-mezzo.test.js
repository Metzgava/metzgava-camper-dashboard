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
  ['MEZZI', 'mezzoDi', 'inCamper', 'A_MUSCOLI', 'aMuscoli', 'compagniaDi', 'tappaScelta',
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

// La riga di una tappa dice quanto e' durata. Il prefisso «in» veniva messo a
// tutti i mezzi tranne il camper, ma «In bici» e «A piedi» ce l'hanno gia' nel
// nome: uscivano «in in bici» e «in a piedi».
test('la durata di un giro si dice senza raddoppiare la preposizione', () => {
  const src = sorgente('public/app.js');
  const { duraDi } = esegui(src, ['duraDi'], {
    DURATA_MEZZO: { traghetto: 'di traversata', camper: 'di guida', bici: 'di pedalata', piedi: 'di cammino' },
    MEZZI: { bici: ['x', 'In bici'], piedi: ['x', 'A piedi'], traghetto: ['x', 'Traghetto'], nave: ['x', 'Nave'] },
    mezzoDi: l => l.mezzo,
  });
  assert.equal(duraDi({ mezzo: 'bici' }), 'di pedalata');
  assert.equal(duraDi({ mezzo: 'piedi' }), 'di cammino');
  assert.equal(duraDi({ mezzo: 'traghetto' }), 'di traversata');
  // Un mezzo senza una sua dicitura si ripiega sul nome, col prefisso solo se
  // serve: mai «in in», mai «in a».
  assert.equal(duraDi({ mezzo: 'nave' }), 'in nave');
  for (const m of ['bici', 'piedi', 'traghetto', 'nave'])
    assert.ok(!/\b(in in|in a)\b/.test(duraDi({ mezzo: m })), m + ': ' + duraDi({ mezzo: m }));
});

test('la riga di un giro mostra il dislivello e non cerca aree sosta', () => {
  const src = sorgente('public/app.js');
  // Diceva «cerco aree sosta...» e non le cercava nessuno: dal 27/12/2026 la
  // riga dice «soste non cercate», che e' come stanno le cose. L'ancora
  // cambia, quel che si pretende dalla riga no.
  const i = src.indexOf('soste non cercate');
  const riga = src.slice(Math.max(0, i - 500), i + 100);
  assert.ok(riga.includes('aMuscoli(l)'), 'la riga non distingue un giro da una tappa in camper');
  assert.ok(riga.includes('salita_m'), 'il dislivello non si legge scorrendo l\u2019itinerario');
  // Dove arriva una pedalata il camper c'e' gia': le aree sosta non c'entrano.
  assert.match(src, /eCasa\(l\.to_name\) \|\| aMuscoli\(l\) \? ''/,
    'un giro in bici offre ancora di cercare le aree sosta all\u2019arrivo');
});

// Un giro importato prende il nome dal tour, e i due capi si chiamano «X
// (partenza)» e «X (arrivo)». Nella riga dell'itinerario quel nome finiva
// scritto due volte di fila - con i nomi komoot, lunghi, la riga diventava
// illeggibile - quando una volta sola dice la stessa cosa.
test('un giro importato non scrive due volte il suo nome', () => {
  const src = sorgente('public/app.js');
  const { capiTratta } = esegui(src, ['capiTratta']);
  const l = {
    from_name: 'Hebridean Hopscotch \u2013 E4: Von Berneray nach Harris (partenza)',
    to_name: 'Hebridean Hopscotch \u2013 E4: Von Berneray nach Harris (arrivo)',
  };
  assert.equal(capiTratta(l), 'Hebridean Hopscotch \u2013 E4: Von Berneray nach Harris');
  // Due posti diversi restano due posti diversi, con la freccia in mezzo.
  assert.equal(capiTratta({ from_name: 'Susegana, TV', to_name: 'Bologna, BO' }), 'Susegana \u2192 Bologna');
  // Un anello ha gia' un nome solo su tutti e due i capi.
  assert.equal(capiTratta({ from_name: 'Giro di Vatersay', to_name: 'Giro di Vatersay' }), 'Giro di Vatersay');
});

// I tasti sotto una tappa sono tarati sul camper. Su un giro a muscoli due di
// loro non c'entrano: park4night cerca dove parcheggiare il camper, e Maps
// calcolava la strada in automobile, che in bici spesso non si fa.
test('un giro non offre i tasti del camper, e Maps lo calcola col mezzo giusto', () => {
  const src = sorgente('public/app.js');
  const { MODO_MAPS } = esegui(src, ['MODO_MAPS']);
  assert.equal(MODO_MAPS.bici, 'bicycling');
  assert.equal(MODO_MAPS.piedi, 'walking');
  // Il camper non sta nella tabella: resta il valore di partenza, driving.
  assert.equal(MODO_MAPS.camper, undefined);

  const i = src.indexOf('Apri park4night su');
  const riga = src.slice(Math.max(0, i - 700), i + 200);
  assert.ok(riga.includes("MODO_MAPS[mezzoDi(l)] || 'driving'"),
    'Maps calcola la strada sempre in automobile');
  // Il tasto park4night vive dentro un ramo che lo spegne per i mezzi a muscoli.
  assert.ok(riga.includes("${aMuscoli(l) ? '' : `<a class=\"btn sm\" href=\"${p4n(l.to_lat, l.to_lon)}"),
    'un giro in bici offre ancora park4night, che cerca dove mettere il camper');
});

// Il riquadro del biglietto promette che «la tariffa entra da sola fra le
// spese del viaggio». Per bici e piedi non entra: `MEZZI` non da' loro una
// categoria, per scelta, perche' una pedalata non si paga. Offrirlo lo stesso
// vuol dire far scrivere dodici euro a qualcuno e non mostrargli nessuna
// spesa, senza nessuna spiegazione.
test('un giro a muscoli non offre il riquadro del biglietto', () => {
  const src = sorgente('public/app.js');
  assert.match(src, /\$\('#biglietto', el\)\.hidden = camper \|\| A_MUSCOLI\.has\(mezzo\(\)\)/,
    'il riquadro del biglietto si apre ancora su una pedalata');
});

// Due mappe disegnano le tappe. `disegnaGiro` era gia' stata corretta per
// seguire il colore del mezzo; la mappa del viaggio aveva ancora il teal del
// camper cablato nel segnaposto, quindi un giro in bici partiva da un
// segnaposto color camper sopra una riga color bici.
test('il segnaposto segue il mezzo su tutte e due le mappe', () => {
  const src = sorgente('public/app.js');
  assert.ok(!src.includes("pin('#0f766e'"), 'una mappa ha ancora il colore del camper cablato');
  assert.ok((src.match(/pin\(stileTratta\(l\)\.color/g) || []).length >= 2,
    'il segnaposto non segue il mezzo su tutte e due le mappe');
});

// «A → A» nei fumetti: un anello ha lo stesso nome sui due capi, e i fumetti
// delle due mappe lo scrivevano due volte con la freccia in mezzo.
test('i fumetti delle mappe non scrivono A come arrivo di A', () => {
  const src = sorgente('public/app.js');
  assert.ok(!/\$\{esc\(l\.from_name\.split\(','\)\[0\]\)\} → \$\{esc\(l\.to_name\.split\(','\)\[0\]\)\}/.test(src),
    'un fumetto scrive ancora «partenza → arrivo» senza accorgersi degli anelli');
});

// Sotto «Dove dormiamo o dove ci fermiamo» ci sono i segnaposto park4night dei
// punti del viaggio e il collegamento «Tutto il percorso su Maps». Tutti e due
// prendevano **ogni** tappa, giri compresi: i segnaposto proponevano di
// cercare dove parcheggiare il camper in cima a una camminata, e il percorso
// su Maps passava gli arrivi dei giri come tappe intermedie, deviando la
// strada del camper per andare a prendere la bici dove l'aveva lasciata.
test('i punti del viaggio sono quelli dove il camper ci arriva', () => {
  const src = sorgente('public/app.js');
  const i = src.indexOf('Apri park4night sui punti del viaggio');
  assert.notEqual(i, -1);
  const blocco = src.slice(Math.max(0, i - 900), i + 600);
  assert.ok(blocco.includes('conIlCamper'),
    'i segnaposto e il percorso su Maps prendono ancora anche i giri');

  const { conIlCamper } = esegui(src, ['conIlCamper'], {
    A_MUSCOLI: new Set(['bici', 'piedi']),
    mezzoDi: l => l.mezzo || 'camper',
  });
  const tappe = [{ mezzo: 'camper' }, { mezzo: 'bici' }, { mezzo: 'traghetto' }, { mezzo: 'piedi' }];
  assert.deepEqual(conIlCamper(tappe).map(l => l.mezzo), ['camper', 'traghetto'],
    'il camper sale sul traghetto, in bici no');
});

// ---- Il tasto che porta al punto sulla mappa ----
//
// Da una riga - una tratta, un allenamento, una sosta notturna - si vuole
// vedere **dov'e'**. Il tasto Maps apre Google e porta via dalla pagina; qui
// serve il contrario: restare, e farsi inquadrare il punto sulla mappa del
// viaggio che si ha gia' sotto gli occhi.
test('ogni cosa sulla mappa ha una chiave sua', () => {
  const src = sorgente('public/app.js');
  const { chiaveMappa } = esegui(src, ['chiaveMappa']);
  assert.equal(chiaveMappa('tappa', 12), 'tappa:12');
  assert.equal(chiaveMappa('sosta', 'a7'), 'sosta:a7');
  // Senza id non si fabbrica una chiave che poi non trova niente.
  assert.equal(chiaveMappa('tappa', null), null);
  assert.equal(chiaveMappa('tappa', undefined), null);
  assert.equal(chiaveMappa('', 3), null);
});

test('le tre righe hanno il tasto, e punta alla cosa giusta', () => {
  const src = sorgente('public/app.js');
  for (const [tipo, dove] of [['tappa', 'data-del-leg'], ['allenamento', 'href="#/allenamento/'], ['sosta', 'data-sosta-riga']]) {
    assert.ok(src.includes(`chiaveMappa('${tipo}'`), `nessun tasto per ${tipo} (riga con ${dove})`);
  }
  assert.match(src, /data-vaia="\$\{/, 'il tasto non porta nessuna chiave');
  assert.match(src, /\[data-vaia\]/, 'nessuno ascolta il tasto');
});

// Le soste notturne non erano disegnate affatto: sulla mappa c'erano le aree
// sosta cercate e i posti della lavagna, ma non quelli dove si dorme davvero.
// Un tasto che porta a un punto che non c'e' non porta da nessuna parte.
test('le soste notturne stanno sulla mappa', () => {
  const src = sorgente('public/app.js');
  const i = src.indexOf('function mappaDelViaggio');
  const corpo = src.slice(i, i + 14000);
  assert.ok(/strato\('soste'\)/.test(corpo), 'le soste non hanno uno strato sulla mappa');
  assert.ok(/segnala\(chiaveMappa\('sosta'/.test(corpo), 'le soste non sono registrate fra i punti raggiungibili');
  assert.match(src, /data-strato="soste"/, 'le soste non compaiono nella legenda');
});
