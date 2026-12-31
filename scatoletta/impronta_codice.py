"""L'impronta del codice che la scatoletta sta eseguendo.

**Nasce dal 02/12/2026.** Per cinque ore il guasto e' stato cercato in
produzione, nel cloud di Bluetti e nelle regole di scelta della fonte. Era
invece qui: la copia di `agente.py` in camper era stata presa **cinque minuti
prima** della correzione che serviva, e nessuna parte del sistema sapeva
dirlo. Prove verdi, commit in produzione, pagina che risponde, «dati di
adesso»: tutto vero, e il camper girava codice di sette ore prima.

Da qui in poi la scatoletta **dichiara cosa sta eseguendo**, a ogni giro, e il
server lo confronta con quel che si aspetta.

**Solo i file che l'agente esegue davvero.** `installa.sh`,
`aggiungi-rete.sh`, `blink-accedi.py` ed `elenca-victron.py` stanno sulla
scheda ma non producono nessun numero: metterli dentro vorrebbe dire far
suonare l'allarme per una modifica che non cambia niente di quel che si vede,
e un allarme che suona a vuoto si impara a ignorare -- che e' peggio di non
averlo.

**L'algoritmo e' il piu' semplice possibile, di proposito.** Dall'altra parte
il confronto lo fa Node: due algoritmi inventati in due linguaggi diversi
divergono prima o poi, e una divergenza qui direbbe «la scatoletta e' indietro»
per sempre, cioe' trasformerebbe la rete di sicurezza in rumore. Uno sha256
dei byte, nome compreso, in ordine alfabetico, non diverge.
"""

import hashlib

# Quelli che fanno i numeri. L'ordine qui non conta: si ordina comunque.
PEZZI = (
    "agente.py",
    "blink.py",
    "bluetti_registri.py",
    "collegamenti.py",
    "impronta_codice.py",
    "quando_bluetti.py",
    "rete.py",
    "terze-parti/encryption.py",
)

# Dodici cifre per file, dieci per il totale: non sono chiavi, sono etichette
# da leggere a colpo d'occhio in pagina. La stessa misura dell'impronta della
# pagina in `server.js`.
CIFRE_FILE = 12
CIFRE_TOTALE = 10


def impronta_dei_file(leggi, pezzi=PEZZI):
    """`{"impronta": str, "file": {nome: str|None}}`.

    `leggi(nome)` torna i byte del file, o `None` se non c'e'. **Un file che
    manca resta `None` e non diventa un file vuoto**: sono due guasti diversi,
    e la prima regola del progetto vale anche qui.
    """
    per_file = {}
    for nome in sorted(pezzi):
        byte = leggi(nome)
        per_file[nome] = (None if byte is None
                          else hashlib.sha256(byte).hexdigest()[:CIFRE_FILE])

    totale = hashlib.sha256()
    for nome in sorted(per_file):
        # Il nome entra nell'impronta: due file che si scambiano il contenuto
        # devono dare un'impronta diversa. Lo `\0` separa, perche' un nome che
        # finisce come ne comincia un altro non deve poter combaciare.
        totale.update(nome.encode("utf-8"))
        totale.update(b"\0")
        totale.update((per_file[nome] or "").encode("ascii"))
        totale.update(b"\n")
    return {"impronta": totale.hexdigest()[:CIFRE_TOTALE], "file": per_file}


def impronta_della_cartella(cartella, pezzi=PEZZI):
    """L'impronta dei file veri, dentro `cartella`. Mai solleva: un file
    illeggibile e' un file che non c'e'."""
    def leggi(nome):
        try:
            return (cartella / nome).read_bytes()
        except OSError:
            return None
    return impronta_dei_file(leggi, pezzi)
