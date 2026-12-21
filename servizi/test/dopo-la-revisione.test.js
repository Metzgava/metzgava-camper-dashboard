// Quel che la revisione del 21/12/2026 ha trovato sul primo schermo.
//
// Disegno: docs/superpowers/specs/2026-12-21-colpo-docchio-design.md
//
// Sono quasi tutte **informazioni sparite**: cose che la pagina diceva prima
// del rifacimento e che il rifacimento ha portato via senza accorgersene,
// perche' vivevano dentro pezzi che sono stati tolti. Una prova ciascuna, che
// ne cerca la presenza: cosi' la prossima volta la perdita si vede subito.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../public/stile.css', import.meta.url), 'utf8');

const corpo = nome => {
  const i = app.indexOf(`function ${nome}(`);
  assert.ok(i > -1, `in app.js non c'e' ${nome}`);
  return app.slice(i, app.indexOf('\n}', i));
};
const presaDalSorgente = (nome, appoggi = {}) => {
  const nomi = Object.keys(appoggi);
  return new Function(...nomi, `${corpo(nome)}\n}\nreturn ${nome};`)(...nomi.map(n => appoggi[n]));
};
const esc = s => String(s ?? '');
const bollo = b => `<span class="bollo ${b}">${b}</span>`;

test('salvare l’Impianto non tocca i blocchi che hanno una chiave di apertura', () => {
  // `data-chiave` lo portano anche i <details> che si aprono e si chiudono --
  // le note raccolte in fondo, la calcolatrice, il registro. Con un selettore
  // che li prende, dopo aver salvato i campi veri la pagina chiede
  // `PUT /impianto/note-in-fondo`, il server risponde 404 e l'utente vede un
  // errore **a ogni salvataggio**.
  const i = app.indexOf("$('#salva')");
  const blocco = app.slice(i, i + 600);
  assert.doesNotMatch(blocco, /querySelectorAll\('\[data-chiave\]'\)/,
    'il salvataggio prende anche i blocchi apribili: errore a ogni salvataggio');
  assert.match(blocco, /querySelectorAll\('[^']*(input|select)\[data-chiave\]/,
    'il salvataggio non dice quali elementi sono campi');
});

test('«piena fra» non sparisce quando la Bluetti carica dal Charger', () => {
  // `alla_piena` si calcola su rete + continua. Appenderlo alla sola riga
  // della colonnina lo fa sparire dalla pagina in marcia, col Charger che
  // carica. La barra che e' stata tolta lo mostrava su entrambe.
  const fascia = presaDalSorgente('fasciaInCarica', { esc, bollo });
  const fuori = fascia({ alla_piena: { valore: 3, unita: 'h', base: 'misurato', detto: '3 h' },
    ingresso: { valore: 700, rete_w: 0, continua_w: 700 }, fonti_ective: { valore: 0 } },
    null, null, true);
  assert.match(fuori, /piena/i, '«piena fra» non compare quando entra solo dalla continua');
  assert.match(fuori, /3 h/);
});

test('la fascia usa il totale della scatoletta quando i rami non ci sono', () => {
  // Cloud muto e scatoletta che legge via Bluetooth: il totale si sa, i rami
  // no. Dire «non si so che cosa le entri» mentre la pagina mostra il totale
  // due centimetri sopra e' dichiarare un'ignoranza che non si ha.
  const fascia = presaDalSorgente('fasciaInCarica', { esc, bollo });
  const fuori = fascia({ fonti_ective: { valore: 0 } }, null, { entra_w: 420 }, true);
  assert.match(fuori, /420/, 'il totale dalla scatoletta non compare');
  assert.match(fuori, /scatoletta/i, 'non si dice da dove viene quel numero');
});

test('una Bluetti spenta lo dice sul suo quadrante', () => {
  // `in_linea === false` lo diceva il manometro grande, col nome «· spenta».
  // Senza, una Bluetti spenta mostra la sua percentuale come se fosse viva:
  // e' la direzione che tranquillizza.
  const v = corpo('vistaAdesso');
  assert.match(v, /in_linea/,
    'nessuno legge piu’ `in_linea`: una Bluetti spenta non si distingue da una accesa');
});

