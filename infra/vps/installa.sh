#!/usr/bin/env bash
# F-333: installazione e aggiornamento di produzione su un VPS Ubuntu 24.04, senza container.
# Si lancia come root da una copia del repository alla versione da installare:
#   sudo infra/vps/installa.sh [--antivirus] [--senza-firewall] [--crm]
# Prima installazione: crea /etc/haccp/haccp.env con i segreti casuali; se restano valori
# DA_COMPILARE si ferma prima di avviare i servizi (compilali e rilancia). Le variabili
# URL_PUBBLICO, SMTP_URL, EMAIL_MITTENTE e OPERATORE_EMAIL, se presenti nell'ambiente, li
# compilano subito; RESTIC_REPOSITORY e AWS_* fanno lo stesso con /etc/haccp/backup.env (F-091).
# A mano password e chiavi si scrivono nei file, non sulla riga di comando (infra/README.md).
# Ogni esecuzione successiva è un aggiornamento: costruisce un nuovo rilascio in
# /opt/haccp/rilasci/, applica le migrazioni, riavvia api e worker e tiene gli ultimi 3 rilasci.
# Firewall (F-093): entrano solo SSH, 80 e 443; `--senza-firewall` solo se lo fa già il
# fornitore del VPS. Guida: infra/README.md.
# CRM interno (F-354): solo con `--crm`; dove è già installato si aggiorna sempre, anche senza.
set -euo pipefail

ANTIVIRUS=no
FIREWALL=${HACCP_FIREWALL:-si}
CRM=no
for argomento in "$@"; do
  case "$argomento" in
    --antivirus) ANTIVIRUS=si ;;
    --senza-firewall) FIREWALL=no ;;
    --crm) CRM=si ;;
    *)
      echo "Argomento sconosciuto: $argomento (uso: installa.sh [--antivirus] [--senza-firewall] [--crm])" >&2
      exit 2
      ;;
  esac
done
[ "$(id -u)" = 0 ] || { echo 'Lancia lo script come root (sudo).' >&2; exit 1; }
. /etc/os-release
[ "${ID:-}" = ubuntu ] && [ "${VERSION_ID:-}" = 24.04 ] ||
  echo "Attenzione: provato solo su Ubuntu 24.04 (qui: ${PRETTY_NAME:-sconosciuto})." >&2

# Su dati incompleti non si applicano migrazioni e non si avvia niente.
RIPRISTINO_IN_CORSO=/var/lib/haccp-backup/ripristino-in-corso
if [ -e "$RIPRISTINO_IN_CORSO" ]; then
  echo "Un ripristino non è finito ($RIPRISTINO_IN_CORSO): i servizi restano fermi." >&2
  echo 'Rilancia ripristina.sh; se non può finire: infra/README.md, «Se un ripristino non finisce».' >&2
  echo 'Non è cambiato niente.' >&2
  exit 1
fi

REPO=$(cd "$(dirname "$0")/../.." && pwd)
BASE=/opt/haccp
DATI=/var/lib/haccp
CONF=/etc/haccp
DATI_CRM=/var/lib/haccp-crm
# Lo crea ripristina.sh e si toglie a mano dopo i controlli (infra/README.md).
BLOCCO_CRM=$CONF/crm-fermo
if [ "$CRM" = no ] && [ -f /etc/systemd/system/haccp-crm.service ]; then
  CRM=si
  echo 'Il CRM è già installato: si aggiorna anche lui (come con --crm).'
