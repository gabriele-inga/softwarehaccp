# Decisioni aperte — sessione con Gabriele (dal 2026-12-13)

Documento di lavoro per Robert. Raccoglie le decisioni prese con Gabriele sulle domande aperte e le schede da portare al consulente HACCP o al legale. **Non modifica** `DOMANDE_CONSULENTE.md`, `FEATURES.md` né `PROGRESS.md`. Ogni sezione dice cosa riportare in quei file; decide Robert.

Regole seguite:
- nessun obbligo normativo, limite, temperatura, frequenza o tempo di conservazione inventato;
- le fonti sono citate con il link;
- dove un valore non è fissato da una fonte, resta configurabile e vuoto.

Contesto già deciso, da non riaprire qui:
- pubblicazione su VPS in UE con la compose di produzione di F-090 (proposta a Robert per chiudere Q-113);
- prezzi e limiti dei piani (Q-202/Q-203), SLA (Q-206), nome e dominio (Q-207), proprietà dei dati (Q-204): restano con i default in uso.

## Stato

| # | Punto | Esito | Feature toccate |
|---|---|---|---|
| A1 | Q-114 Servizi AI esterni | **Deciso in parte (2026-12-13):** si sblocca solo F-141; fornitore e assistente AI da una pianificazione dedicata | F-141, F-151 |
| A2 | Q-108 Notifiche SMS/WhatsApp | **Deciso (2026-12-13):** niente SMS né WhatsApp; bastano notifiche in-app, email e push | F-115 |
| A3 | Q-107 Sensori di temperatura | **Deciso (2026-12-13):** non ora; si fanno alla prima richiesta di un cliente | F-112, F-113, F-149, F-150 |
| A4 | Q-109 Lingue aggiuntive | **Deciso (2026-12-13):** inglese per l'interfaccia operatore dopo il lancio; altre lingue a richiesta | F-109 |
| A5 | Q-112 Docker nei test | **Deciso (2026-12-13):** Q-112 chiusa; **Docker eliminato ovunque, produzione compresa**; il modo di installare sul VPS lo decidono Gabriele e Robert | F-016, F-090, F-091, F-092, F-093 |
| B6 | Q-022 Avvertenza legale | **Scheda pronta (2026-12-13):** impostazione «due livelli + avvisi sulle bozze» da proporre al legale | F-089 |
| B7 | Privacy, termini, DPA | da preparare | F-083 |
| B8 | Q-021 Controllo dei lavoratori | da preparare | — |
| B9 | Q-208 Vista dell'ispettore dal QR | da preparare | F-172 (fatta col default) |
| B10 | Contenuti HACCP Q-001…Q-026 | da preparare | F-084, F-101, F-106, F-107, F-114 |

---

## Parte A — Decisioni di Gabriele e Robert

### A1. Q-114 — Servizi di intelligenza artificiale esterni

**Decisione (2026-12-13, Gabriele):**
1. **Si sblocca solo F-141** (lettura del DDT da foto). F-151 resta bloccata.
2. **Obiettivo finale:** un assistente AI interno a tutto il programma. Deve:
   - fare da agente: esegue azioni su richiesta, anche a voce (per esempio «cambia la temperatura di questa NC»);
   - fare da supporto: spiega come si fa una cosa a chi non lo sa.
   Prima di costruirlo serve una **pianificazione dedicata**, in una sessione a parte, che dica se conviene e come. Tra i temi: rivendere a consumo i crediti del modello più conveniente, oppure fare altro.
3. **Il fornitore non si sceglie qui.** Si sceglie nella pianificazione dell'assistente, così F-141 e l'assistente usano lo stesso fornitore: un solo DPA e un solo sub-responsabile in più.

**Vincoli fissati, validi per qualunque fornitore:**
- **Dati trattati in UE**, con DPA del fornitore (art. 28 GDPR) e fornitore elencato tra i sub-responsabili.
  - L'API diretta di Anthropic oggi offre solo elaborazione «USA» o «globale», non «UE». Claude si può quindi usare solo tramite AWS Bedrock (regioni UE) o Google Vertex AI (multi-regione «eu»).
