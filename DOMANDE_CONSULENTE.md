# DOMANDE_CONSULENTE.md — Ambiguità e decisioni aperte

> **ARCHIVIO dal 2026-12-10.** Non si aggiungono più domande al consulente. Le scelte normative si risolvono con **ricerche online documentate** in `docs/ricerche/` quando la feature interessata arriva al suo turno (regole in `CLAUDE.md`, piano in `docs/PIANO-2-SETTIMANE.md` §8 ter). Le risposte e i default qui sotto restano come storico e come punto di partenza per le ricerche.

Legenda stato: `APERTA` · `RISPOSTA` (scrivere la risposta sotto la domanda) · `DEFAULT IN USO` (si procede con l'ipotesi provvisoria finché non arriva la risposta).

> **Avvertenza.** Le ipotesi di default qui sotto sono **provvisorie**. Servono solo a non bloccare lo sviluppo e non sono indicazioni normative. I riferimenti normativi citati vanno **verificati da un professionista competente** (consulente HACCP, tecnologo alimentare, legale, DPO): sono punti di partenza per la verifica, non conclusioni.
> Principio di progetto già fissato in `CLAUDE.md`: **tutti i valori HACCP** (limiti, frequenze, soglie, tempi di conservazione) sono configurabili per azienda/sede e il software non contiene valori "universali".

Gli ID feature citati nelle domande sono generici; il legame preciso domanda → feature bloccata è in `FEATURES.md` (campo "Bloccata da").

## Aggiornamento 2026-12-14 — decisioni di Gabriele (`docs/decisioni-aperte.md`, PR #172)
- **Risposte nuove:** Q-107, Q-108, Q-109, Q-112, Q-113; **risposta parziale:** Q-114; Q-104 allineata (server domestico scartato, VPS UE).
- **In valutazione dal professionista** (schede B6–B10 di `docs/decisioni-aperte.md`, nessuna risposta ancora): Q-005, Q-012, Q-016, Q-021, Q-022, Q-023, Q-024, Q-208 e i default in uso del gruppo 5 (Q-002…Q-004, Q-006…Q-011, Q-013, Q-015, Q-017…Q-020, Q-025) e del gruppo 6 (Q-001, Q-014, Q-026).
- Il riepilogo qui sotto è quello del 2026-09-29 e resta come storico.

## Riepilogo stato (aggiornato 2026-09-29)
- **Risposte:** Q-101, Q-103, Q-104, Q-105, Q-201.
- **Default in uso (tecniche/business, si procede con la proposta finché non indicato diversamente):** Q-102, Q-106 … Q-112, Q-115, Q-202 … Q-207.
- **Default in uso (normative):** Q-025.
- **Aperte:** le normative Q-001 … Q-024 e Q-026, la tecnica Q-114 (vedi le ipotesi di default: le feature che le toccano sono progettate "configurabili" oppure segnate `[!]`), Q-112 (Docker), Q-113.
- **Feature bloccate `[!]`:** F-084 (Q-024), F-089 (Q-022), F-093 (Q-113), F-101 (Q-012), F-102/F-103 (Q-014), F-104 (Q-205), F-105 (Q-001), F-106 (Q-005), F-107 (Q-023), F-108 (Q-202/203), F-109 (Q-109), F-113 (Q-107), F-114 (Q-016), F-115 (Q-108), F-118 (Q-206), F-141 (Q-114), F-144 (Q-014, Q-026), F-151 (Q-114, Q-022), F-153 (Q-205), F-154 (Q-202/203).

---

## A. Domande normative (da decidere con il consulente HACCP / professionista competente)

> **2026-12-14:** le domande di questa sezione sono **in valutazione dal professionista** con le schede B6–B10 di `docs/decisioni-aperte.md` (PR #172): il gruppo 5 della scheda B10 chiede di validare i default in uso, il gruppo 6 le ricerche già fatte. Dove Gabriele ha espresso una preferenza, è indicata sotto la domanda come proposta da validare, non come risposta.

### Q-001 — Perimetro normativo di riferimento da associare alle procedure · APERTA
- **Domanda:** Quali riferimenti normativi europei, nazionali e regionali vanno precaricati come catalogo associabile alle procedure? Il catalogo deve essere unico (gestito da noi) o ogni consulente può crearne di propri?
- **Perché conta:** La specifica chiede "riferimenti normativi associabili alle procedure". Se precarichiamo un elenco sbagliato o incompleto, il software dà un'indicazione normativa errata.
- **Blocca:** catalogo riferimenti normativi, collegamento procedura → norma, export del piano.
- **Ipotesi di default provvisoria:** catalogo **vuoto e gestito dal consulente** (testo libero: titolo, estremi, articolo, link). Come candidati da far **verificare** al consulente proponiamo: Reg. (CE) 178/2002, Reg. (CE) 852/2004, Reg. (CE) 853/2004 (se applicabile), Reg. (UE) 2021/382, Reg. (UE) 1169/2011, Reg. (UE) 2017/625, D.Lgs. 27/2021. Non vengono precaricati finché non sono confermati.

### Q-002 — Contenuti minimi del Piano HACCP digitale · APERTA
- **Domanda:** Quali sezioni sono obbligatorie nel piano digitale e quali facoltative? Va seguita una struttura precisa (es. i 7 principi / 12 fasi Codex, eventuali linee guida di settore o manuali di corretta prassi igienica)?
- **Perché conta:** Determina il modello dati del piano e il layout dell'export PDF.
- **Blocca:** modulo Piano HACCP, export PDF del piano.
- **Ipotesi di default provvisoria:** struttura **flessibile a sezioni** configurabili. Il modello di partenza ha le sezioni che la specifica elenca (descrizione attività, diagrammi di flusso, analisi pericoli, CCP/CP, limiti critici, monitoraggio, azioni correttive, verifiche, revisioni). Nessuna sezione è marcata "obbligatoria per legge".

### Q-003 — Metodo di analisi dei pericoli e classificazione CCP/CP · APERTA
- **Domanda:** Quale metodo usa il consulente (matrice probabilità × gravità? albero decisionale Codex? altro)? Con quali scale e soglie? Vanno gestiti anche i PRP/OPRP?
- **Perché conta:** Se il software calcola un punteggio o suggerisce "questo è un CCP", sta di fatto prendendo una decisione professionale.
- **Blocca:** analisi dei pericoli, classificazione CCP/CP.
- **Ipotesi di default provvisoria:** matrice **configurabile** (scale e soglie definite dal consulente). Il software **non propone mai** automaticamente la classificazione CCP/CP: la sceglie il consulente. L'albero decisionale è solo un promemoria facoltativo e non vincolante.

### Q-004 — Formato dei diagrammi di flusso · APERTA
- **Domanda:** Basta caricare un'immagine o un PDF del diagramma, oppure serve un editor integrato con fasi collegate ai pericoli/CCP?
- **Perché conta:** Un editor grafico è una feature grande (L), un upload è piccola (S).
- **Blocca:** diagrammi di flusso.
- **Ipotesi di default provvisoria:** MVP con **elenco ordinato di fasi** (testuale, collegabile a pericoli/CCP) più **upload immagine/PDF**. Editor grafico nella versione Pro.

### Q-005 — Tempi di conservazione dei registri e dei documenti · APERTA
- **Domanda:** Per quanto tempo vanno conservati registrazioni, non conformità, documenti e audit log? Ci sono durate diverse per tipo di registro o di attività?
- **Perché conta:** Condiziona le policy di retention, le cancellazioni GDPR e i costi di storage. Non esiste un valore unico che possiamo assumere.
- **Blocca:** retention/archiviazione, cancellazione account/tenant, GDPR.
- **Ipotesi di default provvisoria:** **nessuna cancellazione automatica** dei registri HACCP. La retention è configurabile per tipo di registro dal consulente, con valore iniziale "illimitato". Nel codice compare solo come `// ESEMPIO – da definire dal consulente HACCP`.
- **In valutazione dal professionista (2026-12-14):** scheda B10, gruppo 1, di `docs/decisioni-aperte.md`. Proposta di Gabriele, **da validare con il consulente/legale**: tre modalità disponibili (periodo unico, per tipo di registro, legato alla durata del prodotto), predefinita «per tipo di registro»; nessuna cancellazione finché non è impostato un periodo.

### Q-006 — Modifica e correzione delle registrazioni già inserite · APERTA
- **Domanda:** Un operatore può correggere un valore registrato? Entro quanto tempo, con quali motivazioni e con quale approvazione? La correzione deve lasciare visibile il valore originale?
- **Perché conta:** Riguarda l'integrità e l'affidabilità dei registri in caso di controllo ufficiale.
- **Blocca:** registri digitali, audit log, permessi.
- **Ipotesi di default provvisoria:** le registrazioni sono **immutabili**. Una correzione crea una nuova versione con **motivazione obbligatoria**, e l'originale resta visibile nello storico. La finestra di modifica è configurabile per sede. Cancellazione fisica: mai.

### Q-007 — Registrazioni retroattive · APERTA
- **Domanda:** Si possono inserire controlli "a posteriori" (es. il controllo di ieri dimenticato)? Se sì, come vanno marcati?
- **Perché conta:** Va distinto l'orario del controllo dall'orario in cui è stato inserito nel sistema.
- **Blocca:** registri digitali, dashboard (controlli mancanti).
- **Ipotesi di default provvisoria:** consentite, con **doppio timestamp** (eseguito il / registrato il), **etichetta "inserimento tardivo"** visibile in export e motivazione obbligatoria oltre una soglia configurabile.

### Q-008 — Frequenze, limiti e soglie dei controlli · APERTA
- **Domanda:** Per ogni tipo di registro (temperature frigo/congelatori, ricevimento merci, pulizie, infestanti, scadenze, manutenzioni, acqua, oli di frittura, cottura/raffreddamento) quali limiti, frequenze e tolleranze vanno usati?
- **Perché conta:** Sono valori professionali che dipendono dall'attività reale. La specifica stessa chiede di non usare valori universali.
- **Blocca:** configurazione registri, alert fuori limite, calcolo dei controlli mancanti.
- **Ipotesi di default provvisoria:** **tutto configurabile** per sede e per punto di controllo (es. singolo frigorifero). I template contengono solo campi vuoti o valori di esempio marcati `// ESEMPIO – da definire dal consulente HACCP`. Senza configurazione il registro non genera alert di "fuori limite".

### Q-009 — Controlli dell'acqua · APERTA
- **Domanda:** Che cosa deve registrare il sistema: solo il caricamento dei referti di analisi di laboratorio, oppure anche controlli interni (es. cloro residuo)? Con quali parametri e frequenze? Quale normativa si applica al caso specifico (acquedotto pubblico, pozzo privato, ecc.)?
- **Perché conta:** Cambia sia il modello dati sia gli alert. La normativa sulle acque destinate al consumo umano va verificata da un professionista per il caso concreto.
- **Blocca:** registro controlli acqua.
- **Ipotesi di default provvisoria:** registro generico con **allegato del referto** più **parametri configurabili** dal consulente. Nessun parametro precaricato.

### Q-010 — Oli di frittura · APERTA
- **Domanda:** Che cosa si registra (cambio olio, controllo visivo, misura dei composti polari con tester, altro)? Esistono prescrizioni regionali o locali applicabili alle sedi dei clienti?
- **Perché conta:** Non possiamo assumere soglie o metodi di misura.
- **Blocca:** registro oli di frittura.
- **Ipotesi di default provvisoria:** registro configurabile (campi: friggitrice, tipo di controllo, valore misurato facoltativo, cambio olio sì/no). Soglia configurabile e vuota di default.

### Q-011 — Cottura e raffreddamento · APERTA
- **Domanda:** Quali prodotti o processi vanno monitorati, con quali temperature al cuore e tempi di abbattimento, e con quale campionamento?
- **Perché conta:** È tipicamente un CCP: valori errati sono un rischio reale per la sicurezza alimentare.
- **Blocca:** registro cottura/raffreddamento.
- **Ipotesi di default provvisoria:** registro con **coppie tempo/temperatura configurabili** per processo. Nessun valore precaricato.

### Q-012 — Ricevimento merci: controlli richiesti · APERTA
- **Domanda:** Quali verifiche vanno registrate al ricevimento (temperatura, integrità imballi, etichettatura, documento di trasporto, lotto, scadenza, fornitore qualificato)? Serve un'anagrafica fornitori con qualifica o valutazione?
- **Perché conta:** Riguarda la tracciabilità (art. 18 Reg. CE 178/2002, da verificare) e un possibile modulo fornitori.
- **Blocca:** registro ricevimento merci, anagrafica fornitori.
- **Ipotesi di default provvisoria:** checklist configurabile. **Anagrafica fornitori semplice** nell'MVP (nome, P.IVA, categoria merci, note). Qualifica/valutazione fornitori nella versione Pro.
- **In valutazione dal professionista (2026-12-14):** scheda B10, gruppo 3, di `docs/decisioni-aperte.md` (criteri e scala di valutazione del consulente, frequenza di rivalutazione).

### Q-013 — Controllo infestanti · APERTA
- **Domanda:** Il controllo è gestito da una ditta esterna (rapportini, planimetria delle postazioni, schede di sicurezza dei prodotti)? Che cosa registra l'operatore interno?
- **Perché conta:** Determina se serve una planimetria con le postazioni e l'upload dei rapportini.
- **Blocca:** registro controllo infestanti.
- **Ipotesi di default provvisoria:** elenco **postazioni configurabili** con esito (nessuna attività / attività rilevata → non conformità) più **upload dei rapportini** della ditta. La planimetria è un allegato immagine.

### Q-014 — Controllo scadenze e allergeni · APERTA
- **Domanda:** Il controllo scadenze riguarda solo i prodotti in magazzino/frigo o anche le preparazioni interne (etichettatura interna con data di preparazione)? Va gestita la matrice allergeni (Reg. UE 1169/2011 e Reg. UE 2021/382, da verificare)?
- **Perché conta:** La gestione allergeni è un modulo a sé, anche grande.
- **Blocca:** controllo scadenze, eventuale modulo allergeni.
- **Ipotesi di default provvisoria:** MVP con **checklist di controllo scadenze** (esito ed eventuale non conformità). Matrice allergeni ed etichette interne nella versione Pro (feature `[!]` finché la domanda è aperta).

### Q-015 — Formazione del personale · APERTA
- **Domanda:** Quali attestati di formazione per alimentaristi vanno gestiti, con quale validità e periodicità di aggiornamento? I requisiti variano per regione: in quali regioni operano i clienti iniziali?
- **Perché conta:** Gli alert "formazione in scadenza" richiedono una durata di validità che dipende dalla normativa regionale e dal ruolo.
- **Blocca:** modulo formazione, alert formazione.
- **Ipotesi di default provvisoria:** attestato con **data di rilascio e data di scadenza inserite a mano**, più un alert configurabile (giorni di preavviso). Nessuna validità calcolata in automatico.

### Q-016 — Firma: quale tipo e dove · APERTA
- **Domanda:** Su quali atti serve una firma (approvazione del piano, revisioni, chiusura delle non conformità, registrazioni giornaliere, verbali di verifica)? Basta una firma elettronica semplice (utente autenticato + timestamp + firma grafometrica disegnata a schermo) o serve una firma avanzata/qualificata (eIDAS, CAD)?
- **Perché conta:** La firma qualificata richiede un provider esterno (costi, integrazione, feature L). Il valore probatorio va valutato da un legale.
- **Blocca:** approvazione del piano, approvazione dei documenti, firma sulle registrazioni.
- **Ipotesi di default provvisoria:** **firma elettronica semplice**: conferma con utente autenticato, timestamp, hash del contenuto e, facoltativamente, firma disegnata a schermo. L'interfaccia **non** usa i termini "firma digitale" o "firma qualificata". Integrazione con un provider FEA/FEQ nella versione Enterprise.
- **In valutazione dal professionista (2026-12-14):** scheda B10, gruppo 2, di `docs/decisioni-aperte.md`. Proposta di Gabriele, **da validare con il consulente/legale**: firma elettronica semplice ovunque, come oggi; firma avanzata o qualificata (F-114) solo se un cliente la chiede, nell'Enterprise.

### Q-017 — Accesso dell'autorità di controllo / ispettore · APERTA
- **Domanda:** L'ispettore dell'autorità competente accede direttamente al sistema, oppure l'azienda gli mostra o esporta la documentazione? L'account "Auditor" è per auditor interni/di parte seconda o anche per l'autorità pubblica?
- **Perché conta:** Riguarda sicurezza, GDPR (dati dei dipendenti visibili a terzi) e il modello dei permessi.
- **Blocca:** ruolo Auditor, accesso temporaneo, export per l'ispezione.
- **Ipotesi di default provvisoria:** ruolo **Auditor in sola lettura**, limitato a sedi selezionate e con **scadenza obbligatoria** dell'accesso. In alternativa, un **pacchetto export PDF** "per ispezione" per intervallo di date. Nessun accesso diretto previsto per l'autorità pubblica.

### Q-018 — Revisione del piano HACCP · APERTA
- **Domanda:** Chi può approvare una revisione del piano (solo il consulente? il responsabile HACCP dell'azienda? entrambi)? Serve una revisione periodica con promemoria? Ogni quanto?
- **Perché conta:** Determina il workflow di approvazione e gli alert.
- **Blocca:** gestione delle revisioni del piano.
- **Ipotesi di default provvisoria:** workflow **bozza → in revisione → approvato**. L'approvazione è del Responsabile HACCP, con proposta del consulente. Il promemoria di revisione è configurabile e disattivato di default.

### Q-019 — Non conformità: classificazione e registrazione automatica · APERTA
- **Domanda:** Quali eventi generano **automaticamente** una non conformità (ogni valore fuori limite? solo sui CCP? controllo non effettuato?)? Serve una classificazione per gravità? Chi può chiuderla?
- **Perché conta:** Troppe NC automatiche rendono il sistema inutilizzabile; troppo poche lasciano scoperti i rischi.
- **Blocca:** non conformità automatiche, dashboard, alert.
- **Ipotesi di default provvisoria:** per ogni punto di controllo il consulente sceglie se un valore fuori limite **apre automaticamente una NC** (di default sì per i CCP, no per gli altri). Gravità configurabile (lista definita dal consulente). La chiusura spetta al Responsabile HACCP e richiede la verifica di efficacia.
- **Sotto-domanda (F-138):** se la correzione di una registrazione la riporta nei limiti, la NC automatica già aperta va proposta per l'annullamento o resta da trattare? Oggi resta aperta (si gestisce dal suo dettaglio); la correzione fuori limite apre la NC solo se la catena di versioni non ne ha già una.

### Q-020 — Azioni correttive predefinite · APERTA
- **Domanda:** Le azioni correttive vanno predefinite per ogni CCP/controllo (scelta da elenco) o sono sempre testo libero?
- **Perché conta:** Le azioni predefinite velocizzano l'operatore ma vanno scritte dal consulente.
- **Blocca:** registri, non conformità.
- **Ipotesi di default provvisoria:** **elenco configurabile** dal consulente per ogni punto di controllo, più l'opzione "altro" con testo libero.

### Q-021 — Controllo dei lavoratori (foto, orari, geolocalizzazione) · APERTA
- **Domanda:** Registrare chi ha fatto cosa e quando, le foto nei locali ed eventualmente la posizione del dispositivo è compatibile con la disciplina sul controllo a distanza dei lavoratori (art. 4 L. 300/1970) e con il GDPR? Servono informative o accordi specifici?
- **Perché conta:** È un rischio legale per i clienti: va valutato da un legale o dal DPO, non da noi.
- **Blocca:** geolocalizzazione, eventuali report di produttività per operatore.
- **Ipotesi di default provvisoria:** **nessuna geolocalizzazione**. L'attribuzione utente/timestamp resta solo ai fini della tracciabilità HACCP; nessun report di produttività individuale. Il testo dell'informativa è fornito dal cliente.
- **In valutazione dal professionista (2026-12-14):** scheda B8 di `docs/decisioni-aperte.md`. Posizione «più prudente» proposta da Gabriele, **da validare con il legale**: autore e orari solo per la tracciabilità HACCP; nessuna geolocalizzazione né report di produttività per persona; filtro per addetto tolto dallo storico delle pulizie (F-173); nomi completi negli storici solo per Admin e Responsabile HACCP, iniziali per gli altri ruoli (da chiedere se il Consulente vede i nomi completi).

### Q-022 — Linguaggio e dichiarazioni in interfaccia e documenti · APERTA
- **Domanda:** Quali disclaimer vanno mostrati (onboarding, export PDF, termini di servizio)? Quale formulazione è corretta per descrivere il prodotto?
- **Perché conta:** Non possiamo dire né lasciar intendere che il software è "certificato HACCP" o che garantisce la conformità.
- **Blocca:** onboarding, footer degli export PDF, termini di servizio.
- **Ipotesi di default provvisoria:** frase standard negli export: *"Documento generato tramite software di supporto alla gestione dell'autocontrollo. La conformità normativa dipende dalla corretta applicazione delle procedure definite dall'operatore del settore alimentare e dal proprio consulente."* Il testo definitivo va validato da un legale.
- **In valutazione dal professionista (2026-12-14):** scheda B6 di `docs/decisioni-aperte.md`. Impostazione proposta da Gabriele, **da validare con il legale**: «due livelli + avvisi sulle bozze» (frase breve sempre visibile; testo completo nei termini con approvazione specifica delle clausole; avviso «bozza» sui documenti generati da modelli). F-089 resta bloccata fino ai testi del legale.

### Q-023 — Cultura della sicurezza alimentare · APERTA
- **Domanda:** Serve un modulo per documentare la cultura della sicurezza alimentare (Reg. UE 2021/382, da verificare): impegno della direzione, comunicazione, formazione, verifiche?
- **Perché conta:** Può essere un modulo Pro distinto o una semplice sezione del piano.
- **Blocca:** eventuale modulo cultura della sicurezza.
- **Ipotesi di default provvisoria:** **sezione configurabile del piano** con allegati. Nessun modulo dedicato nell'MVP.
- **In valutazione dal professionista (2026-12-14):** scheda B10, gruppo 4, di `docs/decisioni-aperte.md` (quali evidenze; sezione del piano o registro periodico).

### Q-024 — Dipendente cessato: cancellazione vs conservazione dei registri · APERTA
- **Domanda:** Quando un dipendente lascia l'azienda o chiede la cancellazione dei propri dati (art. 17 GDPR), come si concilia con la conservazione dei registri HACCP che portano il suo nome come autore?
- **Perché conta:** Cancellare il nome rompe la tracciabilità; conservarlo richiede una base giuridica e un periodo definito.
- **Blocca:** F-084.
- **Ipotesi di default provvisoria:** disattivazione immediata + **pseudonimizzazione** dell'anagrafica (`Utente cessato #1234`), con i registri intatti; la corrispondenza resta al titolare per il periodo di conservazione (Q-005). Da validare con un legale/DPO.
- **In valutazione dal professionista (2026-12-14):** scheda B10, gruppo 1, di `docs/decisioni-aperte.md`, insieme a Q-005.

### Q-025 — Definizione degli "indicatori di conformità" in dashboard · DEFAULT IN USO
- **Domanda:** Quali indicatori vuole vedere il consulente e come vanno chiamati? La specifica parla di "indicatori di conformità".
- **Perché conta:** Chiamare "conformità" una percentuale calcolata dal software può far intendere una valutazione normativa che il software non fa.
- **Blocca:** nessuna (si procede col default in F-073).
- **Ipotesi di default provvisoria:** **"Indice di completamento dei controlli"** = controlli eseguiti in finestra / controlli attesi, più NC aperte e fuori limite come numeri separati. Nota in pagina: "misura il completamento dei controlli configurati, non la conformità normativa".

---

### Q-026 — Abbattimento, durata delle preparazioni ed etichette interne · APERTA
- **Domanda:** Per le etichette di produzione e di abbattimento: quali dati devono comparire? Con quali regole si fissa la scadenza interna delle preparazioni (per tipo di prodotto e modalità di conservazione)? Come va registrato l'abbattimento, anche per la bonifica dei prodotti ittici (tempi, temperature, documentazione)?
- **Perché conta:** Sono valori e contenuti normativi o di buona prassi: il software non può proporli.
- **Blocca:** F-144 (etichette); limiti del template F-147.
- **Ipotesi di default provvisoria:** durate, campi e limiti **tutti configurati dal consulente**; nessuna scadenza calcolata se la durata non è definita. Emersa dall'analisi del concorrente (2026-09-30).

## B. Domande tecniche

> Sono quelle che **bloccano la scelta dello stack**: per ognuna c'è una proposta motivata.

### Q-101 — Stack applicativo — **BLOCCA LO STACK** · RISPOSTA
- **Risposta (2026-09-29):** accettata la proposta: TypeScript, React + Vite PWA, Fastify, PostgreSQL + Drizzle, monorepo pnpm.
- **Domanda:** Hai vincoli o preferenze di linguaggio o framework (competenze del team, manutenzione futura)?
- **Perché conta:** Condiziona tutti i documenti in `docs/` e i comandi in `CLAUDE.md`.
- **Blocca:** F-001 e tutto il resto.
- **Proposta:** **TypeScript end-to-end** in monorepo `pnpm`:
  - Frontend: **React + Vite + PWA** (vite-plugin-pwa/Workbox), Tailwind + shadcn/ui (accessibile, look minimal), TanStack Query.
  - Backend: **Node.js + Fastify** con API REST documentate in OpenAPI e validazione Zod condivisa con il frontend.
  - DB: **PostgreSQL 16** con **Drizzle ORM** e migrazioni SQL versionate.
  - Test: Vitest (unit/integrazione con Postgres reale via Docker), Playwright (E2E, anche in viewport mobile).
  - *Motivo:* un solo linguaggio, tipi condivisi tra client e server, ecosistema maturo per PWA offline e ottimo supporto agli agenti di coding. Next.js è una buona alternativa, ma una PWA offline-first è più semplice con una SPA Vite e un'API separata.

### Q-102 — Strategia multi-tenant — **BLOCCA LO STACK** · DEFAULT IN USO
- **Nota (2026-09-29):** si procede con la proposta (schema condiviso + RLS); non è stata sollevata obiezione.
- **Domanda:** Schema condiviso, uno schema per tenant o un database per tenant?
- **Perché conta:** Isolamento, costi, complessità delle migrazioni.
- **Blocca:** F-002 e schema DB.
- **Proposta:** **DB unico, schema condiviso**, colonna `tenant_id` su ogni tabella e **Row Level Security di PostgreSQL** attiva come seconda linea di difesa (il tenant viene impostato per transazione con `SET LOCAL app.tenant_id`). Più un filtro `sede_id` a livello applicativo e RLS per i ruoli limitati a una sede. Per l'Enterprise resta possibile un DB dedicato.
  - *Motivo:* è il modello più economico e semplice da migrare con molti piccoli clienti. Con la RLS, un bug applicativo non basta a esporre i dati di un altro tenant.

### Q-103 — Autenticazione — **BLOCCA LO STACK** · RISPOSTA
- **Risposta (2026-09-29):** accettata la proposta: Better Auth self-hosted, 2FA per Admin/Consulente, PIN operatore su dispositivo condiviso.
- **Domanda:** Auth gestita in casa, servizio esterno (Auth0, Clerk, Supabase Auth, Keycloak) o libreria self-hosted?
- **Perché conta:** Costi per utente, dati in UE, login rapido per gli operatori di cucina.
- **Blocca:** login, gestione utenti, permessi.
- **Proposta:** libreria self-hosted **Better Auth** (sessioni su cookie httpOnly, dati nel nostro Postgres), con:
  - email + password e magic link per admin e consulenti;
  - **2FA TOTP** obbligatoria per Admin e Consulente;
  - per gli operatori, **PIN personale su dispositivo condiviso** della sede ("tablet di cucina": si sceglie l'utente e si digita il PIN), perché molti dipendenti non hanno un'email aziendale.
  - SSO SAML/OIDC nell'Enterprise.
  - *Motivo:* nessun costo per utente, dati in UE sotto il nostro controllo, flessibilità sul login a PIN.

### Q-104 — Hosting, regione dati e deploy — **BLOCCA LO STACK** · RISPOSTA
- **Risposta (2026-09-29):** provider non ancora deciso; **preferenza per il self-hosting su un server/computer del titolare sempre acceso**.
- **Conseguenze adottate:** tutto containerizzato con Docker Compose e portabile su qualsiasi VPS UE senza modifiche. Stack self-hosted: Postgres, MinIO (S3 compatibile), Caddy (HTTPS), esposizione via Cloudflare Tunnel o port forwarding + DNS dinamico. **Backup off-site cifrato obbligatorio** (restic verso uno storage esterno), perché un singolo computer è un single point of failure. Dettagli e rischi in `docs/04-architettura.md`.
- **Da decidere più avanti (Q-113):** come esporre il server (tunnel o IP pubblico), destinazione dei backup off-site, eventuale UPS.
- **Aggiornamento (2026-12-14) — decisione di Gabriele, `docs/decisioni-aperte.md` (#172), sezione A5:** **server domestico scartato.** Si pubblica su un **VPS in UE senza container**: installazione con servizi systemd (F-333), backup restic (F-091), monitoraggio (F-092), firewall e TLS (F-093). Docker è eliminato da sviluppo, test e produzione (Q-112). Le conseguenze sopra su Docker Compose, MinIO e tunnel sono superate.
- **Conferma (2026-09-29):** il titolare conferma consapevolmente il **server locale singolo per iniziare**, pur sapendo che non è un'infrastruttura SaaS scalabile. La scalabilità resta garantita a livello applicativo (multi-tenant con RLS, container stateless, storage S3); il passaggio a VPS/cluster UE è rimandato a quando i clienti lo richiederanno (vedi F-117, F-118). Docker Desktop viene installato sulla macchina di sviluppo (Q-112).
- **Domanda:** Dove ospitiamo? Qual è il budget mensile iniziale indicativo? Preferisci un PaaS gestito o una VM?
- **Perché conta:** GDPR (dati in UE), costi, backup, operatività.
- **Blocca:** architettura, backup, deploy.
- **Proposta:** **provider UE** con Postgres gestito:
  - opzione A (semplice): **Scaleway** o **OVHcloud** (Francia), con Postgres gestito, Object Storage S3 e container;
  - opzione B: **Hetzner** (Germania) con Docker Compose e Postgres gestito o self-managed (costo più basso, più operatività a carico nostro).
  - Deploy con container Docker e CI/CD su GitHub Actions. Storage file su **S3 compatibile UE** con cifratura lato server.
  - Monitoraggio: **Sentry** (regione UE) per gli errori, uptime check, log strutturati.
  - *Motivo:* tutto in UE, niente trasferimenti extra-UE da giustificare, costi prevedibili.

### Q-105 — Funzionamento offline · RISPOSTA
- **Risposta (2026-09-29):** accettata la proposta: offline solo per la compilazione dei registri, base nell'MVP, completo nella versione Pro.
- **Domanda:** Gli operatori devono poter compilare i controlli **senza connessione** (cantine, celle frigo, laboratori con poco segnale)?
- **Perché conta:** Una PWA offline-first con coda di sincronizzazione e risoluzione dei conflitti è una feature L e influenza il modello dati (ID generati dal client).
- **Blocca:** architettura frontend, compilazione dei registri.
- **Proposta:** **sì, offline per la sola compilazione dei registri** (coda IndexedDB e sincronizzazione alla riconnessione, ID UUID v7 generati dal client, timestamp del dispositivo più timestamp del server). Tutto il resto funziona solo online. Nell'MVP: architettura predisposta e sincronizzazione base. Offline completo nella versione Pro.

### Q-106 — App nativa o PWA · DEFAULT IN USO
- **Domanda:** Basta una PWA o servono app sugli store?
- **Perché conta:** Su iOS le notifiche push per le PWA funzionano solo se l'app è installata nella schermata Home (iOS 16.4+).
- **Blocca:** notifiche push, fotocamera, QR.
- **Proposta:** **solo PWA** nell'MVP (fotocamera e QR funzionano via browser). App su store con Capacitor, in un secondo momento, solo se servisse.

### Q-107 — Sensori di temperatura / IoT · RISPOSTA
- **Risposta (2026-12-13) — decisione di Gabriele, `docs/decisioni-aperte.md` (#172), sezione A3:** **non ora.** I sensori si fanno **quando il primo cliente li chiede**, eventualmente partendo dal suo modello di sensore. Strada preferita per quando si riprende: **ingestione generica** («porta il tuo sensore», endpoint con token per dispositivo sopra l'API di F-112) **più un kit di riferimento LoRaWAN** provato e documentato, non rivenduto. F-113 resta bloccata fino alla richiesta di un cliente; F-149 e F-150 restano in backlog.
- **Domande per il consulente quando si riprende** (scheda B10, gruppo 7): la lettura automatica continua di un sensore può valere come registrazione del punto di controllo? Con quale riepilogo per finestra? Come si documenta la taratura o verifica delle sonde?
- **Domanda:** Vuoi integrare sonde wireless per la registrazione automatica delle temperature? Con quali dispositivi?
- **Perché conta:** Cambia il modello "registrazione manuale" e richiede ingestion e gestione degli allarmi in tempo reale.
- **Blocca:** registri temperature automatici.
- **Proposta:** **non nell'MVP**. API di ingestion generica (webhook con token per dispositivo) nella versione Enterprise.
- **Nota 2026-09-30:** il concorrente Norma fa dei sensori (temperatura e umidità, anche sugli abbattitori) un punto di forza; aggiunte F-149 e F-150. Da rivalutare la priorità: scelta dei dispositivi e del protocollo.

### Q-108 — Canali di notifica · RISPOSTA
- **Risposta (2026-12-13) — decisione di Gabriele, `docs/decisioni-aperte.md` (#172), sezione A2:** **niente SMS né WhatsApp.** Bastano notifiche nell'app, email immediate e riepilogo giornaliero (F-071) e push web (F-094). F-115 è annullata; si riapre con una feature nuova se un cliente chiede gli SMS per gli allarmi critici.
- **Domanda:** Bastano email, push web e notifiche in dashboard? Servono SMS, WhatsApp o Telegram?
- **Perché conta:** SMS e WhatsApp hanno costi per messaggio e richiedono template approvati.
- **Blocca:** modulo notifiche.
- **Proposta:** **in-app + email** (provider UE, es. Brevo o Scaleway TEM) nell'MVP, **Web Push** nella versione Pro. SMS/WhatsApp nell'Enterprise, a pagamento.

### Q-109 — Lingue · RISPOSTA
- **Risposta (2026-12-13) — decisione di Gabriele, `docs/decisioni-aperte.md` (#172), sezione A4:** **inglese per l'interfaccia dell'operatore**, con il selettore della lingua per utente, **dopo il lancio**; altre lingue solo quando un cliente le chiede. I contenuti scritti dal consulente e gli export PDF restano in italiano.
- **Domanda:** Solo italiano o anche altre lingue (molti addetti in cucina parlano altre lingue)?
- **Perché conta:** Predisporre l'i18n dall'inizio costa poco, aggiungerla dopo costa molto.
- **Blocca:** tutti i testi UI.
- **Proposta:** **i18n predisposta fin da subito** (chiavi di traduzione), **solo italiano** nell'MVP.

### Q-110 — Motore di generazione PDF · DEFAULT IN USO
- **Domanda:** Gli export PDF devono avere un layout "ufficiale" con logo e intestazione del cliente o del consulente?
- **Perché conta:** Scelta del motore (HTML → PDF con Chromium o librerie native).
- **Blocca:** export PDF.
- **Proposta:** **HTML → PDF con Playwright/Chromium** in un worker, template con logo dell'azienda o del consulente, hash SHA-256 del documento in calce.

### Q-111 — Code e job pianificati · DEFAULT IN USO
- **Domanda:** Va bene aggiungere Redis per code e scheduler?
- **Perché conta:** Alert periodici, generazione PDF, email e pulizia dati richiedono job in background.
- **Blocca:** notifiche, export.
- **Proposta:** **pg-boss** (code su PostgreSQL), senza Redis nell'MVP: un componente in meno da gestire.

### Q-112 — Ambiente di esecuzione dei test nel loop automatico · RISPOSTA
- **Risposta (2026-12-13) — decisione di Gabriele, `docs/decisioni-aperte.md` (#172), sezione A5:** **chiusa.** I test non hanno bisogno di Docker: `pnpm test` avvia un PostgreSQL 16 embedded, gli E2E usano lo stesso avvio di `pnpm demo`, la CI ha un Postgres di servizio. **Docker è eliminato ovunque, produzione compresa** (fatto in F-333, 2026-12-14).
- **Domanda:** Sulla macchina dove gira `loop.sh` sono disponibili Docker e Node.js ≥ 20? Posso aggiungere `docker` e `pnpm` ai comandi consentiti?
- **Perché conta:** I test di isolamento tenant richiedono un Postgres reale. `loop.sh` oggi permette solo `npm`/`npx`/`pnpm`/`git`. Inoltre `git rev-parse HEAD` fallisce finché il repository non ha almeno un commit (il primo arriverà a fine Fase 1).
- **Blocca:** Definition of Done di ogni feature.
- **Proposta:** Postgres di test via `docker compose`; aggiungere `Bash(docker *)` alle `--allowedTools` di `loop.sh`.
- **Verifica (2026-09-29):** sulla macchina di sviluppo ci sono Node v22.15.0 e git 2.49; **Docker non è installato** e **pnpm non è installato** (si attiva con `corepack enable`). Senza Docker (Docker Desktop + WSL2 su Windows) F-002 non può chiudere la Definition of Done.
- **Aggiornamento (2026-09-29, F-002):** aggirato per Postgres: i test di integrazione avviano da soli un PostgreSQL 16 reale dal pacchetto npm `embedded-postgres` (nessun comando oltre a `pnpm`), e `pnpm db:locale` lo offre anche per lo sviluppo. Docker resta necessario per MinIO (F-012), Mailpit (F-009) e per il deploy; la domanda resta aperta per quelle feature.

### Q-113 — Esposizione del server self-hosted e backup off-site · RISPOSTA
- **Risposta (2026-12-14) — decisione di Gabriele, `docs/decisioni-aperte.md` (#172), sezione A5:** il server domestico è scartato, quindi tunnel, port forwarding, DNS dinamico e UPS non servono. Si pubblica su un **VPS in UE** installato con servizi systemd (F-333), con **TLS automatico** di Caddy e firewall che apre solo SSH, 80 e 443 (F-093), e **backup restic cifrati** verso una destinazione off-site (F-091). Resta da scegliere il fornitore della destinazione off-site (`RESTIC_REPOSITORY`).
- **Domanda:** Il server di casa/ufficio va esposto via Cloudflare Tunnel (niente porte aperte, ma il traffico TLS passa da Cloudflare) o con IP pubblico, port forwarding e DNS dinamico? Dove vanno i backup off-site (secondo disco in un'altra sede, storage S3 UE)? C'è un UPS?
- **Perché conta:** Sicurezza perimetrale, GDPR (Cloudflare come sub-responsabile), continuità del servizio per i clienti.
- **Blocca:** feature di deploy in produzione e backup off-site (non lo sviluppo).
- **Ipotesi di default provvisoria:** Cloudflare Tunnel, backup restic cifrato verso un bucket S3 UE (es. Scaleway/Backblaze EU), UPS consigliato. Migrazione su VPS UE documentata come piano B.

---

### Q-114 — Servizi di intelligenza artificiale esterni · RISPOSTA PARZIALE
- **Risposta parziale (2026-12-13) — decisione di Gabriele, `docs/decisioni-aperte.md` (#172), sezione A1:**
  1. **Si sblocca solo F-141** (lettura del DDT da foto). **F-151 resta bloccata.**
  2. Obiettivo finale: un assistente AI interno al programma (agente e supporto), da valutare prima in una **pianificazione dedicata** (`docs/assistente-ai.md`, PR #173).
  3. Il fornitore si sceglie in quella pianificazione, così F-141 e l'assistente usano lo stesso fornitore.
- **Vincoli fissati, per qualunque fornitore:** dati trattati in UE con DPA (art. 28 GDPR) e fornitore tra i sub-responsabili; funzione spenta di default, la attiva l'admin dell'azienda; nulla registrato senza conferma dell'operatore; minimizzazione (per F-141 solo la foto del DDT); nessun valore HACCP proposto dall'AI.
- **Domanda per il consulente** (scheda B10, gruppo 7): i dati letti dalla foto e confermati dall'operatore hanno lo stesso valore di quelli inseriti a mano? L'originale va conservato insieme alla registrazione (il programma lo conserva già)?
- **Domanda:** Possiamo inviare a un servizio AI esterno le foto dei DDT (F-141) e i dati aziendali (F-151)? Con quale fornitore, in quale regione, con quale accordo sul trattamento dei dati (DPA) e con quale informativa ai clienti?
- **Perché conta:** Documenti e registri contengono dati di fornitori e dipendenti; serve una base giuridica e un fornitore con dati in UE.
- **Blocca:** F-141, F-151.
- **Proposta:** funzioni AI **facoltative e disattivate di default** per azienda, solo con fornitore con trattamento dati in UE e DPA; l'operatore conferma sempre quanto proposto dall'AI. Emersa dall'analisi del concorrente (2026-09-30).

## C. Domande di business

### Q-201 — Target iniziale e canale di vendita — **BLOCCA LO STACK (in parte)** · RISPOSTA
- **Risposta (2026-09-29):** accettata la proposta: modello a due livelli (tenant = azienda con sedi; consulente come utente invitabile in più tenant).
- **Domanda:** Chi è il primo cliente: il **consulente HACCP** che gestisce molte aziende clienti, oppure il **singolo esercizio** che si registra da solo? Il canale è diretto o tramite consulenti/rivenditori?
- **Perché conta:** Cambia il modello dei tenant: un consulente con molte aziende richiede una gerarchia "studio di consulenza → aziende clienti → sedi" e l'accesso trasversale.
- **Blocca:** modello tenant, onboarding, billing.
- **Proposta:** **modello a due livelli fin dall'inizio**. Il *tenant* è l'azienda cliente (con le sue sedi). Il *consulente* è un utente esterno che può essere invitato in **più tenant** e ha un pannello "i miei clienti". Lo studio di consulenza come organizzazione (white-label, fatturazione aggregata) arriva nell'Enterprise.
  - *Motivo:* il consulente è il principale canale di adozione e quello che configura limiti e procedure. Il modello resta valido anche per l'esercizio che si registra da solo.

### Q-202 — Modello di prezzo · DEFAULT IN USO
- **Domanda:** Canone per sede, per utente o a fasce? Mensile o annuale? È prevista una prova gratuita?
- **Perché conta:** Determina i limiti tecnici da applicare (numero di sedi, utenti, storage) e l'integrazione con i pagamenti.
- **Blocca:** billing, limiti dei piani.
- **Proposta:** **canone per sede** (gli operatori sono illimitati, così i dipendenti non vengono condivisi su un solo account), piani MVP/Pro/Enterprise, prova gratuita di 30 giorni. Billing con **Stripe** (non nell'MVP: all'inizio attivazione manuale).

### Q-203 — Limiti dei piani · DEFAULT IN USO
- **Domanda:** Quali limiti distinguono i piani (sedi, utenti, storage GB, moduli, storico consultabile, export, API)?
- **Perché conta:** Serve un sistema di *feature flag* per piano.
- **Blocca:** feature gating.
- **Proposta:** feature flag per tenant fin dall'inizio. Valori iniziali di esempio da confermare:
  - MVP/Base: 1 sede, 5 GB di storage, moduli core;
  - Pro: fino a 5 sedi, 25 GB, notifiche push, offline completo, editor dei diagrammi, allergeni, fornitori;
  - Enterprise: sedi illimitate, SSO, API, sensori, firma avanzata, DB dedicato su richiesta.

### Q-204 — Proprietà dei dati e cambio di consulente · DEFAULT IN USO
- **Domanda:** Di chi sono i dati: dell'azienda o del consulente? Cosa succede se l'azienda cambia consulente o disdice l'abbonamento?
- **Perché conta:** Riguarda i ruoli GDPR (titolare/responsabile), l'export completo e la cessazione del servizio.
- **Blocca:** GDPR, offboarding, revoca degli accessi.
- **Proposta:** i dati appartengono **all'azienda (tenant)**, che è il titolare del trattamento, mentre noi siamo responsabili ex art. 28 GDPR. Il consulente può essere revocato in qualsiasi momento. Alla disdetta: export completo (ZIP con PDF e CSV/JSON), periodo di sola lettura, poi cancellazione secondo la policy di Q-005.

### Q-205 — Template di partenza per tipologia di attività · DEFAULT IN USO
- **Domanda:** Vuoi fornire template per tipologia (ristorante, bar, gastronomia, laboratorio, negozio, produzione)? Chi li scrive e li valida?
- **Perché conta:** I template accelerano l'onboarding, ma i loro contenuti sono scelte professionali.
- **Blocca:** onboarding guidato, seed dei dati demo.
- **Proposta:** template **strutturali** (quali registri e punti di controllo creare) **senza valori** di limiti e frequenze. Chi li valida è il consulente partner. Il seed demo del ristorante usa valori marcati `ESEMPIO`.

### Q-115 — Modelli di documento "ufficiali" da fornire (schede tecniche, moduli HACCP) · DEFAULT IN USO
- **Domanda:** Quali modelli di documento vanno forniti già pronti (scheda tecnica di prodotto, procedure, moduli di registrazione…)? Esistono modelli ufficiali (linee guida, manuali di corretta prassi, modulistica regionale/ASL) da riprodurre, e chi li redige e li valida?
- **Perché conta:** Il cliente chiede di scaricare documenti "a norma" vuoti e di compilarli (F-164…F-167). Il contenuto di un modello è una scelta professionale: un modello sbagliato o incompleto darebbe un'indicazione normativa errata.
- **Blocca:** il contenuto dei modelli della piattaforma (non la funzione: libreria, PDF vuoto, compilazione e archivio funzionano con qualsiasi modello).
- **Ipotesi di default provvisoria:** la piattaforma fornisce solo modelli **strutturali** marcati "(esempio)" (campi vuoti, nessun valore, limite o tempo di conservazione); il consulente li sostituisce o li copia nell'azienda e li completa. Nessun modello viene presentato come "ufficiale" o "a norma" finché non è validato.

### Q-206 — Supporto, SLA e backup promessi · DEFAULT IN USO
- **Domanda:** Quali livelli di servizio vuoi garantire (uptime, RPO/RTO, orari di supporto)?
- **Perché conta:** Determina la strategia di backup e ridondanza.
- **Blocca:** architettura di backup e deploy.
- **Proposta:** MVP senza SLA contrattuale, con obiettivo interno di 99,5% di uptime. Backup giornaliero del DB con point-in-time recovery a 7 giorni, copia settimanale off-site cifrata conservata 90 giorni, versioning dello storage file. SLA contrattuali nell'Enterprise.

### Q-207 — Marchio, nome del prodotto e dominio · DEFAULT IN USO
- **Domanda:** Nome del prodotto e dominio? Logo e colori di brand?
- **Perché conta:** Serve per UI, email ed export PDF, ma non blocca lo sviluppo.
- **Blocca:** nessuna feature (solo branding).
- **Proposta:** nome di lavoro provvisorio "HACCP Suite", palette neutra con verde/giallo/rosso come richiesto.

### Q-208 — Cosa può vedere l'organo di controllo dal QR senza credenziali · DEFAULT IN USO
- **Domanda:** Con il link/QR di sola lettura per l'ispezione (F-172), quali sezioni e quali dati personali (nomi degli addetti, dati del titolare) è lecito e opportuno mostrare senza autenticazione, e per quanto tempo deve restare valido il link?
- **Perché conta:** Privacy (dati personali di titolare e dipendenti) e sicurezza di un accesso senza account.
- **Blocca:** nulla (F-172 procede con il default).
- **Ipotesi di default provvisoria:** l'azienda sceglie le sezioni a ogni generazione; link revocabile con durata scelta alla generazione; ogni accesso registrato. Da validare con un legale/DPO.
- **In valutazione dal professionista (2026-12-14):** scheda B9 di `docs/decisioni-aperte.md`. Posizione «più prudente» proposta da Gabriele, **da validare con il legale**: iniziali degli addetti nella vista del link (pulizie, attestati); codice fiscale e telefono del titolare nascosti; nomi completi solo nel pacchetto PDF; durata massima del link 24 ore (default 8).

