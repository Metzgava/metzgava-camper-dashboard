# Dai registri della Bluetti ai tre numeri verificati.
#
# Prove: prove/test_bluetti_registri.py, che sono fotografie vere.
# Disegno: docs/superpowers/specs/2026-11-28-bluetti-via-bluetooth-design.md
#
# Qui non si tocca la radio: entra un dizionario di registri, esce un record.
# Tutto quel che si puo' sbagliare senza accorgersene sta in questo file, e si
# prova senza una Bluetti davanti.
#
# **Solo tre registri diventano misure**, perche' solo tre sono stati
# verificati il 28/11/2026 a zero e sotto carico contro l'app:
#
#     [102]  carica %        89, 90, 92, 93, 95 — sempre il numero dell'app
#     [146]  watt in entrata 0 in tutte le fotografie a riposo, 646 con l'app a 647
#     [142]  watt in uscita  0 -> 885 -> 1733, contro app 0 -> 889 -> 1,8 kW
#
# Gli altri viaggiano come dati grezzi e non entrano in nessun conto.

# Il blocco delle potenze. Se di qui non torna **niente**, non si sa cosa stia
# facendo; se torna qualcosa, i registri assenti valgono zero.
BLOCCO_POTENZE = range(140, 160)


def _con_segno_32(basso, alto):
    """Un intero con segno a 32 bit da due parole da 16.

    `alto` assente vale **zero**, e non e' un dettaglio: in erogazione `[149]`
    non compare affatto, e trattarlo come mancante invece che come zero
    darebbe 0xFFFF06AC, cioe' quattro miliardi di watt.
    """
    intero = ((alto or 0) << 16) | (basso or 0)
    return intero - (1 << 32) if intero >= (1 << 31) else intero


def leggi_registri(registri):
    """`{carica, entra_w, esce_w, stato, concorda, dati}`, o `None`.

    `None` quando non si puo' dire niente di utile:

      - **senza `[102]`**, o con una carica fuori da 0-100: un blocco letto
        storto da' numeri plausibili in posti sbagliati, e la scala della
        carica e' l'unico controllo gratuito che abbiamo;
      - **se il blocco delle potenze non ha risposto affatto**: li' «esce 0»
        sarebbe un'invenzione. Non e' la stessa cosa di un blocco che risponde
        e non stampa gli zeri -- a riposo c'e' `[152]`, e allora gli assenti
        sono zeri davvero.

    """
    if not isinstance(registri, dict):
        return None
    carica = registri.get(102)
    if not isinstance(carica, int) or not 0 <= carica <= 100:
        return None
    if not any(r in registri for r in BLOCCO_POTENZE):
        return None

    entra = registri.get(146, 0)
    esce = registri.get(142, 0)
    # `[148]` viaggia come registro **non identificato**, e non serve da
    # contro-prova: vedi il commento in fondo al file.
    flusso = (None if 148 not in registri
              else _con_segno_32(registri.get(148), registri.get(149)))

    return {
        "carica": carica,
        "entra_w": entra,
        "esce_w": esce,
        "stato": registri.get(161),
        # Probabili, non verificati: viaggiano e non entrano nei conti.
        "dati": {
            "minuti": registri.get(104),
            "volt_pacco": None if 100 not in registri else registri[100] / 10,
            "watt_batteria": registri.get(101),
            "flusso_w": flusso,
            "rete_v": registri.get(152),
        },
    }


# ----------------------------------------------------------------------------
# La trama: come si chiede, e come si legge quel che torna
# ----------------------------------------------------------------------------
#
# E' MODBUS dentro il canale cifrato della Bluetti. Stava solo dentro
# `sonda/fotografia-bluetti.py`, dove non si poteva provare: qui si prova, e
# l'agente la usa senza ricopiarla.

import struct


def crc16(dati):
    """Il CRC che MODBUS mette in coda a ogni messaggio."""
    crc = 0xFFFF
    for b in dati:
        crc ^= b
        for _ in range(8):
            crc = (crc >> 1) ^ 0xA001 if crc & 1 else crc >> 1
    return crc


def comando_leggi(inizio, quanti, unita=1):
    """La domanda: «dammi `quanti` registri a partire da `inizio`»."""
    corpo = bytes([unita, 3]) + struct.pack(">HH", inizio, quanti)
    c = crc16(corpo)
    return corpo + bytes([c & 0xFF, (c >> 8) & 0xFF])


def valori_dalla_risposta(risposta):
    """I valori dei registri, o `None` se la risposta non e' intera e sana.

    Tre controlli, e ciascuno chiude un modo di inventarsi una misura:

      - **non e' una lettura.** La Bluetti risponde anche con gli errori
        (`0x83`), e un errore letto come valori da' numeri plausibili e falsi.
      - **e' troncata.** La risposta dichiara quanti byte porta: se ne porta
        meno, i registri che mancano **non sono zeri, sono arrivati a meta'**.
        Accettarla vorrebbe dire pubblicare «esce 0 W» mentre ne escono 1207
        -- cioe' rifare col nostro decodificatore esattamente il guasto del
        02/12/2026 che questo lavoro ripara, e nel verso che tranquillizza.
      - **il CRC non torna.** Un messaggio arrivato storto da' numeri
        plausibili. Il CRC lo sappiamo gia' calcolare venti righe piu' su:
        non usarlo era uno spreco.
    """
    if not risposta or len(risposta) < 5 or risposta[1] != 3:
        return None
    n = risposta[2]
    if len(risposta) < 3 + n + 2:
        return None
    corpo = risposta[3:3 + n]
    if len(corpo) != n:
        return None
    atteso = crc16(risposta[:3 + n])
    if risposta[3 + n] != (atteso & 0xFF) or risposta[4 + n] != ((atteso >> 8) & 0xFF):
        return None
    return [int.from_bytes(corpo[i:i + 2], "big")
            for i in range(0, len(corpo) - 1, 2)]


def in_dizionario(inizio, valori):
    """Dai valori in fila al dizionario `{numero_registro: valore}`."""
    return {inizio + i: v for i, v in enumerate(valori or [])}


# ----------------------------------------------------------------------------
# Perche' `[148]` non e' una contro-prova
# ----------------------------------------------------------------------------
#
# Il disegno del 28/11 lo dava per «lo stesso flusso visto dall'altro lato»,
# e ne faceva un controllo su `[142]`. Tre campioni veri, a potenze diverse,
# dicono che non lo e':
#
#     esce 1733 W -> [148] 1708  = 98,6%   (28/11)
#     esce 1207 W -> [148] 1127  = 93,4%   (02/12)
#     esce  454 W -> [148]  259  = 57,0%   (02/12)
#
# Non e' una perdita fissa ne' una percentuale fissa. Una «contro-prova» che
# non concorda sul 43% di una lettura che l'app conferma non e' un controllo:
# e' un generatore di falsi allarmi, e farebbe diffidare di un numero giusto.
#
# Quindi `flusso_w` resta nei dati grezzi come **registro non identificato**,
# che e' la verita'. La verifica vera di `[142]` restano i tre livelli
# misurati contro l'app: 0, 885 e 1733 W.
