#!/usr/bin/env bash
# F-333: installazione e aggiornamento di produzione su un VPS Ubuntu 24.04, senza container.
# Si lancia come root da una copia del repository alla versione da installare:
#   sudo infra/vps/installa.sh [--antivirus] [--senza-firewall]
# Prima installazione: crea /etc/haccp/haccp.env con i segreti casuali; se restano valori
# DA_COMPILARE si ferma prima di avviare i servizi (compilali e rilancia). Le variabili
# URL_PUBBLICO, SMTP_URL, EMAIL_MITTENTE e OPERATORE_EMAIL, se presenti nell'ambiente, li
# compilano subito; RESTIC_REPOSITORY e AWS_* fanno lo stesso con /etc/haccp/backup.env (F-091).
# Ogni esecuzione successiva è un aggiornamento: costruisce un nuovo rilascio in
# /opt/haccp/rilasci/, applica le migrazioni, riavvia api e worker e tiene gli ultimi 3 rilasci.
# Firewall (F-093): entrano solo SSH, 80 e 443; `--senza-firewall` solo se lo fa già il
# fornitore del VPS. Guida: infra/README.md.
set -euo pipefail

ANTIVIRUS=no
FIREWALL=${HACCP_FIREWALL:-si}
for argomento in "$@"; do
  case "$argomento" in
    --antivirus) ANTIVIRUS=si ;;
    --senza-firewall) FIREWALL=no ;;
    *)
      echo "Argomento sconosciuto: $argomento (uso: installa.sh [--antivirus] [--senza-firewall])" >&2
      exit 2
      ;;
  esac
done
[ "$(id -u)" = 0 ] || { echo 'Lancia lo script come root (sudo).' >&2; exit 1; }
. /etc/os-release
[ "${ID:-}" = ubuntu ] && [ "${VERSION_ID:-}" = 24.04 ] ||
  echo "Attenzione: provato solo su Ubuntu 24.04 (qui: ${PRETTY_NAME:-sconosciuto})." >&2

REPO=$(cd "$(dirname "$0")/../.." && pwd)
BASE=/opt/haccp
DATI=/var/lib/haccp
CONF=/etc/haccp
# Chromium dei PDF: scaricato una volta da Playwright (stessa versione di playwright-core).
BROWSER=${PLAYWRIGHT_BROWSERS_PATH:-$BASE/browser}
export DEBIAN_FRONTEND=noninteractive
passo() { printf '\n==> %s\n' "$*"; }
casuale() { head -c 48 /dev/urandom | base64 | tr -d '/+=\n' | head -c 40; }

passo 'Pacchetti di sistema: PostgreSQL 16, Caddy, Node.js 22'
apt-get update -q
apt-get install -y -q ca-certificates curl gnupg tar postgresql-16 restic ufw unattended-upgrades >/dev/null
install -d -m 0755 /etc/apt/keyrings
if [ ! -f /etc/apt/sources.list.d/caddy-stable.list ]; then
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key |
    gpg --dearmor --yes -o /etc/apt/keyrings/caddy-stable.gpg
  echo 'deb [signed-by=/etc/apt/keyrings/caddy-stable.gpg] https://dl.cloudsmith.io/public/caddy/stable/deb/debian any-version main' \
    > /etc/apt/sources.list.d/caddy-stable.list
fi
if [ ! -f /etc/apt/sources.list.d/nodesource.list ]; then
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key |
    gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo 'deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main' \
    > /etc/apt/sources.list.d/nodesource.list
fi
apt-get update -q
apt-get install -y -q caddy nodejs >/dev/null
NODE=/usr/bin/node
"$NODE" -e 'process.exit(process.versions.node.split(".")[0] === "22" ? 0 : 1)' ||
  { echo "Serve Node.js 22 in $NODE (trovato $("$NODE" -v))." >&2; exit 1; }
