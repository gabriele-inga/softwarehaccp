# Mettere online il sito

Aggiornata il 16/12/2026. Hosting, dominio e servizio email non sono decisi: i punti segnati **[hosting]** cambiano secondo la scelta.

- **Provato su un computer:** installazione pulita, compilazione, cartella minima del server, avvio, intestazioni, modulo con il servizio email spento. L'invio è provato solo con un server email finto.
- **Mai provato:** un server vero, https, il proxy, un servizio email vero.

## In breve

1. Raccogli i dati che mancano e falli inserire nelle pagine (punto 1).
2. Prepara dominio, hosting e casella email (punto 2).
3. Sul tuo computer: compila il sito (punto 3).
4. Sul server: copia i file, scrivi `.env`, controlla l'email, avvia (punto 4).
5. Metti https davanti al sito (punto 5).
6. Fai le prove prima di dare l'indirizzo a qualcuno (punto 6).

Negli esempi il dominio è `www.esempio.it`: sostituiscilo sempre con quello vero.

## 1. Da completare prima di andare online

### Dati nelle pagine

Li inseriscono `frontend` e `copywriter`, poi si ricompila.

| Dato | Dove |
|---|---|
| Email di contatto: la stessa di `EMAIL_CONTATTO`. Diventa pubblica | `src/content/pie-di-pagina.ts` (vale anche per la pagina demo), `privacy.md`, `cookie.md` |
| Ragione sociale, sede, partita IVA | `src/content/pie-di-pagina.ts`, `privacy.md` |
| Hosting, servizio email, registri delle visite, tempi di conservazione, responsabile della protezione dei dati, data | `src/content/privacy.md` |
| Data, indirizzo dell'informativa del programma | `src/content/cookie.md` |
| Verifica legale di privacy e cookie: dopo, va tolto il riquadro «Bozza da far verificare a un legale» | `src/content/privacy.md`, `cookie.md` |
| Logo e schermate definitivi | Oggi sono provvisori |
| Organizzazione nei dati strutturati | Da aggiungere quando c'è la ragione sociale |

### Variabili

Si scrivono in un file `.env`, copiato da `.env.example`, oppure nel pannello dell'hosting.

**Sul computer che compila.** Finiscono dentro le pagine: se cambiano, si ricompila.

| Variabile | Che cosa ci va | Se manca |
|---|---|---|
| `SITE_URL` | `https://` + dominio, senza barra finale `[DA DEFINIRE: dominio]` | Niente indirizzi canonici, sitemap e immagine di condivisione |
| `PUBLIC_APP_URL` | Indirizzo del programma `[DA DEFINIRE: indirizzo app]` | «Accedi» si vede ma non porta da nessuna parte |

**Sul server.** Si leggono all'avvio: se cambiano, si riavvia.

| Variabile | Obbligatoria | Che cosa ci va | Se manca |
|---|---|---|---|
| `SMTP_HOST` | sì | Server del servizio email `[DA DEFINIRE]` | Il modulo risponde con un errore |
| `SMTP_SICUREZZA`, `SMTP_PORTA` | no | `starttls` (587) o `tls` (465), secondo il fornitore | `starttls`, 587 |
| `SMTP_UTENTE`, `SMTP_PASSWORD` | di solito sì | Credenziali del servizio email `[DA DEFINIRE]` | Il servizio rifiuta l'invio: errore |
| `EMAIL_MITTENTE` | sì | Indirizzo sul nostro dominio `[DA DEFINIRE]` | Il modulo risponde con un errore |
| `EMAIL_DESTINATARIO` | sì | Chi riceve le richieste, meglio due indirizzi separati da virgola `[DA DEFINIRE]` | Il modulo risponde con un errore |
| `EMAIL_CONTATTO` | sì | Contatto alternativo `[DA DEFINIRE: email]` | Errori ed email di conferma mostrano `[DA DEFINIRE: email]` |
| **`PROXY_FIDATI`** | **sì, sempre dietro un proxy** | Numero di proxy davanti al sito (punto 5) | Limite per indirizzo di rete spento |
| `CONFERME_ORA` | no | Email di conferma all'ora, in tutto | 30 |
| `ORIGINI_CONSENTITE` | consigliata | `https://` + dominio; se il sito risponde anche senza `www`, tutti e due separati da virgola | Vale l'indirizzo con cui il sito è stato aperto |
| `HOST`, `PORT` | no | Dove ascolta il sito | `127.0.0.1`, `4321` |
| `HSTS` | dopo la prova di https | `si` | Intestazione non inviata |

## 2. Preparare dominio, hosting ed email

**Hosting.** Serve Node.js 24 con un processo sempre acceso, https e connessioni in uscita verso la porta SMTP (465 o 587: alcuni fornitori le bloccano, chiedilo prima).

