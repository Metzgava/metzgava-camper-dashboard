# Il colpo d'occhio su Camper Servizi — piano di lavoro

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sul primo schermo di un iPhone, tre quadranti con le ore per riserva; sotto, le due animazioni; sotto ancora, la fascia che dice da dove arriva quel che entra. Le note in fondo.

**Architecture:** La logica nuova (il netto del camper, la mappatura watt→lancetta, la raccolta delle note) sta in moduli con le prove; `public/app.js` disegna e basta. Il cablaggio della Bluetti diventa un dato dell'Impianto che attraversa `conti.js`, `flusso.js` e la pagina, invece di una frase ripetuta a mano in tre punti.

**Tech Stack:** Node ≥ 20, `node --test`, ES modules in `src/`, script classico in `public/app.js`, Postgres.

**Spec:** `docs/superpowers/specs/2026-12-21-colpo-docchio-design.md`

## Global Constraints

- Si lavora in `servizi/`, ramo `servizi`. Prove: `npm test` dentro `servizi/`.
- Partenza verde: **512 passate, 0 fallite**. Ogni attività finisce verde, e il conto si dice.
- Il `?v=` dei file di pagina non si scrive a mano: lo calcola il server dalle impronte.
- `null` vuol dire «non lo so», `0` vuol dire «non sta succedendo niente». Non si riempie un buco con l'ultimo valore noto né con una stima silenziosa.
- La logica che va provata sta in `src/lib/*.js`. Quel che deve stare nella pagina si scrive come **funzione di livello superiore** che finisce con `\n}` a colonna zero, così le prove la possono estrarre dal sorgente.
- Le prove della pagina seguono il modello già in casa: `test/*-pagina.test.js`.
- I `.perche` **non si spostano**. Si sposta solo `<div class="nota">`.

## Review Focus

1. **Bluetti del tutto muta** (nessun apparecchio, nessuna lettura Bluetooth): i tre quadranti devono comparire lo stesso, e quello del flusso dire che non si sa — non mostrare zero. *(prova in Attività 4)*
2. **`fonti_ective.rete_w` nullo con sole e motore misurati**: la riga Ective della fascia non deve scrivere «0 W dalla 220», che direbbe «la 220 l'abbiamo esclusa». *(prova in Attività 5)*
3. **Una pagina senza nessuna `.nota`**: la raccolta in fondo non deve lasciare un blocco vuoto né un titolo orfano. *(prova in Attività 6)*
4. **Le due passate sul testo si compongono**: `comprimiNelTesto` trasforma `<div class="nota">` in `<details class="nota">`; la raccolta deve prendere **anche** quelle, o le note lunghe — cioè proprio quelle che danno fastidio — resterebbero in mezzo. *(prova in Attività 6)*
5. **Travaso in corso**: mentre la Bluetti carica le Ective, il netto non deve dire «circa zero». *(prova in Attività 3)*

---

## Struttura dei file

| File | Responsabilità |
|---|---|
| `servizi/src/lib/netto.js` *(nuovo)* | `nettoCamper()` e `frazioneFlusso()`: il netto del camper intero e la mappatura watt→lancetta. |
| `servizi/src/lib/db.js` | Una riga in più fra i dati fissi: `pannelli_su_bluetti`. |
| `servizi/src/lib/flusso.js` | Il nome del ramo in continua della Bluetti segue il cablaggio. |
| `servizi/src/lib/conti.js` | `out.netto_camper`; `out.ingresso` smette di dire una frase falsa. |
| `servizi/src/routes/stato.js` | Passa il dato del cablaggio a chi disegna i rami. |
| `servizi/public/note.js` | `raccogliInFondo()`: le note scendono, una passata sola. |
| `servizi/public/app.js` | I tre quadranti, l'ordine nuovo, `fasciaInCarica()`, la riga d'età nella testata. |

---

### Attività 1: Il cablaggio diventa un dato dell'Impianto

**Files:**
- Modify: `servizi/src/lib/db.js`
- Modify: `servizi/public/app.js` (`vistaImpianto`, ~riga 1670)
- Test: `servizi/test/impianto-si-no.test.js` *(nuovo)*

