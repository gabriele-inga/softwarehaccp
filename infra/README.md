# Produzione su VPS (senza container)

Dal 2026-12-14 (F-333) l'app si installa direttamente su un VPS Ubuntu 24.04 in UE, senza
Docker: `infra/vps/installa.sh` installa i pacchetti, costruisce il rilascio e avvia i servizi
con systemd. Sostituisce la compose di F-090 (decisione Q-112 del 2026-12-13).

| Componente             | Cosa fa                                                                  | Ascolta su            |
| ---------------------- | ------------------------------------------------------------------------ | --------------------- |
| `caddy`                | PWA con gli header di sicurezza, reverse proxy dell'api, TLS automatico  | 80, 443 (uniche)      |
| `haccp-api`            | API Fastify (anche i file: URL firmati su `/api/v1/file-locali/…`)       | 127.0.0.1:3000        |
| `haccp-worker`         | job (email, notifiche, PDF con Chromium, scadenze, antivirus, controlli) | —                     |
| `haccp-migra`          | a ogni avvio di api e worker: ruoli, database, migrazioni, coda dei job  | —                     |
| `postgresql`           | PostgreSQL 16 con RLS (pacchetto di Ubuntu)                              | 127.0.0.1 / ::1:5432  |
| `clamav-daemon`        | facoltativo (`--antivirus`, piano Pro): antivirus sugli upload (F-100)   | 127.0.0.1:3310        |

Cartelle:

| Percorso                            | Contenuto                                                              |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `/etc/haccp/haccp.env`              | configurazione dei servizi (solo root, la legge systemd)               |
| `/etc/haccp/migra.env`              | superutente del DB, solo per le migrazioni (solo root)                 |
| `/etc/haccp/backup.env`             | destinazione e chiave dei backup (solo root, F-091)                    |
| `/opt/haccp/rilasci/<data-ora>/`    | rilasci costruiti (`api`, `worker`, `db`, `web`); restano gli ultimi 3 |
| `/opt/haccp/corrente`               | collegamento al rilascio in uso                                        |
| `/opt/haccp/browser`                | Chromium per i PDF, alla versione di `playwright-core` del worker      |
| `/var/lib/haccp/file`               | file caricati (`FILE_CARTELLA`), da includere nel backup (F-091)       |
| `/var/lib/haccp/ancore-audit`       | ancore della catena di audit (F-123), da includere nel backup off-site |
| `/var/lib/haccp/stato-backup`       | esiti dei backup letti dal worker (F-091)                              |

I file stanno su disco (F-134): niente storage S3 da gestire. In alternativa si può usare uno
storage S3 compatibile in UE compilando tutte le `S3_*` in `haccp.env`.

## Requisiti

- VPS in UE con **Ubuntu 24.04**, accesso root (o sudo) via SSH con chiave.
- 2 vCPU, **4 GB di RAM senza antivirus, 8 GB con l'antivirus** (ClamAV tiene le firme in
  memoria), 40 GB di disco più i dati: valori indicativi, da verificare con l'uso reale.
- Un dominio con il record DNS (A/AAAA) che punta al VPS e le porte 80 e 443 raggiungibili:
  Caddy ottiene e rinnova il certificato da solo. Firewall ed esposizione: vedi «Esposizione e TLS».
- Un account SMTP presso un provider UE per le email.

## Primo avvio

```bash
git clone <repository> /root/haccp && cd /root/haccp
git checkout <versione>                      # il rilascio da installare
sudo infra/vps/installa.sh                   # con l'antivirus: --antivirus
```

Al primo giro lo script crea `/etc/haccp/haccp.env` da `infra/vps/haccp.env.example` con i
segreti generati a caso e si ferma prima di avviare i servizi se restano valori `DA_COMPILARE`:
`URL_PUBBLICO` (es. `https://registri.esempio.it`), `SMTP_URL`, `EMAIL_MITTENTE`,
`OPERATORE_EMAIL`. Compilali (`sudo nano /etc/haccp/haccp.env`) e rilancia lo script. In
alternativa passali già al primo giro:

