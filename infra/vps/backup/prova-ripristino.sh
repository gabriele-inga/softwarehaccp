#!/usr/bin/env bash
# F-091: prova di ripristino (mensile): l'ultimo backup si ripristina in un database temporaneo
# e in una cartella temporanea, si controlla che sia leggibile e coerente, poi si elimina tutto.
# `--pulisci` (ExecStopPost dell'unità) elimina ciò che resta di una prova interrotta.
. "$(dirname "$0")/comune.sh"
DB_PROVA="${DB_NOME}_prova_ripristino"
DEST=/var/lib/haccp-backup/prova-ripristino

# Il dump passa a pg_restore sullo standard input: la cartella resta solo di root.
# Passi concatenati con && (dentro la condizione di `if` `set -e` non vale).
esegui() {
  passo 'lettura del backup' && rm -rf "$DEST" && install -d -m 0700 "$DEST" &&
    restic restore latest --tag haccp --target "$DEST" &&
    dump="$DEST$CARTELLA_DUMP/database.dump" &&
    test -s "$dump" &&
    # Nel database temporaneo entra solo il superutente.
    passo 'ripristino del database' &&
    pg psql -q -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS $DB_PROVA WITH (FORCE)" \
      -c "CREATE DATABASE $DB_PROVA CONNECTION LIMIT 0" \
      -c "REVOKE ALL ON DATABASE $DB_PROVA FROM PUBLIC" &&
    pg pg_restore --no-owner --no-privileges --exit-on-error -d "$DB_PROVA" < "$dump" &&
    # Controlli: migrazioni applicate, tabelle principali leggibili, ancore e file presenti.
    passo 'controlli sul contenuto' &&
    migrazioni=$(pg psql -At -v ON_ERROR_STOP=1 -d "$DB_PROVA" \
      -c 'select count(*) from drizzle.__drizzle_migrations') &&
    aziende=$(pg psql -At -v ON_ERROR_STOP=1 -d "$DB_PROVA" -c 'select count(*) from tenant') &&
    test "$migrazioni" -gt 0 &&
    test -d "$DEST/var/lib/haccp/file" &&
    test -d "$DEST/var/lib/haccp/ancore-audit" &&
    test -s "$DEST/etc/haccp/haccp.env" &&
    echo "migrazioni=$migrazioni aziende=$aziende file=$(find "$DEST/var/lib/haccp/file" -type f | wc -l)"
}

# Resta qualcosa? Se il database non risponde la risposta è sì.
resti() {
  [ -e "$DEST" ] || [ "$(pg psql -At -d postgres \
    -c "SELECT count(*) FROM pg_database WHERE datname = '$DB_PROVA'")" != 0 ]
}
# Riesce solo se alla fine non resta niente.
pulisci() {
  pg psql -q -d postgres -c "DROP DATABASE IF EXISTS $DB_PROVA WITH (FORCE)" >/dev/null || true
  rm -rf "$DEST" || true
  ! resti
}

if [ "${1:-}" = --pulisci ]; then
  resti || exit 0
  if pulisci; then
    scrivi_stato prova-ripristino errore 'prova interrotta'
  else
    scrivi_stato prova-ripristino errore 'non riuscito: pulizia dopo una prova interrotta'
  fi
  exit 1
fi

alla_fine() {
  local esito=$? messaggio='prova interrotta'
  pulisci || messaggio='non riuscito: pulizia dopo una prova interrotta'
  if [ "$esito" = 143 ]; then scrivi_stato prova-ripristino errore "$messaggio"; fi
}
trap 'exit 143' INT TERM
trap alla_fine EXIT
if uscita=$(esegui 2>&1); then
  printf '%s\n' "$uscita"
  if pulisci; then
    scrivi_stato prova-ripristino ok "$(printf '%s' "$uscita" | tail -1)"
  else
    scrivi_stato prova-ripristino errore 'non riuscito: pulizia dopo la prova'
    exit 1
  fi
else
  printf '%s\n' "$uscita" >&2
  scrivi_stato prova-ripristino errore "$(passo_fallito)"
  exit 1
fi
