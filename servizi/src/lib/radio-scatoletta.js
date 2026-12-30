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
  if (ultima && ultima.quando > q) return;            // arriva dalla tasca: e' gia' passato
  const accesa = radio == null ? true
    : radio.accesa === true ? true
      : radio.accesa === false ? false
        : null;                                       // dichiarazione malfatta: non lo so
  ultima = {
    quando: q,
    accesa,
    dal: typeof radio?.dal === 'string' ? radio.dal : null,
    riaccesa: typeof radio?.riaccesa === 'boolean' ? radio.riaccesa : null,
  };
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
