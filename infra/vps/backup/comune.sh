#!/usr/bin/env bash
# F-091: impostazioni e funzioni comuni agli script di backup sul VPS (F-333). Girano come root:
# dalle unità `haccp-backup` e `haccp-prova-ripristino` o a mano (ripristina.sh).
set -euo pipefail
# Destinazione e chiave del repository restic (solo root): /etc/haccp/backup.env.
if [ -f /etc/haccp/backup.env ]; then set -a; . /etc/haccp/backup.env; set +a; fi
: "${RESTIC_REPOSITORY:?manca RESTIC_REPOSITORY (destinazione off-site del backup)}"
: "${RESTIC_PASSWORD:?manca RESTIC_PASSWORD (chiave di cifratura, da tenere anche fuori dal VPS)}"
export RESTIC_REPOSITORY RESTIC_PASSWORD
: "${DB_NOME:=haccp}"
# Cartelle salvate: file caricati, ancore della catena di audit (F-123), configurazione
# dell'app (non backup.env, che contiene la chiave del backup stesso).
SORGENTI=(/var/lib/haccp/file /var/lib/haccp/ancore-audit /etc/haccp/haccp.env)
# Dump del database, scritto qui prima di ogni backup (solo root).
CARTELLA_DUMP=/var/lib/haccp-backup
# CRM interno (F-354): ancore del registro e loro copia per il backup. crm.env e crm-ops.env non si
# salvano: la chiave dei secondi fattori non sta insieme al database.
ANCORE_CRM=/var/lib/haccp-crm/ancore
COPIA_ANCORE_CRM=$CARTELLA_DUMP/ancore-crm
# Finché esiste il CRM non parte (`haccp-crm.service`).
BLOCCO_CRM=/etc/haccp/crm-fermo
crm_installato() { [ -f /etc/systemd/system/haccp-crm.service ]; }
# C'è da quando un ripristino comincia a sostituire i dati a quando finisce bene: intanto niente
# servizi né backup.
RIPRISTINO_IN_CORSO=$CARTELLA_DUMP/ripristino-in-corso
STATO=/var/lib/haccp/stato-backup
avviso_ripristino() {
  cat >&2 <<FINE
RIPRISTINO NON FINITO: i dati possono essere incompleti. I servizi restano fermi, anche dopo un
riavvio del server, e i backup non partono.
  Per proseguire: rilancia CONFERMA=si $(dirname "$0")/ripristina.sh
  Se non può finire: infra/README.md, «Se un ripristino non finisce», prima di togliere a mano
  $RIPRISTINO_IN_CORSO
FINE
}
# Esegue un comando come un altro utente, che riceve solo PATH e non le impostazioni del backup.
come() { # utente comando…
  local utente=$1
  shift
  env -i PATH="$PATH" runuser -u "$utente" -- "$@"
}
pg() { come postgres "$@"; }

# Passo in corso: se l'operazione fallisce, nell'esito si scrive solo il suo nome; il dettaglio
# resta nel journal.
passo() { install -d -m 0700 "$CARTELLA_DUMP" && printf '%s' "$1" > "$CARTELLA_DUMP/passo"; }
passo_fallito() { printf 'non riuscito: %s' "$(cat "$CARTELLA_DUMP/passo" 2>/dev/null)"; }

# Esito di un'operazione (`backup` o `prova-ripristino`) in $STATO/<operazione>.json, letto dal
# worker per l'allarme `backup.fallito`. Messaggio senza virgolette né caratteri di controllo.
scrivi_stato() { # operazione esito messaggio
  local ora messaggio
  ora=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  messaggio=$(printf '%s' "$3" | tr -d '"\\' | tr '\n\r\t' '   ' | cut -c1-300)
  install -d -m 0750 -o haccp -g haccp "$STATO"
  printf '{"il":"%s","esito":"%s","messaggio":"%s"}\n' "$ora" "$2" "$messaggio" > "$STATO/$1.json.tmp"
  chmod 0644 "$STATO/$1.json.tmp"
  mv "$STATO/$1.json.tmp" "$STATO/$1.json"
  echo "[$ora] $1: $2 $messaggio"
}

# Il repository restic si inizializza alla prima esecuzione.
assicura_repository() {
  restic cat config >/dev/null 2>&1 || restic init
}
