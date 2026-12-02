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

# Oltre questo scarto la contro-prova di `[148]` non concorda. Misurata: la
# differenza fra i watt alla presa e quelli al pacco e' una ventina di watt --
# l'elettronica che si mantiene accesa. Trenta lascia margine.
TOLLERANZA_CONTROPROVA_W = 30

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
        concorda = abs(abs(flusso) - atteso) <= TOLLERANZA_CONTROPROVA_W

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
