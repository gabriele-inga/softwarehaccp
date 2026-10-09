#!/bin/sh
# F-091: pianificazione dei backup e della prova di ripristino (crond di busybox, ora del server).
set -eu
: "${BACKUP_ORARIO:=15 2 * * *}"
: "${PROVA_RIPRISTINO_ORARIO:=45 3 1 * *}"
mkdir -p /etc/crontabs
{
  echo "$BACKUP_ORARIO /opt/backup/backup.sh >> /proc/1/fd/1 2>> /proc/1/fd/2"
  echo "$PROVA_RIPRISTINO_ORARIO /opt/backup/prova-ripristino.sh >> /proc/1/fd/1 2>> /proc/1/fd/2"
} > /etc/crontabs/root
echo "Backup pianificati: \"$BACKUP_ORARIO\"; prova di ripristino: \"$PROVA_RIPRISTINO_ORARIO\"."
exec crond -f -l 8
