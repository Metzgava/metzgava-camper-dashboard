// Il tempo che faceva quel giorno, in quel posto.
//
// Open-Meteo lo regala senza chiave: l'archivio per i giorni passati, le
// previsioni - che tengono anche tre mesi all'indietro - per quelli recenti,
// perche' l'archivio arriva con qualche giorno di ritardo. Ogni risposta si
// tiene da parte: lo stesso giorno nello stesso posto non si chiede due volte,
// e rivedere dieci volte lo stesso viaggio non diventa diecimila richieste a
// un servizio che non ci chiede niente.
import { q } from './db.js';

// I codici del tempo come li scrive l'Organizzazione meteorologica mondiale.
// Si raggruppano: dentro a un filmato serve sapere se c'era il sole o
// pioveva, non distinguere la pioggia debole dalla moderata.
const CODICI = [
  [[0], '☀️', 'sereno'],
  [[1], '🌤️', 'quasi sereno'],
  [[2], '⛅', 'poco nuvoloso'],
  [[3], '☁️', 'coperto'],
  [[45, 48], '🌫️', 'nebbia'],
  [[51, 53, 55, 56, 57], '🌦️', 'pioviggine'],
  [[61, 63, 65, 66, 67, 80, 81, 82], '🌧️', 'pioggia'],
  [[71, 73, 75, 77, 85, 86], '🌨️', 'neve'],
  [[95, 96, 99], '⛈️', 'temporale'],
];
export const facciaMeteo = codice => CODICI.find(([c]) => c.includes(codice)) || ['', '🌡️', ''];

const giornoValido = g => /^\d{4}-\d{2}-\d{2}$/.test(String(g || '')) ? String(g) : null;
const arrotonda = v => Math.round(Number(v) * 100) / 100;

// **Quale sorgente per quale giorno, e che cosa ne esce.**
//
// Tre casi, tre affermazioni di valore diverso:
//
// - un giorno abbastanza passato lo sa l'archivio, ed e' **un'osservazione**:
//   quel che ha fatto davvero;
// - un giorno dentro l'orizzonte delle previsioni e' **una previsione**, e
//   vale finche' non ne arriva una piu' fresca;
// - oltre l'orizzonte - maggio 2027 visto da oggi - non esiste nessuna
//   previsione. Li' si dice che cosa fa **di solito** in quel posto in quel
//   mese, e si dice a parole che non e' una previsione. L'alternativa sarebbe
//   lasciare il posto vuoto, che per un viaggio che si sta pianificando
//   vorrebbe dire non dire niente proprio a chi sta decidendo.
//
// Nel Regno Unito e in Irlanda si usa il modello del Met Office, che e' quel
// che il proprietario ha chiesto: Open-Meteo lo serve senza chiave col suo
// endpoint UKMO, a 2 km di maglia. Altrove quello generale.
const ORIZZONTE_GIORNI = 15;
const DIETRO_GIORNI = 80;

// Il riquadro che tiene dentro le isole britanniche, con un margine. Fuori di
// li' il modello UKMO non copre, e usarlo lo stesso vorrebbe dire prendere
// numeri da un modello che non guarda quel posto.
const nelRegnoUnito = (lat, lon) => lat >= 49 && lat <= 61.5 && lon >= -11 && lon <= 2.5;

