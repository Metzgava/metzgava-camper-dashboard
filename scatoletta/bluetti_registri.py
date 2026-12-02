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

# Oltre questo scarto la contro-prova di `[148]` non concorda.
#
# **Non e' una soglia fissa, ed e' stata corretta dai dati.** Il 28/11/2026
# gli scarti erano 19 e 25 W su 646 e 1733, e trenta watt assoluti
# sembravano larghi. Il 02/12, con 1207 W in uscita, lo scarto era di **80
# W** -- su una lettura che l'app confermava. Una soglia fissa avrebbe detto
# «non concorda» su una lettura perfetta, a ogni giro.
#
# In percentuale i tre casi veri fanno 1,4%, 2,9% e 6,6%: il dieci per cento
# li copre tutti e resta utile per quel che deve prendere, perche' un ordine
# delle parole sbagliato o un segno rovesciato non danno uno scarto del dieci
# per cento -- ne danno uno enorme.
TOLLERANZA_CONTROPROVA_W = 30
QUOTA_CONTROPROVA = 0.10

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

    `concorda` e' la contro-prova di `[148]`, **non un cancello**: quando non
    torna si pubblica lo stesso e lo si scrive. Di quel registro non
    conosciamo con certezza ne' l'ordine delle parole ne' il verso del segno,
    e un silenzio causato da una nostra ipotesi sbagliata sarebbe peggio di un
    numero con un'avvertenza. `None` quando `[148]` manca: «non ho potuto
    controllare» e «ho controllato e non torna» sono due cose diverse.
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
    flusso = (None if 148 not in registri
              else _con_segno_32(registri.get(148), registri.get(149)))

    # Il confronto si fa **solo dentro il blocco 140**: `[142]`, `[146]` e
    # `[148]` sono della stessa domanda e quindi dello stesso istante, mentre
    # `[161]` sta nel 160 e non lo e'.
    if flusso is None:
        concorda = None
    else:
        atteso = esce if flusso > 0 else entra
        margine = max(TOLLERANZA_CONTROPROVA_W, atteso * QUOTA_CONTROPROVA)
        concorda = abs(abs(flusso) - atteso) <= margine

    return {
        "carica": carica,
        "entra_w": entra,
        "esce_w": esce,
        "stato": registri.get(161),
        "concorda": concorda,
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
    """I valori dei registri, o `None` se non e' una risposta di lettura.

    La Bluetti risponde anche con gli errori (`0x83`), e un errore letto come
    valori darebbe numeri plausibili e falsi -- il modo piu' sicuro di
    inventarsi una misura.
    """
    if not risposta or len(risposta) < 5 or risposta[1] != 3:
        return None
    n = risposta[2]
    corpo = risposta[3:3 + n]
    return [int.from_bytes(corpo[i:i + 2], "big")
            for i in range(0, len(corpo) - 1, 2)]


def in_dizionario(inizio, valori):
    """Dai valori in fila al dizionario `{numero_registro: valore}`."""
    return {inizio + i: v for i, v in enumerate(valori or [])}