Un hosting di soli file statici non basta, perché il modulo ha bisogno di un server. Su funzioni serverless servono cinque cambi: l'adattatore di Astro, le intestazioni del punto 5 nelle impostazioni dell'hosting, il blocco di `/_image` (oggi è in `src/server/avvio.mjs`), un contatore dei limiti condiviso (quello attuale è in memoria e vale per un solo processo) e, se SMTP è bloccato, un invio via API al posto di `src/server/smtp.ts`. Il resto di `src/server/` non cambia.

**Dominio.** Nel DNS fai puntare il dominio, con e senza `www`, al server. **[hosting]**

**Email.**

1. Crea o scegli la casella mittente sul dominio del sito.
2. Configura nel DNS SPF, DKIM e DMARC con i valori dati dal fornitore. Senza, le email finiscono facilmente nello spam.
3. Tieni da parte server, porta, utente e password: servono al punto 4.

## 3. Compilare, sul tuo computer

Servono Node.js 24 e una copia aggiornata del progetto. Nella cartella del progetto crea il file `.env` con `SITE_URL` e `PUBLIC_APP_URL`, poi:

```sh
npm ci
npm test
npm run build
grep -rnoE "DA DEFINIRE[^]]*|Bozza da far verificare" dist/client
```

`npm test` e `npm run build` devono finire senza errori. L'ultimo comando non deve trovare niente: ogni riga è un dato che manca ancora nelle pagine. Se trova qualcosa, torna al punto 1.

Il risultato è la cartella `dist/`.

## 4. Avviare, sul server **[hosting]**

**Copia i file.** In una cartella che non sia pubblica, per esempio `/srv/veloccp`, servono solo `dist/`, `src/server/`, `package.json` e `package-lock.json`, con gli stessi percorsi del progetto. `node_modules/` non si copia: si installa lì.

```sh
cd /srv/veloccp
npm ci --omit=dev
```

**Scrivi `.env`** nella stessa cartella, con le variabili del server, e proteggilo con `chmod 600 .env`. Contiene la password dell'email: mai nel repository, che è pubblico, né in una cartella condivisa. Se l'hosting ha un pannello per le variabili, usa quello.

**Controlla collegamento e credenziali**, senza spedire nulla:

```sh
node --env-file-if-exists=.env src/server/verifica-email.ts
```

Deve rispondere «Il server SMTP risponde e accetta le credenziali». Altrimenti dice quali variabili sistemare.

**Avvia:**

```sh
npm start
```

Compare «Sito avviato su http://127.0.0.1:4321». Da un altro terminale, `curl -I http://127.0.0.1:4321/` deve rispondere `200`.

**Fallo restare acceso.** Avviato a mano si ferma quando chiudi il terminale. Su un server Linux con systemd, fermalo con Ctrl+C e crea `/etc/systemd/system/veloccp.service` (esempio non ancora provato su un server; servono i permessi di amministratore):

```ini
[Unit]
Description=Sito veloCCP
After=network-online.target
Wants=network-online.target

[Service]
# Un utente senza privilegi, che possa leggere la cartella e il file .env
User=veloccp
WorkingDirectory=/srv/veloccp
# Il percorso di node lo dice il comando: which node
ExecStart=/usr/bin/node --env-file-if-exists=.env src/server/avvio.mjs
Restart=always
TimeoutStopSec=35

[Install]
WantedBy=multi-user.target
```

Poi `systemctl enable --now veloccp`. I messaggi del sito si leggono con `journalctl -u veloccp`, il riavvio è `systemctl restart veloccp`.

Da sapere:

- Non avviare direttamente `dist/server/entry.mjs`: funziona, ma le pagine restano senza intestazioni di sicurezza e `/_image` resta aperto: poche richieste a quell'indirizzo bloccano il sito e il modulo.
- Allo spegnimento (`SIGTERM`) il sito finisce gli invii in corso: lascia almeno 30 secondi prima della chiusura forzata. In Docker, per esempio, il valore normale è 10.
- Un solo processo: con più processi i limiti di invio valgono per ciascuno.
- `HOST=127.0.0.1` lo rende raggiungibile solo dal proxy sullo stesso server. In un container serve `0.0.0.0`.

## 5. https, proxy e intestazioni di sicurezza

**https e proxy [hosting].** Il certificato lo gestisce l'hosting o un proxy. Esempio con Caddy, non ancora provato:

```caddyfile
www.esempio.it {
	encode zstd gzip
	reverse_proxy 127.0.0.1:4321
}

esempio.it {
	redir https://www.esempio.it{uri} permanent
}
```

Caddy ottiene il certificato da solo e porta `http://` a `https://`: servono il DNS già attivo e le porte 80 e 443 aperte. Il proxy deve conservare l'intestazione `Host` (Caddy lo fa da solo).

> **Obbligatorio: dietro un proxy compila `PROXY_FIDATI` prima di aprire il sito al pubblico.** Senza, il limite di 5 richieste all'ora per rete non funziona.

Con un solo proxy come qui è `1`; con una CDN davanti è `2`. Valore troppo basso: tutti i visitatori contano come uno e dopo 5 richieste in un'ora il modulo respinge anche persone vere. Valore assente dietro un proxy interno, o più alto del numero vero di proxy: il limite per indirizzo di rete è spento, e nei log compare `limite_di_rete_non_attivo`. In quel caso una sola persona può riempirci la posta di richieste finte ed esaurire da sola le conferme dell'ora, che partirebbero verso persone che non hanno chiesto niente.