fi
# Chromium dei PDF: scaricato una volta da Playwright (stessa versione di playwright-core).
BROWSER=${PLAYWRIGHT_BROWSERS_PATH:-$BASE/browser}
export DEBIAN_FRONTEND=noninteractive
passo() { printf '\n==> %s\n' "$*"; }
casuale() { head -c 48 /dev/urandom | base64 | tr -d '/+=\n' | head -c 40; }
# I segreti passano solo da comandi interni alla shell e dallo standard input.
# Scrive NOME=valore in un file di ambiente: al posto della riga che c'è, altrimenti in fondo.
imposta() { # file nome valore
  local riga testo='' trovata=no
  while IFS= read -r riga || [ -n "$riga" ]; do
    if [[ "$riga" == "$2="* ]]; then
      riga="$2=$3"
      trovata=si
    fi
    testo+="$riga"$'\n'
  done < "$1"
  [ "$trovata" = si ] || testo+="$2=$3"$'\n'
  (umask 077 && printf '%s' "$testo" > "$1.nuovo")
  mv "$1.nuovo" "$1"
}
# Esegue come postgres l'SQL dello standard input, con la password nella variabile psql `pw`.
psql_con_password() { # password
  local pw=${1//\\/\\\\}
  pw=${pw//"'"/"''"}
  {
    printf "\\\\set pw '%s'\n" "$pw"
    echo "SET log_statement = 'none'; SET log_min_error_statement = 'panic';"
    cat
  } | env -i PATH="$PATH" runuser -u postgres -- psql -q -v ON_ERROR_STOP=1
}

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
if [ "$CRM" = si ]; then
  # Due utenti diversi da quello del programma: uno per il servizio, uno per i comandi.
  id haccp-crm >/dev/null 2>&1 ||
    useradd --system --home-dir "$DATI_CRM" --shell /usr/sbin/nologin haccp-crm
  id haccp-crm-ops >/dev/null 2>&1 ||
    useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin haccp-crm-ops
  # Il servizio scrive le ancore, i comandi le leggono (il gruppo lo dà la cartella).
  install -d -m 0755 "$DATI_CRM"
  install -d -m 2750 -o haccp-crm -g haccp-crm-ops "$DATI_CRM/ancore"
fi

passo 'Configurazione (/etc/haccp)'
# I file di ambiente li legge systemd da root prima di avviare i servizi: restano solo di root.
if [ ! -f "$CONF/migra.env" ]; then
  printf 'DATABASE_ADMIN_URL=postgres://haccp_admin:%s@127.0.0.1:5432/postgres\n' "$(casuale)" \
    > "$CONF/migra.env"
  chmod 0600 "$CONF/migra.env"
fi
if [ ! -f "$CONF/haccp.env" ]; then
  install -m 0600 "$REPO/infra/vps/haccp.env.example" "$CONF/haccp.env.parziale"
  imposta "$CONF/haccp.env.parziale" AUTH_SECRET "$(casuale)$(casuale)"
  imposta "$CONF/haccp.env.parziale" DATABASE_URL \
    "postgres://app_user:$(casuale)@127.0.0.1:5432/haccp"
  for nome in URL_PUBBLICO SMTP_URL EMAIL_MITTENTE OPERATORE_EMAIL; do
    valore=${!nome:-}
    [ -z "$valore" ] && continue
    imposta "$CONF/haccp.env.parziale" "$nome" "$valore"
  done
  mv "$CONF/haccp.env.parziale" "$CONF/haccp.env"
fi
if [ ! -f "$CONF/backup.env" ]; then
  install -m 0600 "$REPO/infra/vps/backup.env.example" "$CONF/backup.env.parziale"
  imposta "$CONF/backup.env.parziale" RESTIC_PASSWORD "$(casuale)$(casuale)"
  for nome in RESTIC_REPOSITORY AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY; do
    valore=${!nome:-}
    [ -z "$valore" ] && continue
    imposta "$CONF/backup.env.parziale" "$nome" "$valore"
  done
  mv "$CONF/backup.env.parziale" "$CONF/backup.env"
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
FILE_CONF=("$CONF/haccp.env" "$CONF/backup.env")
if [ "$CRM" = si ]; then
  FILE_CONF+=("$CONF/crm.env" "$CONF/crm-ops.env")
  # I segreti si generano solo quando il file nasce: se più avanti ne manca uno lo script si
  # ferma, perché una chiave nuova renderebbe illeggibili i secondi fattori già collegati.
  if [ ! -f "$CONF/crm.env" ]; then
    install -m 0600 "$REPO/infra/vps/crm.env.example" "$CONF/crm.env.parziale"
    imposta "$CONF/crm.env.parziale" CRM_DATABASE_URL \
      "postgres://crm_app:$(casuale)@127.0.0.1:5432/haccp"
    imposta "$CONF/crm.env.parziale" CRM_SEGRETO "$(casuale)$(casuale)"
    imposta "$CONF/crm.env.parziale" CRM_CHIAVE_SEGRETI "$(openssl rand -base64 32)"
    mv "$CONF/crm.env.parziale" "$CONF/crm.env"
  fi
  if [ ! -f "$CONF/crm-ops.env" ]; then
    install -m 0600 "$REPO/infra/vps/crm-ops.env.example" "$CONF/crm-ops.env.parziale"
    imposta "$CONF/crm-ops.env.parziale" CRM_OPS_DATABASE_URL \
      "postgres://crm_ops:$(casuale)@127.0.0.1:5432/haccp"
    mv "$CONF/crm-ops.env.parziale" "$CONF/crm-ops.env"
  fi
  aggiungi_mancanti "$REPO/infra/vps/crm.env.example" "$CONF/crm.env"
  aggiungi_mancanti "$REPO/infra/vps/crm-ops.env.example" "$CONF/crm-ops.env"
  # Compila solo ciò che è ancora da compilare.
  completa() { # file nome valore
    if [ "$(leggi "$2" "$1")" = DA_COMPILARE ] && [ -n "$3" ]; then imposta "$1" "$2" "$3"; fi
  }
  completa "$CONF/crm.env" CRM_AVVISI_EMAIL "${CRM_AVVISI_EMAIL:-}"
  completa "$CONF/crm-ops.env" CRM_AVVISI_EMAIL "$(leggi CRM_AVVISI_EMAIL "$CONF/crm.env")"
  for nome in SMTP_URL EMAIL_MITTENTE; do
    for file in "$CONF/crm.env" "$CONF/crm-ops.env"; do
      completa "$file" "$nome" "$(leggi "$nome" "$CONF/haccp.env")"
    done
  done
fi

passo 'PostgreSQL 16 (solo su 127.0.0.1)'
systemctl enable --now postgresql
for _ in $(seq 1 30); do env -i PATH="$PATH" runuser -u postgres -- pg_isready -q && break; sleep 1; done
ADMIN_PASSWORD=$(leggi DATABASE_ADMIN_URL "$CONF/migra.env" | sed 's|^postgres://haccp_admin:\([^@]*\)@.*|\1|')
# Superutente usato solo dalle migrazioni (`haccp-migra.service`); i servizi usano app_user.
psql_con_password "$ADMIN_PASSWORD" <<'SQL'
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
  --exclude='./apps/web/dist' --exclude='./apps/crm/dist' -cf - . | tar -C "$COSTRUZIONE" -xf -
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
  if [ "$CRM" = si ]; then
    "${PNPM[@]}" --filter @haccp/crm build
    "${PNPM[@]}" --filter @haccp/crm deploy --prod "$RILASCIO/crm"
    # Le pagine costruite si copiano a parte: `dist` è fuori da git e il rilascio può non averla.
    rm -rf "$RILASCIO/crm/dist"
    install -d "$RILASCIO/crm/dist"
    cp -a apps/crm/dist/web "$RILASCIO/crm/dist/web"
    test -s "$RILASCIO/crm/dist/web/index.html"
  fi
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
if [ "$CRM" = si ]; then
  install -m 0644 "$REPO/infra/vps/systemd/haccp-crm.service" /etc/systemd/system/haccp-crm.service
  install -m 0755 "$REPO/infra/vps/haccp-crm-comando.sh" /usr/local/sbin/haccp-crm-comando
fi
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
# Gruppo dei titolari che raggiungono il CRM con il tunnel SSH: aprono solo quello.
if [ "$CRM" = si ]; then
  getent group haccp-crm-tunnel >/dev/null || groupadd --system haccp-crm-tunnel
fi
if [ "$CRM" = si ] && command -v sshd >/dev/null 2>&1; then
  install -d /etc/ssh/sshd_config.d
  install -m 0644 "$REPO/infra/vps/sshd-haccp-crm.conf" /etc/ssh/sshd_config.d/20-haccp-crm.conf
  install -d -m 0755 /run/sshd
  sshd -t
  systemctl reload ssh.service 2>/dev/null || systemctl restart ssh.service || true
fi
# SSH solo con chiave, ma solo se una chiave c'è già: altrimenti si resterebbe chiusi fuori. Quelle
# del tunnel non contano, perché non fanno entrare nel server.
chiave_per_entrare() {
  local file utente
  for file in /root/.ssh/authorized_keys /home/*/.ssh/authorized_keys; do
    [ -s "$file" ] || continue
    utente=$(stat -c %U "${file%/.ssh/*}")
    [[ " $(id -nG "$utente" 2>/dev/null) " == *' haccp-crm-tunnel '* ]] || return 0
  done
  return 1
}
if command -v sshd >/dev/null 2>&1; then
  if chiave_per_entrare; then
    install -d /etc/ssh/sshd_config.d
    install -m 0644 "$REPO/infra/vps/sshd-haccp.conf" /etc/ssh/sshd_config.d/10-haccp.conf
    # Su Ubuntu 24.04 ssh parte su richiesta (socket): la cartella può non esserci ancora.
    install -d -m 0755 /run/sshd
    sshd -t
    systemctl reload ssh.service 2>/dev/null || systemctl restart ssh.service || true
    echo 'SSH: solo accesso con chiave (password disattivate).'
  else
    echo 'ATTENZIONE: nessuna chiave SSH per amministrare il server; le password SSH restano attive.' >&2
    echo 'Aggiungi la tua chiave (ssh-copy-id) e rilancia lo script per disattivarle.' >&2
  fi
fi

if grep -q '=DA_COMPILARE$' "${FILE_CONF[@]}"; then
  echo
  echo "Rilascio pronto in $RILASCIO, ma in $CONF restano valori DA_COMPILARE:"
  grep -n '=DA_COMPILARE$' "${FILE_CONF[@]}"
  echo 'Compilali e rilancia lo script: i servizi non sono stati avviati né aggiornati.'
  exit 3
fi

# Prima di fermare i servizi: un errore qui non deve lasciare fermo il programma.
declare -A PAROLE_CRM=()
if [ "$CRM" = si ]; then
  for ruolo in crm_app crm_ops; do
    case "$ruolo" in
      crm_app) indirizzo=$(leggi CRM_DATABASE_URL "$CONF/crm.env") ;;
      crm_ops) indirizzo=$(leggi CRM_OPS_DATABASE_URL "$CONF/crm-ops.env") ;;
    esac
    [[ "$indirizzo" =~ ^postgres(ql)?://$ruolo:([A-Za-z0-9._~-]+)@ ]] || {
      echo "Indirizzo del database di $ruolo non valido in $CONF (password: solo lettere e cifre)." >&2
      exit 1
    }
    PAROLE_CRM[$ruolo]=${BASH_REMATCH[2]}
  done
fi

passo 'Migrazioni e avvio'
# Durante le migrazioni nessun servizio usa il database: alcune tengono bloccate tabelle intere.
[ "$CRM" = no ] || systemctl stop haccp-crm.service
systemctl stop haccp-api.service haccp-worker.service
ln -sfn "$RILASCIO" "$BASE/corrente"
systemctl enable haccp-api.service haccp-worker.service caddy.service >/dev/null
# Backup notturno e prova di ripristino mensile (F-091).
systemctl enable --now haccp-backup.timer haccp-prova-ripristino.timer >/dev/null
systemctl restart haccp-migra.service || {
  journalctl -u haccp-migra.service -n 40 --no-pager
  echo 'Migrazioni non riuscite: i servizi restano fermi.' >&2
  exit 1
}
if [ "$CRM" = si ]; then
  # I ruoli li crea haccp-migra, senza accesso: lo ricevono qui, con la password dei file.
  for ruolo in crm_app crm_ops; do
    printf "SELECT format('ALTER ROLE %s LOGIN PASSWORD %%L', :'pw') \\\\gexec\n" "$ruolo" |
      psql_con_password "${PAROLE_CRM[$ruolo]}"
  done
fi
systemctl restart haccp-api.service haccp-worker.service caddy.service
for _ in $(seq 1 60); do curl -fsS http://127.0.0.1:3000/ready >/dev/null 2>&1 && break; sleep 2; done
curl -fsS http://127.0.0.1:3000/ready >/dev/null ||
  { journalctl -u haccp-api.service -n 40 --no-pager; echo "L'api non risponde su /ready." >&2; exit 1; }
if [ "$CRM" = si ]; then
  systemctl enable haccp-crm.service >/dev/null
  if [ -e "$BLOCCO_CRM" ]; then
    echo "Il CRM resta fermo: c'è $BLOCCO_CRM. Fai i controlli dopo il ripristino (infra/README.md)."
  else
    systemctl start haccp-crm.service
    # Senza sessione la risposta giusta è 401.
    ORIGINE_CRM=$(leggi CRM_URL_PUBBLICO "$CONF/crm.env")
    risponde_crm() {
      [ "$(curl -s -o /dev/null -w '%{http_code}' -H "Host: ${ORIGINE_CRM#*://}" \
        "http://127.0.0.1:$(leggi CRM_PORT "$CONF/crm.env")/api/sessione")" = 401 ]
    }
    for _ in $(seq 1 30); do risponde_crm && break; sleep 2; done
    risponde_crm ||
      { journalctl -u haccp-crm.service -n 40 --no-pager; echo 'Il CRM non risponde.' >&2; exit 1; }
  fi
fi

passo 'Pulizia dei rilasci vecchi (restano gli ultimi 3)'
ls -1d "$BASE"/rilasci/*/ | sort | head -n -3 | while read -r vecchio; do
  [ "$(readlink -f "$BASE/corrente")/" = "$vecchio" ] || rm -rf "$vecchio"
done

echo
echo "Installazione completata: $(basename "$RILASCIO") su $URL"