```bash
sudo URL_PUBBLICO=https://registri.esempio.it SMTP_URL='smtps://utente:password@smtp.esempio.it:465' \
  EMAIL_MITTENTE='veloCCP <noreply@esempio.it>' OPERATORE_EMAIL=operatore@esempio.it \
  infra/vps/installa.sh
```

Alla fine lo script controlla che l'api risponda su `/ready`. Da fuori:
`curl -fsS https://registri.esempio.it/ready` → `{"stato":"pronto",...}`.

Con le notifiche push (piano Pro, F-094): genera le chiavi una volta con
`pnpm --filter @haccp/worker vapid` (anche sul proprio PC) e metti `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY` (ed eventualmente `VAPID_CONTATTO=mailto:…`) in `haccp.env`. Il worker deve
poter raggiungere i servizi push dei browser (`fcm.googleapis.com`,
`updates.push.services.mozilla.com`, `web.push.apple.com`, `*.notify.windows.com`).

## Esposizione e TLS (F-093)

Il VPS è raggiungibile direttamente sul suo IP pubblico, senza tunnel (decisione Q-113 del
2026-12-13). Cosa si vede da Internet:

| Porta     | Servizio                                                                       |
| --------- | ------------------------------------------------------------------------------ |
| 22/tcp    | SSH, **solo con chiave** (password disattivate)                                |
| 80/tcp    | Caddy: rimando a https e verifica del certificato Let's Encrypt                |
| 443/tcp   | Caddy: l'app in HTTPS (PWA e api)                                              |
| 443/udp   | Caddy: HTTP/3                                                                  |

Tutto il resto è chiuso dal firewall (`ufw`, configurato da `installa.sh`): PostgreSQL, l'api
(127.0.0.1:3000) e clamd ascoltano comunque solo in locale, e i file caricati si raggiungono
solo attraverso l'api con URL firmati a scadenza breve. `prova.sh` controlla nella CI sia il
firewall sia le porte locali.

- **Indirizzo dei clienti (F-410):** i limiti di accesso e il registro degli accessi usano
  l'indirizzo di chi si collega. Caddy lo passa all'api nell'header `X-Forwarded-For` (senza
  `trusted_proxies` non si fida di quello scritto dal cliente) e l'api lo legge solo dalle
  richieste del proxy locale: `TRUST_PROXY=loopback` in `/etc/haccp/haccp.env`. Su
  un'installazione di prima c'è `TRUST_PROXY=true`: va cambiato a mano in `loopback` (poi
  `sudo systemctl restart haccp-api`). Senza, tutti i clienti avrebbero l'indirizzo di Caddy.
  Contano solo i login falliti: per coppia indirizzo + email e, con la soglia larga
  `LOGIN_FALLITI_PER_IP` (100 in 15 minuti, valore di esempio), per indirizzo.

- **TLS:** con `URL_PUBBLICO=https://…` Caddy ottiene e rinnova da solo il certificato di
  Let's Encrypt (servono il record DNS verso il VPS e le porte 80 e 443 aperte) e rimanda
  `http://` a `https://`. Le pagine e le risposte dell'api hanno l'header HSTS (un anno,
  sottodomini compresi), gli altri header di sicurezza sono gli stessi della PWA.
- **SSH:** `installa.sh` disattiva le password (`/etc/ssh/sshd_config.d/10-haccp.conf`) solo se
  trova già una chiave in `authorized_keys`; altrimenti lo segnala e lascia le password attive.
  Prima dell'installazione copia la tua chiave: `ssh-copy-id root@<ip-del-vps>`.
- **Firewall del fornitore:** se il pannello del VPS ha un firewall proprio, aprire le stesse
  porte (22, 80, 443 TCP e 443 UDP). Solo se si usa quello al posto di `ufw`:
  `installa.sh --senza-firewall`.
- **Aggiornamenti di sistema:** Ubuntu installa da solo gli aggiornamenti di sicurezza
  (`unattended-upgrades`, installato da `installa.sh` e attivo di default su Ubuntu); i riavvii del kernel restano manuali
  (`sudo reboot` in un momento tranquillo: i servizi ripartono da soli).

