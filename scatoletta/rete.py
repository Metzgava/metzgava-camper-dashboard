"""Quando manca la rete: accorgersene, riprovare, e lasciarne traccia.

Il 31/12/2026 la scatoletta ha perso il Wi-Fi alle 03:04 e l'ha ripreso
**nove ore dopo**, quando il proprietario e' andato in camper a staccarle la
corrente. Per tutte e nove ha letto benissimo -- 268 pacchi messi da parte,
uno ogni due minuti. Non era rotta: era sola, e nessuno riprovava ad
attaccarla.

**Il sintomo c'era gia'.** Un giro che finisce in tasca invece che sul server
dice esattamente «non ho rete»: bastava contarli di fila. Qui si contano.

**Tre gradini, non uno.** Una buca di rete di mezzo minuto non e' un guasto e
non va curata: si lascia correre qualche giro. Poi si stacca e si riattacca la
scheda, che e' il rimedio piu' leggero e di solito basta. Solo molto dopo si
riavvia la macchina, e **mai due volte di fila**: una scatoletta che riparte
ogni venti minuti perche' il router di casa e' spento non legge mai niente, ed
e' un guasto peggiore di quello che sta cercando di curare.

**Il permesso e' fuori di qui.** `nmcli` e `reboot` vogliono i diritti di
root, e questa gira come utente normale: i comandi passano da `sudo -n`, che
o trova il permesso gia' dato o fallisce subito. Se fallisce non si insiste e
non si finge riuscito -- si dichiara al server, che lo scrive nel registro.
"""
import pathlib
import subprocess
import time

# I giri sono quelli dell'agente: uno ogni due minuti a riposo, ma piu' lenti
# quando ha otto apparecchi da leggere. Tre giri sono cinque-dieci minuti,
# dieci giri una mezz'ora abbondante.
SOGLIA_RIAGGANCIO = 3
SOGLIA_RIAVVIO = 10
RIPOSO_ORE = 2

SCHEDA = "wlan0"
# **Percorsi per esteso, non nomi.** `sudoers` confronta il percorso del
# comando: `reboot` qui e' un link a `systemctl`, e lasciarlo risolvere a sudo
# e' un modo di non combaciare mai col permesso. Le righe autorizzate stanno
# in `permessi-rete.sudoers`, e una prova verifica che siano queste.
NMCLI = "/usr/bin/nmcli"
SYSTEMCTL = "/usr/bin/systemctl"
TRACCIA = pathlib.Path(__file__).resolve().parent / "ultimo-recupero.txt"


def _esegui(comando) -> bool:
    """Lancia un comando e dice soltanto se e' andato. Non alza mai."""
    try:
        fatto = subprocess.run(comando, capture_output=True, timeout=60, check=False)
        return fatto.returncode == 0
    except Exception:                                 # noqa: BLE001
        return False


def cosa_fare(giri_a_vuoto, ultimo_riavvio=None, adesso=None):
    """`None`, `"riaggancia"` o `"riavvia"`, a seconda di quanto dura.

    `ultimo_riavvio` e' un momento (secondi epoch) o `None`: serve solo a
    impedire il secondo riavvio troppo presto. In quel caso **non si torna
    `None`**: si continua a riagganciare, che e' innocuo e ogni tanto
    funziona davvero.
    """
    if giri_a_vuoto < SOGLIA_RIAGGANCIO:
        return None
    if giri_a_vuoto < SOGLIA_RIAVVIO:
        return "riaggancia"
    adesso = time.time() if adesso is None else adesso
    if ultimo_riavvio is not None and adesso - ultimo_riavvio < RIPOSO_ORE * 3600:
        return "riaggancia"
    return "riavvia"


def riaggancia(esegui=None) -> bool:
    """Stacca e riattacca la scheda. Vero solo se il riattacco e' passato."""
    esegui = esegui or _esegui
    esegui(["sudo", "-n", NMCLI, "device", "disconnect", SCHEDA])
    # Il distacco puo' fallire perche' era gia' staccata: non e' un guaio.
    # Quello che conta e' il riattacco.
    return bool(esegui(["sudo", "-n", NMCLI, "device", "connect", SCHEDA]))


def lascia_traccia(testo, dove=TRACCIA):
    try:
        dove.write_text(testo, encoding="utf-8")
    except Exception:                                 # noqa: BLE001
        pass                                          # scrivere non e' il mestiere


def riavvia(motivo, esegui=None, scrivi=None) -> bool:
    """Riavvia la macchina, **dopo** aver scritto perche'.

    Il registro di sistema qui e' volatile: il riavvio che cura il guasto ne
    cancella anche la prova. Questo file su disco e' l'unica memoria che
    sopravvive, e per questo si scrive prima -- dopo non ci sarebbe tempo.
    """
    esegui = esegui or _esegui
    scrivi = scrivi or lascia_traccia
    scrivi(f"{time.strftime('%Y-%m-%dT%H:%M:%S%z')} riavvio: {motivo}\n")
    return bool(esegui(["sudo", "-n", SYSTEMCTL, "reboot"]))


def quando_ultimo_riavvio(dove=TRACCIA):
    """Il momento dell'ultimo riavvio nostro, o `None` se non ce n'e' traccia."""
    try:
        prima_riga = dove.read_text(encoding="utf-8").strip().splitlines()[0]
        quando = time.strptime(prima_riga.split()[0], "%Y-%m-%dT%H:%M:%S%z")
        return time.mktime(quando)
    except Exception:                                 # noqa: BLE001
        return None


def da_dichiarare(giri_a_vuoto, fatto, da=None):
    """Cosa dire al server appena si torna, o `None` se non c'e' niente da dire.

    Un giro perso non e' una notizia. Un'ora di silenzio si', e il server la
    scrive nel registro: se no resta un buco nei grafici che nessuno sa
    spiegare -- esattamente com'e' successo stamattina.
    """
    if giri_a_vuoto < SOGLIA_RIAGGANCIO and not fatto:
        return None
    return {"giri": giri_a_vuoto, "fatto": fatto, "da": da}
