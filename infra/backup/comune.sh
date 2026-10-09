#!/bin/sh
# F-091: impostazioni e funzioni comuni agli script di backup.
set -eu
: "${RESTIC_REPOSITORY:?manca RESTIC_REPOSITORY (destinazione off-site del backup)}"
: "${RESTIC_PASSWORD:?manca RESTIC_PASSWORD (chiave di cifratura, da tenere separata)}"
: "${PGHOST:=postgres}"
: "${PGUSER:=haccp}"
: "${PGPASSWORD:?manca PGPASSWORD}"
: "${DB_NOME:=haccp}"
export PGHOST PGUSER PGPASSWORD
SORGENTI="/sorgenti/storage /sorgenti/ancore"

# Esito di un'operazione (`backup` o `prova-ripristino`) in /stato/<operazione>.json, letto dal
# worker per l'allarme `backup.fallito`. Messaggio senza virgolette né caratteri di controllo.
scrivi_stato() { # operazione esito messaggio
  ora=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  messaggio=$(printf '%s' "$3" | tr -d '"\\' | tr '\n\r\t' '   ' | cut -c1-300)
  printf '{"il":"%s","esito":"%s","messaggio":"%s"}\n' "$ora" "$2" "$messaggio" > "/stato/$1.json.tmp"
  mv "/stato/$1.json.tmp" "/stato/$1.json"
  echo "[$ora] $1: $2 $messaggio"
}

# Il repository restic si inizializza alla prima esecuzione.
assicura_repository() {
  restic cat config >/dev/null 2>&1 || restic init
}
