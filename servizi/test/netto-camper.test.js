// Il netto del camper: mi sto riempiendo o svuotando?
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// E' la domanda per cui si apre l'app, e non e' il netto della sola Bluetti:
// quella puo' caricare mentre le Ective si svuotano. Si conta **quel che
// entra da fuori meno quel che il camper consuma**.
//
// Un travaso fra le due riserve non e' ne' l'uno ne' l'altro: se lo si
// contasse da tutte e due le parti il netto direbbe «circa zero» mentre nel
// passaggio se ne perde un quinto -- e quel quinto sparirebbe dentro il
// numero piu' grande della pagina.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nettoCamper } from '../src/lib/netto.js';
import { frazioneFlusso, FONDO_SCALA_W } from '../public/quadrante.js';

test('fermi in piazzola attaccati: entra dalla colonnina, esce ai consumi', () => {
  const n = nettoCamper({ soleW: 0, motoreW: 0, bluettiReteW: 600, bluettiContinuaW: 0,
    bluettiUscitaAcW: 0, bluettiUscitaDcW: 0, ectiveDalla220W: 0, consumiCamperW: 110 });
  assert.equal(Math.round(n.watt), 490);
});

test('mentre la Bluetti carica le Ective, il netto non dice «circa zero»', () => {
  // 300 W escono dalla presa della Bluetti, 230 arrivano nelle Ective: il
  // travaso non e' ne' un'entrata ne' un consumo, ma i watt persi nel
  // passaggio sono usciti dalle riserve e non tornano.
  const n = nettoCamper({ soleW: 0, motoreW: 0, bluettiReteW: 0, bluettiContinuaW: 0,
    bluettiUscitaAcW: 300, bluettiUscitaDcW: 0, ectiveDalla220W: 230, consumiCamperW: 0 });
  assert.ok(n.watt < -30, `il travaso e' sparito dentro il netto: ${n.watt}`);
});

test('in marcia col sole: il Charger e i pannelli sono entrate vere', () => {
  const n = nettoCamper({ soleW: 210, motoreW: 480, bluettiReteW: 0, bluettiContinuaW: 340,
    bluettiUscitaAcW: 0, bluettiUscitaDcW: 0, ectiveDalla220W: 0, consumiCamperW: 240 });
  assert.equal(Math.round(n.watt), 790);
});

test('la 220 che entra nelle Ective non si somma alle entrate', () => {
  // **Passa dalla Bluetti**: e' gia' contata quando e' entrata li'. Sommarla
  // di nuovo farebbe comparire dal nulla energia che il camper non ha preso.
  const a = nettoCamper({ soleW: 0, motoreW: 0, bluettiReteW: 600, bluettiContinuaW: 0,
    bluettiUscitaAcW: 250, bluettiUscitaDcW: 0, ectiveDalla220W: 200, consumiCamperW: 100 });
  assert.ok(a.watt < 600, `la 220 delle Ective e stata contata due volte: ${a.watt}`);
});

test('un pezzo che manca rende ignoto il netto, non zero', () => {
  assert.equal(nettoCamper({ soleW: 210, motoreW: null, bluettiReteW: 0, bluettiContinuaW: 0,
    bluettiUscitaAcW: 0, bluettiUscitaDcW: 0, ectiveDalla220W: 0, consumiCamperW: 100 }), null);
});

test('la presa accesa con un travaso che non si sa scomporre: ignoto, non zero', () => {
  // Esce corrente dalla presa ma non si sa quanta ne arrivi nelle Ective:
  // la parte che va ai consumi non e' calcolabile.
  assert.equal(nettoCamper({ soleW: 0, motoreW: 0, bluettiReteW: 0, bluettiContinuaW: 0,
    bluettiUscitaAcW: 300, bluettiUscitaDcW: 0, ectiveDalla220W: null, consumiCamperW: 0 }), null);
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