**Interfaces:**
- Produces: la chiave fissa `'pannelli_su_bluetti'`, unità `'sì/no'`, valore `0` o `1`, di partenza `0`. La costante `UNITA_SI_NO = 'sì/no'` esportata da `src/lib/db.js`.

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
import { FISSI, UNITA_SI_NO } from '../src/lib/db.js';

test('il cablaggio dei pannelli sta fra i dati fissi, e parte da «no»', () => {
  const r = FISSI.find(([chiave]) => chiave === 'pannelli_su_bluetti');
  assert.ok(r, 'manca la riga pannelli_su_bluetti');
  assert.equal(r[1], 0);
  assert.equal(r[2], UNITA_SI_NO);
});

test('la nota dice a che cosa serve, non com’è fatto', () => {
  const [, , , nota] = FISSI.find(([c]) => c === 'pannelli_su_bluetti');
  assert.match(nota, /Charger|continua/i);
});

test('è un dato dichiarato, non misurato', () => {
  // `misurato` a true direbbe che qualcuno l’ha letto da un apparecchio.
  assert.equal(FISSI.find(([c]) => c === 'pannelli_su_bluetti')[4], false);
});

test('la pagina Impianto disegna le righe «sì/no» come due stati, non come numero', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const vista = app.slice(app.indexOf('async function vistaImpianto'));
  assert.ok(vista.includes('UNITA_SI_NO') || vista.includes("'sì/no'"),
    'vistaImpianto non distingue le righe a due stati');
});
```

- [ ] **Step 2: Falle girare e guardale fallire**

Run: `cd servizi && node --test test/impianto-si-no.test.js`
Expected: FAIL — `UNITA_SI_NO` non è esportato.

- [ ] **Step 3: Aggiungi la riga e la costante in `servizi/src/lib/db.js`**

Esporta `UNITA_SI_NO = 'sì/no'`. La riga va nella tabella dei fissi accanto a `charger_w`, nella forma già usata lì: `['pannelli_su_bluetti', 0, UNITA_SI_NO, <nota>, false]`. La nota spiega **a che serve**: se i pannelli non arrivano alla Bluetti, quel che le entra in continua è il Charger del motore e la pagina lo può dire. Aggiungi il riempimento in `migrate()` sul modello di quello di `charger_w` (riga ~229), così gli impianti già in piedi la trovano.

- [ ] **Step 4: Fai disegnare a `vistaImpianto` una riga a due stati**

Dove oggi ogni riga dei fissi diventa `<input type="number" step="any">` (~riga 1678), le righe con unità `sì/no` diventano invece un `<select>` con «sì» e «no», che scrive `1` o `0`. Il resto della tabella non cambia.

- [ ] **Step 5: Prove verdi**

Run: `cd servizi && npm test`
Expected: PASS, 516 passate, 0 fallite.

- [ ] **Step 6: Commit**

```bash
git add servizi/src/lib/db.js servizi/public/app.js servizi/test/impianto-si-no.test.js
git commit -m "Il cablaggio dei pannelli e' un dato del camper, non una riga di codice"
```

---

### Attività 2: Il ramo in continua della Bluetti prende il nome dal cablaggio

**Files:**
- Modify: `servizi/src/lib/flusso.js` (~riga 161)
- Modify: `servizi/src/lib/conti.js` (~righe 388-400, `out.ingresso`)
- Modify: `servizi/src/routes/stato.js` (la chiamata a `ramiDellaBluetti`)
- Modify: `servizi/public/app.js` (la nota a ~riga 677)
- Test: `servizi/test/cablaggio-bluetti.test.js` *(nuovo)*

**Interfaces:**
- Consumes: `'pannelli_su_bluetti'` dai fissi (Attività 1).
- Produces: `ramiDellaBluetti(..., { pannelliSuBluetti })` e `out.ingresso` che chiamano quel ramo **«dal Charger»** quando `pannelliSuBluetti` è falso, e **«in continua (sole o Charger)»** quando è vero.

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
test('senza pannelli sulla Bluetti, il ramo in continua si chiama Charger', () => {
  const rami = ramiDellaBluetti(/* stato con fotovoltaico_w: 340 */, { pannelliSuBluetti: false });
  const r = rami.find(x => x.id === 'continua' || x.id === 'fotovoltaico');
  assert.match(r.nome, /Charger/);
  assert.doesNotMatch(r.nome, /Fotovoltaico/);
});

test('con i pannelli collegati, il ramo torna a dire che i due non si distinguono', () => {
  const rami = ramiDellaBluetti(/* stesso stato */, { pannelliSuBluetti: true });
  const r = rami.find(x => x.id === 'continua' || x.id === 'fotovoltaico');
  assert.match(r.nome, /sole|Fotovoltaico/);
  assert.match(r.nome, /Charger/);
});

test('la frase dei conti segue lo stesso dato', () => {
  const c = conti({ /* stato con rete e continua */, pannelliSuBluetti: false });
  assert.match(c.ingresso.perche, /Charger/);
});

test('la pagina non scrive più che il Charger entra dalla stessa porta dei pannelli', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /stessa porta/);
});
```

