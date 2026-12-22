#!/usr/bin/env bash
# F-333: prova da zero dell'installazione su una macchina Ubuntu 24.04 pulita e usa e getta (il
# runner della CI): installa.sh, controlli sull'app attraverso Caddy, poi un secondo giro di
# installa.sh come aggiornamento, che aggiunge il CRM interno (F-354), e un terzo senza opzioni.
# Modifica il sistema: non lanciarla su un server vero.
# Uso: sudo infra/vps/prova.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo 'Lancia la prova come root (sudo).' >&2; exit 1; }
QUI=$(cd "$(dirname "$0")" && pwd)
export URL_PUBBLICO=http://localhost
# Al primo giro nessun server SMTP: le email restano in coda. Per il CRM c'è un ricevitore finto.
export SMTP_URL=smtp://127.0.0.1:2525
export EMAIL_MITTENTE='veloCCP <noreply@localhost>'
export OPERATORE_EMAIL=operatore@esempio.it
# Repository dei backup in una cartella locale (in produzione: off-site, F-091).
export RESTIC_REPOSITORY=/var/backups/haccp-prova
BASE=http://localhost
BACKUP=/opt/haccp/corrente/backup
# Argomenti di tutti i processi, ognuno una volta, fino alla fine del secondo giro: non devono
# contenere segreti.
ARGOMENTI=$(mktemp)
while :; do ps -ewwo args=; sleep 0.02; done > >(awk '!visti[$0]++' > "$ARGOMENTI") &
SPIA=$!
trap 'kill $SPIA 2>/dev/null || true; rm -f "$ARGOMENTI"' EXIT

echo '=== installazione'
"$QUI/installa.sh"

echo '--- /ready e /api/v1/ping attraverso Caddy'
curl -fsS "$BASE/ready" && echo
# F-092: `/ready` controlla anche il battito del worker.
curl -fsS "$BASE/ready" | grep -q '"worker":"ok"'
curl -fsS "$BASE/api/v1/ping" && echo
echo '--- PWA e header di sicurezza'
curl -fsSI "$BASE/" | grep -i '^content-security-policy:'
curl -fsS "$BASE/qualsiasi/rotta" | grep -q '<div id="root">'
echo '--- PostgreSQL e api ascoltano solo su 127.0.0.1 / ::1'
esposte=$(ss -ltnH | awk '{print $4}' | grep -E ':(5432|3000)$' | grep -vE '^(127\.0\.0\.1|\[::1\]):' || true)
test -z "$esposte" || { echo "porte esposte all'esterno: $esposte"; exit 1; }
if [ "${HACCP_FIREWALL:-si}" != no ]; then
  echo '--- firewall: in ingresso solo SSH, 80 e 443 (F-093)'
  ufw status | grep -q '^Status: active'
  aperte=$(ufw status verbose | awk '/ALLOW/ {print $1}' | sort -u | tr '\n' ' ')
  test "$aperte" = '22/tcp 443/tcp 443/udp 80/tcp ' || { echo "regole inattese: $aperte"; exit 1; }
  ufw status verbose | grep -q 'deny (incoming)'
fi
echo '--- configurazione e file solo per i servizi'
test "$(stat -c %a /etc/haccp/haccp.env)" = 600
test "$(stat -c %a /etc/haccp/migra.env)" = 600
test "$(stat -c %a /etc/haccp/backup.env)" = 600
test "$(stat -c %U:%a /var/lib/haccp/file)" = haccp:750

