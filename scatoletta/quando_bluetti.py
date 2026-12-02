# Quando tocca alla Bluetti, e quando le Ective vengono prima.
#
# Prove: prove/test_quando_bluetti.py
# Disegno: docs/superpowers/specs/2026-11-28-bluetti-via-bluetooth-design.md
#
# **La radio e' una sola.** Mentre si parla con la Bluetti non si leggono le
# batterie, e le batterie sono il cuore della pagina. Qui si decide soltanto:
# nessuna radio, nessun effetto, e si prova senza una Bluetti davanti.
#
# L'approccio scelto dal proprietario e' A2: tre blocchi invece di undici, e
# piu' rado quando lei e' ferma -- perche' a riposo i registri delle potenze
# sono zeri, e uno zero non vale la radio.

# Quanto si aspetta fra una lettura e l'altra quando la Bluetti e' ferma. Sta
# in `config.json` e non qui dentro: in viaggio puo' valere la pena guardarla
# piu' spesso che nel vialetto.
PASSO_FERMO_S = 600

# Quanta parte del passo del giro lento si puo' aver gia' speso e partire
# lo stesso. Oltre meta', la lettura della Bluetti farebbe sforare il giro, e
# a pagare sarebbero le Ective.
QUOTA_DEL_PASSO = 0.5


def tocca_alla_bluetti(*, stato_scorso, da_quanto_s, passo_s,
                       in_taratura=False, chiesta=False, speso_s=0,
                       passo_fermo_s=PASSO_FERMO_S):
    """Se in questo giro si legge la Bluetti.

    `stato_scorso`  il `[161]` dell'ultima lettura: 0 ferma, 1 eroga, 2
                    carica. `None` quando non si e' mai letta.
    `da_quanto_s`   secondi dall'ultima lettura riuscita.
    `passo_s`       il passo del giro lento in corso.
    `in_taratura`   sessione di taratura aperta.
    `chiesta`       il server l'ha chiesta nella risposta all'ingresso.
    `speso_s`       quanto e' gia' durato questo giro.

    L'ordine delle regole conta, e le prime due vincono su tutto:

    1. **durante la taratura mai.** Quel giro scende a cinque secondi e tiene
       la radio: una lettura da dieci secondi la', dentro, fermerebbe anche il
       giro svelto;
    2. **se il giro ha gia' speso meta' del suo passo, si salta.** Le Ective
       hanno la precedenza: una lettura in meno della Bluetti e' un buco, una
       lettura in meno delle Ective e' la pagina che si svuota. Nemmeno una
       richiesta del server scavalca questa: la richiesta accorcia l'attesa,
       non sposta la precedenza;
    3. **se il server l'ha chiesta, subito.** Il passo lento guarda lo stato
       *precedente*, quindi accendere la Truma -- l'istante in cui la domanda
       nasce -- si saprebbe fino a dieci minuti dopo;
    4. **se non si e' mai letta, si legge**: non c'e' altro modo di saperlo;
    5. **se stava lavorando, a ogni giro.** La durata vuole campioni fitti:
       la media recente chiede il 50% di copertura su due ore, e a passo
       lento non ci si arriverebbe mai;
    6. **se era ferma, solo ogni `passo_fermo_s`.** Rallentare non e'
       smettere: e' l'unico modo di accorgersi che ha ricominciato.
    """
    if in_taratura:
        return False
    if passo_s and speso_s >= passo_s * QUOTA_DEL_PASSO:
        return False
    if chiesta:
        return True
    if stato_scorso is None:
        return True
    if stato_scorso != 0:
        return True
    return da_quanto_s >= passo_fermo_s
