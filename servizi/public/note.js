// Le note lunghe si chiudono, e si riaprono con un tocco.
//
// Prove: test/note-compresse.test.js, che raccontano le ragioni.
//
// Le `.nota` -- le scatole ambrate -- sono ventiquattro, da tre a otto righe
// l'una. Spiegano bene, e la prima volta servono. Dalla seconda in poi stanno
// fra te e il numero che sei venuto a vedere, e su un telefono vuol dire
// scorrere. Chiesto il 28/11/2026: chiuderle, e farlo su tutte le pagine.
//
// **Si fa qui e una volta sola**, non riscrivendo ventiquattro punti della
// pagina: dopo ogni disegno si passa e si chiude quel che va chiuso. Così
// vale anche per le note che verranno, senza che nessuno se ne ricordi.
//
// I `.perche` restano come sono: una riga sotto ogni voce, cinquantaquattro
// in tutto. Chiuderli costerebbe un tocco per non risparmiare niente.

// Sotto questa lunghezza la nota si lascia stare. A 13,5px dentro una scatola
// larga come un telefono ci stanno circa 55 caratteri per riga: la soglia sta
// quindi poco sopra le due righe. Chiudere due righe dentro un riassunto di
// una riga risparmia una riga e nasconde una spiegazione: non conviene.
export const SOGLIA_CARATTERI = 140;

// Quanto è lungo il riassunto. Una riga, con lo spazio per il triangolino.
const RIASSUNTO_CARATTERI = 48;

const pulito = t => String(t ?? '').replace(/\s+/g, ' ').trim();

/** Se questa nota vale la pena di chiuderla. */
export function vaCompressa(testo) {
  return pulito(testo).length > SOGLIA_CARATTERI;
}

/**
 * La prima riga della nota, tagliata su uno spazio.
 *
 * **Sono le sue parole, non un'etichetta.** Se tutte dicessero «spiegazione»
 * non sapresti quale aprire, e non ne apriresti più nessuna: il riassunto
 * deve far riconoscere *questa* nota fra le altre.
 */
export function riassunto(testo, massimo = RIASSUNTO_CARATTERI) {
  const t = pulito(testo);
  if (!t) return '';
  if (t.length <= massimo) return t;
  const tagliato = t.slice(0, massimo);
  const spazio = tagliato.lastIndexOf(' ');
  // Mai dentro una parola: `lastIndexOf` può non trovare niente se la prima
  // parola è lunghissima, e allora si taglia dove capita invece di sparire.
  return (spazio > 0 ? tagliato.slice(0, spazio) : tagliato).trimEnd() + '…';
}

/**
 * Come si riconosce la stessa nota fra un disegno e l'altro.
 *
 * `#/adesso` ed `#/energia` si rifanno **ogni due secondi e mezzo**,
 * sostituendo tutto. Senza questa chiave una nota aperta si richiuderebbe in
 * faccia dopo due secondi, e sembrerebbe un tasto rotto invece di una scelta.
 *
 * **Le cifre si tolgono**, e non è un dettaglio: qualche nota porta dentro un
 * valore vivo, e una chiave che cambiasse con lui richiuderebbe proprio le
 * note delle pagine che si rifanno più spesso.
 */
export function chiaveNota(testo) {
  return pulito(testo).replace(/\d+/g, '#').slice(0, 60);
}

// Il taglio: dall'apertura della nota al **primo** `</div>`.
//
// Oggi nessuna delle ventiquattro ha un `<div>` dentro -- c'e' una prova che
// lo controlla -- quindi il primo `</div>` e' sempre il suo. Se un giorno
// qualcuno ne annida uno, il taglio cadrebbe nel punto sbagliato e
// spezzerebbe la pagina: in quel caso la nota **si lascia stare**. Meglio una
// nota non chiusa che una pagina rotta.
const APERTURA = /<div class="nota"([^>]*)>/g;

// Il testo visibile, per il riassunto e per la chiave: via i tag, e le entita'
// che usiamo davvero rimesse al loro posto.
const senzaTag = html => html
  .replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&egrave;/g, 'è').replace(/&rsquo;/g, '’')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const scappa = s => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/**
 * Chiude le note lunghe **nel testo**, prima che la pagina lo disegni.
 *
 * `aperte` e' un `Set` di chiavi che vive fuori di qui: e' quel che fa
 * sopravvivere una nota aperta al ridisegno.
 *
 * Si fa sul testo e non sul DOM perche' la pagina **confronta invece di
 * sostituire** (`rifondi`): una modifica fatta dopo il disegno verrebbe
 * annullata al giro successivo, ogni due secondi e mezzo.
 *
 * Si usa `<details>`: si apre e si chiude da se', ci si arriva da tastiera, e
 * dentro un `<details>` chiuso gli elementi **esistono** nel documento --
 * quindi nessun tasto dentro una nota smette di funzionare.
 */