COOKIE=$(mktemp)
trap 'kill $SPIA 2>/dev/null || true; rm -f "$COOKIE" "$ARGOMENTI"' EXIT
json() { node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const v=JSON.parse(d);console.log(eval('v'+process.argv[1]))})" "$1"; }
chiama() { # metodo percorso [corpo]
  curl -sS --fail-with-body -b "$COOKIE" -c "$COOKIE" -X "$1" "$BASE/api/v1$2" -H 'X-Requested-With: haccp' \
    -H "Origin: $BASE" ${3:+-H 'content-type: application/json' --data "$3"}
}
# Con `! comando` la prova non si fermerebbe: `non` esce se il comando riesce.
non() { # comando…
  if "$@" >/dev/null 2>&1; then echo "non doveva riuscire: $*" >&2; exit 1; fi
}
echo '--- senza --crm: nessun servizio, utente o file del CRM; i suoi ruoli non hanno accesso'
test ! -e /etc/systemd/system/haccp-crm.service
test ! -e /etc/haccp/crm.env
test ! -e /opt/haccp/corrente/crm
non id haccp-crm
sql() { runuser -u postgres -- psql -At -v ON_ERROR_STOP=1 -d "${DB:-haccp}" -c "$1"; }
test "$(sql "SELECT count(*) FROM pg_roles WHERE rolname LIKE 'crm\\_%' AND NOT rolcanlogin")" = 4

