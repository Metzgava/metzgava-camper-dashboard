#!/bin/bash
# Porta in camper il codice di questa cartella. Si lancia DAL MAC, qui dentro:
#
#     bash porta-in-camper.sh
#
# Perche' esiste. **Il codice sulla scatoletta non si aggiorna da solo**, e
# niente lo dice: i file si copiano a mano, e il 02/12/2026 una copia saltata
# e' costata cinque ore di caccia a un guasto gia' corretto -- prove verdi,
# commit pubblicato, pagina che diceva «dati di adesso», e in camper girava
# codice di sette ore prima. Da allora la pagina lo dichiara («Codice
# indietro»), ma dichiararlo non e' copiarlo.
#
# Copia **solo i file diversi**, confrontando le impronte come le calcola la
# scatoletta stessa, e riavvia solo se ha copiato qualcosa. Alla fine richiede
# le impronte: cosi' «fatto» vuol dire misurato, non sperato.
#
# L'indirizzo lo cerca da se', con la stessa tecnica di `riavvia.sh`: col
# segnale debole il router gliene da' uno nuovo a ogni riattacco. Si chiede a
# ciascun candidato **come si chiama** invece di fidarsi della porta aperta: su
# una rete di casa ci sono stampanti, dischi e televisori, e copiare file
# addosso al primo che risponde sulla 22 e' il modo di scoprire di aver
# riscritto qualcos'altro.
set -uo pipefail

RETE="${RETE:-10.10.3}"
UTENTE="${UTENTE:-metz}"
NOME="${NOME:-bergava-scatoletta}"
DOVE="${DOVE:-scatoletta}"          # la cartella sulla scatoletta, dentro ~
SSH_ZITTO=(-o BatchMode=yes -o ConnectTimeout=6 -o StrictHostKeyChecking=accept-new)

# Gli stessi file che la pagina sorveglia (servizi/src/impronta-scatoletta.json).
FILE=(agente.py blink.py bluetti_registri.py collegamenti.py
      impronta_codice.py quando_bluetti.py rete.py terze-parti/encryption.py)

echo "== Porto in camper il codice della scatoletta =="
echo "Cerco chi risponde su $RETE.x ..."

CANDIDATI=$(
  for gruppo in 0 1 2 3 4; do
    INIZIO=$((gruppo * 51 + 2))
    for n in $(seq "$INIZIO" $((INIZIO + 50))); do
      [ "$n" -gt 254 ] && continue
      ( nc -z -G 2 "$RETE.$n" 22 >/dev/null 2>&1 && echo "$RETE.$n" ) &
    done
    wait
  done | sort -u
)

if [ -z "${CANDIDATI// }" ]; then
  echo "!! Nessuno risponde su $RETE.x: non copio niente." >&2
  echo "   Da controllare: che la scatoletta sia alimentata, e che il Mac sia" >&2
  echo "   sulla stessa rete. Se la rete e' un'altra: RETE=192.168.1 bash $0" >&2
  exit 1
fi

TROVATA=""
for IND in $CANDIDATI; do
  COME=$(ssh "${SSH_ZITTO[@]}" "$UTENTE@$IND" hostname 2>/dev/null | tr -d '\r' | head -1)
  if [ "$COME" = "$NOME" ]; then TROVATA="$IND"; break; fi
done

if [ -z "$TROVATA" ]; then
  echo "!! Ho trovato qualcuno sulla rete, ma nessuno di nome $NOME: non copio" >&2
  echo "   niente. Quasi sempre vuol dire che il suo WiFi era giu' in questo" >&2
  echo "   istante: rilancia fra un minuto." >&2
  exit 1
fi

echo "Trovata: $TROVATA  ($NOME)"

# Le impronte, nello stesso modo dalle due parti: i primi 12 caratteri dello
# sha256 del file. E' quel che `impronta_codice.py` manda alla pagina.
impronta_qui() { shasum -a 256 "$1" 2>/dev/null | cut -c1-12; }
LA=$(ssh "${SSH_ZITTO[@]}" "$UTENTE@$TROVATA" \
  "cd ~/$DOVE 2>/dev/null && sha256sum ${FILE[*]} 2>/dev/null | cut -c1-12,66-" )

DA_COPIARE=()
for f in "${FILE[@]}"; do
  [ -f "$f" ] || { echo "   (qui non c'e' $f: lo salto)"; continue; }
  qui=$(impronta_qui "$f")
  la=$(printf '%s\n' "$LA" | awk -v f="$f" '$2 == f {print $1}')
  if [ "$qui" = "$la" ]; then
    printf '   uguale   %s\n' "$f"
  else
    printf '   DIVERSO  %s  (qui %s, in camper %s)\n' "$f" "$qui" "${la:-assente}"
    DA_COPIARE+=("$f")
  fi
done

if [ ${#DA_COPIARE[@]} -eq 0 ]; then
  echo
  echo "In camper gira gia' questo codice: non copio e non riavvio niente."
  exit 0
fi

echo
echo "Copio ${#DA_COPIARE[@]} file ..."
OGGI=$(date +%F)
for f in "${DA_COPIARE[@]}"; do
  # **Una copia di sicurezza prima di sovrascrivere.** Quassu' il file
  # precedente ce l'ha git; in camper no, e se il codice nuovo sbaglia si
  # resta senza dati finche' qualcuno non torna qui. `cp -p` tiene i permessi.
  # La sottocartella puo' non esserci (terze-parti/): si crea prima.
  ssh "${SSH_ZITTO[@]}" "$UTENTE@$TROVATA" \
    "mkdir -p ~/$DOVE/$(dirname "$f"); cd ~/$DOVE && [ -f '$f' ] && cp -p '$f' '$f.prima-del-$OGGI' || true" || exit 1
  scp -q "${SSH_ZITTO[@]}" "$f" "$UTENTE@$TROVATA:$DOVE/$f" || {
    echo "!! La copia di $f non e' andata: non riavvio." >&2; exit 1; }
  echo "   copiato  $f   (il precedente resta come $f.prima-del-$OGGI)"
done

echo
echo "Ora chiede la password di $UTENTE, per riavviare l'agente."
echo "Non si vedra' mentre la batti."
echo
# `-t` perche' sudo la password la chiede su un terminale vero: senza, lo
# script muore senza spiegare e sembra un guasto della scatoletta.
ssh -t "$UTENTE@$TROVATA" sudo systemctl restart scatoletta || {
  echo "!! Il riavvio non e' andato: i file sono copiati ma in camper gira" >&2
  echo "   ancora il codice di prima. Rilancia, oppure: bash riavvia.sh" >&2
  exit 1
}

# **Fatto vuol dire misurato.** Si richiede, non si da' per riuscito.
echo
echo "Ricontrollo le impronte ..."
LA=$(ssh "${SSH_ZITTO[@]}" "$UTENTE@$TROVATA" \
  "cd ~/$DOVE && sha256sum ${FILE[*]} 2>/dev/null | cut -c1-12,66-" )
RESTA=0
for f in "${DA_COPIARE[@]}"; do
  if [ "$(impronta_qui "$f")" != "$(printf '%s\n' "$LA" | awk -v f="$f" '$2 == f {print $1}')" ]; then
    echo "!! $f non combacia ancora" >&2; RESTA=1
  fi
done
[ $RESTA -eq 0 ] && echo "Tutto combacia. In camper gira questo codice."
echo
echo "In pagina l'avviso «Codice indietro» sparisce al primo giro, entro due minuti."
exit $RESTA
