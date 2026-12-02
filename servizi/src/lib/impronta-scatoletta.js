// Che codice sta girando in camper.
//
// Prove: test/impronta-scatoletta.test.js
// Gemello in Python: scatoletta/impronta_codice.py
//
// **Nasce dal 02/12/2026.** Per cinque ore il guasto e' stato cercato in
// produzione, nel cloud di Bluetti e nelle regole di scelta della fonte. Era
// invece sulla scatoletta: la copia di `agente.py` in camper era stata presa
// **cinque minuti prima** della correzione che serviva. Leggeva la Bluetti
// benissimo e mandava i tre numeri solo nello storico, mai nell'istantanea --
// e la pagina «adesso» legge solo l'istantanea.
//
// Nessuna parte del sistema sapeva dirlo. Prove verdi, commit in produzione,
// pagina che risponde, «dati di adesso»: tutto vero, e il camper girava
// codice di sette ore prima. Questa e' la riparazione.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// L'impronta che ci si aspetta: generata da `strumenti/impronta-scatoletta.mjs`
// e **committata**, non calcolata dai file a tempo di esecuzione. Il server
// gira dalla cartella `servizi/`, e dare per scontato che accanto ci sia anche
// `scatoletta/` vorrebbe dire appoggiarsi a com'e' fatto il rilascio: se un
// giorno non ci fosse, questo controllo tacerebbe proprio quando serve.
//
// Il prezzo e' che un file generato puo' diventare stantio. Quel prezzo lo
// paga una prova, che diventa rossa quando lo diventa -- perche' un elenco
// che nessuno aggiorna **e'** il guasto del 02/12.
export const ATTESA = JSON.parse(
  readFileSync(new URL('../impronta-scatoletta.json', import.meta.url), 'utf8'));

// Dieci cifre, come l'impronta della pagina in `server.js`: non e' una chiave,
// e' un'etichetta da leggere a colpo d'occhio.
const CIFRE_TOTALE = 10;

/**
 * L'impronta complessiva, da quelle dei singoli file.
 *
 * **Deve comporre esattamente come `impronta_codice.py`**: nome in UTF-8,
 * uno zero, l'impronta del file (stringa vuota se il file non c'e'), un a capo
 * -- in ordine alfabetico. Se i due linguaggi divergono anche di un byte, la
 * pagina direbbe «la scatoletta e' indietro» per sempre, e un allarme che
 * suona sempre si impara a ignorare. La prova del valore d'oro sta li' per
 * questo.
 */
export function impronta(perFile) {
  const h = createHash('sha256');
  for (const nome of Object.keys(perFile || {}).sort()) {
    h.update(Buffer.from(nome, 'utf8'));
    h.update(Buffer.from([0]));
    h.update(Buffer.from(perFile[nome] == null ? '' : String(perFile[nome]), 'ascii'));
    h.update(Buffer.from('\n', 'ascii'));
  }
  return h.digest('hex').slice(0, CIFRE_TOTALE);
}

/**
 * Il verdetto su quel che gira in camper.
 *
 * `ultimoInvio` e' `null` finche' la scatoletta non ha bussato, altrimenti
 * `{quando, impronta}` dove `impronta` puo' essere `null`.
 *
 * Quattro esiti, e la differenza fra due di loro e' tutta la grammatica di
 * questa pagina:
 *
 * - `allineata` — gira quel che e' pubblicato.
 * - `indietro` — gira altro, e `diversi` dice **quali file**. Dire soltanto
 *   «indietro» lascerebbe a confrontare le impronte a mano, che e' il
 *   pomeriggio del 02/12.
 * - `muta` — ha bussato e **non ha dichiarato niente**: una versione cosi'
 *   vecchia da non conoscere questa funzione. E' il caso per cui tutto questo
 *   esiste, e non va confuso col prossimo.
 * - `non_so` — non ha ancora bussato da quando il server e' in piedi. Non e'
 *   un'affermazione su niente, e dura al massimo un paio di minuti.
 */
export function confronta(ultimoInvio, attesa = ATTESA) {
  const vuoto = { diversi: [], impronta: null, attesa: attesa?.impronta ?? null,
                  quando: ultimoInvio?.quando ?? null };
  if (!ultimoInvio) return { ...vuoto, stato: 'non_so' };

  const detta = ultimoInvio.impronta;
  const suoi = detta && typeof detta === 'object' && !Array.isArray(detta)
    && detta.file && typeof detta.file === 'object' && !Array.isArray(detta.file)
    ? detta.file : null;
  if (!suoi) return { ...vuoto, stato: 'muta' };

  // L'unione dei due elenchi: un file che la scatoletta **non ha** e' diverso
  // quanto uno che ha diverso, e sparire non deve essere piu' facile che
  // cambiare.
  const nomi = [...new Set([...Object.keys(attesa.file || {}), ...Object.keys(suoi)])].sort();
  const diversi = nomi.filter(n => (suoi[n] ?? null) !== ((attesa.file || {})[n] ?? null));
  return {
    ...vuoto,
    stato: diversi.length ? 'indietro' : 'allineata',
    diversi,
    impronta: typeof detta.impronta === 'string' ? detta.impronta : impronta(suoi),
  };
}

// ---------------------------------------------------------------------------
// L'ultimo invio, in memoria
// ---------------------------------------------------------------------------
//
// Niente tabella nuova. Questo dato descrive la scatoletta **adesso**, la
// scatoletta bussa ogni due minuti, e dopo un riavvio del contenitore si
// riparte da «non so» per un paio di giri -- che e' il lato giusto dove
// sbagliare, perche' «non so» non afferma niente. Una scrittura in archivio
// ogni due minuti per un dato cosi' sarebbe uno spreco, come per l'occhiata.
let ultimo = null;

/** La scatoletta ha bussato: `impronta` puo' essere `null` (versione vecchia). */
export const segnaInvio = (impronta, quando = new Date()) => { ultimo = { quando, impronta: impronta ?? null }; };

export const ultimoInvio = () => ultimo;

/** Solo per le prove: si riparte da «non so». */
export const dimentica = () => { ultimo = null; };
