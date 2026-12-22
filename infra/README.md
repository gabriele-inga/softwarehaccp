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
| `haccp-crm`            | facoltativo (`--crm`): CRM interno, pagina e dati (F-354)                | 127.0.0.1:3200        |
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
| `/etc/haccp/crm.env`, `crm-ops.env` | con `--crm`: servizio e comandi del CRM (solo root, **non** nei backup) |
| `/var/lib/haccp-crm/ancore`         | con `--crm`: ancore del registro del CRM, incluse nel backup           |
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
`OPERATORE_EMAIL`. Compilali (`sudo nano /etc/haccp/haccp.env`) e rilancia lo script. Password e
chiavi si scrivono sempre nei file di `/etc/haccp`, mai sulla riga di comando: vale anche per
`AWS_SECRET_ACCESS_KEY` in `backup.env`.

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

- **TLS:** con `URL_PUBBLICO=https://…` Caddy ottiene e rinnova da solo il certificato di
  Let's Encrypt (servono il record DNS verso il VPS e le porte 80 e 443 aperte) e rimanda
  `http://` a `https://`. Le pagine e le risposte dell'api hanno l'header HSTS (un anno,
  sottodomini compresi), gli altri header di sicurezza sono gli stessi della PWA.
- **SSH:** `installa.sh` disattiva le password (`/etc/ssh/sshd_config.d/10-haccp.conf`) solo se
  trova già una chiave in `authorized_keys` (quelle degli utenti del tunnel del CRM non contano);
  altrimenti lo segnala e lascia le password attive.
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

Costruisce un nuovo rilascio accanto a quello in uso, ferma i servizi, sposta
`/opt/haccp/corrente`, applica le migrazioni e riavvia (di solito pochi secondi di interruzione; di
più se una migrazione è lunga). Se una migrazione non riesce i servizi restano fermi e lo script lo
dice. Dove il CRM è installato si aggiorna anche lui, senza ripetere `--crm`. Configurazione, dati e file
restano. Per tornare indietro si rilancia lo script dalla versione precedente; le migrazioni
però non si annullano: prima di un aggiornamento con migrazioni conviene un backup (F-091).

## Prova da zero

`infra/vps/prova.sh` installa su una macchina Ubuntu 24.04 **usa e getta**, poi controlla
attraverso Caddy `/ready`, la PWA con gli header di sicurezza, che PostgreSQL e api ascoltino
solo in locale, i permessi della configurazione, caricamento e scaricamento di un file, un PDF
generato dal worker, e rilancia l'installazione due volte: la prima aggiunge il CRM con `--crm` e ne
controlla isolamento, comandi, backup e ripristino, la seconda è un aggiornamento senza opzioni. Gira nella CI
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

Il tag restic `haccp` è riservato al backup completo: uno parziale fatto a mano deve averne un altro.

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

Prima di cambiare qualcosa lo script controlla che il dump si legga e che i ruoli del database ci
siano. Si rifiuta di partire se un backup o la prova mensile sono in corso, e tiene fermi i loro
timer fino alla fine. Poi ferma i servizi, ricrea il database dal dump, rimette file e ancore e
riavvia i servizi. Al riavvio le migrazioni portano un backup vecchio alla versione installata.
Per ultimo aggiorna le statistiche del database (`ANALYZE`): se non riesce il ripristino resta
valido, e lo script scrive il comando da lanciare a mano.

**Se un ripristino non finisce** dopo aver cominciato a sostituire i dati, api, worker e CRM restano fermi,
anche dopo un riavvio del server: lo dice `/var/lib/haccp-backup/ripristino-in-corso`. Finché il file
c'è non partono nemmeno migrazioni, backup e `installa.sh`. Si corregge la causa e si rilancia
`ripristina.sh`, anche con un altro snapshot: quando finisce bene il file sparisce e i servizi
ripartono.

Se non può finire, il file si toglie a mano, **solo dopo aver controllato che i dati siano interi**: il
database del backup giusto, ripristinato senza errori, e le cartelle `/var/lib/haccp/file` e
`/var/lib/haccp/ancore-audit` complete. Poi:

```bash
sudo rm /var/lib/haccp-backup/ripristino-in-corso
sudo systemctl start haccp-api haccp-worker
sudo systemctl start haccp-backup.timer haccp-prova-ripristino.timer
```

Per il CRM valgono in più i controlli di «Dopo un ripristino».

**Su un VPS nuovo** (il vecchio è perso):

1. installa la stessa versione con `installa.sh`;
2. scrivi in `/etc/haccp/backup.env` lo stesso `RESTIC_REPOSITORY` e la stessa `RESTIC_PASSWORD`;
3. lancia `CONFERMA=si /opt/haccp/corrente/backup/ripristina.sh latest --con-configurazione`,
   che rimette anche `haccp.env` (segreti, SMTP, URL);
4. sposta il DNS sul nuovo indirizzo.

## CRM interno (F-354)

Il pannello con cui i titolari seguono le aziende clienti (`docs/12-crm.md`). È un servizio a parte:
se è fermo il programma funziona lo stesso. Caddy e il firewall non cambiano: da Internet non si
raggiunge nemmeno la pagina di accesso.

**Installazione.**

```bash
sudo CRM_AVVISI_EMAIL=nome@example.com,altro@example.com infra/vps/installa.sh --crm
```

