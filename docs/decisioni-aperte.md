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
| B7 | Privacy, termini, DPA | **Scheda pronta (2026-12-13):** elenco dei documenti e dati tecnici; sub-responsabili con autorizzazione generale e preavviso; modello di informativa per i dipendenti dei clienti | F-083 |
| B8 | Q-021 Controllo dei lavoratori | **Scheda pronta (2026-12-13):** posizione «più prudente» da proporre al legale | F-173 (modifica proposta) |
| B9 | Q-208 Vista dell'ispettore dal QR | **Scheda pronta (2026-12-13):** posizione «più prudente» da proporre al legale | F-172, F-253 (modifica proposta) |
| B10 | Contenuti HACCP Q-001…Q-026 | **Scheda pronta (2026-12-13):** 7 gruppi; Q-005 con tre modalità (predefinita per tipo di registro); Q-016 firma semplice, avanzata a richiesta | F-084, F-101, F-106, F-107, F-114 |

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
- **Test automatici** vietano nei testi le diciture di certificazione, di garanzia e di conformità alla legge, oltre a «firma digitale/qualificata». L'elenco esatto è nelle espressioni regolari di `apps/web/src/i18n/it.test.ts` (righe 33–44); controlli simili ci sono per le email, la vista dell'ispettore e i PDF delle verifiche.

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

### B7. Privacy, condizioni d'uso e DPA con i clienti (per il legale)

**Domanda per il legale:** scrivere i documenti che servono a pubblicare il servizio, sapendo che il fornitore ha due ruoli:
- è **titolare** per i dati di account, accesso e sicurezza degli utenti, e per i visitatori del sito;
- è **responsabile del trattamento** (art. 28 GDPR) per tutto ciò che le aziende clienti inseriscono nel programma. Le aziende restano titolari (default di Q-204).

**Documenti da preparare:**