if [ "$ANTIVIRUS" = si ]; then
  passo 'Antivirus ClamAV (clamd su 127.0.0.1:3310)'
  apt-get install -y -q clamav-daemon clamav-freshclam >/dev/null
  grep -q '^TCPSocket 3310' /etc/clamav/clamd.conf ||
    printf 'TCPSocket 3310\nTCPAddr 127.0.0.1\n' >> /etc/clamav/clamd.conf
  systemctl enable --now clamav-freshclam
  systemctl enable clamav-daemon
  systemctl restart clamav-daemon || echo 'clamd partirà appena freshclam avrà scaricato le firme.'
fi

passo 'Utente di servizio e cartelle'
id haccp >/dev/null 2>&1 || useradd --system --home-dir "$DATI" --shell /usr/sbin/nologin haccp
install -d -m 0755 "$BASE" "$BASE/rilasci"
# File caricati, ancore della catena di audit (F-123) ed esiti dei backup (F-091).
install -d -m 0750 -o haccp -g haccp "$DATI" "$DATI/file" "$DATI/ancore-audit" "$DATI/stato-backup"
# Dump del database e ripristini temporanei dei backup (F-091), solo root.
install -d -m 0700 /var/lib/haccp-backup
install -d -m 0750 "$CONF"

passo 'Configurazione (/etc/haccp)'
# I file di ambiente li legge systemd da root prima di avviare i servizi: restano solo di root.
if [ ! -f "$CONF/migra.env" ]; then
  printf 'DATABASE_ADMIN_URL=postgres://haccp_admin:%s@127.0.0.1:5432/postgres\n' "$(casuale)" \
    > "$CONF/migra.env"
  chmod 0600 "$CONF/migra.env"
fi
if [ ! -f "$CONF/haccp.env" ]; then
  sed -e "s|^AUTH_SECRET=.*|AUTH_SECRET=$(casuale)$(casuale)|" \
    -e "s|^DATABASE_URL=.*|DATABASE_URL=postgres://app_user:$(casuale)@127.0.0.1:5432/haccp|" \
    "$REPO/infra/vps/haccp.env.example" > "$CONF/haccp.env"
  chmod 0600 "$CONF/haccp.env"
  for nome in URL_PUBBLICO SMTP_URL EMAIL_MITTENTE OPERATORE_EMAIL; do
    valore=${!nome:-}
    [ -z "$valore" ] && continue
    valore=$(printf '%s' "$valore" | sed 's/[|&\\]/\\&/g')
    sed -i "s|^$nome=.*|$nome=$valore|" "$CONF/haccp.env"
  done
fi
if [ ! -f "$CONF/backup.env" ]; then
  sed -e "s|^RESTIC_PASSWORD=.*|RESTIC_PASSWORD=$(casuale)$(casuale)|" \
    "$REPO/infra/vps/backup.env.example" > "$CONF/backup.env"
  chmod 0600 "$CONF/backup.env"
  for nome in RESTIC_REPOSITORY AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY; do
    valore=${!nome:-}
    [ -z "$valore" ] && continue
    valore=$(printf '%s' "$valore" | sed 's/[|&\\]/\\&/g')
    sed -i "s|^$nome=.*|$nome=$valore|" "$CONF/backup.env"
  done
  echo "Generata la chiave dei backup in $CONF/backup.env (RESTIC_PASSWORD): copiala anche fuori dal VPS."
fi
# Aggiornamento: le variabili nuove dell'esempio che mancano si aggiungono col valore di default.
aggiungi_mancanti() { # esempio destinazione
  local riga nome
  while IFS= read -r riga; do
    [[ "$riga" =~ ^([A-Z_][A-Z0-9_]*)= ]] || continue
    nome=${BASH_REMATCH[1]}
    grep -q "^$nome=" "$2" || { printf '%s\n' "$riga" >> "$2"; echo "Aggiunta a $2: $nome"; }
  done < "$1"
}
aggiungi_mancanti "$REPO/infra/vps/haccp.env.example" "$CONF/haccp.env"
aggiungi_mancanti "$REPO/infra/vps/backup.env.example" "$CONF/backup.env"
if [ "$ANTIVIRUS" = si ] && grep -q '^CLAMAV_URL=$' "$CONF/haccp.env"; then
  sed -i 's|^CLAMAV_URL=$|CLAMAV_URL=tcp://127.0.0.1:3310|' "$CONF/haccp.env"