- [ ] **Step 2: Falle girare e guardale fallire**

Run: `cd servizi && node --test test/cablaggio-bluetti.test.js`
Expected: FAIL — il ramo si chiama `Fotovoltaico` comunque.

- [ ] **Step 3: Fai passare il dato attraverso i tre moduli**

`ramiDellaBluetti` prende `pannelliSuBluetti` fra le opzioni che già riceve; `conti()` lo prende come fa con gli altri fissi; `stato.js` lo legge dai fissi e lo passa a tutti e due. La nota di `app.js` a ~riga 677 si riscrive in funzione dello stesso dato: resta vera il giorno che un pannello venisse collegato.

- [ ] **Step 4: Prove verdi**

Run: `cd servizi && npm test`
Expected: PASS, 520 passate, 0 fallite. Qualche prova esistente di `flusso-bluetti*.test.js` o `ingresso-*.test.js` potrebbe asserire il vecchio nome: se fallisce, **la prova va aggiornata** — il nome vecchio era falso su questo camper — e nel commit si dice quale e perché.

- [ ] **Step 5: Commit**

```bash
git add servizi/src/lib/flusso.js servizi/src/lib/conti.js servizi/src/routes/stato.js servizi/public/app.js servizi/test/cablaggio-bluetti.test.js
git commit -m "In continua, sulla Bluetti, e' il Charger: lo dice il cablaggio"
```

---

### Attività 3: Il netto del camper, e la lancetta del flusso

**Files:**
- Create: `servizi/src/lib/netto.js`
- Modify: `servizi/src/lib/conti.js` (aggiunge `out.netto_camper`)
- Test: `servizi/test/netto-camper.test.js` *(nuovo)*

**Interfaces:**
- Consumes: `scomposizione(uscitaW, nelleEctiveW)` da `src/lib/travaso.js`; `consumiDedotti` da `conti.js`.
- Produces:
  - `nettoCamper({ soleW, motoreW, bluettiReteW, bluettiContinuaW, bluettiUscitaAcW, bluettiUscitaDcW, entraEctiveW, consumiCamperW })` → `{ watt, base, perche }` oppure `null`.
  - `frazioneFlusso(watt, fondo = FONDO_SCALA_W)` → numero fra `0` e `1`, dove `0.5` è lo zero.
  - `FONDO_SCALA_W = 2000`.
  - `out.netto_camper`, nella forma dei conti (`valore`, `unita`, `base`, `perche`, `detto`, `mancano`).

**La regola, che le prove pinzano.** Il netto è *quel che entra da fuori* meno *quel che il camper consuma*. Un travaso fra le due riserve non è né l'uno né l'altro.

