// I dati fissi del camper: la tabella, e le note che la spiegano.
//
// **Sta in un file suo e non in `db.js`** perche' importare `db.js` apre il
// collegamento all'archivio, e muore senza `DATABASE_URL`. Questa tabella
// invece e' solo testo e numeri: le prove la devono poter leggere senza un
// Postgres acceso, e una prova che chiede un database per controllare una
// riga di catalogo non la scrive nessuno.
// I dati fissi del camper. Stanno in archivio e non nel codice per una ragione
// precisa: sono suoi, cambiano quando cambia un pezzo, e una proiezione fatta
// su un numero sbagliato e' peggio di nessuna proiezione.
//
// «misurato = false» vuol dire che il valore viene da un catalogo. Ogni conto
// che lo usa lo dichiara, e quando una ricarica vera permette di misurarlo, il
// valore viene sostituito e la bandierina diventa vera.
// Riferito il 16/11/2026: il Charger 2 non supera i 700 W sulla Elite 300.
// E' un'osservazione sull'impianto vero, quindi vale piu' di un dato di
// catalogo — ma vale al regime a cui e' stata fatta: al minimo l'alternatore
// puo' darne meno, e allora i tempi veri si allungano.
// I consumi della Truma, misurati il 28/11/2026 invece che letti dal manuale.
//
// Si sono potuti misurare perche' quel giorno il 220 del camper era
// alimentato **dalla Bluetti**, e allora la Truma passa dentro un registro
// che lei conta: `[142]`, i watt in uscita, appaiato con la sua app nello
// stesso minuto (0 a vuoto, 889 in EL1, 1,8 kW in EL2). Dalla colonnina non
// si vede niente: a bordo nessun sensore guarda la 220.
//
// Prima qui c'erano 900 e 1800 «dal manuale Truma» **con la bandierina del
// misurato alzata** -- cioe' esattamente quel che la regola venti righe sopra
// vieta. E non era cosmetico: `ore_truma_el1` e `ore_truma_el2` scelgono il
// bollino guardando quel campo.
export const NOTA_TRUMA_EL1 = 'Resistenza elettrica della Combi, livello 1 (EL 1 e MIX 1). '
  + 'Misurata il 28/11/2026 sui watt in uscita della Bluetti: 889 W, '
  + 'contro i 900 dichiarati da Truma.';
// **Un campione solo**, e la nota lo dice: il proprietario ha scelto di
// scriverlo senza altre misure dopo che gliel'ho detto. Senza questa riga,
// fra sei mesi 1733 sembrerebbe una misura ripetuta. Il registro segnava
// 1733 e l'app arrotondava a 1,8 kW.
export const NOTA_TRUMA_EL2 = 'Resistenza elettrica della Combi, livello 2 (EL 2 e MIX 2). '
  + 'Misurata il 28/11/2026 sui watt in uscita della Bluetti: 1733 W '
  + '(l\u2019app arrotondava a 1,8 kW), contro i 1800 dichiarati da Truma. '
  + 'Da una sola lettura, a 231 V.';
// La scoperta pratica del 28/11: con l'abitacolo gia' a temperatura, EL2
// **non** consuma il doppio. La resistenza dell'aria non ha lavoro e resta
// solo l'acqua, 885 W in qualunque modalita'. E' la condizione piu' comune di
// una notte in sosta, e senza questa riga il conto delle ore in quello stato
// sbaglia di un fattore due.
//
// I conti tornano fra loro, che e' la conferma migliore: 1733 - 884 = 849 W
// per la resistenza dell'aria, contro gli 885 W di quella dell'acqua da sola.
// Due resistenze quasi gemelle, come devono essere su una Combi -- e nessuno
// dei due numeri e' stato scelto: escono dalla sottrazione.
const NOTA_TRUMA_BOILER = 'Combi che scalda solo l\u2019acqua, con l\u2019aria gia\u2019 a '
  + 'temperatura: la seconda resistenza non lavora e EL 2 consuma come EL 1. '
  + 'Misurato il 28/11/2026 sui watt in uscita della Bluetti.';
// Misurato ai due capi il 28/11, confrontando i watt in uscita `[142]` con
// quelli dal lato batteria `[101]`: 885 -> 973 fa 0,91; 1733 -> 1986 fa 0,87.
//
// **Dipende dal carico, e qui si prende il peggiore.** Non la media e non il
// migliore: questo numero divide un'autonomia, e un rendimento generoso
// promette ore che non ci sono. E il carico alto e' proprio quello che
// interessa, perche' e' la Truma in EL2.
export const NOTA_RENDIMENTO_INVERTER = 'Rendimento dell\u2019inverter della Bluetti verso la '
  + '230 V. Misurato il 28/11/2026 a due carichi: 0,91 a 885 W e 0,87 a 1733 W. '
  + 'Si tiene il peggiore, perche\u2019 divide un\u2019autonomia.';

export const NOTA_CHARGER = 'Riferito il 16/11/2026: il Charger 2 non supera i 700 W sulla Elite 300. '
  + 'Al minimo l’alternatore potrebbe darne meno, quindi i tempi veri possono allungarsi.';