export function sorgenteMeteo(lat, lon, giorno, adesso = Date.now()) {
  const quando = Date.parse(giorno + 'T12:00:00Z');
  const distanza = (quando - adesso) / 864e5;
  const uk = nelRegnoUnito(+lat, +lon);
  const campi = 'daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto';

  if (distanza < -DIETRO_GIORNI) {
    return { tipo: 'osservazione',
      url: `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}`
        + `&start_date=${giorno}&end_date=${giorno}&${campi}` };
  }
  if (distanza <= ORIZZONTE_GIORNI) {
    // Le previsioni tengono anche qualche mese all'indietro, e per un giorno
    // appena passato sono piu' aggiornate dell'archivio, che arriva in
    // ritardo. Un giorno gia' passato letto da qui resta un'osservazione: e'
    // il tempo che ha fatto, non quello che si prevedeva.
    const base = uk ? 'https://api.open-meteo.com/v1/forecast?models=ukmo_seamless&'
                    : 'https://api.open-meteo.com/v1/forecast?';
    // **Oggi non e' ancora un fatto.** Il confine stava a mezzogiorno UTC:
    // dopo le 12 il giorno in corso risultava passato, e quel che torna
    // dall'endpoint delle previsioni - che per oggi e' in buona parte
    // previsione - veniva salvato come osservazione. E un'osservazione non si
    // riscrive mai, quindi restava li' per sempre a dire «il tempo di quel
    // giorno». Serve che il giorno sia finito, non che sia cominciato.
    return { tipo: distanza < -1 ? 'osservazione' : 'previsione',
      url: `${base}latitude=${lat}&longitude=${lon}&start_date=${giorno}&end_date=${giorno}&${campi}` };
  }
  // Oltre l'orizzonte: la media di quel giorno negli anni passati. Non e' una
  // previsione e il nome del tipo lo dice, cosi' nessuno puo' confonderla.
  const anni = [1, 2, 3, 4, 5].map(k => Number(giorno.slice(0, 4)) - k);
  return { tipo: 'media', anni,
    url: `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}`
      + `&start_date=${anni[anni.length - 1]}${giorno.slice(4)}&end_date=${anni[0]}${giorno.slice(4)}&${campi}` };
}