- Entra da fuori, tutto misurato: `soleW + motoreW` (nelle Ective) e `bluettiReteW + bluettiContinuaW` (nella Bluetti). Il ramo dedotto della 220 sulle Ective **non si somma**: passa dalla Bluetti, e sarebbe contato due volte.
- Consuma il camper: `consumiCamperW` (i carichi a 12 V, già dedotti) più `bluettiUscitaDcW`, più la parte della presa della Bluetti che **non** è andata nel caricatore — `scomposizione(bluettiUscitaAcW, entraEctiveW).consumi` — più le perdite di quel passaggio, `.dispersi`, che sono energia che esce dalle riserve senza fare niente.
- Se manca un pezzo qualsiasi, il risultato è `null`: non si somma su un «non so».

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
test('fermi in piazzola attaccati: entra dalla colonnina, esce ai consumi', () => {
  const n = nettoCamper({ soleW: 0, motoreW: 0, bluettiReteW: 600, bluettiContinuaW: 0,
    bluettiUscitaAcW: 0, bluettiUscitaDcW: 0, entraEctiveW: 0, consumiCamperW: 110 });
  assert.equal(Math.round(n.watt), 490);
});

test('mentre la Bluetti carica le Ective, il netto non dice «circa zero»', () => {
  // 300 W escono dalla presa della Bluetti, 230 arrivano nelle Ective: il
  // travaso non e' ne' un'entrata ne' un consumo, ma i watt persi nel
  // passaggio sono usciti dalle riserve e non tornano.
  const n = nettoCamper({ soleW: 0, motoreW: 0, bluettiReteW: 0, bluettiContinuaW: 0,
    bluettiUscitaAcW: 300, bluettiUscitaDcW: 0, entraEctiveW: 230, consumiCamperW: 0 });
  assert.ok(n.watt < -30, `il travaso e' sparito dentro il netto: ${n.watt}`);
});

test('in marcia col sole: il Charger e i pannelli sono entrate vere', () => {
  const n = nettoCamper({ soleW: 210, motoreW: 480, bluettiReteW: 0, bluettiContinuaW: 340,
    bluettiUscitaAcW: 0, bluettiUscitaDcW: 0, entraEctiveW: 690, consumiCamperW: 240 });
  assert.equal(Math.round(n.watt), 790);
});

test('un pezzo che manca rende ignoto il netto, non zero', () => {
  assert.equal(nettoCamper({ soleW: 210, motoreW: null, bluettiReteW: 0, bluettiContinuaW: 0,
    bluettiUscitaAcW: 0, bluettiUscitaDcW: 0, entraEctiveW: 210, consumiCamperW: 100 }), null);
});

test('la lancetta sta al centro sullo zero', () => {
  assert.equal(frazioneFlusso(0), 0.5);
});

test('la lancetta si appoggia al fondo e non lo supera', () => {
  assert.equal(frazioneFlusso(5000), 1);
  assert.equal(frazioneFlusso(-5000), 0);
});