// Questo numero **non e' piu' quello da cui si parte**, ed e' per questo che
// il suo bollino dice «stima» anche se una misura l'ha prodotto.
//
// Dal 21/11/2026 il consumo a riposo si ricava dalle notti in archivio -- buio
// sui pannelli, nessuna erogazione dalla Bluetti sul 12 V -- e quel conto e'
// sempre fresco. Questo serve soltanto finche' quelle notti non ci sono.
//
// E' lo stesso difetto che il 20/11 avevamo trovato nella riga degli
// apparecchi attesi: un numero misurato una volta e poi mai piu' e' una stima
// travestita da misura, e invecchia senza dirlo. Gli 11 W erano veri prima che
// in camper arrivassero la scatoletta e Starlink.
export const NOTA_FERMO = 'Ripiego: dal 21/11/2026 il consumo a riposo si misura da se’, '
  + 'dalle notti senza sole in archivio. Questo numero vale solo finche’ quelle notti '
  + 'non ci sono. Misurato il 16/11/2026: batterie −0,29 A piu’ pannelli +0,5 A.';

// Il cablaggio della Bluetti, che solo chi ha montato i cavi sa.
//
// Il Charger del motore entra nella Bluetti dalla porta della continua, la
// stessa a cui si attaccherebbero dei pannelli. Se i pannelli li' non ci
// sono, quel che entra in continua **e' il Charger**, e la pagina lo puo'
// dire con un nome invece che con un forse. Se un giorno ci fossero, i due
// si sommerebbero e il numero non li distinguerebbe piu'.
//
// Sta qui e non nel codice per la stessa ragione di `charger_w`: cambia
// quando cambi un pezzo di camper, e deve poterlo cambiare chi quel pezzo
// l'ha montato -- non chi scrive il programma.
const NOTA_PANNELLI_BLUETTI = 'I pannelli arrivano anche alla Bluetti? '
  + 'Se no, quel che le entra in continua e\u2019 il Charger del motore, e la pagina lo scrive. '
  + 'Se si\u2019, i due entrano dalla stessa porta e il numero non li distingue.';

// L\u2019unit\u00e0 delle righe a due stati: nella tabella dell\u2019Impianto si
// scelgono da un elenco invece che scrivendoci dentro un numero.
export const UNITA_SI_NO = 'sì/no';

export const IMPIANTO = [
  ['bluetti_wh', 2764, 'Wh', 'Capacita’ dell’Elite 300. Da catalogo: da correggere se il tuo modello differisce.', false],
  ['bluetti_carica_ac_w', 1800, 'W', 'Potenza di carica da presa 220 V: quel che la Bluetti sa prendere, non quel che la presa sa dare.', false],
  // Gli ampere della presa a cui sei attaccato.
  //
  // **Sta in questa tabella ma non si mostra fra i dati fissi**, e il perche'
  // conta: ogni altra riga qui dentro cambia quando cambi un pezzo di camper
  // -- capacita', Charger, Truma, rendimento dell'inverter. Questa cambia a
  // **ogni piazzola**. Sarebbe l'unica riga da toccare in viaggio, e metterla
  // fra i dati fissi vuol dire farsi tre schermate per cambiare un numero che
  // si legge sul palo mentre si attacca il cavo.
  //
  // Quindi si scegle accanto al tempo di ricarica, dove si usa. In archivio
  // sta qui perche' deve essere la stessa sull'iPad e sul telefono: in
  // `localStorage` sarebbe di un apparecchio solo.
  ['colonnina_a', null, 'A', 'Ampere della presa a cui sei attaccato. Si sceglie in «Quanto ci vuole a caricarla», non qui: cambia a ogni piazzola.', false],
  ['charger_w', 700, 'W', NOTA_CHARGER, true],
  ['pannelli_su_bluetti', 0, UNITA_SI_NO, NOTA_PANNELLI_BLUETTI, false],
  ['ective_ah', 190, 'Ah', 'Capacita’ totale delle due Ective (95 + 95). Letta dalle batterie stesse.', true],
  ['ective_v', 12.8, 'V', 'Tensione nominale del pacco LiFePO4, per passare da Ah a Wh.', true],
  ['ective_carica_a', null, 'A', 'Ampere del caricabatterie che alimenta le Ective dalla 220. DA COMPILARE.', false],
  ['rendimento_bluetti_ective', 0.80, '', 'Rendimento della catena Bluetti → inverter → caricabatterie → Ective. Stima prudente: si misura guardando salire una carica e scendere l’altra.', false],
  ['truma_el1_w', 889, 'W', NOTA_TRUMA_EL1, true],
  ['truma_el2_w', 1733, 'W', NOTA_TRUMA_EL2, true],
  ['truma_boiler_w', 885, 'W', NOTA_TRUMA_BOILER, true],
  ['rendimento_inverter_bluetti', 0.87, '', NOTA_RENDIMENTO_INVERTER, true],
  ['consumo_fermo_w', 11, 'W', NOTA_FERMO, false],
  ['starlink_w', 18.1, 'W', 'Consumo medio di Starlink. Misurato il 16/11/2026 su 900 campioni al secondo.', true],
  ['scatoletta_w', 1.5, 'W', 'Consumo del Raspberry in camper. Da misurare quando sara’ in funzione.', false],
];
