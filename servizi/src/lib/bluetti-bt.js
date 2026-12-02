// La Bluetti letta dalla scatoletta, come riserva del cloud.
//
// Prove: test/bluetti-bt-ripiego.test.js
// Disegno: docs/superpowers/specs/2026-11-28-bluetti-via-bluetooth-design.md
//
// Il 02/12/2026 la Bluetti erogava **1207 W** — lo dicevano la sua app e i
// suoi registri — e la pagina non mostrava niente, perché quel numero lo
// legge dal cloud di Bluetti e il cloud non manda `ACLoadAllTotalPower` per
// questo apparecchio. Il cloud rispondeva: mandava la carica, e di quel
// campo non sapeva niente.
//
// **Il cloud resta primario**, perché sa cose che il Bluetooth non sa: i rami
// della 220 e del 12 V, i comandi, la modalità. Il Bluetooth entra quando il
// cloud tace, serve vecchio, o non manda un campo.
//
// **E il ripiego è per campo, non per scheda.** Cambiare fonte a tutta la
// scheda per un campo mancante butterebbe via numeri freschi e buoni.

// Oltre questa età una lettura della scatoletta non sostituisce più niente.
// Il passo a riposo della scatoletta è dieci minuti, quindi quindici lascia
// spazio a un giro perso senza accettare una fotografia di mezz'ora fa.
export const ETA_MASSIMA_BT_MINUTI = 15;

// Oltre questa età uno **zero** non si mostra più come zero. È la stessa
// regola che il cloud ha già (`ZERI_VECCHI_DOPO_MINUTI`), e vale identica
// qui: uno zero vecchio non è un valore vecchio, è **un'affermazione
// vecchia**. Un numero grosso con un'età accanto si capisce; uno zero no,
// perché non sembra una misura — sembra la normalità.
export const ZERI_VECCHI_DOPO_MINUTI = 5;

// Sotto questa potenza un disaccordo fra le due fonti e' rumore, non una
// smentita. E' la soglia che il progetto usa gia' altrove (`SOGLIA_W` in
// flusso.js, `VERSO_W` in app.js) e per la stessa ragione: un apparecchio
// acceso che non fa niente dichiara qualche watt.
export const SOGLIA_SMENTITA_W = 5;

const num = v => (v === undefined || v === null || v === '' ? null : Number(v));

// Un valore con la sua età, o `null`. Gli zeri vecchi spariscono.
function vale(valore, minuti) {
  const v = num(valore);
  if (v === null) return null;
  if (v === 0 && minuti >= ZERI_VECCHI_DOPO_MINUTI) return null;
  return v;
}

/**
 * Da quale fonte viene ciascun numero della Bluetti.
 *
 * `cloud` è l'apparecchio del cloud (con `vecchia` e `minuti`), `bt` è la
 * riga della scatoletta (con `bt_carica`, `bt_entra_w`, `bt_esce_w` e
 * `minuti`). Entrambi possono essere `null`.
 *
 * Torna i tre numeri, la fonte **di ciascuno**, l'età del più fresco usato, e
 * una frase che dice da dove vengono. **La fonte si dichiara sempre**, anche
 * quando è il cloud: un numero senza provenienza, su una pagina che ne ha
 * due, è il guasto del 21/11/2026 che torna — il quadrante fermo al 100%
 * mentre la Bluetti erogava 400 W.
 *
 * **Quel che non c'è resta `null`, non diventa zero.** Una scatoletta non
 * aggiornata può mandare meno grandezze, e zero è un'affermazione.
 */
/** La somma di due rami, o `null` se uno dei due non si sa. */
export function totale(uno, due) {
  const a = num(uno), b = num(due);
  return a === null || b === null ? null : a + b;
}