test('la Truma a 1800 W sta dentro la scala', () => {
  assert.ok(frazioneFlusso(-1800) > 0, 'la Truma gia' sfonda il fondo scala');
});
```

- [ ] **Step 2: Falle girare e guardale fallire**

Run: `cd servizi && node --test test/netto-camper.test.js`
Expected: FAIL — `src/lib/netto.js` non esiste.

- [ ] **Step 3: Scrivi `servizi/src/lib/netto.js`**

Le due funzioni e la costante come sopra. `frazioneFlusso` è `0.5 + 0.5 * (watt / fondo)` tagliato fra 0 e 1, e `null` per `watt` nullo. Metti in testa al file, come fa il resto del progetto, il commento che spiega **perché** il travaso non si conta e perché i dispersi sì.

- [ ] **Step 4: Prove verdi sul modulo**

Run: `cd servizi && node --test test/netto-camper.test.js`
Expected: PASS, 7 passate.

- [ ] **Step 5: Attacca `out.netto_camper` ai conti**

In `conti.js`, dopo `out.consumi_camper` e `out.fonti_ective`, chiama `nettoCamper` coi valori che lì ci sono già (`dalSole`, `dalMotore`, i campi della Bluetti, `entraEctive`, `out.consumi_camper?.watt`). `perche` dice da che parte sta andando e con che numeri; quando è `null`, usa `manca('W', [...], ...)` come fanno gli altri conti.

- [ ] **Step 6: Prove verdi**

Run: `cd servizi && npm test`
Expected: PASS, 527 passate, 0 fallite (512 di partenza + 4 + 4 + 7).

- [ ] **Step 7: Commit**

```bash
git add servizi/src/lib/netto.js servizi/src/lib/conti.js servizi/test/netto-camper.test.js
git commit -m "Il netto del camper: quel che entra da fuori meno quel che si consuma"
```

---

### Attività 4: I tre quadranti sul primo schermo

**Files:**
- Modify: `servizi/public/app.js` (`manometro` ~137, `vistaAdesso` ~392, `battito` ~2092)
- Test: `servizi/test/quadranti-pagina.test.js` *(nuovo)*

**Interfaces:**
- Consumes: `frazioneFlusso`, `FONDO_SCALA_W`, `dati.conti.netto_camper` (Attività 3); `conti.tempo_residuo_bluetti_misurato`, `conti.tempo_residuo_ective`, `conti.consumo_ective.carica_pacco`.
- Produces: in `app.js`, le funzioni di livello superiore `quadranteFlusso({ watt, eta })` e `oreSotto(conto)`.

**Quel che il primo schermo mostra:** tre quadranti in fila — Bluetti, Ective, flusso — ciascuno con la percentuale grande e, sotto, le ore di quella riserva. Le ore della Bluetti sono quelle **misurate** (`tempo_residuo_bluetti_misurato`), le stesse di tipo che hanno le Ective; quando mancano, al loro posto va una parola corta che dice perché, **non** un ripiego silenzioso su `tempo_residuo_bluetti`. Il conto alla rovescia della prossima lettura esce dall'SVG del manometro e va nella testata, accanto all'età dei dati.

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
test('le ore della Bluetti sul quadrante sono quelle misurate', () => {
  const ore = presaDalSorgente('oreSotto');
  const c = { valore: 5.17, unita: 'h', base: 'misurato' };
  assert.match(ore(c), /5 h/);
});

test('ore che mancano: una parola, non un trattino muto e non l’altro conto', () => {
  const ore = presaDalSorgente('oreSotto');
  const detto = ore({ valore: null, unita: 'h', base: 'incompleto', mancano: ['i watt in uscita'] });
  assert.ok(detto && !/^—?$/.test(detto.trim()), 'non dice perche');
  assert.match(detto, /watt|manca/i);
});

test('il quadrante del flusso mette lo zero al centro', () => {
  const q = presaDalSorgente('quadranteFlusso', { frazioneFlusso, FONDO_SCALA_W });
  assert.notEqual(q({ watt: 0 }), q({ watt: 500 }));
});

test('senza netto, il quadrante del flusso dice che non si sa e non disegna uno zero', () => {
  const q = presaDalSorgente('quadranteFlusso', { frazioneFlusso, FONDO_SCALA_W });
  const fuori = q({ watt: null });
  assert.doesNotMatch(fuori, />\s*0\s*</);
});

test('i tre quadranti vengono prima di tutto il resto, nella vista Adesso', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const v = app.slice(app.indexOf('function vistaAdesso'), app.indexOf('function barraCarica'));
  const quadranti = v.indexOf('quadranteFlusso');
  assert.ok(quadranti > -1 && quadranti < v.indexOf('vistaFlusso()'),
    'il flusso non sta sul primo schermo');
});

test('il conto alla rovescia non sta più appeso a un manometro', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const man = app.slice(app.indexOf('function manometro'), app.indexOf('function vistaAdesso'));
  assert.doesNotMatch(man, /id="conto"/);
});

test('la Bluetti del tutto muta non fa sparire i quadranti', () => {
  // Review Focus 1: nessun apparecchio, nessuna lettura. La pagina deve
  // avere la stessa forma e dire che cosa manca.
  const q = presaDalSorgente('quadranteFlusso', { frazioneFlusso, FONDO_SCALA_W });
  assert.ok(q({ watt: null }).includes('svg'), 'il quadrante sparisce invece di dire «non so»');
});
```

`presaDalSorgente(nome, appoggi)` estrae una funzione di livello superiore da `public/app.js` e la esegue con `new Function`, iniettandole le dipendenze: è il modo già in uso in `test/colonnina-pagina.test.js` e in `test/km-camper-non-sono-di-un-atleta.test.js` dell'altra app.

- [ ] **Step 2: Falle girare e guardale fallire**

Run: `cd servizi && node --test test/quadranti-pagina.test.js`
Expected: FAIL — `quadranteFlusso` non esiste.

- [ ] **Step 3: Scrivi `quadranteFlusso` e `oreSotto` in `servizi/public/app.js`**

Due funzioni di livello superiore, accanto a `manometro`. `quadranteFlusso` riusa l'arco e la lancetta di `manometro` con la frazione di `frazioneFlusso`, scritte «carica» a sinistra e «spende» a destra, e sotto i watt netti col segno e una parola. Colore: verde quando riempie, ambra quando spende, smorzato quando non si sa.

- [ ] **Step 4: Rifai l'apertura di `vistaAdesso`**

I tre quadranti in fila al posto del manometro grande. Il quadrante delle Ective usa `conti.consumo_ective.carica_pacco` e si porta **accanto** l'avviso ambra che oggi accompagna quel conto («Ha risposto 1 batteria su 2»): il numero si mostra, ma non nudo. `fasciaVecchia()` e `fasciaTravaso()` restano sopra i quadranti; il blocco d'errore con «Riassocia l'apparecchio» resta, sotto. I due quadranti per singola batteria restano dove sono oggi.

- [ ] **Step 5: Sposta il conto alla rovescia nella testata**

Togli `<text id="conto">` dall'SVG di `manometro` e mettilo nella testata accanto all'età dei dati; `battito()` (~riga 2092) continua a scriverci dentro per id.

- [ ] **Step 6: Prove verdi**

Run: `cd servizi && npm test`
Expected: PASS, 534 passate, 0 fallite.

- [ ] **Step 7: Guardalo sul telefono**

Apri la pagina con il browser a 375 px e conferma che i tre quadranti e le ore stanno nel primo schermo senza scorrere. Se non ci stanno, la geometria si stringe qui: è l'unica cosa che si decide guardando.

- [ ] **Step 8: Commit**

```bash
git add servizi/public/app.js servizi/test/quadranti-pagina.test.js
git commit -m "Tre quadranti sul primo schermo, con le ore di ciascuna riserva"
```

---

### Attività 5: Le animazioni salgono, e sotto la fascia «In carica»

**Files:**
- Modify: `servizi/public/app.js` (`vistaAdesso`, `barraCarica` ~642)
- Test: `servizi/test/fascia-in-carica.test.js` *(nuovo)*

**Interfaces:**
- Consumes: `conti.fonti_ective` (`sole_w`, `motore_w`, `rete_w`, `avviso`), `dati.bluetti_fonte`, `conti.alla_piena`, e il nome del ramo dall'Attività 2.
- Produces: in `app.js`, la funzione di livello superiore `fasciaInCarica(conti, bluetti, fonte)`.

**L'ordine del primo schermo**, voluto dal proprietario: quadranti → `vistaFlusso()` → `vistaFlussoBluetti()` → `fasciaInCarica()`. Le due animazioni restano **due** e non si fondono. `barraCarica()` sparisce, e «Piena · 3 h» (`conti.alla_piena`) va nella fascia, sulla riga della riserva a cui si riferisce, col suo bollo.

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
test('una riserva che non carica lo dice, invece di sparire', () => {
  const f = presaDalSorgente('fasciaInCarica');
  const fuori = f({ fonti_ective: { valore: 0, sole_w: 0, motore_w: 0, rete_w: null } }, {}, {});
  assert.match(fuori, /Ective/);
  assert.match(fuori, /non sta caricando|niente entra/i);
});

test('la 220 delle Ective porta il bollo che dice che e un residuo', () => {
  const f = presaDalSorgente('fasciaInCarica');
  const fuori = f({ fonti_ective: { valore: 199, sole_w: 0, motore_w: 0, rete_w: 199 } }, {}, {});
  assert.match(fuori, /differenza/i);
});

test('rete_w ignoto non diventa «0 W dalla 220»', () => {
  // Review Focus 2: `null` vuol dire che la differenza non si puo' fare, non
  // che la 220 e' esclusa.
  const f = presaDalSorgente('fasciaInCarica');
  const fuori = f({ fonti_ective: { valore: 210, sole_w: 210, motore_w: 0, rete_w: null } }, {}, {});
  assert.doesNotMatch(fuori, /0 W dalla 220/);
});

test('«piena fra» sta nella fascia, non piu su una barra', () => {
  const f = presaDalSorgente('fasciaInCarica');
  const fuori = f({ alla_piena: { valore: 3, unita: 'h', base: 'misurato' },
    fonti_ective: { valore: 0 } }, { rete_w: 600 }, {});
  assert.match(fuori, /piena/i);
});

test('la barra della carica non c’e piu, e le due animazioni stanno sopra la fascia', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const v = app.slice(app.indexOf('function vistaAdesso'), app.indexOf('function vistaFlusso'));
  assert.doesNotMatch(v, /barraCarica\(\)/);
  assert.ok(v.indexOf('vistaFlussoBluetti()') < v.indexOf('fasciaInCarica('),
    'la fascia non sta sotto le animazioni');
});

