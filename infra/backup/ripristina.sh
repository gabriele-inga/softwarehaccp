#!/bin/sh
# F-091: ripristino reale (procedura in infra/README.md). Ferma prima api e worker.
# Uso: ripristina.sh [snapshot=latest] [cartella file=/ripristino]
#   - ricrea il database $DB_NOME dal dump dello snapshot (i dati attuali vanno persi);
#   - estrae file dello storage e ancore in <cartella file> (da copiare nei volumi).
. /opt/backup/comune.sh
SNAPSHOT="${1:-latest}"
DESTINAZIONE="${2:-/ripristino}"
printf 'Ripristino dello snapshot %s nel database "%s": i dati attuali saranno sostituiti.\n' \
  "$SNAPSHOT" "$DB_NOME"
if [ "${CONFERMA:-}" != si ]; then
  echo 'Per procedere: CONFERMA=si ripristina.sh …'
  exit 2
fi
rm -rf /tmp/ripristino && mkdir -p /tmp/ripristino "$DESTINAZIONE"
restic restore "$SNAPSHOT" --tag haccp --target /tmp/ripristino
# Come lo crea `db:migrate` (docs/05): proprietario app_owner, accesso solo ad app_user.
psql -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS $DB_NOME WITH (FORCE)" \
  -c "CREATE DATABASE $DB_NOME OWNER app_owner" \
  -c "REVOKE ALL ON DATABASE $DB_NOME FROM PUBLIC" \
  -c "GRANT CONNECT, TEMPORARY ON DATABASE $DB_NOME TO app_user"
# Con i proprietari e i permessi originali (ruoli app_owner/app_user già creati da migrate).
pg_restore --exit-on-error -d "$DB_NOME" /tmp/ripristino/tmp/backup/database.dump
cp -a /tmp/ripristino/sorgenti/. "$DESTINAZIONE/"
rm -rf /tmp/ripristino
echo "Database ripristinato; file in $DESTINAZIONE (storage/ e ancore/). Riavvia lo stack."
