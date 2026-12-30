# Quando la radio stessa si pianta.
#
# Il 29/12/2026 alle 17:40:34 il chip Bluetooth del Raspberry e' andato in
# `hardware error 0x00`; il kernel ha provato a resettarlo (`Opcode 0x0c03`) e
# il reset e' andato in timeout. L'adattatore e' rimasto `Powered: no`, e con
# lui sono spariti tutti e sette gli apparecchi: i tre termometri, le due
# Ective, i due Victron. Non e' il collegamento appeso di
# `test_collegamenti.py` -- li' la radio sta benissimo ed e' l'apparecchio a
# non annunciarsi piu'. Qui non c'e' radio.
#
# La scatoletta lo sapeva: lo scriveva nel registro ogni due minuti. Ma un giro
# senza apparecchi non manda niente, e per **ventiquattro ore** la pagina ha
# potuto dire solo che i numeri erano vecchi, mai perche'. Due cose, allora:
# provare a riaccenderla da soli, e se non si riesce **dirlo lo stesso**.
#
# Qui si prova la parte che decide. Il parlare con bluetoothd sta fuori: il
# testo dei suoi comandi arriva da dentro le prove, cosi' girano senza radio.
import unittest
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import collegamenti  # noqa: E402


SPENTA = """Controller 98:FE:54:9E:A9:0A (public)
\tName: bergava-scatoletta
\tPowered: no
\tPowerState: on
\tDiscoverable: no
"""

ACCESA = SPENTA.replace("Powered: no", "Powered: yes")


class ProveLettura(unittest.TestCase):
    def test_powered_no_vuol_dire_spenta(self):
        self.assertIs(collegamenti.radio_accesa(SPENTA), False)

    def test_powered_yes_vuol_dire_accesa(self):
        self.assertIs(collegamenti.radio_accesa(ACCESA), True)

    def test_senza_risposta_non_si_sa(self):
        # «Non lo so» non e' «spenta». Se bluetoothd non risponde, dire
        # «la radio del camper e' spenta» sarebbe inventarsi un guasto: la
        # pagina lo scriverebbe in chiaro, e sarebbe una bugia.
        self.assertIsNone(collegamenti.radio_accesa(""))
        self.assertIsNone(collegamenti.radio_accesa("Controller 98:FE (public)\n"))


class ProveRiaccensione(unittest.TestCase):
    def finto(self, risposte):
        """Un bluetoothctl finto: tiene nota di cosa gli e' stato chiesto."""
        chiesto = []

        def esegui(argomenti):
            chiesto.append(argomenti)
            for chiave, testo in risposte.items():
                if chiave in argomenti:
                    return testo
            return ""
        return esegui, chiesto

    def test_riaccesa_solo_se_la_radio_lo_conferma(self):
        # Non basta che il comando non protesti: si richiede e si guarda.
        esegui, chiesto = self.finto({"power": "Changing power on succeeded",
                                      "show": ACCESA})
        self.assertIs(collegamenti.riaccendi_radio(esegui=esegui), True)
        self.assertIn(["bluetoothctl", "power", "on"], chiesto)
        self.assertIn(["bluetoothctl", "show"], chiesto)

    def test_comando_riuscito_ma_radio_ancora_spenta_e_un_fallimento(self):
        # Il 30/12 e' andata cosi': `power on` ha detto «off-enabling» e poi
        # `Failed`, e `show` continuava a dire `Powered: no`. Chi si fida del
        # comando dichiara riparato un guasto che c'e' ancora.
        esegui, _ = self.finto({"power": "Changing power on succeeded", "show": SPENTA})
        self.assertIs(collegamenti.riaccendi_radio(esegui=esegui), False)

    def test_se_bluetoothd_non_risponde_non_si_dichiara_riparato(self):
        esegui, _ = self.finto({})
        self.assertIs(collegamenti.riaccendi_radio(esegui=esegui), False)


class ProveErroreDiBleak(unittest.TestCase):
    # Il messaggio vero del 29/12, parola per parola.
    VERO = ("No powered Bluetooth adapters found. Turn on Bluetooth and try again.",
            "<BleakBluetoothNotAvailableReason.POWERED_OFF: 3>")

    def test_riconosce_l_errore_della_radio_spenta(self):
        self.assertIs(collegamenti.e_radio_spenta(Exception(self.VERO)), True)
        self.assertIs(collegamenti.e_radio_spenta(Exception("POWERED_OFF")), True)

    def test_un_altro_guaio_non_si_scambia_per_radio_spenta(self):
        # Un apparecchio che non risponde, o bluetoothd occupato, sono altra
        # cosa: riaccendere la radio non c'entra e il pacco non deve dire che
        # la radio e' spenta.
        self.assertIs(collegamenti.e_radio_spenta(TimeoutError("device not found")), False)
        self.assertIs(collegamenti.e_radio_spenta(Exception("br-connection-canceled")), False)


if __name__ == "__main__":
    unittest.main()