echo '--- file: caricamento e scaricamento con URL firmati, salvati su disco'
chiama POST /auth/registrazione '{"email":"prova@esempio.it","password":"una-password-di-prova-lunga","nome":"Prova"}' >/dev/null
T=$(chiama POST /tenant '{"ragioneSociale":"Prova VPS"}' | json .id)
CONTENUTO='%PDF-1.7 prova vps'
SHA=$(printf '%s' "$CONTENUTO" | sha256sum | cut -d' ' -f1)
RISPOSTA=$(chiama POST "/t/$T/file/upload-url" "{\"nome\":\"prova.pdf\",\"mime\":\"application/pdf\",\"dimensione\":${#CONTENUTO},\"sha256\":\"$SHA\",\"funzionalita\":\"documenti\",\"sedeId\":null}")
URL=$(printf '%s' "$RISPOSTA" | json .url)
ID=$(printf '%s' "$RISPOSTA" | json .fileId)
case "$URL" in "$BASE"/api/v1/file-locali/*) ;; *) echo "URL di caricamento inatteso: $URL"; exit 1 ;; esac
printf '%s' "$CONTENUTO" | curl -sS --fail-with-body -X PUT "$URL" -H 'content-type: application/pdf' \
  --data-binary @- >/dev/null
chiama POST "/t/$T/file/$ID/conferma" >/dev/null
SCARICA=$(chiama GET "/t/$T/file/$ID/download" | json .url)
test "$(curl -fsS "$SCARICA")" = "$CONTENUTO"
test -n "$(find /var/lib/haccp/file -type f -path "*$ID*" | head -1)"
echo '--- PDF di prova generato dal worker con Chromium e scaricato'
genera_pdf() {
  local exp stato pdf
  exp=$(chiama POST "/t/$T/export" '{"tipo":"prova"}' | json .id)
  for _ in $(seq 1 60); do
    stato=$(chiama GET "/t/$T/export/$exp" | json .stato)
    [ "$stato" = completato ] || [ "$stato" = errore ] && break
    sleep 2
  done
  [ "$stato" = completato ] ||
    { echo "export in stato: $stato"; journalctl -u haccp-worker -n 40 --no-pager; exit 1; }
  pdf=$(mktemp)
  curl -fsS -o "$pdf" "$(chiama GET "/t/$T/export/$exp" | json .url)"
  test "$(head -c 5 "$pdf")" = '%PDF-'
  rm -f "$pdf"
}
genera_pdf

echo '--- backup, prova di ripristino e ripristino reale (F-091)'
"$BACKUP/backup.sh" >/dev/null
grep -q '"esito":"ok"' /var/lib/haccp/stato-backup/backup.json
"$BACKUP/prova-ripristino.sh"
grep -q '"esito":"ok"' /var/lib/haccp/stato-backup/prova-ripristino.json
# Il worker (utente haccp) legge gli esiti per l'allarme `backup.fallito`.
runuser -u haccp -- cat /var/lib/haccp/stato-backup/backup.json >/dev/null
# Un'azienda creata dopo il backup sparisce col ripristino; il file caricato prima resta.
chiama POST /tenant '{"ragioneSociale":"Dopo il backup"}' >/dev/null
test "$(chiama GET /me | json .membership.length)" = 2
CONFERMA=si "$BACKUP/ripristina.sh" >/dev/null
for _ in $(seq 1 60); do curl -fsS "$BASE/ready" >/dev/null 2>&1 && break; sleep 2; done
test "$(chiama GET /me | json .membership.length)" = 1
test "$(curl -fsS "$(chiama GET "/t/$T/file/$ID/download" | json .url)")" = "$CONTENUTO"
# Senza CRM non c'è niente da mettere da parte.
copie() { compgen -G '/var/lib/haccp-backup/crm-prima-del-ripristino-*' || true; }
test -z "$(copie)"

echo '=== aggiornamento (secondo giro) che aggiunge il CRM: dati e file restano'
restano_i_dati() {
  test "$(chiama GET /me | json .membership.length)" = 1
  test "$(chiama GET "/t/$T/file/$ID" | json .nome)" = prova.pdf
  test "$(curl -fsS "$(chiama GET "/t/$T/file/$ID/download" | json .url)")" = "$CONTENUTO"
}
# Ricevitore SMTP finto: salva in un file tutto ciò che riceve.
POSTA=$(mktemp)
node -e '
const { appendFileSync } = require("node:fs");
require("node:net").createServer((s) => {
  let dati = false;
  s.write("220 prova\r\n");
  s.on("error", () => {});
  s.on("data", (d) => {
    const t = d.toString();
    appendFileSync(process.argv[1], t);
    if (dati) {
      if (/(^|\r\n)\.\r\n$/.test(t)) { dati = false; s.write("250 ok\r\n"); }
      return;
    }
    for (const r of t.split("\r\n").filter(Boolean)) {
      if (/^DATA/i.test(r)) { dati = true; s.write("354 ok\r\n"); }
      else if (/^QUIT/i.test(r)) s.end("221 ok\r\n");
      else s.write("250 ok\r\n");
    }
  });
}).listen(2525, "127.0.0.1");
' "$POSTA" &
POSTINO=$!
trap 'kill $POSTINO $SPIA 2>/dev/null || true; rm -f "$COOKIE" "$POSTA" "$ARGOMENTI"' EXIT
aspetta() { # secondi comando…
  local n=$1
  shift
  for _ in $(seq 1 "$n"); do "$@" && return 0; sleep 1; done
  echo "scaduto: $*" >&2
  return 1
}

# Chiave di chi amministra: con questa le password SSH si disattivano.
install -d -m 0700 /root/.ssh
CHIAVE=$(mktemp -u)
ssh-keygen -q -t ed25519 -N '' -f "$CHIAVE"
cat "$CHIAVE.pub" >> /root/.ssh/authorized_keys
PRIMO=$(readlink -f /opt/haccp/corrente)
CRM_AVVISI_EMAIL=titolare@example.com "$QUI/installa.sh" --crm
kill "$SPIA"
test "$(readlink -f /opt/haccp/corrente)" != "$PRIMO"
restano_i_dati
genera_pdf

echo '--- CRM: solo su indirizzo locale, non passa da Caddy'
valore() { sed -n "s/^$2=//p" "/etc/haccp/$1"; }
CRM=http://127.0.0.1:3200
HOST_CRM='Host: crm.localhost:3200'
stato_http() { curl -s -o /dev/null -w '%{http_code}' "$@" || true; }
crm_risponde() { [ "$(stato_http -H "$HOST_CRM" "$CRM/api/sessione")" = 401 ]; }
crm_risponde
test -n "$(ss -ltnH | awk '{print $4}' | grep -E ':3200$')"
test -z "$(ss -ltnH | awk '{print $4}' | grep -E ':3200$' | grep -vE '^(127\.0\.0\.1|\[::1\]):' || true)"
test "$(stato_http -X POST -H "$HOST_CRM" -H 'content-type: application/json' --data '{}' "$CRM/api/sessione/rinnova")" = 403
test "$(stato_http -H 'Host: altro.example.com' "$CRM/api/sessione")" = 400
curl -fsS -H "$HOST_CRM" "$CRM/" | grep -q '<div id="root">'
curl -sSI -H "$HOST_CRM" "$CRM/" | grep -qi '^content-security-policy:'
# Attraverso Caddy risponde sempre il programma, anche con il nome del CRM.
test "$(stato_http "$BASE/api/sessione")" = 404
test "$(stato_http -H "$HOST_CRM" "$BASE/api/sessione")" != 401
non grep -Ei 'crm|3200' /etc/caddy/Caddyfile
if [ "${HACCP_FIREWALL:-si}" != no ]; then
  test "$(ufw status verbose | awk '/ALLOW/ {print $1}' | sort -u | tr '\n' ' ')" = "$aperte"
fi

echo '--- CRM: utenti, file e protezioni'
nega() { # utente file
  ! runuser -u "$1" -- cat "$2" >/dev/null 2>&1 || { echo "$1 legge $2"; exit 1; }
}
for f in crm.env crm-ops.env; do
  test "$(stat -c %U:%a "/etc/haccp/$f")" = root:600
  for u in haccp haccp-crm haccp-crm-ops; do nega "$u" "/etc/haccp/$f"; done
done
for f in haccp.env migra.env backup.env; do
  for u in haccp-crm haccp-crm-ops; do nega "$u" "/etc/haccp/$f"; done
done
proprieta() { systemctl show haccp-crm.service -p "$1" --value; }
test "$(proprieta User)" = haccp-crm
test "$(proprieta NoNewPrivileges)" = yes
test "$(proprieta ProtectSystem)" = strict
test "$(proprieta ProtectHome)" = yes
test "$(proprieta PrivateTmp)" = yes
test "$(proprieta PrivateDevices)" = yes
test -z "$(proprieta CapabilityBoundingSet)"
timedatectl show -p NTP --value | grep -qx yes

test -e /etc/ssh/sshd_config.d/10-haccp.conf
REGOLE=$(sshd -T -C user=root,host=localhost,addr=127.0.0.1)
grep -qx 'passwordauthentication no' <<< "$REGOLE"

echo '--- CRM: il gruppo del tunnel SSH apre solo quello'
useradd --system --shell /usr/sbin/nologin --groups haccp-crm-tunnel prova-tunnel
REGOLE=$(sshd -T -C user=prova-tunnel,host=localhost,addr=127.0.0.1)
for regola in 'allowtcpforwarding local' 'allowstreamlocalforwarding no' 'permitopen 127.0.0.1:3200' \
  'permittty no' 'x11forwarding no' 'allowagentforwarding no' \
  'forcecommand /usr/sbin/nologin'; do
  grep -qx "$regola" <<< "$REGOLE" || { echo "manca: $regola"; exit 1; }
done
userdel prova-tunnel
REGOLE=$(sshd -T -C user=root,host=localhost,addr=127.0.0.1)
grep -qx 'permittty yes' <<< "$REGOLE"

echo '--- i segreti non passano dagli argomenti dei processi'
SEGRETI=$(mktemp)
parola() { valore "$1" "$2" | cut -d: -f3 | cut -d@ -f1; }
# La spia chiude il file quando la lettura finisce.
sleep 2
for v in "$(parola migra.env DATABASE_ADMIN_URL)" "$(parola haccp.env DATABASE_URL)" \
  "$(valore haccp.env AUTH_SECRET)" "$(valore backup.env RESTIC_PASSWORD)" \
  "$(valore crm.env CRM_SEGRETO)" "$(valore crm.env CRM_CHIAVE_SEGRETI)" \
  "$(parola crm.env CRM_DATABASE_URL)" "$(parola crm-ops.env CRM_OPS_DATABASE_URL)"; do
  test "${#v}" -ge 32
  printf '%s\n' "$v" >> "$SEGRETI"
done
# Ha visto davvero l'installazione.
grep -q 'installa.sh' "$ARGOMENTI"
non grep -F -f "$SEGRETI" "$ARGOMENTI"
rm -f "$SEGRETI"

echo '--- CRM: permessi nel database'
come() { # indirizzo sql
  psql "$1" -At -v ON_ERROR_STOP=1 -c "$2" 2>&1
}
negato() { # indirizzo sql
  local r
  if r=$(come "$1" "$2"); then echo "permesso inatteso: $2"; exit 1; fi
  printf '%s' "$r" | grep -q 'permission denied' || { echo "errore inatteso: $r"; exit 1; }
}
DB_APP=$(valore haccp.env DATABASE_URL)
DB_CRM=$(valore crm.env CRM_DATABASE_URL)
DB_OPS=$(valore crm-ops.env CRM_OPS_DATABASE_URL)
permessi_crm() {
  come "$DB_CRM" 'SELECT count(*) FROM crm.operatore' >/dev/null
  come "$DB_CRM" 'SELECT count(*) FROM crm_lettura.aziende()' >/dev/null
  come "$DB_OPS" 'SELECT count(*) FROM crm.operatore' >/dev/null
  negato "$DB_CRM" 'SELECT count(*) FROM public.tenant'
  negato "$DB_CRM" "INSERT INTO crm.operatore (email, nome) VALUES ('x@example.com', 'x')"
  negato "$DB_OPS" 'SELECT count(*) FROM crm_lettura.aziende()'
  negato "$DB_APP" 'SELECT count(*) FROM crm.operatore'
  negato "$DB_APP" 'SELECT count(*) FROM crm_lettura.aziende()'
}
permessi_crm

echo '--- CRM: comandi'
# Senza terminale un comando che stampa un collegamento si rifiuta.
non haccp-crm-comando operatore-crea --nome Prova --email prova-crm@example.com </dev/null
non haccp-crm-comando inventato </dev/null
# L'uscita contiene il collegamento: non si stampa mai.
USCITA=$({ sleep 5; echo CONFERMA; sleep 10; } |
  script -qec 'haccp-crm-comando operatore-crea --nome ProvaJournal --email prova-crm@example.com' /dev/null) ||
  { echo 'operatore-crea non riuscito' >&2; exit 1; }
case "$USCITA" in
  *http://crm.localhost:3200/*) ;;
  *) echo 'operatore-crea non ha stampato il collegamento' >&2; exit 1 ;;
esac
unset USCITA
test "$(sql "SELECT count(*) FROM crm.operatore WHERE email = 'prova-crm@example.com'")" = 1
test "$(sql "SELECT count(*) FROM crm.registro WHERE attore = 'comando'")" -ge 1
journalctl --sync
DIARIO=$(mktemp)
journalctl _PID=1 --no-pager > "$DIARIO"
grep -q 'comando del CRM: operatore-crea' "$DIARIO"
non grep -E 'prova-crm@example\.com|ProvaJournal' "$DIARIO"
journalctl --no-pager > "$DIARIO"
non grep 'http://crm.localhost:3200/.' "$DIARIO"
rm -f "$DIARIO"
haccp-crm-comando riepiloghi-ricalcola </dev/null
ANCORE=/var/lib/haccp-crm/ancore
aspetta 60 test -s "$ANCORE/registro.jsonl"
haccp-crm-comando registro-verifica </dev/null
test "$(stat -c %U:%G:%a "$ANCORE")" = haccp-crm:haccp-crm-ops:2750
test "$(stat -c %U:%G:%a "$ANCORE/registro.jsonl")" = haccp-crm:haccp-crm-ops:640
runuser -u haccp-crm-ops -- cat "$ANCORE/registro.jsonl" >/dev/null
non runuser -u haccp-crm-ops -- sh -c "echo x >> $ANCORE/registro.jsonl"
non runuser -u haccp-crm-ops -- touch "$ANCORE/altro"
nega haccp "$ANCORE/registro.jsonl"

echo '--- CRM: con le protezioni del servizio le email di avviso partono'
systemctl stop haccp-crm.service
cp -p "$ANCORE/registro.jsonl" /root/registro.jsonl.prova
sed -i 's/"hash":"[0-9a-f]*"/"hash":"'"$(printf '0%.0s' {1..64})"'"/' "$ANCORE/registro.jsonl"
esito=0
haccp-crm-comando registro-verifica </dev/null || esito=$?
test "$esito" = 3
: > "$POSTA"
systemctl start haccp-crm.service
aspetta 60 grep -q 'titolare@example.com' "$POSTA"
systemctl stop haccp-crm.service
install -m 0640 -o haccp-crm -g haccp-crm-ops /root/registro.jsonl.prova "$ANCORE/registro.jsonl"
rm -f /root/registro.jsonl.prova
systemctl start haccp-crm.service
aspetta 60 crm_risponde

echo '--- CRM: fermarlo non ferma il programma'
systemctl stop haccp-crm.service
for u in haccp-api haccp-worker; do systemctl is-active "$u.service"; done
curl -fsS "$BASE/ready" >/dev/null
systemctl start haccp-crm.service
aspetta 60 crm_risponde

echo '--- CRM: backup senza i suoi file di ambiente'
"$BACKUP/backup.sh" >/dev/null
# Il primo backup era senza le ancore del CRM: la conservazione li conta insieme (uno al giorno).
QUANTI=$(set -a; . /etc/haccp/backup.env; set +a; restic snapshots --json | json .length)
test "$QUANTI" = 1
ELENCO=$(set -a; . /etc/haccp/backup.env; set +a; restic ls latest)
grep -q '/ancore-crm/registro.jsonl$' <<< "$ELENCO"
non grep -E 'crm(-ops)?\.env' <<< "$ELENCO"

echo '--- backup: gli altri utenti non ricevono le sue impostazioni'
for u in haccp-crm postgres; do
  AMBIENTE=$(bash -c '. "$1/comune.sh"; come "$2" env' - "$BACKUP" "$u")
  grep -q '^PATH=' <<< "$AMBIENTE"
  if grep -qE 'RESTIC_|AWS_' <<< "$AMBIENTE"; then echo "impostazioni passate a $u"; exit 1; fi
done
unset AMBIENTE

echo '--- CRM: ancore che non sono un file normale o troppo grandi: il backup fallisce'
ancore_non_valide() { # comando che le prepara
  mv "$ANCORE/registro.jsonl" "$ANCORE/registro.prova"
  "$@"
  non timeout 120 "$BACKUP/backup.sh"
  grep -q '"messaggio":"non riuscito: copia delle ancore del CRM"' /var/lib/haccp/stato-backup/backup.json
  rm "$ANCORE/registro.jsonl"
  mv "$ANCORE/registro.prova" "$ANCORE/registro.jsonl"
}
# A CRM fermo, perché non scriva intanto un'ancora.
systemctl stop haccp-crm.service
ancore_non_valide ln -s /inesistente "$ANCORE/registro.jsonl"
ancore_non_valide mkfifo "$ANCORE/registro.jsonl"
ancore_non_valide truncate -s 21M "$ANCORE/registro.jsonl"
systemctl start haccp-crm.service
aspetta 60 crm_risponde
"$BACKUP/backup.sh" >/dev/null

echo '--- prova di ripristino: nel database temporaneo non entra nessun servizio'
DB_TEMPORANEO=haccp_prova_ripristino
TENTATIVI=$(mktemp)
while :; do
  for u in "$DB_APP" "$DB_CRM" "$DB_OPS"; do
    psql "${u%/*}/$DB_TEMPORANEO" -Atc "SELECT 'ENTRATO'" >> "$TENTATIVI" 2>&1 || true
  done
done &
SPIA=$!
"$BACKUP/prova-ripristino.sh"
kill "$SPIA"
non grep ENTRATO "$TENTATIVI"
grep -qE 'permission denied|too many connections' "$TENTATIVI"
rm -f "$TENTATIVI"
grep -q '"esito":"ok"' /var/lib/haccp/stato-backup/prova-ripristino.json
echo '--- prova di ripristino interrotta: non resta niente'
resta_il_temporaneo() { [ "$(DB=postgres sql "SELECT count(*) FROM pg_database WHERE datname = '$DB_TEMPORANEO'")" = 1 ]; }
systemctl start --no-block haccp-prova-ripristino.service
for _ in $(seq 1 600); do resta_il_temporaneo && break; sleep 0.05; done
systemctl stop haccp-prova-ripristino.service || true
non resta_il_temporaneo
test ! -e /var/lib/haccp-backup/prova-ripristino
grep -q '"esito":"errore"' /var/lib/haccp/stato-backup/prova-ripristino.json
"$BACKUP/prova-ripristino.sh" >/dev/null

timer_accesi() { for u in haccp-backup haccp-prova-ripristino; do systemctl is-active "$u.timer"; done; }
programma_pronto() { curl -fsS "$BASE/ready" >/dev/null 2>&1; }
echo '--- ripristino mentre gira un backup: si rifiuta'
install -d /run/systemd/system/haccp-backup.service.d
printf '[Service]\nExecStartPre=/usr/bin/sleep 300\n' > /run/systemd/system/haccp-backup.service.d/prova.conf
systemctl daemon-reload
systemctl start --no-block haccp-backup.service
backup_in_corso() { [ "$(systemctl show haccp-backup.service -p ActiveState --value)" = activating ]; }
aspetta 30 backup_in_corso
non env CONFERMA=si "$BACKUP/ripristina.sh"
backup_in_corso
timer_accesi
test ! -e /etc/haccp/crm-fermo
crm_risponde
systemctl stop haccp-backup.service || true
rm -r /run/systemd/system/haccp-backup.service.d
systemctl daemon-reload

echo '--- ripristino con il registro illeggibile e senza seconda conferma: non cambia niente'
senza_registro() {
  sql 'ALTER TABLE crm.registro RENAME TO registro_prova' >/dev/null
  non env CONFERMA=si "$BACKUP/ripristina.sh" </dev/null
  sql 'ALTER TABLE crm.registro_prova RENAME TO registro' >/dev/null
  aspetta 120 programma_pronto
  timer_accesi
  restano_i_dati
  test ! -e /var/lib/haccp-backup/ripristino
}
senza_registro
test -z "$(copie)"
test ! -e /etc/haccp/crm-fermo
aspetta 60 crm_risponde

echo '--- ripristino con un ruolo mancante: si ferma e non cambia niente'
DB=postgres sql 'ALTER ROLE crm_scrittore RENAME TO crm_scrittore_prova' >/dev/null
non env CONFERMA=si "$BACKUP/ripristina.sh"
timer_accesi
DB=postgres sql 'ALTER ROLE crm_scrittore_prova RENAME TO crm_scrittore' >/dev/null
test ! -e /etc/haccp/crm-fermo
crm_risponde
restano_i_dati

echo '--- ripristino: il CRM resta fermo, anche dopo un avvio e un aggiornamento'
CONFERMA=si "$BACKUP/ripristina.sh" >/dev/null
for _ in $(seq 1 60); do curl -fsS "$BASE/ready" >/dev/null 2>&1 && break; sleep 2; done
restano_i_dati
crm_fermo() {
  test -e /etc/haccp/crm-fermo
  test "$(systemctl is-active haccp-crm.service || true)" = inactive
}
crm_fermo
# Statistiche rifatte dallo script: `last_analyze` non conta quelle automatiche.
test "$(sql "SELECT count(*) FROM pg_stat_user_tables WHERE last_analyze IS NOT NULL
  AND (schemaname, relname) IN (('public', 'tenant'), ('crm', 'registro'))")" = 2
systemctl start haccp-crm.service
crm_fermo
DA_PARTE=$(copie | tail -n 1)
grep -q 'prova-crm@example.com' "$DA_PARTE/operatori.tsv"
test "$(wc -l < "$DA_PARTE/registro.tsv")" -gt 1
non grep -r 'argon2id' "$DA_PARTE"
timer_accesi
test -s "$DA_PARTE/ancore/registro.jsonl"
for f in registro.tsv operatori.tsv ancore/registro.jsonl; do nega haccp-crm "$DA_PARTE/$f"; done
permessi_crm
haccp-crm-comando registro-verifica </dev/null

echo '--- con il blocco già presente: una rinuncia lo lascia, un secondo ripristino fa un’altra copia'
senza_registro
crm_fermo
test "$(copie)" = "$DA_PARTE"
IMPRONTA=$(sha256sum "$DA_PARTE/registro.tsv")
CONFERMA=si "$BACKUP/ripristina.sh" >/dev/null
aspetta 120 programma_pronto
crm_fermo
test "$(copie | wc -l)" = 2
test -s "$(copie | tail -n 1)/registro.tsv"
test "$(sha256sum "$DA_PARTE/registro.tsv")" = "$IMPRONTA"

echo '--- ripristino fallito a database sostituito: niente backup finché non finisce bene'
# Uno schema già presente nel modello fa fallire pg_restore dopo la creazione del database.
DB=template1 sql 'CREATE SCHEMA crm' >/dev/null
non env CONFERMA=si "$BACKUP/ripristina.sh"
DB=template1 sql 'DROP SCHEMA crm' >/dev/null
for u in haccp-backup haccp-prova-ripristino; do non systemctl is-active "$u.timer"; done
test ! -e /var/lib/haccp-backup/ripristino
non "$BACKUP/backup.sh"
grep -q '"esito":"errore"' /var/lib/haccp/stato-backup/backup.json
crm_fermo
# Come a un riavvio del server: nessun servizio parte. Per il CRM si prova senza l'altro blocco.
mv /etc/haccp/crm-fermo /root/crm-fermo.prova
for u in haccp-migra haccp-api haccp-worker haccp-crm; do
  systemctl start "$u.service" || true
  test "$(systemctl show "$u.service" -p ConditionResult --value)" = no
  test "$(systemctl is-active "$u.service" || true)" = inactive
done
mv /root/crm-fermo.prova /etc/haccp/crm-fermo
RILASCI=$(ls /opt/haccp/rilasci)
non "$QUI/installa.sh"
test "$(ls /opt/haccp/rilasci)" = "$RILASCI"
CONFERMA=si "$BACKUP/ripristina.sh" >/dev/null
aspetta 120 programma_pronto
test ! -e /var/lib/haccp-backup/ripristino-in-corso
timer_accesi
restano_i_dati
crm_fermo
haccp-crm-comando registro-verifica </dev/null
"$BACKUP/backup.sh" >/dev/null

echo '--- installazione con un indirizzo del CRM non valido: il programma resta acceso'
cp -p /etc/haccp/crm.env /root/crm.env.prova
sed -i 's/^CRM_DATABASE_URL=.*/CRM_DATABASE_URL=non-valido/' /etc/haccp/crm.env
AVVIO=$(systemctl show haccp-api.service -p ActiveEnterTimestampMonotonic --value)
non "$QUI/installa.sh"
test "$(systemctl show haccp-api.service -p ActiveEnterTimestampMonotonic --value)" = "$AVVIO"
mv /root/crm.env.prova /etc/haccp/crm.env
restano_i_dati

