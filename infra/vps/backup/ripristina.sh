#!/usr/bin/env bash
# F-091: ripristino reale (procedura in infra/README.md), come root sul VPS installato con
# installa.sh. Ferma api e worker, ricrea il database dal dump dello snapshot, sostituisce file
# caricati e ancore dell'audit, poi riavvia. I dati attuali vanno persi.
# Uso: CONFERMA=si ripristina.sh [snapshot=latest] [--con-configurazione]
#   --con-configurazione: rimette anche /etc/haccp/haccp.env del backup (nuovo VPS).
. "$(dirname "$0")/comune.sh"
SNAPSHOT=latest
CONFIGURAZIONE=no
for argomento in "$@"; do
  case "$argomento" in
    --con-configurazione) CONFIGURAZIONE=si ;;
    *) SNAPSHOT=$argomento ;;
  esac
done
DEST=/var/lib/haccp-backup/ripristino
printf 'Ripristino dello snapshot %s nel database "%s": i dati attuali saranno sostituiti.\n' \
  "$SNAPSHOT" "$DB_NOME"
if [ "${CONFERMA:-}" != si ]; then
  echo 'Per procedere: CONFERMA=si ripristina.sh …'
  exit 2
fi
# Se ci si ferma a metà si dice come proseguire.
alla_fine() {
  rm -rf "$DEST" || true
  if [ -e "$RIPRISTINO_IN_CORSO" ]; then avviso_ripristino; fi
}
trap 'exit 143' INT TERM
trap alla_fine EXIT
rm -rf "$DEST" && install -d -m 0700 "$DEST"
restic restore "$SNAPSHOT" --tag haccp --target "$DEST"
systemctl stop haccp-api.service haccp-worker.service
printf 'Ripristino iniziato il %s, snapshot %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$SNAPSHOT" \
  >> "$RIPRISTINO_IN_CORSO"
if [ "$CONFIGURAZIONE" = si ]; then
  install -m 0600 "$DEST/etc/haccp/haccp.env" /etc/haccp/haccp.env
fi
# Come lo crea haccp-migra (docs/05): proprietario app_owner, accesso solo ad app_user.
pg psql -q -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS $DB_NOME WITH (FORCE)" \
  -c "CREATE DATABASE $DB_NOME OWNER app_owner" \
  -c "REVOKE ALL ON DATABASE $DB_NOME FROM PUBLIC" \
  -c "GRANT CONNECT, TEMPORARY ON DATABASE $DB_NOME TO app_user"
# Con i proprietari e i permessi originali (ruoli app_owner/app_user già creati da haccp-migra).
pg pg_restore --exit-on-error -d "$DB_NOME" < "$DEST$CARTELLA_DUMP/database.dump"
for cartella in file ancore-audit; do
  rm -rf "/var/lib/haccp/$cartella"
  cp -a "$DEST/var/lib/haccp/$cartella" "/var/lib/haccp/$cartella"
  chown -R haccp:haccp "/var/lib/haccp/$cartella"
done
rm -f "$RIPRISTINO_IN_CORSO"
# Il riavvio passa da haccp-migra: un backup di una versione precedente si porta alla corrente.
systemctl start haccp-api.service haccp-worker.service
echo "Ripristino completato dallo snapshot $SNAPSHOT."
