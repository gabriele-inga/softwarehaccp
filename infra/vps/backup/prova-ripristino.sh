#!/usr/bin/env bash
# F-091: prova di ripristino (mensile): l'ultimo backup si ripristina in un database temporaneo
# e in una cartella temporanea, si controlla che sia leggibile e coerente, poi si elimina tutto.
# `--pulisci` (ExecStopPost dell'unità) elimina ciò che resta di una prova interrotta.
. "$(dirname "$0")/comune.sh"
DB_PROVA="${DB_NOME}_prova_ripristino"
DEST=/var/lib/haccp-backup/prova-ripristino

# CRM (F-354): catena del registro integra e ultima ancora uguale alla sua riga. I backup di prima
# del CRM non hanno lo schema `crm` e restano validi.
controlla_crm() {
  local sql=(pg psql -At -v ON_ERROR_STOP=1 -d "$DB_PROVA") ancore ultima progressivo hash
  local presente catena trovato
  presente=$("${sql[@]}" -c "SELECT to_regclass('crm.registro') IS NOT NULL") || return 1
  [ "$presente" = t ] || return 0
  catena=$("${sql[@]}" -c \
    'SELECT count(*) FROM crm.registro_verifica() WHERE primo_anello_rotto IS NULL') || return 1
  [ "$catena" = 1 ] || { echo 'CRM: catena del registro non integra' >&2; return 1; }
  ancore="$DEST$COPIA_ANCORE_CRM/registro.jsonl"
  if [ ! -s "$ancore" ]; then
    trovato=$("${sql[@]}" -c \
      "SELECT count(*) FROM crm.registro WHERE azione = 'registro.ancorato'") || return 1
    [ "$trovato" = 0 ] || {
      echo 'CRM: mancano le ancore. Se la prima è nata durante il backup, basta rifarlo.' >&2
      return 1
    }
    return 0
  fi
  ultima=$(tail -n 1 "$ancore")
  [[ "$ultima" =~ \"progressivo\":([0-9]+) ]] || { echo 'CRM: ancora non leggibile' >&2; return 1; }
  progressivo=${BASH_REMATCH[1]}
  [[ "$ultima" =~ \"hash\":\"([0-9a-f]{64})\" ]] || { echo 'CRM: ancora non leggibile' >&2; return 1; }
  hash=${BASH_REMATCH[1]}
  trovato=$("${sql[@]}" -c "SELECT count(*) FROM crm.registro
    WHERE progressivo = $progressivo AND hash = '$hash'") || return 1
  [ "$trovato" = 1 ] || { echo 'CRM: il registro non corrisponde alla sua ancora' >&2; return 1; }
}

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
    passo 'controlli sul registro del CRM' && controlla_crm &&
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