export function scegliFonte(cloudGrezzo, bt, adesso = Date.now()) {
  // I due totali si fanno qui, non da chi chiama: la regola «solo se ci sono
  // tutti e due i rami» deve stare in un posto solo.
  const cloud = cloudGrezzo == null ? null : {
    ...cloudGrezzo,
    entra_w: totale(cloudGrezzo.fotovoltaico_w, cloudGrezzo.rete_w),
    esce_w: totale(cloudGrezzo.uscita_ac_w, cloudGrezzo.uscita_dc_w),
  };
  const etaC = cloud ? Math.max(0, Number(cloud.minuti) || 0) : null;
  const etaB = bt ? Math.max(0, Number(bt.minuti) || 0) : null;
  const btVale = bt && etaB <= ETA_MASSIMA_BT_MINUTI;

  const usati = [];
  const scegli = (daCloud, daBt) => {
    const c = cloud ? vale(daCloud, etaC) : null;
    const b = btVale ? vale(daBt, etaB) : null;
    // **Lo zero smentito.** Uno zero non è un numero come gli altri: è
    // l'affermazione che non sta succedendo niente. Quando l'altra fonte,
    // **altrettanto fresca**, misura qualcosa sopra il rumore, è lo zero a
    // dover cedere.
    //
    // Il 02/12/2026 a sera, ricollegato il cloud con la Bluetti in carica
    // dalla colonnina: il cloud mandava `fotovoltaico_w: 0` e `rete_w: 0`,
    // freschi, mentre la scatoletta leggeva 1198 W dai registri. La pagina
    // scriveva «non entra e non esce niente» accanto a una carica che saliva
    // di un punto ogni due minuti. Il verso che tranquillizza è sempre quello
    // pericoloso.
    //
    // **L'età che serve per smentire** non è «più fresca del cloud»: la
    // scatoletta legge ogni due minuti, quindi è quasi sempre un filo più
    // vecchia di una risposta del cloud presa adesso, e con quella regola la
    // smentita non sarebbe mai scattata.
    //
    // È invece `ZERI_VECCHI_DOPO_MINUTI`, la soglia che il progetto ha già e
    // che dice esattamente questo: oltre cinque minuti uno zero non è più
    // un'affermazione su adesso. Rovesciata: sotto i cinque minuti una misura
    // è su adesso, e può smentire. Più vecchia di così l'ambiguità è vera --
    // può aver smesso davvero -- e il divieto della casa è inventare, non
    // tacere.
    const smentito = c === 0 && b !== null && b > SOGLIA_SMENTITA_W
      && etaB < ZERI_VECCHI_DOPO_MINUTI;
    // Il cloud vince quando ha il numero **e** non è più vecchio dell'altro:
    // una lettura Bluetooth può legittimamente essere più vecchia di quella
    // che sostituirebbe, e allora non la sostituisce.
    if (c !== null && !smentito && (b === null || etaC <= etaB)) {
      usati.push({ fonte: 'cloud', minuti: etaC });
      return { valore: c, fonte: 'cloud' };
    }
    if (b !== null) {
      usati.push({ fonte: 'bluetooth', minuti: etaB });
      return { valore: b, fonte: 'bluetooth' };
    }
    return { valore: null, fonte: null };
  };

  const carica = scegli(cloud?.carica, bt?.bt_carica);
  // **Totale contro totale, mai un ramo contro un totale**, e vale nei due
  // versi. Il verso ovvio: `bt_esce_w` è tutto quel che esce e non va dove è
  // atteso `uscita_ac_w`, o gonfierebbe `catena` di tutto il 12 V.
  //
  // Il verso specchiato è quello che la revisione del 02/12 ha trovato
  // addosso a me: mettere il **ramo del cloud** dove la scheda mostra il
  // **totale**. Con il sole a 300 W e la colonnina staccata la scheda diceva
  // «Entra 0 W» e due righe sotto «☀️ 300 W» — uno zero su un cloud sano,
  // senza età e senza provenienza, cioè «non sta entrando niente».
  //
  // Il totale del cloud si somma **solo se ci sono tutti e due i rami**: uno
  // noto e l'altro no darebbero un totale più piccolo del vero, che è di
  // nuovo il verso che tranquillizza.
  const esce = scegli(cloud?.esce_w, bt?.bt_esce_w);
  const entra = scegli(cloud?.entra_w, bt?.bt_entra_w);

  const daBt = usati.some(u => u.fonte === 'bluetooth');
  const daCloud = usati.some(u => u.fonte === 'cloud');
  const eta = usati.length ? Math.min(...usati.map(u => u.minuti)) : null;

  return {
    carica: carica.valore, fonte_carica: carica.fonte,
    esce_w: esce.valore, fonte_esce: esce.fonte,
    entra_w: entra.valore, fonte_entra: entra.fonte,
    fonte: !usati.length ? 'nessuna' : daBt && daCloud ? 'mista'
      : daBt ? 'bluetooth' : 'cloud',
    eta_minuti: eta,
    perche: !usati.length
      ? 'Non ho letture della Bluetti, né dal cloud né dalla scatoletta.'
      : daBt && daCloud
        ? 'Alcuni numeri vengono dal cloud di Bluetti, altri letti dalla scatoletta via Bluetooth.'
        : daBt
          ? 'Letti dalla scatoletta via Bluetooth, non dal cloud di Bluetti.'
          : 'Dal cloud di Bluetti.',
  };
}