fi
leggi() { sed -n "s/^$1=//p" "$2" | tail -1; }
URL=$(leggi URL_PUBBLICO "$CONF/haccp.env")
sed -i "s|^AUTH_BASE_URL=.*|AUTH_BASE_URL=$URL|" "$CONF/haccp.env"

passo 'PostgreSQL 16 (solo su 127.0.0.1)'
systemctl enable --now postgresql
for _ in $(seq 1 30); do runuser -u postgres -- pg_isready -q && break; sleep 1; done
ADMIN_PASSWORD=$(leggi DATABASE_ADMIN_URL "$CONF/migra.env" | sed 's|^postgres://haccp_admin:\([^@]*\)@.*|\1|')
# Superutente usato solo dalle migrazioni (`haccp-migra.service`); i servizi usano app_user.
runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 -v pw="$ADMIN_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE haccp_admin LOGIN SUPERUSER PASSWORD %L', :'pw')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'haccp_admin') \gexec
SELECT format('ALTER ROLE haccp_admin PASSWORD %L', :'pw') \gexec
SQL

passo 'Costruzione del rilascio'
RILASCIO="$BASE/rilasci/$(date +%Y%m%d-%H%M%S)"
COSTRUZIONE="$BASE/costruzione"
rm -rf "$COSTRUZIONE" && install -d "$COSTRUZIONE"
tar -C "$REPO" --exclude=./node_modules --exclude='*/node_modules' --exclude=./.git \
  --exclude='./.demo*' --exclude=./.pgdata --exclude=./.env --exclude='./.file-locali' \
  --exclude='./apps/web/dist' -cf - . | tar -C "$COSTRUZIONE" -xf -
(
  cd "$COSTRUZIONE"
  export CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0 PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
  PNPM=(/usr/bin/corepack pnpm)
  "${PNPM[@]}" install --frozen-lockfile --reporter=append-only
  "${PNPM[@]}" --filter @haccp/web build
  "${PNPM[@]}" --filter @haccp/api deploy --prod "$RILASCIO/api"
  "${PNPM[@]}" --filter @haccp/worker deploy --prod "$RILASCIO/worker"
  "${PNPM[@]}" --filter @haccp/db deploy --prod "$RILASCIO/db"
  cp -a apps/web/dist "$RILASCIO/web"
  cp -a infra/vps/backup "$RILASCIO/backup"
)
rm -rf "$COSTRUZIONE"
chmod -R a+rX "$RILASCIO"

passo "Chromium per i PDF in $BROWSER"
install -d -m 0755 "$BROWSER"
PLAYWRIGHT=("$NODE" "$RILASCIO/worker/node_modules/playwright-core/cli.js")
"${PLAYWRIGHT[@]}" install-deps chromium >/dev/null
PLAYWRIGHT_BROWSERS_PATH="$BROWSER" "${PLAYWRIGHT[@]}" install chromium
chmod -R a+rX "$BROWSER"

passo 'Servizi systemd e Caddy'
for unita in haccp-migra.service haccp-api.service haccp-worker.service haccp-backup.service \
  haccp-backup.timer haccp-prova-ripristino.service haccp-prova-ripristino.timer; do
  sed -e "s|@BROWSER@|$BROWSER|g" "$REPO/infra/vps/systemd/$unita" > "/etc/systemd/system/$unita"
done
# Con un URL https Caddy ottiene e rinnova da solo il certificato per quel dominio (porte 80 e
# 443 raggiungibili); con http ascolta solo sulla porta 80 (prove).
case "$URL" in
  https://*) DOMINIO=${URL#https://}; DOMINIO=${DOMINIO%%/*} ;;
  *) DOMINIO=':80' ;;
