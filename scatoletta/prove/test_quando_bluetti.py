# Quando tocca alla Bluetti, e quando le Ective vengono prima.
#
# Piano: docs/superpowers/plans/2026-11-28-bluetti-via-bluetooth.md
#
# **La radio e' una sola.** Mentre la scatoletta parla con la Bluetti non
# legge le batterie, che sono il cuore della pagina. Questa funzione decide e
# basta: non tocca niente, e si prova senza radio.
import unittest

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import quando_bluetti
from quando_bluetti import tocca_alla_bluetti as quando


class ProveQuandoLeggere(unittest.TestCase):

    def test_quando_lavora_si_legge_a_ogni_giro(self):
        # `[161]` diverso da 0: c'e' qualcosa da misurare, e la durata ha
        # bisogno di campioni fitti -- la media recente vuole il 50% di
        # copertura su due ore, e a passo lento non ci si arriverebbe mai.
        self.assertTrue(quando(stato_scorso=1, da_quanto_s=120, passo_s=120))

    def test_quando_e_ferma_si_rallenta(self):
        # A riposo i registri delle potenze sono zeri, e uno zero non vale la
        # radio.
        self.assertFalse(quando(stato_scorso=0, da_quanto_s=120, passo_s=120))

    def test_quando_e_ferma_si_legge_comunque_ogni_dieci_minuti(self):
        # Rallentare non e' smettere: e' l'unico modo di accorgersi che ha
        # ricominciato.
        self.assertTrue(quando(stato_scorso=0, da_quanto_s=600, passo_s=120))

    def test_la_prima_volta_si_legge(self):
        # Senza uno stato precedente non si sa niente, e l'unico modo di
        # saperlo e' leggere.
        self.assertTrue(quando(stato_scorso=None, da_quanto_s=0, passo_s=120))

    def test_durante_la_taratura_non_si_legge_mai(self):
        # La taratura porta il giro lento a 5-60 secondi e quel giro tiene la
        # radio: una lettura da dieci secondi dentro un giro da cinque ferma
        # anche il giro svelto.
        self.assertFalse(quando(stato_scorso=2, da_quanto_s=9999,
                                passo_s=10, in_taratura=True))

    def test_se_il_giro_ha_gia_speso_meta_passo_si_salta(self):
        # **Le Ective hanno la precedenza.** Una lettura in meno della
        # Bluetti e' un buco; una lettura in meno delle Ective e' la pagina
        # che si svuota.
        self.assertFalse(quando(stato_scorso=1, da_quanto_s=600,
                                passo_s=120, speso_s=70))

    def test_sotto_meta_passo_invece_si_legge(self):
        # La soglia deve avere due lati: senza questa, «si salta sempre»
        # passerebbe la prova qui sopra.
        self.assertTrue(quando(stato_scorso=1, da_quanto_s=600,
                               passo_s=120, speso_s=20))

    def test_il_server_puo_chiederla_e_allora_si_legge_subito(self):
        # Il passo lento guarda il `[161]` **precedente**: accendere la Truma
        # -- l'istante in cui la domanda nasce -- si saprebbe fino a dieci
        # minuti dopo. Il server sa che la pagina e' aperta e sa cosa dice il
        # cloud, e puo' chiederla.
        self.assertTrue(quando(stato_scorso=0, da_quanto_s=30,
                               passo_s=120, chiesta=True))

    def test_nemmeno_su_richiesta_si_calpesta_la_taratura(self):
        self.assertFalse(quando(stato_scorso=0, da_quanto_s=30, passo_s=120,
                                chiesta=True, in_taratura=True))

    def test_nemmeno_su_richiesta_si_ruba_la_radio_alle_ective(self):
        # Stesso principio: la richiesta del server accorcia l'attesa, non
        # sposta la precedenza.
        self.assertFalse(quando(stato_scorso=0, da_quanto_s=30, passo_s=120,
                                chiesta=True, speso_s=70))

    def test_il_passo_a_riposo_si_puo_cambiare_da_fuori(self):
        # Sta in `config.json`, non nel codice: in viaggio puo' valere la
        # pena guardarla piu' spesso che nel vialetto.
        self.assertTrue(quando(stato_scorso=0, da_quanto_s=200, passo_s=120,
                               passo_fermo_s=180))
        self.assertFalse(quando(stato_scorso=0, da_quanto_s=200, passo_s=120,
                                passo_fermo_s=900))


if __name__ == "__main__":
    unittest.main()


class ProveQualcunoGuarda(unittest.TestCase):
    """Il ricordo di «qualcuno sta guardando la pagina», e quanto dura.

    **Chiesto dal proprietario il 03/12/2026.** Ha acceso l'uscita 220 della
    Bluetti e l'app non ha segnalato niente per dodici minuti: a riposo si
    rilegge ogni dieci, e quel numero non si vuole abbassare -- la radio costa
    corrente alla batteria servizi tutta la notte, per niente.

    La via d'uscita: **mentre la pagina e' aperta** la scatoletta lo sa gia',
    perche' chiede ogni quindici secondi che passo tenere. Quella stessa
    risposta dice «qualcuno guarda», e tanto basta.

    Il ricordo scade da se'. Se il giro svelto muore, senza scadenza la
    Bluetti verrebbe riletta a ogni giro per sempre, e nessuno se ne
    accorgerebbe finche' il camper non resta al buio.
    """

    def test_senza_nessuna_risposta_nessuno_guarda(self):
        self.assertFalse(quando_bluetti.qualcuno_guarda(None, 1000))

    def test_una_risposta_appena_arrivata_vale(self):
        self.assertTrue(quando_bluetti.qualcuno_guarda(1000, 1001))

    def test_un_ricordo_vecchio_non_vale_piu(self):
        # Tre domande perse di fila: il giro svelto chiede ogni quindici
        # secondi. Si sbaglia verso il lento, come ovunque qui dentro.
        vecchio = 1000 - quando_bluetti.GUARDANO_VALE_S
        self.assertFalse(quando_bluetti.qualcuno_guarda(vecchio, 1000))

    def test_il_ricordo_vale_fino_al_limite(self):
        quasi = 1000 - quando_bluetti.GUARDANO_VALE_S + 1
        self.assertTrue(quando_bluetti.qualcuno_guarda(quasi, 1000))

    def test_un_ricordo_dal_futuro_non_vale(self):
        # L'orologio usato e' monotono e non torna indietro, ma un numero
        # dal futuro vorrebbe dire che qualcosa non e' quel che credo:
        # non e' una ragione per tenere la radio accesa.
        self.assertFalse(quando_bluetti.qualcuno_guarda(1010, 1000))