export function comprimiNelTesto(html, aperte = new Set()) {
  const testo = String(html ?? '');
  let fuori = '', da = 0;
  APERTURA.lastIndex = 0;
  let m;
  while ((m = APERTURA.exec(testo)) !== null) {
    const chiusura = testo.indexOf('</div>', m.index + m[0].length);
    if (chiusura < 0) break;
    const dentro = testo.slice(m.index + m[0].length, chiusura);
    const nudo = senzaTag(dentro);
    // Un `<div>` annidato: il taglio non e' il suo. Si lascia com'e'.
    if (dentro.includes('<div') || !vaCompressa(nudo)) continue;

    const chiave = chiaveNota(nudo);
    const apri = aperte.has(chiave) ? ' open' : '';
    fuori += testo.slice(da, m.index)
      + `<details class="nota"${m[1]} data-chiave="${scappa(chiave)}"${apri}>`
      + `<summary style="cursor:pointer">${scappa(riassunto(nudo))}</summary>`
      + `<div style="margin-top:8px">${dentro}</div></details>`;
    da = chiusura + '</div>'.length;
  }
  return da ? fuori + testo.slice(da) : testo;
}

// ---------------------------------------------------------------------------
// I riassunti dei due blocchi grossi
// ---------------------------------------------------------------------------
//
// Misurati il 28/11/2026 a larghezza di telefono: la calcolatrice di Energia
// e' 835 px, un quarto della pagina; i cinque riquadri degli apparecchi
// attesi su Adesso sono 640 px -- centotrenta a testa per dire che non hanno
// niente da dire.
//
// Chiudere non deve voler dire **nascondere**: il riassunto porta fuori
// esattamente quel che si andava a leggere li' dentro, altrimenti bisogna
// aprire ogni volta e non si e' guadagnato niente.

const inNumero = n => n.toLocaleString('it-IT', { minimumFractionDigits: 2,
                                                  maximumFractionDigits: 2 });

/** La riga che si legge a calcolatrice chiusa: da quanto a quanto, e quanto manca. */
export function riassuntoCalcolo({ da, a, wh } = {}) {
  const testa = `Da ${da ?? '—'}% a ${a ?? '—'}%`;
  // Senza capacita' non si inventa un numero: si dice quel che si sa.
  return wh == null ? testa : `${testa}: ${inNumero(wh / 1000)} kWh da rimettere dentro`;
}

/**
 * La riga che si legge con gli apparecchi attesi chiusi.
 *
 * **Chi tace viene per primo, ed e' il punto.** Un apparecchio che ha parlato
 * e ora tace e' una notizia; uno che non ha mai parlato e' un pezzo che non
 * c'e' ancora. Nello stesso mucchio, il primo sparirebbe sotto il secondo --
 * e chiudere un blocco non deve mai sotterrare un allarme.
 */
export function riassuntoAttesi(attesi) {
  const tutti = attesi || [];
  if (!tutti.length) return '';
  const muti = tutti.filter(a => a?.tace_da_minuti != null).length;
  const mai = tutti.length - muti;
  const pezzi = [];
  if (muti) pezzi.push(muti === 1 ? '1 tace' : `${muti} tacciono`);
  if (mai) pezzi.push(mai === 1 ? '1 non ancora collegato' : `${mai} non ancora collegati`);
  return pezzi.join(', ');
}

/**
 * La riga che si legge col Registro chiuso: quante voci, e quando l'ultima.
 *
 * `quandoDetto` si passa da fuori: cosi' questa funzione non dipende dal
 * fuso ne' dalla lingua della macchina, e la prova non e' ballerina.
 *
 * **Si cerca la piu' recente, non si prende la prima.** Se le voci
 * arrivassero dalla piu' vecchia, prendere la prima direbbe che non succede
 * niente da giorni mentre e' appena successo qualcosa -- una bugia
 * silenziosa, e nella direzione che tranquillizza.
 */
export function riassuntoRegistro(eventi, quandoDetto, totale = null) {
  const tutti = eventi || [];
  if (!tutti.length) return '';
  // **«100 voci» era una mezza bugia.** Il server ne manda cento al massimo
  // (`LIMIT 100`), e fino al 30/12/2026 il sommario le contava come se fossero
  // tutte: con quattromila righe in archivio diceva «100 voci» lo stesso. E'
  // il verso rassicurante -- un numero piccolo e tondo non lo mette in dubbio
  // nessuno -- e il registro e' proprio il posto dove si va a vedere se e'
  // successo molto o poco. Senza totale (una pagina vecchia rimasta in cache)
  // si dice quel che si sa, come prima.
  const quante = totale != null && totale > tutti.length
    ? `ultime ${tutti.length} di ${totale}`
    : tutti.length === 1 ? '1 voce' : `${tutti.length} voci`;
  let ultima = null;
  for (const e of tutti) {
    const t = new Date(e?.quando).getTime();
    if (Number.isFinite(t) && (ultima == null || t > ultima)) ultima = t;
  }
  // Nessuna data leggibile: si dice quel che si sa invece di mostrare
  // «Invalid Date».
  return ultima == null ? quante : `${quante} · l’ultima ${quandoDetto(ultima)}`;
}

