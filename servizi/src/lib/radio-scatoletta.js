// Se la radio del camper risponde.
//
// Prove: test/radio-del-camper.test.js
//
// **Nasce dal 29/12/2026.** Alle 17:40:34 il chip Bluetooth del Raspberry e'
// andato in `hardware error 0x00`; il reset del kernel e' andato in timeout e
// l'adattatore e' rimasto `Powered: no`. Sono spariti insieme i tre
// termometri, le due Ective e i due Victron -- tutto quello che passa dalla
// radio -- mentre la Bluetti, che si legge dal cloud, continuava tranquilla.
//
// La scatoletta lo sapeva: lo scriveva nel suo registro ogni due minuti. Ma un
// giro senza apparecchi non spediva niente, e per ventiquattro ore la pagina
// ha potuto dire soltanto «non e' di adesso». Un numero vecchio, da solo,
// sembra sempre un po' colpa del caso -- della rete, del telefono, di chi
// guarda -- e il guasto e' rimasto in piedi un giorno intero.
//
// Stessa forma dell'impronta del codice (`impronta-scatoletta.js`): in
// memoria, niente tabella. Descrive la scatoletta **adesso**, lei bussa ogni
// due minuti, e dopo una ripubblicazione si riparte da «non so» per un paio di
// giri -- che e' il lato giusto dove sbagliare, perche' «non so» non afferma
// niente.

let ultima = null;

const quandoDi = q => {
  const d = q ? new Date(q) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/**
 * La scatoletta ha detto come sta la sua radio.
 *
 * `radio` e' `null` quando il pacco non ne parla -- ed e' il caso normale: la
 * scatoletta dichiara la radio **solo** quando non va. Quel silenzio e' la
 * buona notizia e va letto come tale, se no l'avviso resterebbe acceso per
 * sempre, e un avviso che non si spegne mai si impara a ignorare.
 *
 * `quando` e' l'ora del pacco. Serve per i pacchi che tornano **dalla tasca**:
 * senza rete la scatoletta li mette da parte e li rimanda dopo, in coda a uno
 * nuovo. Una dichiarazione vecchia che arriva dopo una fresca direbbe «radio
 * spenta» su una radio che intanto e' tornata.
 */
export function segnaRadio(radio, quando = new Date()) {
  const q = quandoDi(quando) || new Date();
  if (ultima && ultima.quando > q) return null;       // arriva dalla tasca: e' gia' passato
  const prima = ultima ? (ultima.accesa === null ? 'non_so' : ultima.accesa ? 'accesa' : 'spenta')
    : 'non_so';
  const accesa = radio == null ? true
    : radio.accesa === true ? true
      : radio.accesa === false ? false
        : null;                                       // dichiarazione malfatta: non lo so
  const dal = typeof radio?.dal === 'string' ? radio.dal
    : (accesa === false ? ultima?.dal ?? null : null);
  const dalPrima = ultima?.dal ?? null;
  const fermaDa = quandoDi(dalPrima) || ultima?.quando || null;
  ultima = { quando: q, accesa, dal, riaccesa: typeof radio?.riaccesa === 'boolean' ? radio.riaccesa : null };

  // **Si annota solo il cambio.** La scatoletta bussa ogni due minuti: una
  // riga a pacchetto sarebbero settecento righe al giorno, e un registro in
  // cui non si trova piu' niente e' un registro che non si apre piu'.
  //
  // E «non so» -> «accesa» non e' un cambio: e' il server appena ripartito
  // che sente la prima voce. Annotarlo scriverebbe «la radio e' tornata» a
  // ogni pubblicazione, senza che sia tornato niente.
  const adesso = accesa === null ? 'non_so' : accesa ? 'accesa' : 'spenta';
  if (adesso === prima || adesso === 'non_so') return null;
  if (prima === 'non_so' && adesso === 'accesa') return null;
  return {
    da: prima, a: adesso, riaccesa: ultima.riaccesa,
    // Quando torna, l'ora del guasto sta solo nel ricordo di prima: il pacco
    // di un giro andato bene non parla piu' di radio, ed e' giusto cosi'.
    dal: adesso === 'accesa' ? dalPrima : ultima.dal,
    fermaMinuti: adesso === 'accesa' && fermaDa ? Math.round((q - fermaDa) / 60000) : null,
  };
}

/** «35 minuti», «1 ora e 29 minuti», «24 ore». */
function dettoInMinuti(m) {
  if (m == null || !Number.isFinite(m) || m < 1) return null;
  const minuti = n => (n === 1 ? '1 minuto' : `${n} minuti`);
  if (m < 60) return minuti(m);
  const ore = Math.floor(m / 60), resto = m % 60;
  const dette = ore === 1 ? '1 ora' : `${ore} ore`;
  return resto ? `${dette} e ${minuti(resto)}` : dette;
}

/**
 * La riga da scrivere nel registro, o `null` se non c'e' niente da dire.
 *
 * **L'ora si prende dalla stringa, non dalla data.** `dal` e' l'ora del
 * camper, con il suo fuso dentro; il server gira a Londra in UTC, e
 * `toLocaleTimeString` la', su «17:41:54+0100», scriverebbe 16:41. Un orario
 * sbagliato di un'ora in un registro che serve a ricostruire un guasto e' il
 * genere di dettaglio che fa cercare nel posto sbagliato.
 */
export function fraseDelCambio(cambio) {
  if (!cambio) return null;
  const ora = typeof cambio.dal === 'string' ? (cambio.dal.match(/T(\d{2}:\d{2})/) || [])[1] : null;
  if (cambio.a === 'spenta') {
    const provato = cambio.riaccesa === false
      ? ', e riaccenderla da s\u00e9 non \u00e8 riuscito' : '';
    return `La radio del camper non risponde${ora ? ` dalle ${ora}` : ''}${provato}`
      + '. Termometri, Ective e Victron si leggono tutti da l\u00ec.';
  }
  const durata = dettoInMinuti(cambio.fermaMinuti);
  return `La radio del camper \u00e8 tornata${durata ? `, dopo ${durata}` : ''}`
    + `${ora ? ` (era ferma dalle ${ora})` : ''}.`;
}

/**
 * Com'e' la radio, per la pagina.
 *
 * - `accesa` — l'ultimo giro ha letto qualcosa, o lo ha detto lei.
 * - `spenta` — lo ha dichiarato: `dal` dice da quando, `riaccesa` se ha anche
 *   provato a riaccenderla da se'.
 * - `non_so` — non ha ancora bussato da quando il server e' in piedi, o ha
 *   dichiarato qualcosa che non si capisce. Non afferma niente.
 */
export function ultimaRadio() {
  if (!ultima || ultima.accesa === null) {
    return { stato: 'non_so', dal: null, riaccesa: null, quando: ultima?.quando ?? null };
  }
  return {
    stato: ultima.accesa ? 'accesa' : 'spenta',
    dal: ultima.dal,
    riaccesa: ultima.riaccesa,
    quando: ultima.quando,
  };
}

/** Solo per le prove: si riparte da «non so». */
export const dimenticaRadio = () => { ultima = null; };