test('un’animazione senza dati lascia una riga che dice perche, non un buco', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const v = app.slice(app.indexOf('function vistaFlusso'), app.indexOf('function vistaFlussoBluetti'));
  assert.doesNotMatch(v, /return '';/);
});
```

- [ ] **Step 2: Falle girare e guardale fallire**

Run: `cd servizi && node --test test/fascia-in-carica.test.js`
Expected: FAIL — `fasciaInCarica` non esiste.

- [ ] **Step 3: Scrivi `fasciaInCarica(conti, bluetti, fonte)` in `servizi/public/app.js`**

Una riga per riserva: icona, nome, provenienza, watt; sotto, una riga piccola che dice **come si sa** — misurato, o col bollo `per differenza` per la 220 delle Ective. Il bollo è un'etichetta di quella riga, scritta qui: **non** si aggiunge una quarta parola a `BOLLI`. Chi non carica ha la sua riga lo stesso.

- [ ] **Step 4: Rimetti in ordine `vistaAdesso` e togli `barraCarica`**

Quadranti, `vistaFlusso()`, `vistaFlussoBluetti()`, `fasciaInCarica()`, poi il resto com'è. «Autonomia, secondo lei» e «Modalità» scendono col resto della scheda Bluetti. Dove `vistaFlusso`/`vistaFlussoBluetti` oggi tornano stringa vuota per mancanza di dati, mettono una riga che dice che cosa manca.

- [ ] **Step 5: Prove verdi**

Run: `cd servizi && npm test`
Expected: PASS, 540 passate, 0 fallite.

- [ ] **Step 6: Commit**

```bash
git add servizi/public/app.js servizi/test/fascia-in-carica.test.js
git commit -m "Le due animazioni sul primo schermo, e sotto da dove arriva la carica"
```

---

### Attività 6: Le note in fondo alle pagine

**Files:**
- Modify: `servizi/public/note.js`
- Modify: `servizi/public/app.js` (`disegna`, ~riga 1870)
- Test: `servizi/test/note-in-fondo.test.js` *(nuovo)*

**Interfaces:**
- Consumes: `comprimiNelTesto(html, aperte)` da `note.js`.
- Produces: `raccogliInFondo(html, { titolo = "Come si legge questa pagina" } = {})` → stringa. Una passata sola sul testo, dopo `comprimiNelTesto`, dentro `disegna()`.

**Si raccolgono solo i riquadri `.nota`** — sia `<div class="nota">` sia i `<details class="nota">` che `comprimiNelTesto` ha appena prodotto. I `.perche` restano dove sono: sono la derivazione del numero che hanno sopra, e staccati da quello non vogliono più dire niente.

- [ ] **Step 1: Scrivi le prove che falliscono**

```js
test('le note vanno in fondo, nell’ordine in cui stavano', () => {
  const html = '<div class="nota">prima</div><p>numero</p><div class="nota">seconda</div>';
  const fuori = raccogliInFondo(html);
  assert.ok(fuori.indexOf('numero') < fuori.indexOf('prima'), 'la prima nota non e scesa');
  assert.ok(fuori.indexOf('prima') < fuori.indexOf('seconda'), 'ordine invertito');
});