Lo script crea gli utenti `haccp-crm` (servizio) e `haccp-crm-ops` (comandi), genera i segreti in
`/etc/haccp/crm.env` e `crm-ops.env`, copia `SMTP_URL` ed `EMAIL_MITTENTE` da `haccp.env` e si ferma
se resta un valore `DA_COMPILARE`. L'orologio del server deve essere sincronizzato (`timedatectl`),
altrimenti i codici a 6 cifre non valgono.

**Accesso con il tunnel SSH**, dal PC del titolare (Chrome, Edge o Firefox):

```bash
ssh -N -L 3200:127.0.0.1:3200 <utente>@<server>
```

Poi si apre `http://crm.localhost:3200`. Consigliato: un utente SSH per titolare nel gruppo
`haccp-crm-tunnel`, che può aprire solo quel tunnel (`infra/vps/sshd-haccp-crm.conf`). Il gruppo lo
crea `installa.sh --crm`; l'utente si prepara a mano. Non mettere nel gruppo l'utente con cui
amministri il server: perderebbe il terminale.

```bash
sudo useradd --create-home --shell /usr/sbin/nologin --groups haccp-crm-tunnel <utente>
sudo install -d -m 0700 -o <utente> -g <utente> /home/<utente>/.ssh
# in /home/<utente>/.ssh/authorized_keys (dell'utente, 600), su una riga sola:
#   restrict,port-forwarding,permitopen="127.0.0.1:3200",command="/usr/sbin/nologin" <chiave pubblica>
```

**Comandi** (elenco e significato in `docs/12-crm.md` §6.10):

```bash
sudo haccp-crm-comando operatore-crea --nome <nome> --email <email>
sudo haccp-crm-comando operatore-disattiva --email <email>
sudo haccp-crm-comando password-azzera --email <email>
sudo haccp-crm-comando secondo-fattore-azzera --email <email>
sudo haccp-crm-comando sessioni-chiudi --tutte          # oppure --email <email>
sudo haccp-crm-comando sblocca
sudo haccp-crm-comando accessi --limite 50
sudo haccp-crm-comando registro-verifica                # 0 torna, 3 non torna, 4 controllo non fatto
sudo haccp-crm-comando riepiloghi-ricalcola
```

I comandi che stampano un collegamento personale vogliono un terminale. Il log di `sudo` del server
conserva la riga lanciata, compresa l'email dell'operatore, e dice chi l'ha lanciata. Mentre il
comando gira nome ed email si vedono anche nell'elenco dei processi: non sono segreti, il
collegamento sì e non compare in nessuno dei due. Se una
password è stata scoperta si usa `password-azzera`: `sessioni-chiudi` da solo non basta.

**Se non parte:** `systemctl status haccp-crm` e `journalctl -u haccp-crm -n 40`. Il messaggio dice
quale variabile manca o è sbagliata. Se lo stato dice che una condizione non è rispettata c'è
`/etc/haccp/crm-fermo`: vedi sotto.

**Dopo un ripristino.** `ripristina.sh` riporta indietro anche gli account del CRM, quindi lascia il
CRM fermo: il file `/etc/haccp/crm-fermo` gli impedisce di partire anche dopo un riavvio o un
aggiornamento. Prima di sostituire il database mette da parte registro, elenco degli operatori e
ancore in `/var/lib/haccp-backup/crm-prima-del-ripristino-<data>/`. Se un ripristino interrotto è
stato rilanciato le cartelle possono essere più di una: registro e operatori stanno nella prima, le
ancore possono stare nell'ultima. Nell'ordine:

1. `sudo haccp-crm-comando registro-verifica`;
2. `sudo haccp-crm-comando sessioni-chiudi --tutte`;
3. rifare le disattivazioni e le creazioni di operatori fatte dopo il backup (`registro.tsv`,
   `operatori.tsv`);
4. per **ogni** operatore attivo `password-azzera` e poi `secondo-fattore-azzera`. Vale solo il
   secondo collegamento: rifà password e secondo fattore, dura 24 ore e si apre a CRM avviato;
5. confrontare stato, piano ed eccezioni delle aziende con `registro.tsv` e rifare i cambi persi;
6. rifare le cancellazioni di dati personali fatte dopo il backup (note, referenti);
7. `sudo rm /etc/haccp/crm-fermo && sudo systemctl start haccp-crm`, e annotare chi ha ripristinato,
   quando e quale snapshot.

A controlli finiti, e comunque entro 30 giorni, cancellare a mano la cartella messa da parte:
contiene dati personali. Se il registro attuale non si legge lo script chiede una seconda
conferma, solo da un terminale; senza, si ferma e non cambia niente. Se si interrompe a metà dice a
che punto è arrivato e quali servizi sono fermi.

Se `registro-verifica` esce con 3 perché il database è più vecchio dell'ultima ancora (per esempio è
stato rimesso a mano solo il dump), si mette da parte `registro.jsonl` e si rimette quello dello
stesso snapshot. Non si cancella: senza il file la verifica lo segnala come scomparso.

Su un **server nuovo**: `installa.sh --crm` prima del ripristino. La chiave dei secondi fattori è
diversa, perché non sta nei backup: il punto 4 la rende comunque superflua.

**Tornare a una versione di prima del CRM:** prima `sudo systemctl disable --now haccp-crm`, perché
quel rilascio non contiene il CRM.

**Per chi sviluppa:** le funzioni di `crm_lettura` e `crm_azioni` già installate non si cambiano con
`CREATE OR REPLACE`: nella migrazione servono `DROP`, `CREATE` e `REVOKE … FROM PUBLIC`.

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