esac
install -d /etc/systemd/system/caddy.service.d
printf '[Service]\nEnvironment=DOMINIO=%s\n' "$DOMINIO" > /etc/systemd/system/caddy.service.d/haccp.conf
install -m 0644 "$REPO/infra/vps/Caddyfile" /etc/caddy/Caddyfile
# Log di api, worker e Caddy nel journal: rotazione e conservazione (F-092, docs/10).
install -d /etc/systemd/journald.conf.d
install -m 0644 "$REPO/infra/vps/journald-haccp.conf" /etc/systemd/journald.conf.d/haccp.conf
systemctl restart systemd-journald
systemctl daemon-reload

passo 'Esposizione: firewall e accesso SSH (F-093)'
# Da Internet entrano solo SSH e Caddy (80 per il certificato e il rimando a https, 443 anche
# in UDP per HTTP/3). PostgreSQL, api e clamd ascoltano comunque solo su 127.0.0.1.
if [ "$FIREWALL" = si ]; then
  ufw --force reset >/dev/null
  ufw default deny incoming >/dev/null
  ufw default allow outgoing >/dev/null
  ufw allow OpenSSH >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw allow 443/udp >/dev/null
  ufw --force enable >/dev/null
  ufw status verbose
else
  echo 'Firewall non configurato (--senza-firewall): va fatto nel pannello del fornitore del VPS.'
fi
# SSH solo con chiave, ma solo se una chiave c'è già: altrimenti si resterebbe chiusi fuori.
if command -v sshd >/dev/null 2>&1; then
  if find /root/.ssh /home/*/.ssh -maxdepth 1 -name authorized_keys -size +0 2>/dev/null | grep -q .; then
    install -d /etc/ssh/sshd_config.d
    install -m 0644 "$REPO/infra/vps/sshd-haccp.conf" /etc/ssh/sshd_config.d/10-haccp.conf
    # Su Ubuntu 24.04 ssh parte su richiesta (socket): la cartella può non esserci ancora.
    install -d -m 0755 /run/sshd
    sshd -t
    systemctl reload ssh.service 2>/dev/null || systemctl restart ssh.service || true
    echo 'SSH: solo accesso con chiave (password disattivate).'
  else
    echo 'ATTENZIONE: nessuna chiave SSH in authorized_keys; le password SSH restano attive.' >&2
    echo 'Aggiungi la tua chiave (ssh-copy-id) e rilancia lo script per disattivarle.' >&2
  fi
fi

if grep -q '=DA_COMPILARE$' "$CONF/haccp.env" "$CONF/backup.env"; then
  echo
  echo "Rilascio pronto in $RILASCIO, ma in $CONF restano valori DA_COMPILARE:"
  grep -n '=DA_COMPILARE$' "$CONF/haccp.env" "$CONF/backup.env"
  echo 'Compilali e rilancia lo script: i servizi non sono stati avviati.'
  exit 3
fi

passo 'Migrazioni e avvio'
ln -sfn "$RILASCIO" "$BASE/corrente"
systemctl enable haccp-api.service haccp-worker.service caddy.service >/dev/null
# Backup notturno e prova di ripristino mensile (F-091).
systemctl enable --now haccp-backup.timer haccp-prova-ripristino.timer >/dev/null
# haccp-api e haccp-worker richiedono haccp-migra: il riavvio applica prima le migrazioni.
systemctl restart haccp-migra.service
systemctl restart haccp-api.service haccp-worker.service caddy.service
for _ in $(seq 1 60); do curl -fsS http://127.0.0.1:3000/ready >/dev/null 2>&1 && break; sleep 2; done
curl -fsS http://127.0.0.1:3000/ready >/dev/null ||
  { journalctl -u haccp-api.service -n 40 --no-pager; echo "L'api non risponde su /ready." >&2; exit 1; }

passo 'Pulizia dei rilasci vecchi (restano gli ultimi 3)'
ls -1d "$BASE"/rilasci/*/ | sort | head -n -3 | while read -r vecchio; do
  [ "$(readlink -f "$BASE/corrente")/" = "$vecchio" ] || rm -rf "$vecchio"
done

echo
echo "Installazione completata: $(basename "$RILASCIO") su $URL"
