"""La taratura: leggere piu' spesso, per poco.

Disegno: docs/superpowers/specs/2026-11-20-consumi-per-accessorio-design.md
-- ma **non come dice lui**, e qui si scrive perche'.

Il disegno prevedeva una sessione a *collegamenti tenuti aperti*: due batterie
attaccate per mezz'ora e un campione ogni pochi secondi preso dal flusso che
arriva da solo. Le prove di quella forma sono nate prima del codice (commit
84e1925, «Le prove della sessione di taratura, scritte prima del codice») e il
codice ha poi preso un'altra strada. Quelle prove sono rimaste rosse **dal
giorno in cui sono nate**: dodici rosse fisse per oltre un mese, che e' il modo
piu' sicuro di insegnare a non guardare il rosso.

**La strada presa e' migliore, ed e' misurata.** `ascolta_ective` si stacca
appena il record e' intero, invece di aspettare venti secondi a prescindere
(prove/test_ascolto_ective.py, sette prove): un collegamento dura meno di un
secondo, non mezz'ora. Di solito «piu' svelto» si paga in corrente; qui no --
staccarsi prima ne consuma meno. Percio':

- **`taglia_flusso` non serve.** Il flusso vive quanto il collegamento, e il
  collegamento non arriva al secondo. Cresceva per mezz'ora solo nel disegno.
- **`pacco_taratura` non serve.** Non c'e' nessuna sessione separata da
  impacchettare: i campioni escono dal giro normale, che e' solo piu' fitto.
- **La scadenza serve eccome**, ed e' `passo_taratura`. E' quel che resta del
  disegno, l'unica parte che il codice ha davvero costruito -- e fino al
  30/12/2026 non la provava nessuno, mentre dodici prove sorvegliavano
  funzioni mai scritte.

Il paletto che conta e' sempre lo stesso: **la sessione deve finire da sola**.
Se finisse solo quando il server lo dice, una rete caduta lascerebbe la radio
accesa a giro stretto finche' qualcuno non va in camper -- corrente dalle
batterie e scritture sulla scheda di memoria, che e' il pezzo che si consuma.
"""
import datetime
import sys
import unittest
from pathlib import Path

QUI = Path(__file__).resolve().parent
sys.path.insert(0, str(QUI.parent))

import agente  # noqa: E402


def fra(minuti):
    """Una scadenza come la manda il server: ISO, con fuso."""
    q = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=minuti)
    return q.isoformat()


def risposta(**t):
    return {"taratura": {"attiva": True, **t}}


class ProveScadenza(unittest.TestCase):
    """Senza una scadenza leggibile e vicina, non si stringe il passo."""

    def test_una_sessione_aperta_da_una_scadenza(self):
        self.assertEqual(agente.passo_taratura(risposta(scade=fra(20), secondi=10)), 10)

    def test_nessuna_sessione_nessun_passo(self):
        self.assertIsNone(agente.passo_taratura({"taratura": {"attiva": False}}))
        self.assertIsNone(agente.passo_taratura({}))
        self.assertIsNone(agente.passo_taratura(None))

    def test_una_scadenza_gia_passata_non_stringe_niente(self):
        # E' il caso della rete caduta: l'ultima risposta che abbiamo in mano
        # e' vecchia, e vale finche' scade -- non per sempre.
        self.assertIsNone(agente.passo_taratura(risposta(scade=fra(-1), secondi=10)))

    def test_una_scadenza_lontanissima_si_ignora(self):
        # Un comando sbagliato dall'altra parte non deve poter tenere la radio
        # accesa per giorni.
        self.assertIsNone(agente.passo_taratura(risposta(scade=fra(3 * 60), secondi=10)))

    def test_il_limite_e_un_ora_e_mezza(self):
        # Il paletto e' nostro, non del server: si prova dove sta davvero.
        orizzonte = agente.TARATURA_ORIZZONTE / 60
        self.assertEqual(orizzonte, 90)
        self.assertIsNotNone(agente.passo_taratura(risposta(scade=fra(orizzonte - 1), secondi=10)))
        self.assertIsNone(agente.passo_taratura(risposta(scade=fra(orizzonte + 1), secondi=10)))

    def test_una_scadenza_illeggibile_non_stringe_niente(self):
        # «Domani» non e' una data. Nel dubbio si resta al passo lento: e' il
        # lato giusto dove sbagliare, perche' costa solo un po' di ritardo.
        self.assertIsNone(agente.passo_taratura(risposta(scade="domani", secondi=10)))
        self.assertIsNone(agente.passo_taratura(risposta(secondi=10)))
        self.assertIsNone(agente.passo_taratura(risposta(scade=None, secondi=10)))

    def test_la_zulu_si_legge(self):
        # Chi scrive JSON manda volentieri «...Z» invece di «+00:00»: se non si
        # leggesse, la taratura non partirebbe mai e nessuno saprebbe perche'.
        q = (datetime.datetime.now(datetime.timezone.utc)
             + datetime.timedelta(minutes=20)).replace(tzinfo=None).isoformat() + "Z"
        self.assertEqual(agente.passo_taratura(risposta(scade=q, secondi=10)), 10)


class ProvePassoChiesto(unittest.TestCase):
    """Si obbedisce al server, ma dentro due paletti nostri."""

    def test_mai_sotto_cinque_secondi(self):
        # Un giro ogni secondo e' radio sempre accesa: corrente dalle batterie
        # e scritture sulla scheda.
        self.assertEqual(agente.passo_taratura(risposta(scade=fra(20), secondi=1)), 5)
        self.assertEqual(agente.TARATURA_MINIMO, 5)

    def test_mai_sopra_un_minuto(self):
        # Oltre il minuto non e' piu' una taratura: tanto vale il giro normale.
        self.assertEqual(agente.passo_taratura(risposta(scade=fra(20), secondi=600)), 60)

    def test_senza_secondi_si_va_di_dieci(self):
        self.assertEqual(agente.passo_taratura(risposta(scade=fra(20))), 10)
        self.assertEqual(agente.passo_taratura(risposta(scade=fra(20), secondi=0)), 10)

    def test_un_passo_illeggibile_non_fa_cadere_il_giro(self):
        # **La risposta arriva dalla rete.** `passo_taratura` viene chiamata
        # fuori dal `try` del giro (agente.py, nel ciclo di `main`): se un
        # campo storto sollevasse, l'eccezione uscirebbe da `main` e la
        # scatoletta **smetterebbe di mandare dati** finche' qualcuno non va
        # in camper a riavviarla. E' lo stesso guasto silenzioso della radio
        # spenta del 29/12/2026, con in piu' la beffa che a spegnerla
        # saremmo stati noi.
        #
        # Un campo illeggibile si ignora, come la scadenza illeggibile: si va
        # al passo predefinito e si scrive nel registro.
        self.assertEqual(agente.passo_taratura(risposta(scade=fra(20), secondi="dieci")), 10)
        self.assertEqual(agente.passo_taratura(risposta(scade=fra(20), secondi=[])), 10)
        self.assertEqual(agente.passo_taratura(risposta(scade=fra(20), secondi={"a": 1})), 10)


if __name__ == "__main__":
    unittest.main()
