// Dove sta la lancetta del quadrante del flusso.
//
// Prove: test/netto-camper.test.js.
//
// **Sta in `public/` e non in `src/lib/`** perche' serve al browser: la
// pagina e' un modulo servito cosi' com'e', e da li' non si importa niente
// di `src/`. E' la stessa casa di `note.js`, che le prove importano
// direttamente.

// Il fondo scala, **fisso**. Una scala che si adatta farebbe muovere la
// lancetta perche' e' cambiata la scala, non perche' e' cambiato il camper:
// l'animazione interpolerebbe una spazzata senza significato, che e'
// esattamente il contrario di quel che un quadrante serve a mostrare.
//
// Duemila watt perche' la Truma al livello 2 ne prende 1800: se il fondo
// fosse piu' stretto, l'unico carico grosso del camper appoggerebbe sempre
// la lancetta in fondo e il quadrante non direbbe piu' niente.
export const FONDO_SCALA_W = 2000;

/**
 * Da watt netti a posizione della lancetta, da sinistra verso destra lungo
 * l'arco: `0` a destra (spende), `0.5` in cima al centro (fermo), `1` a
 * sinistra (carica). I due estremi vanno letti come li disegna la pagina --
 * la carica a sinistra, la spesa a destra -- e non come li ordina il numero.
 *
 * Oltre il fondo scala la lancetta si appoggia e non va oltre, ma **il
 * numero scritto sotto resta vero**: e' la lancetta a non avere piu' spazio,
 * non il camper a fermarsi li'.
 *
 * `null` quando il netto non si sa: un quadrante fermo al centro direbbe
 * «non sta succedendo niente», che e' un'altra cosa.
 */
export function frazioneFlusso(watt, fondo = FONDO_SCALA_W) {
  if (watt == null) return null;
  const n = Number(watt);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(1, 0.5 + 0.5 * (n / fondo)));
}