test('il quadrante delle Ective porta l’età della sua lettura', () => {
  // La regola e' di `manometro` stesso: «se quel che mostra e' vecchio, deve
  // dirlo **li'**, dove si guarda». Vale per tutte e due le riserve.
  // **Si guarda dentro la sua chiamata, non intorno.** Il quadrante della
  // Bluetti sta poche righe sopra e porta gia' `eta:`: una finestra larga
  // passerebbe anche senza che le Ective ne abbiano uno.
  const v = corpo('vistaAdesso');
  const i = v.indexOf('pct: ce.carica_pacco');
  assert.ok(i > -1, 'il quadrante delle Ective non si trova piu’');
  const suo = v.slice(i, v.indexOf('})', i));
  assert.match(suo, /\beta:/,
    'il quadrante delle Ective non dice quando e stato letto');
});

test('la lancetta del flusso ruota, non si sposta a capi', () => {
  // `x1,y1,x2,y2` non sono proprieta' CSS: `transition` non le interpola e la
  // lancetta si teletrasporta. E' lo stesso inciampo che `manometro` risolve
  // da tempo disegnandola allo zero e ruotandola.
  const q = corpo('quadranteFlusso');
  assert.match(q, /rotate\(/, 'la lancetta del flusso non si anima: cambia i capi del segmento');
});

test('la regola della lancetta non viene riscritta due volte con curve diverse', () => {
  // Due selettori uguali a distanza di righe, con transizioni diverse, e il
  // secondo vince: i manometri gia' tarati cambiano ritmo senza che nessuno
  // lo voglia.
  const quante = (css.match(/^\.lancetta-quadro\s*\{/gm) || []).length;
  assert.ok(quante <= 1, `.lancetta-quadro e definita ${quante} volte`);
});

test('le ore che mancano non si scrivono come se fossero ore', () => {
  // `.ore-sotto` e' verde, grassetto, 15 px: e' un numero. Quando al suo
  // posto c'e' una frase che dice perche' non si sa, quella frase non e' un
  // numero e non deve vestirsi da numero -- in una colonna da 115 px sono
  // tre righe verdi dove si cerca una cifra.
  const o = corpo('oreSotto');
  const righe = o.split('\n').filter(r => r.includes('return') && !r.includes('c.valore'));
  for (const r of righe) {
    if (r.includes("'<span class=\"vuoto\">")) continue;
    assert.match(r, /vuoto/,
      `una risposta che non e un numero esce vestita da numero:\n    ${r.trim()}`);
  }
});

test('il netto del camper porta il suo bollino, come ogni altro numero', () => {
  // E' il numero più grande dello schermo ed era l'unico senza. Adesso la sua
  // base è vera — `misurato` quando l'inverter è spento, `stima` quando il
  // conto passa dal suo rendimento — quindi c'è qualcosa da dichiarare.
  const v = corpo('vistaAdesso');
  const i = v.indexOf('netto_camper');
  assert.ok(i > -1);
  assert.match(v.slice(i, i + 500), /bollo\(/, 'il netto non dichiara su che cosa è fatto');
});

test('la fascia «dati vecchi» non si ripete due volte sullo stesso schermo', () => {
  // Dal rifacimento la fascia di pagina e la figura della Bluetti stanno a
  // pochi centimetri: due bande ambra identiche impilate non avvertono il
  // doppio, si leggono come un errore di disegno. La fascia di pagina,
  // qualche riga sopra, qualifica gia' tutto quel che segue.
  const v = corpo('vistaFlussoBluetti');
  assert.doesNotMatch(v, /fasciaVecchia\(\)/,
    'la figura della Bluetti rimette la fascia che la pagina ha gia’ messo');
  assert.match(corpo('vistaAdesso'), /fasciaVecchia\(\)/,
    'e nemmeno la pagina la mette piu’: l’avviso e sparito del tutto');
});

test('i tre quadranti hanno la stessa tela, se no le righe sotto non si allineano', () => {
  // Stanno in tre colonne della stessa larghezza: due viewBox di altezza
  // diversa si rendono a due altezze diverse, e le ore sotto l'uno finiscono
  // a un'altezza e quelle sotto l'altro a un'altra.
  const tele = ['manometro', 'quadranteFlusso'].map(n => {
    const m = corpo(n).match(/viewBox="0 0 (\d+) (\d+)"/);
    assert.ok(m, `${n} non ha una tela`);
    return `${m[1]}x${m[2]}`;
  });
  assert.equal(new Set(tele).size, 1,
    `i quadranti hanno tele di altezza diversa: ${tele.join(', ')}`);
});
