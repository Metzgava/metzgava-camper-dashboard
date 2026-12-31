/**
 * Il silenzio della scatoletta, raccontato nel registro.
 *
 * Il 31/12/2026 ha perso il Wi-Fi alle 03:04 e l'ha ripreso nove ore dopo.
 * Nei grafici resta un buco piatto: chi lo guardera' fra sei mesi non potra'
 * sapere se il camper dormiva o se eravamo ciechi. Adesso, appena torna, lei
 * dichiara quanto e' stata via, quante letture ha messo da parte e cosa ha
 * tentato per rientrare -- e il registro lo scrive.
 *
 * **La dichiarazione arriva una volta sola**, sul primo pacco che riparte: i
 * pacchi recuperati dalla tasca non la portano (`agente.py` la toglie prima
 * di metterli via), se no al rientro ne arriverebbero duecento identiche.
 */

/** L'ora dentro la stringa, non convertita: e' l'ora del camper, non la nostra. */
const oraDi = iso => (typeof iso === 'string' ? (iso.match(/T(\d{2}:\d{2})/) || [])[1] : null);

const rimedio = fatto => {
  if (!fatto) return '';
  // Un permesso negato non e' un dettaglio tecnico: vuol dire che la
  // scatoletta ha visto il guasto, ha provato a curarlo e non le e' stato
  // lasciato fare. E' la cosa da andare a sistemare.
  if (String(fatto).includes('negato')) {
    return ' Ha provato a rimediare da s\u00e9, ma non le \u00e8 permesso: il comando le viene rifiutato.';
  }
  if (fatto === 'riavvio') return ' Per tornarci si \u00e8 riavviata da s\u00e9.';
  if (fatto === 'riaggancio') return ' Per tornarci ha riagganciato la scheda di rete da s\u00e9.';
  return '';
};

export function fraseDellaRete(blocco) {
  const giri = Number(blocco?.giri);
  if (!Number.isFinite(giri) || giri <= 0) return null;
  const ora = oraDi(blocco?.da);
  const letture = giri === 1 ? '1 lettura' : `${giri} letture`;
  return `La scatoletta \u00e8 tornata in rete${ora ? `, muta dalle ${ora}` : ''}`
    + `: ${letture} messe da parte e spedite adesso.${rimedio(blocco?.fatto)}`;
}