## Aggiornamento

```bash
cd /root/haccp && git fetch && git checkout <nuova versione>
sudo infra/vps/installa.sh
```

Costruisce un nuovo rilascio accanto a quello in uso, sposta `/opt/haccp/corrente`, applica le
migrazioni e riavvia api e worker (pochi secondi di interruzione). Configurazione, dati e file
restano. Per tornare indietro si rilancia lo script dalla versione precedente; le migrazioni
però non si annullano: prima di un aggiornamento con migrazioni conviene un backup (F-091).

## Prova da zero

`infra/vps/prova.sh` installa su una macchina Ubuntu 24.04 **usa e getta**, poi controlla
attraverso Caddy `/ready`, la PWA con gli header di sicurezza, che PostgreSQL e api ascoltino
solo in locale, i permessi della configurazione, caricamento e scaricamento di un file, un PDF
generato dal worker, e rilancia l'installazione come aggiornamento. Gira nella CI
(`.github/workflows/vps.yml`, «Installazione sul VPS») su un runner pulito: a ogni push su
`master` e sulle PR che cambiano `infra/`, le dipendenze o la configurazione di api e worker. Modifica il sistema: mai su un server vero.

## Operazioni

- Stato e log (JSON, solo identificativi):
  `systemctl status haccp-api haccp-worker`, `journalctl -u haccp-api -u haccp-worker -f`.
- Dopo una modifica di `haccp.env`: `sudo systemctl restart haccp-api haccp-worker`.
- Salute e allarmi: vedi «Monitoraggio».
- Comandi dell'operatore (vedi `CLAUDE.md`), con la stessa configurazione dei servizi:

  ```bash
  sudo systemd-run --pipe --wait -p User=haccp -p EnvironmentFile=/etc/haccp/haccp.env \
    -p WorkingDirectory=/opt/haccp/corrente/api \
    /usr/bin/node --import tsx src/ops/accessi.ts --email utente@esempio.it
  ```

## Backup e ripristino (F-091)

Ogni notte alle 02:15 (ora di Roma) `haccp-backup.timer` salva in un repository **restic
cifrato**: dump del database, file caricati, ancore della catena di audit e
`/etc/haccp/haccp.env`. Poi applica la conservazione: 7 giornalieri e 13 settimanali, cioè circa
90 giorni (ESEMPIO dal default di Q-206, modificabile in `backup.env`). Il primo di ogni mese
alle 03:45 `haccp-prova-ripristino.timer` ripristina l'ultimo backup in un database e in una
cartella temporanei, li controlla e li cancella. Se un backup o una prova falliscono, o se manca
un backup riuscito da più di 30 ore, il worker manda l'allarme `backup.fallito` a
`OPERATORE_EMAIL`.

Configurazione in `/etc/haccp/backup.env` (da `infra/vps/backup.env.example`):

- `RESTIC_REPOSITORY`: destinazione **off-site** in un altro datacenter UE, per esempio
  `s3:https://s3.esempio.eu/bucket/haccp` (con `AWS_ACCESS_KEY_ID` e `AWS_SECRET_ACCESS_KEY`)
  oppure `sftp:backup@backup.esempio.it:/srv/haccp`. Il fornitore va aggiunto ai
  sub-responsabili (`SUB_RESPONSABILI`).
- `RESTIC_PASSWORD`: generata da `installa.sh`. **Copiala subito fuori dal VPS** (gestore di
  password): senza, i backup non si aprono.

Comandi (come root):

```bash
systemctl list-timers 'haccp-*'                       # prossimi backup e prove
/opt/haccp/corrente/backup/backup.sh                  # backup subito
/opt/haccp/corrente/backup/prova-ripristino.sh        # prova di ripristino subito
cat /var/lib/haccp/stato-backup/*.json                # ultimi esiti
set -a; . /etc/haccp/backup.env; set +a; restic snapshots   # elenco dei backup
```

Orari diversi: `systemctl edit haccp-backup.timer` (sezione `[Timer]`, prima `OnCalendar=` vuoto
e poi il nuovo orario).

