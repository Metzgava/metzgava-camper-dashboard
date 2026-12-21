// Il netto del camper: mi sto riempiendo o svuotando?
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// E' la domanda per cui si apre l'app, e non e' il netto della sola Bluetti:
// quella puo' caricare mentre le Ective si svuotano. Si sommano i netti delle
// **due riserve**: il camper e' due serbatoi, e come cambia quel che ha
// dentro e' la somma di come cambiano loro.
//
// Un travaso fra le due non si deve contare ne' come entrata ne' come
// consumo, e con questa somma si cancella da se'. Quel che resta -- la
// perdita fra inverter e caricatore -- e' un consumo vero e deve restare,
// altrimenti un quinto dell'energia sparisce dentro il numero piu' grande
// della pagina.
//
// Il comportamento del quadrante, partendo dall'archivio, sta in
// test/netto-camper-vero.test.js: e' li' che un conto giusto puo' restare muto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nettoCamper } from '../src/lib/netto.js';
import { frazioneFlusso, FONDO_SCALA_W } from '../public/quadrante.js';

const soloBluetti = (rete, continua, ac, dc) => ({
  paccoNettoW: 0, bluettiReteW: rete, bluettiContinuaW: continua,
  bluettiUscitaAcW: ac, bluettiUscitaDcW: dc,
});

test('fermi in piazzola attaccati: entra dalla colonnina, esce ai consumi', () => {
  // 600 W dalla presa, 250 alla presa della Bluetti (287 dalle celle), il
  // pacco fermo: il camper si riempie di quel che resta.
  const a = nettoCamper(soloBluetti(600, 0, 250, 0));
  assert.ok(a.watt > 250 && a.watt < 400, `netto = ${a.watt}`);
  assert.equal(a.base, 'stima', 'con l\u2019inverter acceso il rendimento e\u2019 un\u2019ipotesi');
});

test('mentre la Bluetti carica le Ective, il netto non dice \u00abcirca zero\u00bb', () => {
  // 300 W alla presa, 230 nel pacco. Il passaggio si cancella; la perdita no.
  const a = nettoCamper({ ...soloBluetti(0, 0, 300, 0), paccoNettoW: 230 });
  assert.ok(a.watt < -50, `il travaso sembra gratis: ${a.watt} W`);
});

test('la perdita dell\u2019inverter e\u2019 un consumo, non sparisce', () => {
  // I watt della Bluetti sono quelli **alla presa**: dalle celle ne esce di
  // piu'. Con la Truma sono quasi duecento watt, e sparirebbero nel verso che
  // tranquillizza.
  const con = nettoCamper(soloBluetti(0, 0, 1733, 0));
  assert.ok(con.watt < -1900, `la perdita dell\u2019inverter e sparita: ${con.watt} W`);
  assert.match(con.perche, /celle/);
});

test('in marcia col sole: il Charger e i pannelli sono entrate vere', () => {
  // Il sole entra nel pacco, il Charger nella Bluetti: tutte e due contano.
  const a = nettoCamper({ ...soloBluetti(0, 700, 0, 0), paccoNettoW: 240 });
  assert.ok(a.watt > 900, `netto = ${a.watt}`);
  assert.equal(a.base, 'misurato', 'senza inverter acceso non c\u2019e\u2019 niente da ipotizzare');
});

test('la 220 che entra nelle Ective non si somma alle entrate', () => {
  // **Passa dalla Bluetti**: e' gia' contata quando e' entrata li'. Sommarla
  // di nuovo farebbe comparire dal nulla energia che il camper non ha preso.
  const a = nettoCamper({ ...soloBluetti(600, 0, 250, 0), paccoNettoW: 200 });
  assert.ok(a.watt < 600, `la 220 delle Ective e stata contata due volte: ${a.watt}`);
});

test('senza le Ective si dice che mancano **loro**, non tutte e due', () => {
  // Dare la colpa a tutte e due quando una sola tace manda a cercare il
  // guasto dalla parte sbagliata.
  const b = nettoCamper({ ...soloBluetti(0, 0, 0, 0), paccoNettoW: null });
  assert.equal(b.watt, null);
  assert.deepEqual(b.mancano, ['letture delle Ective']);
});

test('senza la Bluetti si dice che manca lei', () => {
  const a = nettoCamper({ paccoNettoW: -80, bluettiReteW: null, bluettiContinuaW: null,
    bluettiUscitaAcW: null, bluettiUscitaDcW: null });
  assert.equal(a.watt, null);
  assert.deepEqual(a.mancano, ['letture della Bluetti']);
});

test('tutto a zero vuol dire fermo, non ignoto', () => {
  // `0` e\u2019 \u00abnon succede niente\u00bb; `null` e\u2019 \u00abnon lo so\u00bb. Qui si sa.
  assert.equal(nettoCamper(soloBluetti(0, 0, 0, 0)).watt, 0);
});

test('la lancetta sta al centro sullo zero', () => {
  assert.equal(frazioneFlusso(0), 0.5);
});

test('la lancetta si appoggia al fondo e non lo supera', () => {
  assert.equal(frazioneFlusso(5000), 1);
  assert.equal(frazioneFlusso(-5000), 0);
});

test('un netto che non si sa non ha lancetta', () => {
  assert.equal(frazioneFlusso(null), null);
});

test('la Truma a 1800 W sta dentro la scala', () => {
  // Se il fondo scala fosse piu' stretto, l'unico carico grosso del camper
  // appoggerebbe sempre la lancetta al fondo e il quadrante non direbbe piu'
  // niente.
  assert.ok(frazioneFlusso(-1800) > 0, 'la Truma gia sfonda il fondo scala');
  assert.ok(FONDO_SCALA_W >= 1800);
});
