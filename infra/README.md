# Produzione self-hosted (Docker Compose)

Stack di `docker-compose.prod.yml` (F-090):

| Servizio       | Cosa fa                                                                          | Porte                |
| -------------- | -------------------------------------------------------------------------------- | -------------------- |
| `web`          | Caddy: PWA con gli header di sicurezza, reverse proxy di api e storage, TLS      | 80, 443 (uniche)     |
| `api`          | API Fastify                                                                      | solo interna         |
| `worker`       | job (email, notifiche, PDF con Chromium, scadenze, antivirus)                    | nessuna              |
| `postgres`     | PostgreSQL 16 con RLS                                                            | nessuna, rete `dati` |
| `storage`      | SeaweedFS, storage S3 dei file (URL firmati serviti da Caddy su `/haccp/*`)      | nessuna, rete `dati` |
| `migrate`      | job a ogni avvio: ruoli, database, migrazioni, coda dei job                      | —                    |
| `storage-init` | job a ogni avvio: bucket `haccp` (con versioning dove supportato)                | —                    |
| `clamav`       | facoltativo (`--profile antivirus`, piano Pro): antivirus sugli upload (F-100)   | nessuna              |

La rete `dati` è interna: PostgreSQL e lo storage non hanno porte pubblicate né uscita verso
Internet. Lo storage è SeaweedFS perché le immagini community di MinIO non sono più distribuite;
al suo posto va bene qualsiasi S3 compatibile (anche uno S3 UE su VPS): basta cambiare le `S3_*`.

## Requisiti

- Linux con Docker Engine 24+ e il plugin compose v2 (`docker compose version`).
- 2 CPU, 4 GB di RAM (6 GB con ClamAV), 20 GB di disco più i dati.
- Con un dominio: record DNS verso il server e porte 80/443 raggiungibili (Caddy ottiene il
  certificato da solo). In alternativa un tunnel (es. Cloudflare Tunnel) verso la porta 80:
  la scelta dell'esposizione è aperta (Q-113).

## Primo avvio

```bash
git clone <repository> haccp && cd haccp/infra
cp .env.prod.example .env
# Compila .env: URL_PUBBLICO, DOMINIO, le password (openssl rand -base64 32),
# AUTH_SECRET, DUE_FATTORI_CHIAVE (openssl rand -base64 32), SMTP_*, OPERATORE_EMAIL.
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps        # tutti "healthy" o "exited (0)" per i job
curl -fsS http://localhost/ready                     # {"stato":"pronto",...}
```

Con l'antivirus (piano Pro): `CLAMAV_URL=tcp://clamav:3310` nel `.env` e
`docker compose -f docker-compose.prod.yml --profile antivirus up -d`.

Con le notifiche push (piano Pro, F-094): genera le chiavi una volta con
`pnpm --filter @haccp/worker vapid` e metti `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (ed
eventualmente `VAPID_CONTATTO=mailto:…`) nel `.env`. Il worker deve poter raggiungere i servizi
push dei browser (`fcm.googleapis.com`, `updates.push.services.mozilla.com`,
`web.push.apple.com`, `*.notify.windows.com`).

Prova completa da zero con segreti casuali (costruzione, avvio, `/ready`, PWA e header, rete
interna, caricamento e scaricamento di un file, PDF dal worker, poi tutto rimosso):

```bash
infra/smoke-test.sh
```

La stessa prova gira nella CI (job "Stack di produzione").

## Aggiornamento

```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build   # migrate gira da solo prima dell'api
```

## Operazioni

- Log: `docker compose -f docker-compose.prod.yml logs -f api worker` (JSON, solo identificativi).
- Salute: `/health` (processo) e `/ready` (DB e storage) su `URL_PUBBLICO`; il worker ha il suo
  controllo (battito) nello stato del container.
- Comandi dell'operatore: `docker compose -f docker-compose.prod.yml exec api node --import tsx
  src/ops/accessi.ts --email …` (vedi `CLAUDE.md`).
- Backup e ripristino: F-091 (database, storage e volume `ancore` delle ancore dell'audit).

## Proxy aziendale con ispezione TLS

Se la macchina che costruisce le immagini esce su Internet da un proxy che ispeziona il TLS,
indica la CA del proxy nel `.env` (solo per la costruzione, non resta nelle immagini):

```bash
CA_AGGIUNTIVA=/percorso/ca-del-proxy.crt
```

## Windows (WSL2)

1. Installa WSL2 con Ubuntu e Docker Desktop con l'integrazione WSL attiva (oppure Docker Engine
   dentro Ubuntu).
2. Clona il repository **dentro il filesystem di Linux** (es. `~/haccp`, non in `/mnt/c/…`:
   molto più veloce e senza problemi di permessi).
3. Segui "Primo avvio" dal terminale Ubuntu.
4. Per raggiungere il server da altri dispositivi della rete serve il port forwarding di Windows
   verso WSL (o Docker Desktop, che pubblica le porte sull'host); per l'uso in produzione è
   preferibile un server Linux dedicato.