echo '=== terzo giro, senza opzioni: il CRM si aggiorna da sé, segreti invariati'
PRIMO=$(readlink -f /opt/haccp/corrente)
IMPRONTE=$(sha256sum /etc/haccp/crm.env /etc/haccp/crm-ops.env)
# Resta solo la chiave di un utente del tunnel: le password SSH non si disattivano.
CHIAVI=()
for f in /root/.ssh/authorized_keys /home/*/.ssh/authorized_keys; do
  if [ -e "$f" ]; then mv "$f" "$f.prova"; CHIAVI+=("$f"); fi
done
rm /etc/ssh/sshd_config.d/10-haccp.conf
useradd --create-home --shell /usr/sbin/nologin --groups haccp-crm-tunnel prova-tunnel
install -d -m 0700 -o prova-tunnel -g prova-tunnel /home/prova-tunnel/.ssh
install -m 0600 -o prova-tunnel -g prova-tunnel "$CHIAVE.pub" /home/prova-tunnel/.ssh/authorized_keys
"$QUI/installa.sh"
test ! -e /etc/ssh/sshd_config.d/10-haccp.conf
userdel --remove prova-tunnel
for f in "${CHIAVI[@]}"; do mv "$f.prova" "$f"; done
rm -f "$CHIAVE" "$CHIAVE.pub"
test "$(readlink -f /opt/haccp/corrente)" != "$PRIMO"
test "$(sha256sum /etc/haccp/crm.env /etc/haccp/crm-ops.env)" = "$IMPRONTE"
test -s /opt/haccp/corrente/crm/dist/web/index.html
restano_i_dati
crm_fermo
rm /etc/haccp/crm-fermo
systemctl start haccp-crm.service
aspetta 60 crm_risponde
haccp-crm-comando registro-verifica </dev/null
echo 'Prova di installazione superata.'