// ---------------------------------------------------------------------------
// Le note scendono in fondo alla pagina
// ---------------------------------------------------------------------------
//
// Chiesto il 21/12/2026, insieme ai quadranti sul primo schermo. Chiuderle
// non era bastato: ventiquattro triangolini sparsi fra i numeri sono ancora
// ventiquattro cose da scavalcare. Adesso stanno tutte insieme in fondo,
// dietro un titolo solo.
//
// **I `.perche` restano dove sono**, e la differenza non e' la lunghezza.
// Un `.nota` spiega come si legge la pagina e vale ovunque stia; un `.perche`
// e' la derivazione del numero che ha sopra -- «misurato su 6 h» -- e
// staccato da quel numero non vuole piu' dire niente.
//
// Come sopra, si lavora **sul testo** e non sul DOM: `rifondi` confronta
// invece di sostituire, e una modifica fatta dopo il disegno verrebbe
// annullata al giro dopo, ogni due secondi e mezzo.
const APRE_NOTA = /<(div|details) class="nota"([^>]*)>/g;

/**
 * Porta in fondo i riquadri `.nota`, nell'ordine in cui stavano.
 *
 * Si passa **dopo** `comprimiNelTesto`: cosi' scendono anche le note lunghe,
 * che a quel punto sono `<details>`. Sono proprio quelle a dare piu'
 * fastidio, e se restassero su la raccolta non servirebbe a niente.
 *
 * Un blocco che ne contiene un altro dello stesso tipo **si lascia stare**,
 * con tutto quel che ha dentro: il taglio cadrebbe sulla chiusura sbagliata e
 * spezzerebbe la pagina. Meglio una nota non spostata che una pagina rotta --
 * la stessa prudenza che `comprimiNelTesto` usa qui sopra.
 *
 * Una pagina senza note torna identica: niente blocco vuoto da aprire per
 * scoprire che non c'e' niente dentro.
 */
export const CHIAVE_IN_FONDO = 'note-in-fondo';

export function raccogliInFondo(html, { titolo = 'Come si legge questa pagina',
                                        aperte = new Set() } = {}) {
  const testo = String(html ?? '');
  const note = [];
  let fuori = '', da = 0, saltaFino = 0, m;
  APRE_NOTA.lastIndex = 0;
  while ((m = APRE_NOTA.exec(testo)) !== null) {
    if (m.index < saltaFino) continue;
    const tag = m[1];
    const chiude = `</${tag}>`;
    const corpo = m.index + m[0].length;
    const fine = testo.indexOf(chiude, corpo);
    if (fine < 0) break;
    const dentro = testo.slice(corpo, fine);
    if (dentro.includes(`<${tag}`)) { saltaFino = fine + chiude.length; continue; }
    note.push(testo.slice(m.index, fine + chiude.length));
    fuori += testo.slice(da, m.index);
    da = saltaFino = fine + chiude.length;
  }
  if (!note.length) return testo;
  const quante = note.length === 1 ? '1 spiegazione' : `${note.length} spiegazioni`;
  // **La chiave, e letta.** La pagina si rifa' da sola ogni due secondi e
  // mezzo sostituendo tutto: senza questo il blocco si richiuderebbe in
  // faccia a chi l'ha appena aperto, e sembrerebbe un tasto rotto invece di
  // una scelta. E' lo stesso inciampo gia' visto il 28/11/2026 sulla
  // calcolatrice, che aveva la chiave ma non la consultava.
  const blocco = `<details class="note-in-fondo" data-chiave="${CHIAVE_IN_FONDO}"`
    + `${aperte.has(CHIAVE_IN_FONDO) ? ' open' : ''}><summary style="cursor:pointer">`
    + `${titolo} · ${quante}</summary>${note.join('')}</details>`;
  const resto = fuori + testo.slice(da);
  // «In fondo» vuol dire in fondo **al corpo della pagina**, non in fondo
  // alla stringa. Dopo il corpo c'e' la barra di navigazione, che sta fissa
  // in basso: li' il blocco finisce dietro la barra e non si vede affatto --
  // visto succedere il 21/12/2026. Dentro il corpo prende il margine che la
  // pagina tiene gia' per non andare sotto la barra.
  const chiusura = resto.lastIndexOf('</main>');
  return chiusura < 0 ? resto + blocco
    : resto.slice(0, chiusura) + blocco + resto.slice(chiusura);
}