test('i perche non si toccano', () => {
  const html = '<div class="cifra">89%</div><div class="perche">misurato su 6 h</div>';
  assert.equal(raccogliInFondo(html), html);
});

test('anche le note gia chiuse scendono', () => {
  // Review Focus 4: le due passate si compongono. Sono proprio le note lunghe
  // -- quelle che `comprimiNelTesto` ha trasformato in <details> -- a dare
  // piu' fastidio: se restassero su, la raccolta non servirebbe a niente.
  const html = comprimiNelTesto('<div class="nota">' + 'x'.repeat(200) + '</div><p>fine</p>');
  const fuori = raccogliInFondo(html);
  assert.ok(fuori.indexOf('fine') < fuori.indexOf('details'), 'la nota chiusa e rimasta su');
});

test('una pagina senza note non guadagna un blocco vuoto', () => {
  // Review Focus 3.
  const html = '<div class="cifra">89%</div>';
  assert.equal(raccogliInFondo(html), html);
});

test('il blocco dice quante sono', () => {
  const html = '<div class="nota">a</div><div class="nota">b</div>';
  assert.match(raccogliInFondo(html), /2 spiegazioni/);
});

test('la pagina raccoglie dopo aver compresso, non prima', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const d = app.slice(app.indexOf('async function disegna'));
  assert.ok(d.indexOf('comprimiNelTesto') < d.indexOf('raccogliInFondo'),
    'si raccoglie prima di comprimere: le note lunghe resterebbero su');
});
```

- [ ] **Step 2: Falle girare e guardale fallire**

Run: `cd servizi && node --test test/note-in-fondo.test.js`
Expected: FAIL — `raccogliInFondo` non è esportata.

- [ ] **Step 3: Scrivi `raccogliInFondo(html, { titolo })` in `servizi/public/note.js`**

Stessa natura di `comprimiNelTesto`: si lavora sul testo, non sul DOM, perché `rifondi` confronta e una modifica fatta dopo il disegno verrebbe annullata al giro dopo. Si tagliano i blocchi che aprono con `class="nota"` — `<div>` o `<details>` — fino alla loro chiusura, nello stesso modo già collaudato lì (e con la stessa prudenza: un blocco annidato **si lascia stare**, meglio una nota non spostata che una pagina rotta). In fondo, un `<details>` chiuso col titolo e il conto.

- [ ] **Step 4: Chiamala in `disegna()`**

In `servizi/public/app.js` a ~riga 1870, `raccogliInFondo(comprimiNelTesto(guscio(dentro), NOTE_APERTE))`. L'ordine conta: prima si comprime, poi si raccoglie.

- [ ] **Step 5: Prove verdi**

Run: `cd servizi && npm test`
Expected: PASS, 546 passate, 0 fallite.

- [ ] **Step 6: Guarda tutte e cinque le pagine nel browser**

Adesso, Energia, Storia, Comandi, Impianto: le note stanno in fondo e si aprono; i `.perche` sono ancora sotto i loro numeri; l'Impianto ha ancora le righe che spiegano i campi.

- [ ] **Step 7: Commit**

```bash
git add servizi/public/note.js servizi/public/app.js servizi/test/note-in-fondo.test.js
git commit -m "Le note scendono in fondo a ogni pagina, i perche' restano coi loro numeri"
```