// **Come si dice a parole di che cosa si tratta.** Tre parole diverse: se una
// previsione e un'osservazione si leggessero uguali, il tipo nella tabella non
// servirebbe a niente, perche' chi guarda non lo vedrebbe.
export function dettoMeteo(tipo, presoAt) {
  if (tipo === 'osservazione') return 'il tempo di quel giorno';
  if (tipo === 'media') return 'di solito qui in questo periodo · non è una previsione';
  const q = presoAt ? new Date(presoAt) : null;
  const quando = q && Number.isFinite(q.getTime())
    ? ' · letta ' + q.toLocaleString('it-IT', { day: 'numeric', month: 'short',
      // Il server gira con l'orologio su UTC: senza dire il fuso, l'ora
      // della lettura arriva indietro di un'ora o due. La convenzione il
      // progetto ce l'ha gia' (src/routes/workouts.js).
      hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' })
    : '';
  return 'previsione' + quando;
}

export async function meteoDelGiorno(lat, lon, giorno) {
  const g = giornoValido(giorno);
  if (!g || !Number.isFinite(+lat) || !Number.isFinite(+lon)) return null;
  const la = arrotonda(lat), lo = arrotonda(lon);          // un centesimo di grado: circa un chilometro
  const quale = sorgenteMeteo(la, lo, g);

  // **Un'osservazione vale piu' di tutto.** Se c'e' gia', si usa quella e non
  // si chiede altro: quel che e' successo non cambia, e una previsione che le
  // passa davanti scriverebbe un'ipotesi dove c'era un fatto.
  const righe = (await q(
    `SELECT codice, tmin, tmax, tipo, preso_at FROM meteo WHERE lat=$1 AND lon=$2 AND giorno=$3`,
    [la, lo, g])).rows;
  const osservata = righe.find(r => r.tipo === 'osservazione');
  if (osservata) return vestito(osservata);
  const gia = righe.find(r => r.tipo === quale.tipo);
  // Una previsione si tiene per sei ore: piu' fresca di cosi' non cambia, e
  // piu' vecchia non si puo' chiamare aggiornata. Una media non invecchia.
  if (gia && (quale.tipo === 'media' || Date.now() - new Date(gia.preso_at).getTime() < 6 * 36e5)) {
    return vestito(gia);
  }

  let d = null;
  try {
    const r = await fetch(quale.url, { headers: { 'User-Agent': 'camper-dashboard/1.0' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    d = await r.json();
  } catch (e) {
    console.warn('meteo non disponibile:', String(e.message).slice(0, 120));
    // Niente da dire: il posto resta vuoto. Uno zero gradi e un sole disegnato
    // sono due affermazioni, e tutte e due false.
    return gia ? vestito(gia) : null;
  }

  const riga = quale.tipo === 'media' ? mediaDegliAnni(d, g) : {
    codice: d?.daily?.weather_code?.[0] ?? null,
    tmin: d?.daily?.temperature_2m_min?.[0] ?? null,
    tmax: d?.daily?.temperature_2m_max?.[0] ?? null,
  };
  if (!riga || (riga.codice == null && riga.tmax == null)) return gia ? vestito(gia) : null;
  riga.tipo = quale.tipo;
  riga.preso_at = new Date();

  // **La scrittura che non cancella un fatto.** Una riga che non e' la
  // medesima si distingue gia' per chiave; questa guardia protegge il caso in
  // cui due scritture dello stesso tipo si incrocino, e soprattutto dice a
  // voce alta la regola: un'osservazione non si tocca.
  await q(`INSERT INTO meteo(lat, lon, giorno, codice, tmin, tmax, tipo) VALUES($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (lat, lon, giorno, tipo) DO UPDATE
      SET codice=EXCLUDED.codice, tmin=EXCLUDED.tmin, tmax=EXCLUDED.tmax, preso_at=now()
      WHERE meteo.tipo <> 'osservazione'`,
    [la, lo, g, riga.codice, riga.tmin, riga.tmax, riga.tipo]).catch(() => {});
  return vestito(riga);
}

// La media dei maggi passati: non e' una previsione e non vuole somigliarci.
// Il codice del tempo e' quello che ricorre di piu'; le temperature sono la
// media. Se l'archivio non da' niente, niente.
//
// **Solo i giorni che combaciano.** L'archivio chiesto fra due date torna
// tutti i giorni in mezzo: per il 15 maggio 2027 sono 1462 giorni, inverni
// compresi. Mediarli tutti dava 7/12 gradi su Skye invece degli 8/16 dei soli
// 15 maggio - quattro gradi di massima in meno, e l'icona presa dalla neve dei
// giorni intorno. Chi legge «di solito qui in questo periodo» si attrezza per
// quei numeri, quindi il verso dell'errore conta: a luglio in Grecia lo stesso
// conto avrebbe detto piu' fresco del vero, cioe' il verso che rassicura.
export function mediaDegliAnni(d, giorno) {
  const giorni = d?.daily;
  const quando = (giorni?.time || []);
  const mg = String(giorno || '').slice(5);
  const quali = quando.map((x, i) => String(x).slice(5) === mg ? i : -1).filter(i => i >= 0);
  const prendi = campo => quali.map(i => (giorni?.[campo] || [])[i]).filter(x => x != null);
  const codici = prendi('weather_code');
  const min = prendi('temperature_2m_min');
  const max = prendi('temperature_2m_max');
  if (!codici.length && !max.length) return null;
  const conti = new Map();
  for (const c of codici) conti.set(c, (conti.get(c) || 0) + 1);
  const piuComune = [...conti.entries()].sort((a, b) => b[1] - a[1])[0];
  const medio = a => a.length ? a.reduce((t, x) => t + x, 0) / a.length : null;
  return { codice: piuComune ? piuComune[0] : null, tmin: medio(min), tmax: medio(max) };
}

const vestito = r => {
  const [, faccia, nome] = facciaMeteo(r.codice);
  return {
    codice: r.codice, nome,
    faccia,
    tipo: r.tipo || 'osservazione',
    detto: dettoMeteo(r.tipo || 'osservazione', r.preso_at),
    preso_at: r.preso_at || null,
    tmin: r.tmin != null ? Math.round(r.tmin) : null,
    tmax: r.tmax != null ? Math.round(r.tmax) : null,
  };
};