**Ripristino reale** (sostituisce database, file e ancore con quelli dello snapshot; i dati
attuali vanno persi):

```bash
CONFERMA=si /opt/haccp/corrente/backup/ripristina.sh            # ultimo snapshot
CONFERMA=si /opt/haccp/corrente/backup/ripristina.sh 1a2b3c4d   # uno snapshot preciso
```

Lo script ferma api e worker, ricrea il database dal dump, rimette file e ancore e riavvia i
servizi. Al riavvio le migrazioni portano un backup vecchio alla versione installata.

**Su un VPS nuovo** (il vecchio è perso):

1. installa la stessa versione con `installa.sh`;
2. scrivi in `/etc/haccp/backup.env` lo stesso `RESTIC_REPOSITORY` e la stessa `RESTIC_PASSWORD`;
3. lancia `CONFERMA=si /opt/haccp/corrente/backup/ripristina.sh latest --con-configurazione`,
   che rimette anche `haccp.env` (segreti, SMTP, URL);
4. sposta il DNS sul nuovo indirizzo.

## Monitoraggio (F-092)

**Controllo esterno (obbligatorio).** Un servizio di monitoraggio fuori dal VPS (un servizio di
uptime con sede in UE, oppure Uptime Kuma su un'altra macchina) interroga ogni 5 minuti
`https://<dominio>/ready` e avvisa l'operatore se la risposta non è 200 per due controlli di
seguito. `/ready` risponde 200 solo se:

- l'api risponde;
- il database è raggiungibile;
- la cartella dei file (o lo storage S3) funziona;
- il **worker** ha battuto negli ultimi 120 secondi (`WORKER_BATTITO_FILE`).

Così un solo controllo copre VPS, Caddy, certificato, api, database, file e worker. La risposta
dice quale parte è in errore (`{"controlli":{"db":"ok","storage":"ok","worker":"errore"}}`),
senza dettagli tecnici; il motivo è nel log. `/health` risponde finché il processo dell'api è
vivo. Se il servizio di monitoraggio tratta dati personali (per esempio l'email dell'operatore),
va aggiunto ai sub-responsabili.

**Allarmi via email** a `OPERATORE_EMAIL`, mandati dal worker:

| Allarme              | Quando                                                                   | Riferimento        |
| -------------------- | ------------------------------------------------------------------------ | ------------------ |
| `disco.pieno`        | il disco di una cartella di `DISCO_CARTELLE` è oltre `DISCO_SOGLIA_PERCENTO` (85%) | F-092, ogni ora |
| `backup.fallito`     | backup o prova di ripristino falliti, o nessun backup riuscito da 30 ore | F-091, ogni mattina |
| integrità audit      | la verifica della catena di audit trova un problema                      | F-128, settimanale |

Ogni allarme si ripete una volta al giorno finché il problema resta. Nel log compare come
`ALLARME …`: `journalctl -u haccp-worker | grep ALLARME`.

**Errori dell'applicazione:** con `ERROR_TRACKING_DSN` (Sentry in regione UE o GlitchTip, F-015)
gli errori imprevisti di api e worker arrivano lì, con solo identificativi; va aggiunto ai
sub-responsabili.

**Riavvio automatico:** systemd riavvia api e worker se si fermano (`Restart=always`); se
ripartono di continuo lo si vede da `systemctl status` e il controllo esterno lo segnala.

**Log:** api, worker, migrazioni, backup e Caddy scrivono nel journal di systemd
(`journalctl -u haccp-api`, `-u haccp-worker`, `-u haccp-backup`, `-u caddy`). La rotazione è
automatica: `/etc/systemd/journald.conf.d/haccp.conf` tiene al massimo 1 GB e 90 giorni
(ESEMPIO da docs/10). PostgreSQL scrive in `/var/log/postgresql`, ruotato da logrotate di
Ubuntu.

## Sviluppo

Docker non serve più neanche in sviluppo: `pnpm demo` (tutto in locale), `pnpm db:locale`
(PostgreSQL 16 embedded per `pnpm dev`) e `pnpm test` (avvia da solo un PostgreSQL embedded).
