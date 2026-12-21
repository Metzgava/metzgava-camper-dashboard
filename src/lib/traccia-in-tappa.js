// Da una traccia vera a una tratta del viaggio.
//
// **I chilometri escono dalla traccia, non da un router.** Il calcolatore di
// strade di quest'app sa fare solo l'automobile - `geo.js` chiede a OSRM
// `route/v1/driving` e a OpenRouteService `directions/driving-car`, e non
// esiste nessun profilo bici o piedi - quindi far nascere un giro in bici di
// li' vorrebbe dire scrivere chilometri d'automobile sotto l'etichetta «bici».
// Resterebbe tutto plausibile e non sarebbe piu' vero: e' il motivo per cui la
// prima stesura del disegno e' stata buttata.
//
// Qui non si calcola niente. Si misura quello che la traccia dice.
import { A_MUSCOLI } from './mezzi.js';
import { samplePoints } from './util.js';

const R = 6371000;
const rad = g => g * Math.PI / 180;

export function metriFra(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Ricampiona la linea a passo costante, quote comprese.
//
// Senza questo i punti stanno fitti nelle curve e radi sui rettilinei, e le
// pendenze vengono storte: la stessa salita misurata fra due punti vicini e
// fra due lontani da' due numeri diversi.
export function aPasso(punti, passo = 100) {
  const out = [punti[0]];
  let avanzo = 0;
  for (let i = 1; i < punti.length; i++) {
    const a = punti[i - 1], b = punti[i];
    const d = metriFra(a, b);
    if (!d) continue;
    let t = (passo - avanzo) / d;
    while (t <= 1) {
      out.push({
        lat: a.lat + (b.lat - a.lat) * t,
        lon: a.lon + (b.lon - a.lon) * t,
        alt: a.alt == null || b.alt == null ? null : a.alt + (b.alt - a.alt) * t,
      });
      t += passo / d;
    }
    avanzo = (avanzo + d) % passo;
  }
  out.push(punti[punti.length - 1]);
  return out;
}

// Media mobile sul profilo delle quote. Il rumore di misura - un metro su e uno
// giu' lungo una strada piana - sommato ingenuamente diventa dislivello, e
// gonfia la salita di due o tre volte.
// Quanti campioni servono perche' la lisciatura voglia dire qualcosa. Sotto
// questa soglia la media prende tutta la traccia e la appiattisce.
export const FINESTRA = 5;

export function liscia(v, finestra = FINESTRA) {
  const m = Math.floor(finestra / 2);
  return v.map((_, i) => {
    const a = v.slice(Math.max(0, i - m), i + m + 1).filter(x => x != null);
    return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  });
}

// Quanto si sale e quanto e' ripida la peggiore salita, dalla traccia.
//
// Lo stesso metodo con cui sono stati misurati i ventisei giri di Scozia:
// ricampiona a cento metri, liscia su cinque punti, somma solo gli scalini
// sopra i tre metri, e cerca la pendenza su finestre di trecento metri - su
// cento il rumore inventa rampe del venti per cento che non esistono.
//
// **Un profilo bucato non si somma come se fosse intero.** Se anche un solo
// punto non ha la sua quota il dislivello resta `null`: una somma fatta sui
// pezzi che ci sono direbbe un numero piu' basso del vero, e chi legge non
// scoprirebbe mai che era monco.
//
// **La soglia e' un metro, non tre, ed e' stata tarata su una traccia vera.**
// Con tre metri, Berneray-Harris - settantatre chilometri di strada che rotola
// in continuazione - dava 195 m contro i 553 che komoot dichiara: cinque metri
// per chilometro su Harris, che non sta in piedi. Un metro, con la lisciatura su
// cinque punti, lascia a zero il rumore di un metro su e uno giu' e tiene la
// salita vera.
//
// **Quel che costa:** la lisciatura lavora su cinquecento metri, quindi su una
// traccia corta - una passeggiata di un chilometro - i capi ci rimettono e il
// dislivello esce un po' basso.
export function misuraProfilo(punti, dichiarata = null) {
  if (!punti.some(p => p.alt != null) || punti.some(p => p.alt == null)) {
    // Senza quote non si misura niente, e una salita dichiarata non si puo'
    // nemmeno controllare: resta null, che vuol dire «non lo so».
    return { salita_m: null, pendenza_max: null, salita_fonte: null };
  }
  const campioni = aPasso(punti, 100);

  // **Una traccia piu' corta della finestra di lisciatura non si misura.**
  // La finestra copre cinquecento metri: su una traccia piu' corta la media
  // prende tutto e appiattisce ogni differenza, e la salita esce zero. Ma `0` qui
  // dentro vuol dire «misurato piatto» - Howmore ha davvero dieci metri - e
  // qui non abbiamo misurato niente: la risposta e' «non lo so». Nemmeno una
  // salita dichiarata passa, perche' senza un misurato con cui confrontarla
  // non c'e' modo di dire se e' credibile.
  let lunghezza = 0;
  for (let i = 1; i < punti.length; i++) lunghezza += metriFra(punti[i - 1], punti[i]);
  if (lunghezza < FINESTRA * 100) return { salita_m: null, pendenza_max: null, salita_fonte: null };

  const zs = liscia(campioni.map(p => p.alt));

  let salita = 0;
  for (let i = 1; i < zs.length; i++) {
    if (zs[i] == null || zs[i - 1] == null) continue;
    const d = zs[i] - zs[i - 1];
    if (d > 1) salita += d;
  }

  let ripida = 0;
  for (let i = 3; i < zs.length; i++) {
    if (zs[i] == null || zs[i - 3] == null) continue;
    let d = 0;
    for (let k = i - 2; k <= i; k++) d += metriFra(campioni[k - 1], campioni[k]);
    if (d > 50) ripida = Math.max(ripida, (zs[i] - zs[i - 3]) / d * 100);
  }

  // Arrotondato a cinque metri: e' la precisione che la misura ha davvero, e
  // scrivere 487 al posto di 485 fingerebbe di saperne di piu'.
  const misurata = Math.round(salita / 5) * 5;

  // **Quando la fonte dichiara una salita, la sua vince.** Komoot la calcola
  // sui suoi dati interi; rimisurarla sulle quote che ci serve da' una stima
  // peggiore della stessa cosa. Una dichiarazione senza senso - negativa, non
  // un numero, o dieci volte la misura - non si beve solo perche' e' arrivata
  // scritta: li' si torna a misurare.
  // `Number(null)` fa **zero**, e zero e' finito: senza questo controllo una
  // traccia senza dichiarazione passerebbe per una che dichiara zero metri, e
  // un giro con cinquecento metri di salita direbbe «in piano».
  const d = dichiarata == null || dichiarata === '' ? NaN : Number(dichiarata);
  // Il margine assoluto serve al caso piatto: senza, un misurato di zero
  // lasciava passare qualunque dichiarazione, anche milleduecento metri su
  // una traccia piana.
  const credibile = Number.isFinite(d) && d >= 0 && d <= misurata * 10 + 100;

  return {
    salita_m: credibile ? Math.round(d) : misurata,
    pendenza_max: Math.round(ripida * 10) / 10,
    // Chi legge deve poter sapere se quel numero l'abbiamo misurato noi o se
    // ce l'ha detto qualcun altro: sono due cose diverse e si dicono diverse.
    salita_fonte: credibile ? 'dichiarata' : 'misurata',
  };
}

// La riga da scrivere in `legs`, pronta da inserire.
//
// Non passa da `percorsiConTappe` ne' da `tappeDaPercorso`: un giro importato
// non ha varianti, e il tasto che le rifarebbe calcola in automobile.
export function tappaDaTraccia(punti, { mezzo, nome, giorno = null, date = null, durata_s = null,
  salita_dichiarata_m = null } = {}) {
  if (!A_MUSCOLI.has(String(mezzo || ''))) {
    throw new Error('Un giro importato va in bici o a piedi: «' + (mezzo || 'niente') + '» non va a muscoli');
  }
  const p = (punti || [])
    .map(x => ({ lat: +x.lat, lon: +x.lon, alt: x.alt == null ? null : +x.alt }))
    .filter(x => Number.isFinite(x.lat) && Number.isFinite(x.lon));
  // Un punto solo non e' un percorso: non ha lunghezza, non ha due capi, e
  // disegnato sarebbe un segnaposto che finge di essere una strada.
  if (p.length < 2) return null;

  let metri = 0;
  for (let i = 1; i < p.length; i++) metri += metriFra(p[i - 1], p[i]);

  const capo = p[0], fine = p[p.length - 1];
  // Un anello torna dove e' partito, e i due capi coincidono: non e' un errore
  // da correggere, e' come sono fatti gli anelli.
  const anello = metriFra(capo, fine) < 50;
  const titolo = String(nome || '').trim() || 'Giro importato';

  return {
    mezzo,
    from_name: anello ? titolo : titolo + ' (partenza)',
    from_lat: capo.lat, from_lon: capo.lon,
    to_name: anello ? titolo : titolo + ' (arrivo)',
    to_lat: fine.lat, to_lon: fine.lon,
    distance_km: Math.round(metri / 100) / 10,
    // La durata non si inventa: komoot la dichiara, un GPX a volte no, e una
    // durata ricavata da una velocita' media scelta da noi sarebbe un numero
    // nostro presentato come un numero del giro.
    duration_min: durata_s == null ? null : Math.round(durata_s / 60),
    // **La riga da disegnare non e' la riga da misurare.** I chilometri qui
    // sopra escono dai punti veri, perche' assottigliare prima taglia gli
    // angoli e toglie strada. Ma questa geometria e' anche quella che parte
    // verso il browser a ogni apertura del viaggio, e un GPX registrato a un
    // punto al secondo su quattro ore fa quattordicimila coppie. Si misura sul
    // pieno e si salva l'assottigliato - lo stesso che si fa da sempre per gli
    // allenamenti - con cinque decimali, che valgono gia' un metro: gli altri
    // dieci sono peso che viaggia e non si vede.
    geometry: samplePoints(p, 500).map(x => [+x.lat.toFixed(5), +x.lon.toFixed(5)]),
    ...misuraProfilo(p, salita_dichiarata_m),
    giorno, date,
    // Come ogni tappa che l'app mette in mappa da sola: una proposta, non un
    // fatto, finche' non la conferma qualcuno.
    da_confermare: true,
  };
}