| # | Documento | Note |
|---|---|---|
| 1 | Informativa privacy (art. 13 GDPR) per utenti e visitatori, con la parte sui cookie | Oggi solo cookie tecnici e `localStorage`. Il banner è solo informativo («Ho capito»), senza consenso. Da confermare con le [linee guida cookie del Garante del 10 giugno 2021](https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/9677876) |
| 2 | Termini di servizio | Vedi B6: indice, limitazione di responsabilità, doppia accettazione |
| 3 | **Accordo sul trattamento (DPA, art. 28) con i clienti** | Base possibile: [clausole contrattuali tipo, decisione di esecuzione (UE) 2021/915](https://op.europa.eu/en/publication-detail/-/publication/2b85eb9d-c72b-11eb-a925-01aa75ed71a1), che coprono i requisiti dell'art. 28, par. 3 e 4. Allegati: categorie di dati e di interessati, finalità, misure di sicurezza (art. 32), sub-responsabili |
| 4 | Elenco pubblico dei sub-responsabili | Già configurabile: variabile `SUB_RESPONSABILI` dell'api, mostrata in `/privacy` |
| 5 | Registro dei trattamenti (art. 30), come titolare e come responsabile | Il legale valuta l'esenzione per le imprese sotto i 250 dipendenti: non vale se il trattamento non è occasionale |
| 6 | Procedura per le violazioni di dati (artt. 33–34) | Il responsabile informa il titolare «senza ingiustificato ritardo» (art. 33, par. 2). Termine interno da fissare nel DPA |
| 7 | **Modello di informativa per i dipendenti dei clienti** | Scelta di Gabriele (2026-12-13): lo scrive il legale e il cliente, che resta titolare, lo adatta. Copre l'uso del programma, i registri con il nome dell'autore, le foto, il PIN, l'idoneità alla manipolazione (F-220). Si collega a B8 |
| 8 | Dati identificativi del fornitore sul sito | Ragione sociale, sede, P.IVA, PEC, REA: obblighi informativi dei servizi della società dell'informazione ([D.Lgs. 70/2003, art. 7](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2003-04-09;70), da verificare). Il fornitore va ancora indicato (B6) |
| 9 | Valutazione d'impatto (art. 35)? | Da valutare: i clienti trattano dati di dipendenti, compresi dati legati alla salute ridotti al minimo (F-220, motivi da elenco chiuso, nessuna diagnosi) |

**Scelta di impostazione per il DPA (Gabriele, 2026-12-13):** **autorizzazione generale ai sub-responsabili** con **preavviso** di ogni cambio e **diritto di opposizione** del cliente, fino al recesso. È lo schema previsto dalle clausole tipo; i giorni di preavviso li fissa il legale.

**Dati tecnici da consegnare al legale** (stato del codice al 2026-12-13):

- **Hosting:** VPS in UE. Provider da scegliere, per esempio Hetzner (Germania). **Senza Docker** (A5); modo di installazione da decidere.
- **Possibili sub-responsabili** (l'elenco definitivo dipende dalle scelte di A1 e A5):
  - provider del VPS;
  - provider SMTP per le email (variabile `SMTP_URL`, «provider UE», da scegliere). Le email contengono solo titolo e link;
  - storage dei file: disco del VPS oppure S3 UE;
  - destinazione dei backup off-site (`RESTIC_REPOSITORY`, da scegliere, Q-113);
  - monitoraggio degli errori: Sentry (regione UE) o GlitchTip self-hosted, **spento di default** (`ERROR_TRACKING_DSN`). Invia solo identificativi tecnici e maschera le email;
  - fornitore AI per F-141, quando sarà scelto (A1);
  - servizi push dei browser: Google FCM, Apple, Mozilla, Microsoft (`SERVIZI_PUSH`). Ricevono un messaggio **cifrato** `{titolo, corpo, link}` e l'indirizzo del dispositivo. Il legale valuta se vanno elencati come sub-responsabili.
  - **Nessun'altra chiamata esterna:** font serviti in locale, banca dati Ciqual locale, nessuna CDN.
- **Backup** (F-091, in corso): restic cifrato con dump del database, file e ancore dell'audit.
  - ogni giorno alle 02:15 (Europe/Rome), prova di ripristino il giorno 1 di ogni mese;
  - conservazione d'esempio nel codice: 7 giornalieri, 4 settimanali, 12 mensili;
  - backup fallito ⇒ allarme all'operatore.
- **Conservazione e pulizie oggi:**
  - sessioni e token di verifica cancellati 30 giorni dopo la scadenza;
  - file di export cancellati dopo 7 giorni;
  - caricamenti non confermati dopo 24 ore;
  - **registrazioni, NC, audit log e notifiche mai cancellati** (Q-005 aperta, B10);
  - log applicativi «90 giorni (ESEMPIO)» in `docs/10`, ma senza una configurazione nel codice.
- **Indirizzi IP e user agent** salvati in: log degli accessi (`audit_accessi`), audit log, sessioni, firme grafometriche. Nessuna cancellazione automatica.
- **Dati personali trattati per conto dei clienti:**
  - utenti: email, nome, cognome, ruolo, PIN in hash argon2id;
  - addetti: nome, cognome, mansione, data di cessazione;
  - attestati di formazione con file;
  - **idoneità alla manipolazione** (F-220): motivo da elenco chiuso, senza testo libero né diagnosi, visibile solo ad Admin e Responsabile HACCP, conservazione configurabile;
  - autore e orari delle registrazioni (dispositivo e server);
  - foto sulle registrazioni (l'app avvisa «non fotografare persone»);
  - firme: hash del contenuto ed eventuale firma disegnata (PNG);
  - dati del titolare dell'azienda: nome, codice fiscale, telefono, email;
  - clienti e fornitori: ragione sociale, P.IVA, indirizzi, referenti.
  - **Nessuna geolocalizzazione**: la bloccano gli header di sicurezza.
- **Disdetta:**
  - stati «sospeso» (sola lettura) e «disdetto» (nessun accesso);
  - **export completo** in ZIP (F-080, solo Admin): tabelle JSON/CSV, file e PDF;
  - la **cancellazione** dei dati dopo la disdetta **non è implementata**. Il percorso «sola lettura per N giorni → export → cancellazione» è da confermare (Q-204, `docs/10`).
- **Diritti degli interessati:**
  - «I miei dati» (`GET /me/dati-personali`) esporta account, preferenze, accessi, registrazioni e firme dell'utente (accesso e portabilità);
  - i dati del titolare si esportano e si cancellano;
  - la cancellazione dell'utente (art. 17) dipende da F-084 (B10, gruppo 1).

**Incongruenze trovate, da correggere** (per Robert):
- `docs/10-gdpr-sicurezza.md` dice che i file di export si cancellano dopo 30 giorni, il codice dopo 7 (`packages/shared/src/export.ts`).
- La conservazione dei backup nel codice (7/4/12) non coincide con il default di Q-206 (copia settimanale off-site conservata 90 giorni). Va scelta una delle due e allineato il documento.
- `infra/README.md` e la compose citano `infra/.env.prod.example`, che non esiste. Diventa superato con l'eliminazione di Docker (A5).
- `docs/04-architettura.md` cita Uptime Kuma, che non è nella compose (F-092).

**Cosa sblocca e da riportare (decide Robert):**
- Testi definitivi di `/privacy` e `/termini`: completano F-083.
- Feature nuove suggerite:
  - «Cancellazione dei dati del cliente dopo la disdetta, con periodo di sola lettura e export» (dipende da Q-204/Q-005);
  - «Pagina pubblica del DPA e avviso ai clienti dei cambi di sub-responsabile»;
  - «Modello di informativa per i dipendenti scaricabile dall'azienda» (testo del legale).

### B8. Q-021 — Controllo dei lavoratori: foto, orari, geolocalizzazione (per il legale/DPO)

**Domande per il legale:**
1. Il programma con cui i dipendenti compilano i controlli HACCP è uno **strumento utilizzato dal lavoratore per rendere la prestazione** ([art. 4, comma 2, L. 300/1970](https://www.brocardi.it/statuto-lavoratori/titolo-i/art4.html), testo riscritto dal D.Lgs. 151/2015)? Oppure è uno strumento da cui deriva **anche un controllo a distanza** (comma 1), che richiede accordo sindacale o autorizzazione dell'Ispettorato del lavoro?
2. Quali funzioni potrebbero spostarlo nel comma 1? Vedi l'elenco sotto: storici per persona, log degli accessi con IP, audit log.
3. A quali condizioni il cliente può usare quei dati nel rapporto di lavoro, anche disciplinare (comma 3: informazione adeguata sulle modalità d'uso e sui controlli, rispetto del GDPR; il [Codice privacy, art. 114](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2003-06-30;196~art114), rinvia all'art. 4)? Cosa scrivere nel modello di informativa per i dipendenti (B7, documento 7)?
4. Il consulente esterno, che vede i dati di più aziende clienti, ha bisogno di vedere i nomi completi degli addetti?

**Cosa fa oggi il programma:**

| Funzione | Cosa registra o mostra | Chi la vede |
|---|---|---|
| Registrazioni | Autore, ora del dispositivo («eseguito il»), ora del server («ricevuta il»), dispositivo | Chi ha i registri in lettura; la colonna «Autore» c'è anche nel PDF dei registri |
| Storico delle registrazioni | Nessun filtro per persona | — |
| **Storico pulizie per addetto (F-173)** | Data e ora, **nome completo**, esecuzione tardiva e motivo; **filtro per addetto** | Chi ha `registri` in lettura |
| Audit log | Tutte le operazioni, con IP e user agent | Admin, Responsabile HACCP, Consulente |
| Accessi | Ognuno vede i propri ultimi 30 accessi riusciti, con IP e dispositivo; quelli falliti solo l'operatore della piattaforma | L'interessato |
| Dispositivo condiviso (PIN) | Ultimo accesso del dispositivo | Admin |
| Foto sulle registrazioni (F-034) | Foto di prodotti e attrezzature; l'app avvisa «Fotografa solo prodotti, attrezzature e documenti: non fotografare persone» | Chi vede la registrazione |
| Idoneità alla manipolazione (F-220) | Motivo da elenco chiuso, senza diagnosi | Solo Admin e Responsabile HACCP |
| Geolocalizzazione | **Nessuna**: header `Permissions-Policy: geolocation=()` | — |
| Statistiche per persona | **Nessuna**: le statistiche (F-208) riguardano produzione, consumi, fornitori, clienti e costi | — |
| Vista dell'ispettore dal QR | Nomi completi nelle sezioni pulizie e attestati (vedi B9) | Chi ha il link |

**Orientamento del Garante.** La geolocalizzazione dei dipendenti con app su smartphone ricade nell'art. 4 ed è stata sanzionata più volte, anche per mancanza dell'informativa (per esempio il [provvedimento del 16 gennaio 2025, doc. web 10112287](https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/10112287)). Il default «nessuna geolocalizzazione» è coerente con questo orientamento; resta da far confermare al legale.

**Posizione del prodotto proposta da Gabriele (2026-12-13): «più prudente»:**
- autore e orari restano **solo per la tracciabilità HACCP**;
- **nessuna geolocalizzazione** e **nessun report di produttività per persona**;
- **togliere il filtro per addetto** dallo storico delle pulizie (F-173);
- **nomi completi negli storici solo per Admin e Responsabile HACCP.** Gli altri ruoli (dipendenti, auditor, eventuali altri) vedono le iniziali. Da chiedere al legale se il Consulente è tra quelli che vedono i nomi completi.

**Da riportare (decide Robert):**
- `DOMANDE_CONSULENTE.md`, Q-021: aggiungere la posizione proposta, con la nota «da validare con il legale».
- Feature nuova suggerita, «Storici senza profilazione per persona», da fare dopo il parere del legale (S–M):
  - togliere il filtro per addetto da F-173;
  - iniziali al posto dei nomi completi negli storici e nelle liste per i ruoli diversi da Admin e Responsabile HACCP;
  - il PDF dei registri tiene l'autore, perché è il documento di tracciabilità;
  - test sui permessi.

### B9. Q-208 — Cosa vede l'organo di controllo dal QR senza credenziali (per il legale/DPO)

**Domande per il legale:**
1. Il [Reg. (UE) 2017/625, art. 15, par. 1](https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:32017R0625) obbliga gli operatori, su richiesta delle autorità competenti, a concedere l'accesso «ai propri sistemi informatici di trattamento delle informazioni» (lett. b) e «ai propri documenti e a tutte le altre informazioni pertinenti» (lett. d), «entro i limiti di quanto necessario» per il controllo.
   - Basta come base giuridica (art. 6, par. 1, lett. c, GDPR) per mostrare all'ispettore i nomi degli addetti e i dati del titolare?
   - Cosa rientra nel «necessario»?
2. Un link **senza autenticazione** funziona per chiunque lo abbia. Con quali dati, durata e misure è accettabile (art. 32 GDPR)?
3. Serve identificare chi apre il link, o basta l'audit con IP e orario?

**Cosa fa oggi il programma** (F-172 e F-253, fatte con il default di Q-208; `packages/shared/src/accesso-ispettore.ts`, `apps/api/src/accesso-ispettore/rotte.ts`):
- **Sezioni** scelte dall'azienda a ogni generazione: anagrafica, manuale, piano, registri, NC, pulizie, analisi, procedure, strumenti, documenti, attestati, DDT, pacchetto PDF.
  - Selezione proposta: manuale, piano, registri, NC.
  - Marcate «con dati personali»: anagrafica, pulizie, attestati.
- **Dati personali per sezione:**
  - anagrafica: titolare con nome, cognome, **codice fiscale**, qualifica, **telefono**, **email**; sede legale, REA, PEC, visura, SCIA con ricevuta;
  - pulizie: **nome completo** dell'addetto per ogni esecuzione (fino a 200 voci);
  - attestati: **nome e cognome** completi;
  - registri e NC: solo riepiloghi e titoli;
  - procedure e strumenti: senza nomi;
  - DDT: nome del fornitore;
  - pacchetto PDF: registri con la colonna «Autore».
- **Durata:** 2, 8, 24, 72 o 168 ore, **8 di default**. Periodo dei registri fino a 1 anno.
- **Sicurezza:**
  - un link per sede: ogni nuova generazione revoca il precedente, e Admin e Responsabile HACCP possono revocarlo;
  - token casuale di 32 byte nel frammento dell'URL, nel database solo l'hash SHA-256;
  - limiti di frequenza: 120 richieste e 20 token non validi ogni 15 minuti per IP;
  - nessuna rotta di scrittura;
  - nell'audit: creazione (sezioni e durata), apertura, anteprima, download, export e revoca, con IP e user agent.

**Posizione proposta da Gabriele (2026-12-13): «più prudente»** (coerente con B8):
- nella vista del link, **iniziali** degli addetti (pulizie, attestati);
- **codice fiscale e telefono del titolare nascosti**; restano nome, qualifica, sede, REA, PEC, SCIA e visura;
- **nomi completi solo nel pacchetto PDF**, che l'azienda genera e consegna all'ispettore;
- **durata massima del link: 24 ore** (scelte 2, 8, 24; default 8).

Scartata per ora: l'identificazione dell'ispettore prima dell'apertura (nome ed ente, o codice dal tablet dell'azienda). Aggiunge un passaggio durante l'ispezione e il nome scritto non è verificabile.

**Da riportare (decide Robert):**
- `DOMANDE_CONSULENTE.md`, Q-208: aggiungere la posizione proposta, con la nota «da validare con il legale».
- Feature nuova suggerita, «Vista dell'ispettore con dati minimizzati», dopo il parere del legale (S):
  - iniziali nelle sezioni pulizie e attestati del link;
  - codice fiscale e telefono del titolare nascosti;
  - durata massima 24 ore;
  - test che il link non esponga nomi completi né codice fiscale.
  - Tocca F-172 e F-253 (corsia A).

### B10. Scheda unica per il consulente HACCP — contenuti Q-001…Q-026

**A chi va:** consulente HACCP o tecnologo alimentare. Per Q-005 e Q-024 anche il legale/DPO.

**Come leggerla.** Dal 2026-12-10 le scelte normative del progetto si sbloccano con **ricerche documentate** (`docs/ricerche/`, regola in `CLAUDE.md`): non si aspetta più la risposta del consulente per sviluppare. Al consulente quindi si chiede di:
1. **decidere** le poche questioni che restano davvero aperte (gruppi 1–4);
2. **validare** quello che il programma fa oggi con i default e con le ricerche (gruppi 5–7).

In ogni gruppo:
- la domanda, in breve;
- cosa fa oggi il programma;
- le opzioni;
- cosa sblocca la risposta.

Regola ferma in tutto il programma: limiti, frequenze, durate e tempi di conservazione sono **configurabili per azienda e sede**. Nel codice compaiono solo come esempi marcati con la fonte.

#### Gruppo 1 — Conservazione dei registri e dipendente cessato (Q-005, Q-024) → F-106, F-084

**Domande:**
- Q-005: per quanto tempo vanno conservati registrazioni, non conformità, documenti e audit log? I tempi cambiano per tipo di registro o di attività?
- Q-024: quando un dipendente lascia l'azienda o chiede la cancellazione (art. 17 GDPR), come si concilia con i registri che portano il suo nome?

**Cosa dicono le fonti trovate:**
- Reg. (CE) 852/2004, art. 5, par. 4, lett. c): gli operatori «conservano ogni altro documento e registrazione per un periodo adeguato» ([EUR-Lex, testo consolidato](https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02004R0852-20210324)). Il regolamento non fissa un numero.
- Intesa Stato-Regioni rep. atti 50/CSR del 5 maggio 2021, allegato operativo ([testo](https://www.statoregioni.it/media/3529/p-3-csr-atto-rep-n-50-5mag2021.pdf); sintesi in `docs/ricerche/F-244-richiami.md`). Per le **informazioni di rintracciabilità** indica periodi «indicativi»:
  - 3 mesi per i prodotti freschi;
  - 6 mesi dopo la data «da consumarsi entro»;
  - 12 mesi dopo il termine minimo di conservazione;
  - 2 anni negli altri casi.
  Riguardano la rintracciabilità, non tutti i registri HACCP.
- Per i documenti fiscali e contabili (DDT, fatture) valgono norme diverse dall'HACCP: lo valuta il legale o il commercialista.

**Cosa fa oggi il programma:**
- nessuna cancellazione automatica dei registri HACCP; conservazione «illimitata»;
- registrazioni immutabili, con le correzioni in versioni successive;
- l'utente cessato si disattiva, ma l'anagrafica non viene pseudonimizzata (F-084 bloccata).

**Opzioni da far scegliere:**

| Opzione | Descrizione |
|---|---|
| a | Un periodo unico per tutti i registri, impostato dall'azienda |
| b | Un periodo per tipo di registro, impostato dal consulente; i periodi indicativi dell'intesa 50/CSR come esempi con fonte per i dati di rintracciabilità |
| c | Periodo legato alla durata del prodotto (come l'intesa), dove il registro è collegato a un lotto |

Per Q-024:
- **pseudonimizzazione** dell'anagrafica alla cessazione (default proposto: «Utente cessato #1234», con la corrispondenza conservata dal titolare per il periodo di Q-005);
- oppure nome conservato fino alla fine del periodo di conservazione e poi pseudonimizzato.

**Preferenza proposta da Gabriele (2026-12-13):**
- **tutte e tre le modalità disponibili** nel programma, a scelta dell'azienda e del consulente;
- **predefinita: «per tipo di registro»**;
- nessuna cancellazione finché non è impostato un periodo.

**Cosa sblocca:** F-106 (conservazione configurabile e archiviazione), F-084 (utente cessato).

#### Gruppo 2 — Firma (Q-016) → F-114

**Domanda:** su quali atti serve una firma? Basta la firma elettronica semplice o serve quella avanzata o qualificata?

**Cosa fa oggi il programma (F-035):**
- firma elettronica semplice: utente autenticato, data e ora, hash del contenuto, firma disegnata facoltativa;
- usata per l'approvazione del piano, la chiusura delle NC e i riesami;
- l'interfaccia non usa mai «firma digitale» né «firma qualificata».

**Riferimenti da far valutare al legale:**
- [Reg. (UE) 910/2014 (eIDAS), art. 25](https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32014R0910): effetti giuridici delle firme elettroniche;
- [D.Lgs. 82/2005 (CAD), art. 20 e 21](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-03-07;82): valore probatorio del documento informatico.
Nessuna fonte trovata impone una firma avanzata sui registri HACCP. Il consulente conferma se basta la firma semplice.

**Opzioni:**

| Opzione | Descrizione |
|---|---|
| a | Firma semplice ovunque (stato attuale) |
| b | Firma avanzata o qualificata solo per l'approvazione del piano |
| c | Firma avanzata o qualificata su richiesta del cliente (Enterprise) |

**Preferenza proposta da Gabriele (2026-12-13):** **firma elettronica semplice ovunque**, come oggi. Firma avanzata o qualificata (F-114) **solo se un cliente la chiede**, nell'Enterprise.

**Cosa sblocca:** F-114 (integrazione con un provider di firma avanzata o qualificata).

#### Gruppo 3 — Ricevimento merci e fornitori (Q-012) → F-101

**Domanda:** quali verifiche si registrano al ricevimento? Serve la qualifica o valutazione dei fornitori, e con quali criteri?

**Cosa fa oggi il programma:**
- checklist di ricevimento configurabile (F-040), con lotti e scadenze (F-139, F-140);
- anagrafica fornitori semplice (F-038).

Nel backlog della corsia A c'è F-232 «Qualifica fornitori», con criteri configurabili:
- identificazione;
- autorizzazioni e documenti con scadenza;
- tipologia di prodotti;
- trasporto;
- valutazione;
- storico delle NC.

**Al consulente:** quali criteri e quale scala di valutazione usa? Ogni quanto si rivaluta un fornitore? Si possono usare i suoi criteri come esempi (marcati con la fonte)?

**Cosa sblocca:** F-101, F-232 (contenuti di esempio).

#### Gruppo 4 — Cultura della sicurezza alimentare (Q-023) → F-107

**Domanda:** come si documenta la cultura della sicurezza alimentare richiesta dal Reg. (UE) 2021/382, che modifica l'allegato II del Reg. 852/2004? Impegno della direzione, comunicazione, formazione, verifiche.

**Cosa fa oggi il programma:** niente di dedicato. Nel backlog della corsia A c'è F-233: una sezione del piano con evidenze, comunicazioni e verifiche, inclusa nell'export.

**Al consulente:** quali evidenze chiede di solito a un piccolo esercizio? Basta una sezione del piano o serve un registro periodico (per esempio riunioni, verifiche)?

**Cosa sblocca:** F-107, F-233.

#### Gruppo 5 — Default in uso da validare (nessuna feature bloccata)

Per ognuna: il programma funziona già così. Al consulente si chiede «va bene / va cambiato come».

| Q | Tema | Cosa fa oggi il programma |
|---|---|---|
| Q-002 | Contenuti minimi del piano | Struttura a sezioni configurabili (descrizione, diagrammi, pericoli, CCP/CP, limiti, monitoraggio, azioni correttive, verifiche, revisioni); nessuna sezione marcata «obbligatoria per legge» |
| Q-003 | Analisi dei pericoli e CCP | Matrice configurabile dal consulente; il programma non propone mai la classificazione CCP/CP; l'albero decisionale è solo un promemoria |
| Q-004 | Diagrammi di flusso | Elenco di fasi collegabili ai pericoli, caricamento di immagini o PDF, editor grafico (F-096) |
| Q-006 | Correzioni | Registrazioni immutabili; la correzione crea una nuova versione con motivazione obbligatoria; l'originale resta visibile; mai cancellazione fisica |
| Q-007 | Registrazioni tardive | Ammesse, con due date («eseguito il» e «registrato il»), etichetta «inserimento tardivo» negli export e motivazione oltre una soglia configurabile |
| Q-008 | Limiti, frequenze, tolleranze | Tutto configurabile per sede e per punto di controllo; senza configurazione nessun avviso di fuori limite |
| Q-009 | Acqua | Registro generico con il referto allegato e parametri configurabili; nessun parametro precaricato. Analisi di laboratorio: F-222 |
| Q-010 | Oli di frittura | Registro configurabile (friggitrice, tipo di controllo, valore facoltativo, cambio olio); soglia vuota di default |
| Q-011 | Cottura e raffreddamento | Coppie tempo/temperatura configurabili per processo; nessun valore precaricato |
| Q-013 | Infestanti | Postazioni configurabili con esito, rapportini della ditta allegati, planimetria come immagine |
| Q-015 | Formazione | Data di rilascio e di scadenza inserite a mano, avviso configurabile; profilo regionale con esempi per tutte le 21 Regioni e Province autonome (F-230, F-325–F-329) |
| Q-017 | Accesso dell'autorità | Ruolo Auditor in sola lettura con scadenza; pacchetto PDF per l'ispezione; link con QR senza account (F-172, vedi B9) |
| Q-018 | Revisione del piano | Bozza → in revisione → approvato; approva il Responsabile HACCP su proposta del consulente; promemoria configurabile, spento di default |
| Q-019 | NC automatiche | Per ogni punto il consulente sceglie se un fuori limite apre una NC (sì per i CCP, no per gli altri, come esempio); gravità configurabili; chiusura con verifica di efficacia. Sotto-domanda: se una correzione riporta il valore nei limiti, la NC già aperta va proposta per l'annullamento? (oggi resta aperta) |
| Q-020 | Azioni correttive | Elenco configurabile per punto di controllo, più «altro» a testo libero |
| Q-025 | Indicatori in dashboard | «Indice di completamento dei controlli» (controlli eseguiti / attesi), con NC aperte e fuori limite a parte; nota «non misura la conformità normativa» |

#### Gruppo 6 — Ricerche già fatte da validare

Queste feature sono state **sbloccate con una ricerca documentata**. Ogni file ha la sezione «Limiti e punti da far verificare a un professionista». Al consulente si chiede di rileggere quei punti, circa 100 in tutto:

| Tema | Ricerche (`docs/ricerche/`) | Domande originarie |
|---|---|---|
| Allergeni, etichette interne, abbattimento e bonifica | F-102 (1 punto), F-103 (2), F-144 (2), F-301 (3), F-303 (3), F-320 (3), F-321 (3) | Q-014, Q-026 |
| Etichetta UE di prodotto e formati | F-304 (5), F-305 (4), F-306 (3), F-308 (2), F-309 (3), F-302 (4), F-322 (2) | — |
| Piano, riferimenti normativi e pacchetti per tipologia | F-105 (3), F-104 (3), F-153 (2) | Q-001, Q-002, Q-205 |
| Igiene del personale | F-220 (7) | Q-021 (in parte), dati sanitari |
| Analisi di laboratorio, rifiuti, emergenze, richiami | F-222 (4), F-224 (2), F-209 (2), F-244 (3) | Q-009 (in parte) |
| Formazione per Regione | F-230 (6), F-325 (9), F-326 (4), F-327 (2), F-328 (3), F-329 (2) | Q-015 |

#### Gruppo 7 — Domande nuove emerse il 2026-12-13

- **Sensori di temperatura** (da A3, quando si faranno):
  - la lettura automatica continua di un sensore può valere come registrazione del punto di controllo, al posto di quella manuale?
  - con quale riepilogo per finestra?
  - come si documenta la taratura o verifica delle sonde (F-221, strumenti)?
- **Lettura del DDT con l'AI** (F-141, da A1): i dati letti dalla foto e confermati dall'operatore hanno lo stesso valore di quelli inseriti a mano? L'originale (la foto) va conservato insieme alla registrazione? (Il programma lo conserva già, come da criteri di F-141.)

**Da riportare (decide Robert):**
- `DOMANDE_CONSULENTE.md`: per Q-005 e Q-016, aggiungere la preferenza proposta, con la nota «da validare con il consulente/legale».
- `FEATURES.md` e backlog della corsia A:
  - **F-106:** criteri estesi a «tre modalità (periodo unico, per tipo di registro, legato alla durata del prodotto), predefinita per tipo di registro; periodi indicativi dell'intesa 50/CSR 2021 come esempi con fonte per la rintracciabilità». Resta da sbloccare con la ricerca di §8 ter, che può partire dalle fonti di questa scheda.
  - **F-114:** resta `[!]`, con «Bloccata da: richiesta di un cliente (Q-016, 2026-12-13)».
  - F-084, F-101, F-107: invariate (ricerca di §8 ter; il consulente valida).
- Gruppo 7: le domande sui sensori vanno in Q-107, quella sul DDT in Q-114.