- **Funzione spenta di default.** La attiva l'admin dell'azienda.
- **Conferma umana:** nulla viene registrato senza la conferma dell'operatore (già nei criteri di F-141).
- **Minimizzazione:**
  - per F-141 si invia solo la foto del DDT;
  - per l'assistente si inviano solo i dati che l'utente può già vedere, con i nomi degli addetti sostituiti da un codice.
- **Nessun valore HACCP proposto dall'AI** (limiti, frequenze, durate): sono scelte del consulente.

**Opzioni valutate per il fornitore** (da riprendere nella pianificazione):

| Opzione | Pro | Contro |
|---|---|---|
| Mistral, endpoint UE (`api.eu.mistral.ai`) | Società UE, nessun trasferimento extra-UE; [DPA pubblico](https://legal.mistral.ai/terms/data-processing-addendum); modello OCR per documenti; basta una chiave API | Qualità su DDT difficili da provare. La [conservazione zero](https://docs.mistral.ai/admin/monitor-comply/zero-data-retention) va chiesta e la approva Mistral; senza, i log restano circa 30 giorni secondo fonti non ufficiali |
| Claude su AWS Bedrock, regioni UE | Estrazione strutturata e uso di strumenti (agente) di alta qualità; regione singola possibile | Fornitore USA; serve un account AWS con IAM. Il [profilo geografico «eu»](https://docs.aws.amazon.com/bedrock/latest/userguide/geographic-cross-region-inference.html) smista le richieste tra regioni UE; per una regione sola serve l'inferenza in-region. Listino Bedrock diverso da quello Anthropic |
| Claude o Gemini su Google Vertex AI «eu» | [Endpoint multi-regione UE](https://cloud.google.com/vertex-ai/generative-ai/docs/learn/data-residency) | Come Bedrock, su Google; quali modelli sono disponibili su «eu» va verificato modello per modello |
| Azure OpenAI «Data Zone EU» | [Elaborazione nelle regioni UE](https://learn.microsoft.com/en-us/azure/ai-services/openai/how-to/deployment-types) | Equivalente alle due precedenti, non aggiunge nulla |

**Costi indicativi** (stime del 2026-12-13, da verificare sui listini al momento della scelta):
- **F-141:** meno di 1 centesimo per DDT. A 20 DDT a settimana per sede, meno di 1 € al mese per sede.
- **Assistente:** qualche centesimo per domanda, perché ogni domanda porta con sé i dati di contesto.

**Da riportare (decide Robert):**
- `DOMANDE_CONSULENTE.md`, Q-114: stato «RISPOSTA PARZIALE (2026-12-13)» con i punti 1–3 e i vincoli qui sopra.
- `FEATURES.md`:
  - F-141 da `[!]` a `[ ]`, con questa nota: «fornitore da scegliere nella pianificazione dell'assistente AI (Q-114); lettore dietro un'interfaccia neutra, in demo e nei test un lettore finto, nessuna chiamata esterna finché il fornitore non è scelto».
  - F-151 resta `[!]`, con «Bloccata da: pianificazione dell'assistente AI (Q-114), Q-022».
- Pianificazione dell'assistente: sessione separata (proposta di prompt preparata in questa sessione). Il risultato atteso è un documento di proposta da discutere, non codice.

### A2. Q-108 — Canali di notifica: SMS e WhatsApp

**Decisione (2026-12-13, Gabriele):** **niente SMS né WhatsApp.** Bastano i canali già fatti:
- notifiche nell'app;
- email immediate e riepilogo giornaliero (F-071);
- push web (F-094).

**Motivazione:**
- I canali attuali coprono i controlli mancati, i valori fuori limite, le NC e le scadenze.
- Un SMS servirebbe solo per avvisare subito qualcuno che non guarda né l'app né la posta, per esempio un allarme notturno dei sensori. Questo caso si potrà riaprire se un cliente lo chiede.
- In più, SMS e WhatsApp portano:
  - un sub-responsabile in più;
  - la gestione dei numeri di telefono degli utenti;
  - per WhatsApp, la verifica Business di Meta, i template approvati e il consenso dei destinatari.

**Opzioni valutate:**

| Opzione | Costo indicativo |
|---|---|
| SMS solo per gli allarmi critici, dopo i sensori | circa 0,05–0,07 € + IVA a SMS con [OVHcloud](https://www.ovhcloud.com/it/sms/prices/); circa 0,09 $ con [Twilio](https://www.twilio.com/sms/pricing/it) |
| SMS + WhatsApp nell'Enterprise (default precedente) | WhatsApp «utility» circa 0,025–0,03 a messaggio ([listino Meta](https://developers.facebook.com/docs/whatsapp/pricing); cifre per l'Italia da fonti terze) |
| Solo WhatsApp | come sopra |
| Telegram | gratuito, ma nessun DPA praticabile |

**Nota per iPhone.** Le push web arrivano solo con iOS/iPadOS 16.4 o successivo e con la PWA aggiunta alla schermata Home (già spiegato nel profilo da F-094). Per chi non la installa resta l'email.

**Da riportare (decide Robert):**
- `DOMANDE_CONSULENTE.md`, Q-108: stato «RISPOSTA (2026-12-13)», niente SMS/WhatsApp.
- `FEATURES.md`: F-115 → `[x] ANNULLATA – Q-108 (2026-12-13): bastano in-app, email e push; si riapre con una feature nuova se un cliente chiede gli SMS per gli allarmi critici`.

### A3. Q-107 — Sensori di temperatura / IoT

**Decisione (2026-12-13, Gabriele):** **non ora.** I sensori si fanno **quando il primo cliente li chiede**, eventualmente partendo dal suo modello di sensore. Fino ad allora F-113, F-149 e F-150 restano in backlog, senza priorità.

**Cosa resta valido per quando si riprende:**
- **Strada tecnica valutata come più adatta: ingestione generica, «porta il tuo sensore».**
  - Endpoint con un token per dispositivo, sopra l'API pubblica di F-112.
  - Adattatori per i formati più diffusi: webhook dei network server LoRaWAN come The Things Stack e ChirpStack, webhook delle cloud dei fornitori.
  - Un kit di riferimento provato e documentato, non rivenduto.
- **Protocollo.** Celle e congelatori sono involucri metallici: Wi-Fi e Bluetooth passano male. Lo standard di fatto è **LoRaWAN EU868**, con una sonda esterna (cavo piatto dalla guarnizione) e un gateway per sede.
- **Costi indicativi per il cliente** (listini di rivenditori UE, dicembre 2026, da riverificare):
  - sonda circa [35–90 €](https://invibitshop.com/collections/cold-chain-sensors): Dragino LHT65N circa 38 €; Milesight EM300-TH circa 46–62 €; con due sonde esterne circa 70–92 €;
  - gateway circa 130–250 € per sede.
- **Alternative scartate per ora:**
  - kit nostro rivenduto: magazzino, garanzie e assistenza hardware sono troppo per due persone;
  - integrazione con la cloud di un solo fornitore, per esempio [Monnit](https://monnit.com/applications/food-service-monitoring/): dipendenza da un marchio e dati su una cloud terza, spesso fuori UE.
- **Lato HACCP:** i limiti restano quelli del punto di controllo, configurati dal consulente. Due domande vanno al consulente prima di F-149 e sono nella scheda B10:
  - se la lettura automatica vale come registrazione;
  - come si documenta la taratura delle sonde.

**Da riportare (decide Robert):**
- `DOMANDE_CONSULENTE.md`, Q-107: stato «RISPOSTA (2026-12-13)»: non ora, alla prima richiesta di un cliente; strada preferita «ingestione generica + kit di riferimento LoRaWAN».
- `FEATURES.md`:
  - F-113 resta `[!]`, con «Bloccata da: richiesta di un cliente (Q-107, 2026-12-13)»;
  - F-149 e F-150 restano `[ ]` (dipendono da F-113).

### A4. Q-109 — Lingue

**Decisione (2026-12-13, Gabriele):**
- **Inglese per l'interfaccia dell'operatore**, con il selettore della lingua per utente, **dopo il lancio**.
- **Altre lingue solo quando un cliente le chiede**, con lo stesso meccanismo.
- Gli export PDF restano in italiano, come già nei criteri di F-109.

**Motivazione:**
- L'inglese fa da lingua ponte e si scrive da sinistra a destra: nessun cambio di layout.
- Il selettore prepara le lingue successive.
- Tradurre subito più lingue impegnerebbe per sempre a tradurre ogni nuova stringa in tutte. In più servono revisori madrelingua a pagamento e, per l'arabo, il layout da destra a sinistra.
- Dati di contesto: il [XV rapporto del Ministero del Lavoro](https://www.lavoro.gov.it/priorita/pagine/xv-rapporto-annuale-gli-stranieri-nel-mercato-del-lavoro-italia-2025) indica che alloggio e ristorazione assorbono circa il 18,5% degli occupati stranieri; tra gli stranieri le comunità più numerose sono rumena, albanese e marocchina. Non è stato trovato un dato per nazionalità riferito alla sola ristorazione.

**Perimetro e limiti:**
- **Si traducono solo i testi del programma.** Oggi le stringhe i18next sono circa 4.000 in 56 moduli; quelle dell'interfaccia operatore sono circa 1.000 (comune, accesso, registri, NC, pulizie, igiene, giacenze, etichette interne, emergenze, notifiche, push, tema, testi, dashboard).
- **I contenuti scritti dal consulente restano in italiano:** nomi dei punti di controllo, istruzioni, procedure, azioni correttive. Non si traducono in automatico, perché diventerebbero testi HACCP non validati.
- Stima: circa 1,5–2 giornate, cioè selettore, traduzione, revisione e un test che nessuna chiave inglese manchi rispetto all'italiano.

**Da riportare (decide Robert):**
- `DOMANDE_CONSULENTE.md`, Q-109: stato «RISPOSTA (2026-12-13)».
- `FEATURES.md`, F-109:
  - da `[!]` a `[ ]`, da prendere dopo il percorso 5;
  - criteri: «inglese per l'interfaccia operatore; altre lingue a richiesta di un cliente; contenuti del consulente ed export PDF in italiano; test di completezza delle chiavi».

### A5. Q-112 — Docker nei test automatici

**Decisione (2026-12-13, Gabriele):**
1. **Q-112 è chiusa.** I test non hanno bisogno di Docker:
   - `pnpm test` avvia un PostgreSQL 16 embedded (F-002);
   - gli E2E usano lo stesso avvio di `pnpm demo`;
   - la CI ha un Postgres di servizio.
2. **L'opzione del server domestico non c'è più** (Q-104, Q-113).
3. **Docker va eliminato ovunque, anche in produzione sul VPS.**
4. **Come installare il programma sul VPS senza container lo decidono Gabriele e Robert.**

> **Attenzione, per Robert.** Questo cambia la proposta di pubblicazione già inviata, che prevedeva il VPS UE con la compose di produzione di F-090. Il VPS in UE resta; cambia il modo di installarci il programma.

**Cosa tocca l'eliminazione di Docker** (elenco per la decisione, nessun file modificato in questa sessione):

| Elemento | Oggi | Con la decisione |
|---|---|---|
| F-090 Docker Compose di produzione `[x]` | `infra/docker-compose.prod.yml`, `infra/docker/Dockerfile`, `infra/caddy/`, `infra/postgres/init/`, guida `infra/README.md` | Sostituita da un'installazione senza container (vedi opzioni sotto) |
| F-091 Backup e restore testati `[~]` | `infra/backup/` con il proprio `Dockerfile` | I backup girano come servizio o timer di sistema, oppure li fa il provider del DB |
| F-092 Monitoraggio `[ ]` | — | Da progettare sul nuovo modo di installare |
| F-093 Esposizione e TLS `[!]` (Q-113) | Tunnel Cloudflare oppure port forwarding | Decade la parte sul server domestico: HTTPS direttamente sul VPS (per esempio Caddy) |
| F-016 CI | Job «Stack di produzione (Docker)» con `infra/smoke-test.sh` | Da sostituire con una prova dell'installazione su un runner Ubuntu pulito |
| Sviluppo | `infra/docker-compose.dev.yml` (Postgres, SeaweedFS, Mailpit, ClamAV) | Da eliminare: `pnpm demo` e `pnpm db:locale` coprono già lo sviluppo |
| Documenti | `CLAUDE.md` (righe «Servizi di sviluppo» e «Produzione self-hosted (F-090)»), `README.md`, `infra/README.md`, `docs/02-moduli.md`, `docs/04-architettura.md` (riga 106: «Docker è necessario per i test di integrazione») | Da aggiornare |
| Q-113 | Tunnel o IP pubblico, backup off-site, UPS | Resta solo la destinazione dei backup off-site |

**Opzioni per l'installazione sul VPS** (da decidere con Robert):

| Opzione | Pro | Contro |
|---|---|---|
| A. Tutto sul VPS come servizi di sistema (systemd): Node 22, PostgreSQL 16, Caddy, ClamAV facoltativo, Chromium per i PDF. File su disco (già supportati da F-134), backup off-site cifrati. Installazione con uno script ripetibile provato in CI | Costa solo il VPS; un solo fornitore; servizi uguali a quelli della compose | Aggiornamenti di sistema e di PostgreSQL a carico vostro |
| B. App sul VPS + PostgreSQL e storage S3 gestiti da un provider UE | Backup e ripristino puntuale del DB a carico del provider | Costa di più; due o tre servizi da gestire |
| C. PaaS UE che avvia app Node senza Docker (per esempio Clever Cloud) | Quasi nessuna gestione | Costa di più e lega al provider; Chromium e ClamAV nel worker più complicati |

Consiglio dato in sessione: **A**, perché è la più vicina a quello che c'è già.

**Da riportare (decide Robert):**
- `DOMANDE_CONSULENTE.md`:
  - Q-112: «RISPOSTA (2026-12-13): superata; Docker eliminato da sviluppo, test e produzione»;
  - Q-104 e Q-113: «server domestico scartato; VPS UE senza container, modo di installazione da decidere».
- `FEATURES.md`:
  - una feature nuova «Installazione di produzione senza container sul VPS», che sostituisce la compose di F-090;
  - le note su F-091, F-092 e F-093;
  - la rimozione del job Docker dalla CI e della compose di sviluppo.
  Va decisa dopo la scelta tra A, B e C.
- `CLAUDE.md` e i documenti elencati sopra, nella stessa PR della feature nuova.

---

## Parte B — Schede per il consulente HACCP e per il legale

Qui **non si decide**. Ogni scheda contiene:
- la domanda da portare al professionista;
- cosa fa oggi il programma (con i file);
- le fonti trovate;
- le opzioni e cosa sbloccano.
Dove Gabriele ha espresso una preferenza, la scheda la riporta come proposta da sottoporre.

### B6. Q-022 — Avvertenza legale in interfaccia, PDF e termini (per il legale)

**Domanda per il legale:**
- Quali avvertenze mostrare, dove e con quale formulazione, perché nessuno pensi che il programma attesti la conformità o sostituisca il consulente?
- Come scrivere nei termini di servizio la limitazione di responsabilità del fornitore, e come farla accettare?

Blocca F-089, che serve per pubblicare.

**Cosa fa oggi il programma:**
- **Piè di pagina di tutti i PDF** (manuale, piano, registri, NC, allergeni, etichette, schede prodotto, pacchetto per l'ispezione…). Una sola frase provvisoria, in `packages/pdf-templates/src/disclaimer.ts`: *«Documento generato tramite software di supporto alla gestione dell'autocontrollo. La conformità normativa dipende dalla corretta applicazione delle procedure definite dall'operatore del settore alimentare e dal proprio consulente.»*
- **Pagina `/termini`: segnaposto** marcato «DA VALIDARE CON UN LEGALE». Unica sezione scritta, «Uno strumento di supporto»: *«Il programma aiuta a tenere i registri: limiti, frequenze e procedure sono quelli impostati dall'azienda e dal suo consulente, che restano responsabili dell'autocontrollo.»* (`apps/web/src/i18n/it/legale.ts`).
- **Registrazione e creazione dell'azienda:** solo il link «Prima di continuare leggi: termini, privacy». **Nessuna casella di accettazione**, nessuna versione dei termini registrata.
- **Email:** nessuna avvertenza. Il piè di pagina dice solo che l'email è automatica.
- **Avvisi sparsi già presenti:**
  - autovalutazione: «non è una valutazione di conformità e non sostituisce le verifiche…»;
  - creazione dell'azienda: «limiti e frequenze devono essere definiti dal tuo consulente»;
  - etichette: «la responsabilità delle informazioni resta dell'operatore».
- **Test automatici** vietano nei testi:
  - «certificat…», «garantit…/garantisc…», «a norma», «conformità garantita», «conforme alla legge/normativa», «firma digitale/qualificata»;
  - in `apps/web/src/i18n/it.test.ts`, nelle email, nella vista dell'ispettore e nei PDF delle verifiche.

**Riferimenti da far valutare al legale:**
- [Reg. (CE) 852/2004, art. 1, par. 1, lett. a)](https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02004R0852-20210324): «la responsabilità principale per la sicurezza degli alimenti incombe all'operatore del settore alimentare».
- Codice civile:
  - [art. 1229](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:regio.decreto:1942-03-16;262~art1229), limiti ai patti di esonero da responsabilità;
  - [art. 1341](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:regio.decreto:1942-03-16;262~art1341), approvazione specifica per iscritto delle clausole che limitano la responsabilità nelle condizioni generali.
  Da chiedere: come si ottiene l'approvazione specifica in un contratto concluso online.
- [Codice del consumo (D.Lgs. 206/2005)](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-09-06;206), artt. 18–19: da verificare se la tutela contro le pratiche commerciali scorrette copre anche le **microimprese** clienti (molti ristoranti e bar). Varrebbe anche per i testi del sito e delle offerte.

**Impostazione proposta da Gabriele (2026-12-13): «due livelli + avvisi sulle bozze»:**

1. **Frase breve**, sempre visibile:
   - nel piè dei PDF (già c'è);
   - nel piè delle email;
   - nell'onboarding (creazione dell'azienda);
   - nella pagina «Informazioni» dell'app.
2. **Testo completo nei termini di servizio**, con la clausola di limitazione di responsabilità. In registrazione, due caselle:
   - «Accetto i termini di servizio e ho letto l'informativa privacy»;
   - «Approvo specificamente le clausole n. … (limitazione di responsabilità, sospensione, foro…)», ai sensi degli artt. 1341–1342 c.c.
   Il programma registra data, utente e **versione** dei termini accettata, e chiede una nuova accettazione quando la versione cambia.
3. **Avviso «bozza» sui documenti generati da modelli:**
   - manuale di autocontrollo (F-210);
   - piano da questionario (F-153);
   - pacchetti di partenza (F-104);
   - procedure dal catalogo (F-231);
   - etichette e schede prodotto.
   Distingue «dati registrati da voi» da «testo proposto dal programma».

**Bozze di testo da sottoporre al legale** (punti di partenza, non testi validati):
- **Frase breve:** quella attuale dei PDF (sopra).
- **Avviso bozza:** «Bozza preparata dal programma a partire da modelli di esempio. Va rivista, completata e approvata dal responsabile dell'azienda e dal consulente prima dell'uso.»
- **Piè delle email:** «Registri HACCP è uno strumento di supporto: limiti, frequenze e procedure sono quelli impostati dall'azienda e dal suo consulente.»
- **Indice dei termini di servizio**, da scrivere con il legale:
  - oggetto del servizio (strumento di supporto, non consulenza);
  - responsabilità dell'operatore del settore alimentare e del consulente;
  - limitazione di responsabilità del fornitore (nei limiti dell'art. 1229 c.c.);
  - disponibilità del servizio e manutenzioni (oggi nessuno SLA, Q-206);
  - backup;
  - dati del cliente (titolare/responsabile, rinvio al DPA, vedi B7);
  - prova, sospensione, disdetta, export e cancellazione dei dati (Q-204);
  - modifiche ai termini;
  - legge applicabile e foro.

**Dato mancante:** **chi è il fornitore del servizio** (ragione sociale, P.IVA, sede, PEC). Gabriele lo indicherà più avanti. Oggi il programma non ha nessun campo per questi dati: ci sono solo i dati legali del **cliente** (F-171).

**Cosa sblocca e da riportare (decide Robert):**
- F-089 resta `[!]` finché il legale non dà i testi. Il codice si può preparare prima.
- Feature nuove suggerite:
  - «Accettazione versionata dei termini con approvazione specifica delle clausole (artt. 1341–1342 c.c.)» (S–M);
  - «Avviso bozza sui documenti generati da modelli» (S);
  - «Dati del fornitore del servizio configurabili (ragione sociale, P.IVA, sede, PEC) mostrati in termini, privacy e piè del sito» (S).