Con una CDN davanti, il proxy deve anche essere impostato per fidarsi dei suoi indirizzi (in Caddy `trusted_proxies`), altrimenti cancella l'indirizzo di chi visita e il limite resta spento.

I log di accesso del proxy contengono indirizzi di rete, che sono dati personali: tienili spenti (in Caddy lo sono se non li attivi) oppure indicane uso e durata nell'informativa.

**Intestazioni.** Le mette `src/server/avvio.mjs` su ogni risposta, pagine statiche comprese, con qualunque proxy o hosting che esegua Node. L'elenco è in quel file:

| Intestazione | Valore |
|---|---|
| `Content-Security-Policy` | `frame-ancestors 'none'`; il resto è nel meta tag che Astro scrive in ogni pagina |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Strict-Transport-Security` | `max-age=31536000`, solo con `HSTS=si` |

- Se l'hosting serve i file statici per conto suo, senza passare dal nostro processo, la tabella va ripetuta nelle sue impostazioni.
- **Non** usare `Referrer-Policy: no-referrer`: l'invio senza JavaScript arriverebbe con `Origin: null` e verrebbe respinto.
- `HSTS=si` obbliga i browser a usare https per un anno: attivalo quando https funziona sul dominio definitivo.

## 6. Prove prima di dare l'indirizzo a qualcuno

Usa il dominio vero al posto di `www.esempio.it`.

1. Il sito si apre in https; `http://` e l'indirizzo senza `www` portano a `https://www.esempio.it`.
2. `curl -sI https://www.esempio.it/` mostra le intestazioni del punto 5. Se https funziona, metti `HSTS=si`, riavvia e controlla che compaia anche `Strict-Transport-Security`.
3. Con il consenso di chi riceve, invia **una richiesta vera**: arriva a tutti i destinatari, «Rispondi» punta a chi ha scritto, arriva la conferma. Controlla anche lo spam.
4. Ripeti l'invio con JavaScript spento: si apre `/richiesta-ricevuta/`.
5. Cambia `SMTP_HOST` con un valore sbagliato, riavvia e invia: deve comparire «Richiesta non inviata» con il contatto, mai «ricevuta». Rimetti il valore giusto, riavvia e ripeti la prova 3.
6. `/robots.txt` e `/sitemap-index.xml` si aprono e contengono il dominio giusto.
7. `curl -sI https://www.esempio.it/_image` risponde `404`, e «Accedi» porta al programma.
8. Nei log non compare `limite_di_rete_non_attivo`: se c'è, rivedi `PROXY_FIDATI`.

Gli invii riusciti contano per il limite di 3 richieste all'ora per indirizzo email e 5 per rete: se compare «Hai già inviato più richieste», riavvia il sito per azzerarlo.

## 7. Nel tempo

**Pubblicare una modifica.** Compila sul tuo computer (punto 3). Sul server rinomina `dist/` in `dist-precedente/`, copia la nuova `dist/`, e anche `src/server/` e i due file `package` se sono cambiati; in quel caso rilancia `npm ci --omit=dev`. Riavvia e ripeti le prove 1, 3 e 6.

**Tornare indietro.** Rimetti `dist-precedente/` al posto di `dist/` e riavvia. Se erano cambiati anche gli altri file, rimetti anche quelli: conviene conservarne una copia insieme.

**Controllare i log.** Ci sono solo codici, mai dati delle persone.

- `invio_fallito` e `servizio_non_configurato`: richieste che non ci sono arrivate. Da sistemare subito.
- `destinatario_rifiutato`: la richiesta è arrivata, ma il servizio email ha rifiutato almeno uno degli indirizzi di `EMAIL_DESTINATARIO`. Controlla presto che siano giusti e attivi: se smette di funzionare anche l'altro, il modulo risponde con un errore.
- `conferma_oltre_il_tetto`: la richiesta è arrivata a noi, ma in un'ora sono già partite tutte le conferme previste. Se le richieste sono vere, rispondi tu e alza `CONFERME_ORA`; se sono finte, controlla `PROXY_FIDATI`.
- `conferma_fallita`: la richiesta è arrivata a noi, ma chi ha scritto non ha ricevuto la conferma.

**Leggere ogni tanto la casella mittente** (`EMAIL_MITTENTE`). Se il servizio accetta un'email e la respinge più tardi, nei log non compare niente: l'avviso arriva lì. Deve quindi essere una casella vera, che qualcuno apre.

**Le richieste esistono solo come email:** non c'è un archivio da cui recuperarle. Per questo conviene indicare due destinatari.

**Aggiornamenti.** Aggiorna Node e le dipendenze (`npm outdated`, `npm audit`) sul tuo computer, poi pubblica come una modifica. Non usare `npm audit fix --force`: può cambiare versioni importanti.
