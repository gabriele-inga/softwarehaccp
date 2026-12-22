# 12 — CRM interno (console dell'operatore piattaforma)

> **Stato: progetto, senza codice.** Verificato sul commit `3a9432e` (ultima migrazione `0203`). Niente di ciò che è descritto qui è stato ancora eseguito: i punti tecnici da provare per primi sono nella parte 11.
> Minacce, requisiti `S-…` e prove: `docs/security/threat-crm.md`. Questo documento dice **come** è fatto il CRM; quello dice **che cosa deve reggere**.

## 0. Che cos'è

Il CRM è la «console separata» dell'operatore piattaforma prevista da `docs/08-ruoli-permessi.md` (punto 8): il pannello in cui i titolari del servizio seguono le aziende clienti, vedono quanto usano il programma e ne gestiscono stato e piano. I clienti non lo vedono.

- **Servizio a parte:** `apps/crm` (server Fastify e pagine React nello stesso pacchetto), con processo, porta, file d'ambiente, cookie, sessioni e ruoli di database suoi. Non aggiunge rotte ad `apps/api` né pagine ad `apps/web`.
- **Identità separata:** gli operatori non sono utenti, membership o ruoli del programma. Gli account si creano solo con un comando sul server. Password di almeno 15 caratteri e codice TOTP, sempre.
- **Che cosa vede:**

| Livello | Che cosa | Regola |
|---|---|---|
| 1: utilizzo | Anagrafica e sedi; ultimo accesso; utenti attivi a 7 e 30 giorni; numero di operazioni per modulo e per periodo; passi di avvio; spazio occupato | Sempre |
| 2: salute HACCP | Non conformità aperte, controlli mancati | **Non progettato.** `docs/08` dice che l'operatore non accede ai dati HACCP (vedi 1.3) |
| 3: contenuti | Valori, testi, foto, documenti, `prima`/`dopo`/`motivo` del registro, file | **Mai.** L'accesso di supporto è F-116, con consenso del cliente |

  Sempre conteggi per azienda, mai chi è il singolo dipendente (`docs/10`, Q-021).
- **Che cosa scrive:** solo lo schema `crm` (note, promemoria, etichette, dati commerciali, registro). Unica eccezione: `stato`, `piano` e `feature_flags` di `tenant`, tramite funzioni dedicate, con conferma, causale e doppio registro (parte 5).

### Scelte ancora provvisorie

Il progetto segue queste scelte finché i titolari non le confermano. Se cambiano, cambiano le parti indicate.

| Scelta | Valore di progetto | Parti toccate |
|---|---|---|
| Come si raggiunge da fuori | Tunnel SSH verso un nome locale dedicato | 6.6, 6.7, 7.3 |
| Cambio di stato e piano dal CRM | Sì | 4, 5 |
| Salute HACCP (livello 2) | No | 1.3 |
| Contatti letti da `dati_legali_azienda` | No: il referente lo scrivono i titolari nel CRM | 1.1 |
| Durata della prova | Non fissata nel codice: `fine_prova` è un dato della scheda commerciale | 2.3, 3.4 |

---

## 1. Che cosa legge il CRM dai dati del programma

Il server del CRM non legge mai una tabella del programma. Chiama solo le funzioni dello schema `crm_lettura`. Le funzioni appartengono al ruolo `crm_lettore`, che può leggere **solo le colonne elencate qui sotto**: il resto lo rifiuta PostgreSQL, non una regola scritta.

### 1.1 Tabelle e colonne lette (da qui nasce `COLONNE_LETTE_CRM`, S-44)

| Tabella | Colonne lette | Perché serve | Che cosa esce |
|---|---|---|---|
| `tenant` | `id`, `ragione_sociale`, `piva`, `tipologia_attivita`, `piano`, `feature_flags`, `stato`, `creato_il` | Anagrafica, stato, piano, iscrizione | Tutte |
| `sede` | `id`, `tenant_id`, `nome`, `comune`, `provincia`, `archiviata_il`, `creato_il` | Numero ed elenco delle sedi, ricerca per città, passo «sede creata» | `nome`, `comune`, `provincia`, archiviata sì/no, numero, giorno della prima |
| `membership` | `tenant_id`, `utente_id`, `ruolo`, `stato`, `valido_dal`, `valido_al` | Sapere chi appartiene oggi a un'azienda, per attribuire accessi e contare persone; `ruolo` solo per il passo «giro guidato» (amministratore) | **Solo numeri** |
| `utente` | `id`, `stato`, `giro_iniziale_il` | Escludere gli utenti disattivati; passo «giro guidato» | Solo sì/no e un giorno, per azienda |
| `invito` | `tenant_id`, `accettato_il` | Passo «invito accettato» | Sì/no e un giorno |
| `audit_accessi` | `il`, `utente_id`, `azione` | Ultimo accesso, utenti attivi | Un giorno e numeri |
| `audit_log` | `tenant_id`, `il`, `attore`, `utente_id`, `azione`, `entita_tipo` | Operazioni per modulo e periodo, utenti attivi, prima registrazione | Giorno, `entita_tipo`, `azione`, quante |
| `file` | `tenant_id`, `dimensione` | Spazio occupato | La somma per azienda |

`utente_id` si legge in tre tabelle perché senza un identificativo non si contano persone diverse. **Non esce da nessuna funzione** (prova S-46).

Colonne **non** concesse nelle stesse tabelle:

- `tenant`: `codice_fiscale` (nelle ditte individuali è di una persona), `logo_file_id`, `ruoli_verifica_email`;
- `sede`: `indirizzo`, `cap`, `telefono`, `numero_registrazione`, impostazioni HACCP;
- `membership`: `pin_hash`, `pin_tentativi`, `pin_bloccato_fino`, `invitato_da`;
- `utente`: `email`, `nome`, `cognome`, `immagine`;
- `invito`: `email`, `ruolo`, `token_hash`, `invitato_da`, `accettato_da`;
- `audit_accessi`: `email`, `ip`, `user_agent`, `operatore`;
- `audit_log`: `prima`, `dopo`, `motivo`, `entita_id`, `sede_id`, `ip`, `user_agent`, `dispositivo_id`;
- `file`: nome, chiave di archiviazione, tipo, autore.

Tabelle **mai** lette: `registrazione`, `non_conformita`, `controllo_atteso`, `documento*`, `piano*`, `addetto`, `sessione`, `account_auth`, `verifica_auth`, `dati_legali_azienda` e tutte le altre. `sessione` resta fuori anche se permetterebbe di vedere chi legge soltanto: contiene dati di accesso che il CRM non deve mai poter leggere.

**`azione` ed `entita_tipo` non contengono testo scritto dagli utenti**. `audit()` in `packages/db/src/audit.ts` li accetta solo se rispettano `^[a-z][a-z0-9_.]{0,63}$`, e una ricerca su `apps/api`, `apps/worker` e `packages/db` trova solo valori scritti nel codice o scelti tra due costanti (`prima ? 'modifica' : 'crea'`). La ricerca è testuale, non una dimostrazione: la prova con le sentinelle (S-46) resta necessaria.

### 1.2 Come le funzioni superano la RLS forzata

Senza `BYPASSRLS`, senza superutente, senza l'utente di sistema `0000…`, senza leggere `app.user_id`.

| Ostacolo | Come si supera |
|---|---|
| `FORCE ROW LEVEL SECURITY`: nemmeno il proprietario legge senza una policy | Una policy di sola lettura, **solo per `crm_lettore`**, su ognuna delle sei tabelle con RLS: `CREATE POLICY crm_lettura ON <tabella> FOR SELECT TO crm_lettore USING (true)` per `tenant`, `sede`, `membership`, `invito`, `audit_log`, `file`. `utente` e `audit_accessi` non hanno RLS: bastano i permessi di colonna |
| `sede_scope` restrittiva su `sede` e `audit_log`, che vale per tutti i ruoli | Le funzioni dichiarano `SET app.sedi = '*'` **come attributo della funzione**: vale solo dentro la funzione e torna com'era all'uscita. Le policy esistenti **non si modificano** |
| `sede_scope` su `file` | Già limitata ad `app_user` (migrazione `0053`): non riguarda `crm_lettore` |
| `invito` | Ha solo `tenant_isolation` e una policy di lettura per `app_owner`: nessuna restrittiva, basta la policy `crm_lettura` |

`crm_lettore` è `NOLOGIN` e nessuno ne è membro: le policy `USING (true)` si raggiungono solo attraverso le funzioni. Nessuna policy nuova nomina `PUBLIC` o `app_user` (S-45).

### 1.3 Che cosa servirebbe in più per il livello 2 (non progettato)

Permessi di colonna su `non_conformita (tenant_id, stato)` e `controllo_atteso (tenant_id, stato, finestra_inizio, finestra_fine)`, due policy e una funzione `crm_lettura.salute_aziende()` che restituisce due numeri per azienda. Prima: clausola nel contratto con i clienti e modifica di `docs/08` (punto 8).

---

## 2. Le misure

Ogni misura ha una definizione sola, la stessa che le prove verificano con un calcolo indipendente dal codice del CRM. Qui c'è in breve, con la query in bozza.

### 2.1 Regole comuni

| Termine | Definizione |
|---|---|
| `adesso` | L'istante del calcolo. La funzione lo restituisce e il server lo salva come `calcolato_il`: così il calcolo indipendente delle prove usa lo stesso istante. Nessuna funzione riceve un «adesso» da fuori |
| Giorno, fuso | Giorno di calendario a `Europe/Rome` |
| Finestra a N giorni | Da 00:00 di `oggi − (N − 1)` ad `adesso`. Sono giorni di calendario, non ore |
| Operazione | Riga di `audit_log` dell'azienda con `attore = 'utente'`. `sistema` e `piattaforma` (noi) non contano mai |
| Accesso riuscito | Riga di `audit_accessi` con `azione` in `registrazione`, `login`, `login_pin` |
| Utente che conta | `membership` attiva e valida adesso, e `utente.stato = 'attivo'` |
| Utente di una sola azienda | Utente che conta in una sola azienda non disdetta |

In più: verso l'interfaccia le date dell'attività dei clienti escono **al giorno, senza ora**. L'interfaccia mostra già «data e N giorni fa»: è la stessa cosa, resa esplicita come regola (in un'azienda con una persona sola, l'ora dell'ultimo accesso descrive quella persona; `docs/10`, Q-021).

### 2.2 Come si attribuisce un accesso a un'azienda

`audit_accessi` dice quale utente è entrato, non in quale azienda. In più gli accessi sono rari: la sessione del programma dura giorni e si rinnova da sola. Quindi:

1. **Ultimo accesso dell'azienda** = il più recente tra (a) l'ultima operazione dell'azienda, di chiunque, e (b) l'ultimo accesso riuscito di un suo **utente di una sola azienda**.
2. Chi lavora per più aziende (di solito il consulente) non fa sembrare vive tutte le sue aziende: conta solo dove fa un'operazione.
3. Azienda disdetta: solo (a).
4. Il collegamento persona → azienda avviene **dentro** la funzione. Escono un giorno e dei numeri.

Aggiungo una seconda colonna, **ultima operazione** (solo (a)), per la scheda: fa capire la differenza tra «entra» e «registra». L'indicatore usa comunque l'ultimo accesso combinato.

Limite da scrivere nella guida: chi apre il programma solo per leggere, con la sessione ancora valida, non lascia traccia.

### 2.3 Le altre misure

| Misura | Definizione |
|---|---|
| Utenti attivi a 7 e 30 giorni | Utenti che contano con almeno un segno nella finestra: una loro operazione in quell'azienda, oppure un accesso riuscito se sono utenti di una sola azienda. Disdetta: 0 e 0 |
| Operazioni per modulo e periodo | Operazioni nel periodo, raggruppate per modulo. Elenco: totale a 7 e 30 giorni. Scheda: per modulo a 7 e 30 giorni e per settimana (lunedì–domenica) nelle ultime 12 settimane |
| Moduli | Tabella `entita_tipo → modulo` in `packages/db/src/crm/moduli.ts`. Un tipo non previsto va in «Altro»; la somma dei moduli è sempre il totale. Un test avvisa quando nel codice compare un `entitaTipo` senza modulo |
| Passi di avvio | Sede: almeno una non archiviata. Invito: almeno un `invito` con `accettato_il`. Giro guidato: almeno un amministratore che conta con `giro_iniziale_il`. Prima registrazione: almeno un'operazione `crea` su `registrazione`. Ognuno con il suo giorno |
| Spazio occupato | Somma di `file.dimensione` dell'azienda: la stessa formula di `spazio_file_tenant()` |
| Indicatore | Le regole 0–7 delle prove (§1.7), nello stesso ordine e con gli stessi testi. Le soglie (7, 14, 30) stanno in `apps/crm/src/server/utilizzo/soglie.ts`; il server salva livello, codice del motivo e numeri, il testo lo compone l'interfaccia |
| «In prova in scadenza» | `stato = 'prova'` e `fine_prova ≤ oggi + 7`, comprese le scadute. Senza data: fuori dalla vista, con l'avviso «fine prova non impostata». `fine_prova` è un dato **nostro**, in `crm.azienda_scheda` |
| «Da richiamare» | `stato` in `prova`, `attivo` e regola 1 o 2 dell'indicatore |

Moduli proposti: Registri, Non conformità, Documenti e manuali, Piano HACCP e procedure, Tracciabilità e produzione, Etichette e giacenze, Fornitori e materie prime, Formazione e personale, Manutenzioni e strumenti, Pulizie, Configurazione, Utenti e permessi, Esportazioni, Altro. I nomi esatti vanno concordati con il piano delle prove, che nei suoi profili usa «registri, pulizie, produzione, non conformità, documenti, piano».

Consulente in comune tra più aziende: **non è nel progetto**, perché nasce dall'identità di una persona.

### 2.4 Query in bozza

Dentro funzioni `SECURITY DEFINER` di `crm_lettura` (parte 3.3). `oggi` = `(now() AT TIME ZONE 'Europe/Rome')::date`; `inizio(n)` = `((oggi - (n - 1))::timestamp AT TIME ZONE 'Europe/Rome')`.

**`crm_lettura.utilizzo_aziende()`**, una riga per azienda:

```sql
WITH conta AS (                 -- utenti che contano, per azienda
  SELECT m.tenant_id, m.utente_id, m.ruolo, u.giro_iniziale_il,
         count(*) FILTER (WHERE t.stato <> 'disdetto')
           OVER (PARTITION BY m.utente_id) AS aziende_vive
  FROM public.membership m
  JOIN public.utente u ON u.id = m.utente_id AND u.stato = 'attivo'
  JOIN public.tenant t ON t.id = m.tenant_id
  WHERE m.stato = 'attivo' AND m.valido_dal <= now()
    AND (m.valido_al IS NULL OR m.valido_al > now())
),
accessi AS (                    -- accessi attribuibili
  SELECT c.tenant_id, c.utente_id, a.il
  FROM conta c JOIN public.audit_accessi a ON a.utente_id = c.utente_id
  WHERE c.aziende_vive = 1 AND a.azione IN ('registrazione', 'login', 'login_pin')
),
segni AS (                      -- segni di attività degli utenti che contano, 30 giorni
  SELECT tenant_id, utente_id, il FROM accessi WHERE il >= inizio(30)
  UNION ALL
  SELECT c.tenant_id, c.utente_id, l.il
  FROM conta c
  CROSS JOIN LATERAL (
    SELECT l.il FROM public.audit_log l
    WHERE l.tenant_id = c.tenant_id AND l.utente_id = c.utente_id
      AND l.attore = 'utente' AND l.il >= inizio(30)) l
)
SELECT t.id AS azienda_id, now() AS adesso,
  (SELECT l.il FROM public.audit_log l
     WHERE l.tenant_id = t.id AND l.attore = 'utente'
     ORDER BY l.il DESC LIMIT 1)                                       AS ultima_operazione,
  CASE WHEN t.stato = 'disdetto' THEN NULL
       ELSE (SELECT max(a.il) FROM accessi a WHERE a.tenant_id = t.id) END AS ultimo_accesso_puro,
  CASE WHEN t.stato = 'disdetto' THEN 0 ELSE
    (SELECT count(DISTINCT s.utente_id) FROM segni s
       WHERE s.tenant_id = t.id AND s.il >= inizio(7)) END             AS utenti_attivi_7,
  CASE WHEN t.stato = 'disdetto' THEN 0 ELSE
    (SELECT count(DISTINCT s.utente_id) FROM segni s
       WHERE s.tenant_id = t.id) END                                   AS utenti_attivi_30,
  (SELECT count(*) FROM conta c WHERE c.tenant_id = t.id)              AS utenti_totali,
  (SELECT min(i.accettato_il) FROM public.invito i
     WHERE i.tenant_id = t.id AND i.accettato_il IS NOT NULL)          AS primo_invito_accettato,
  (SELECT min(c.giro_iniziale_il) FROM conta c
     WHERE c.tenant_id = t.id AND c.ruolo = 'admin')                   AS giro_finito,
  (SELECT min(l.il) FROM public.audit_log l
     WHERE l.tenant_id = t.id AND l.attore = 'utente'
       AND l.entita_tipo = 'registrazione' AND l.azione = 'crea')      AS prima_registrazione,
  (SELECT count(*) FROM public.sede s
     WHERE s.tenant_id = t.id AND s.archiviata_il IS NULL)             AS sedi_attive,
  (SELECT min(s.creato_il) FROM public.sede s
     WHERE s.tenant_id = t.id AND s.archiviata_il IS NULL)             AS prima_sede,
  (SELECT coalesce(sum(f.dimensione), 0)::bigint FROM public.file f
     WHERE f.tenant_id = t.id)                                         AS spazio_byte
FROM public.tenant t;
```

La funzione converte le date in giorni di Roma prima di restituirle (qui lasciate come istanti per leggibilità). «Ultimo accesso» combinato = il più recente tra `ultima_operazione` e `ultimo_accesso_puro`.

Indici usati, tutti già esistenti: `audit_log_tenant_il_idx (tenant_id, il desc)`, `audit_log_tenant_entita_idx`, `audit_log_utente_id_idx`, `audit_accessi_utente_id_idx`, `file_tenant_id_idx`, `invito_tenant_email_idx`. Le letture su `audit_log` partono sempre da `tenant_id`: non esiste un indice sulla sola data e non ne aggiungo sulle tabelle del programma.

**`crm_lettura.operazioni_giornaliere(p_dal date, p_al date, p_azienda uuid DEFAULT NULL)`**:

```sql
SELECT t.id AS azienda_id, (l.il AT TIME ZONE 'Europe/Rome')::date AS giorno,
       l.entita_tipo, l.azione, count(*)::int AS operazioni
FROM public.tenant t
CROSS JOIN LATERAL (
  SELECT l.il, l.entita_tipo, l.azione FROM public.audit_log l
  WHERE l.tenant_id = t.id AND l.attore = 'utente'
    AND l.il >= (p_dal::timestamp AT TIME ZONE 'Europe/Rome')
    AND l.il <  ((p_al + 1)::timestamp AT TIME ZONE 'Europe/Rome')) l
WHERE p_azienda IS NULL OR t.id = p_azienda
GROUP BY 1, 2, 3, 4;
```

Rifiuta intervalli oltre 400 giorni. Le operazioni a 7 e 30 giorni dell'elenco sono somme di questi giorni: per costruzione coincidono con la finestra a giorni di calendario.

**`crm_lettura.utenti_attivi_settimanali(p_azienda uuid, p_settimane int)`** (solo scheda, massimo 53): la stessa unione `segni`, raggruppata per settimana di Roma con `count(DISTINCT utente_id)`.

---

## 3. Database

### 3.1 Ruoli

Nessuno è superutente, ha `BYPASSRLS`, crea database o ruoli, o è membro di un altro ruolo; nessun ruolo è membro di un ruolo del CRM (`pg_auth_members` non ha righe che li riguardano, S-38).

| Ruolo | Attributi | A che cosa serve | Che cosa può fare |
|---|---|---|---|
| `crm_app` | `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT`, `CONNECTION LIMIT 10`, `statement_timeout = 15s`, `idle_in_transaction_session_timeout = 30s` | Il servizio web (`CRM_DATABASE_URL`) | Tabelle `crm` come da 3.5; `EXECUTE` sulle funzioni di `crm_lettura` e `crm_azioni`. Sul database solo `CONNECT`. **Niente** su `public` e `pgboss` |
| `crm_ops` | Come sopra, `CONNECTION LIMIT 2` | I comandi sul server che toccano gli account (`CRM_OPS_DATABASE_URL`) | Crea e disattiva operatori, crea collegamenti di attivazione, azzera, chiude sessioni, scrive nel registro (3.5). **Nessuna** funzione di `crm_lettura` o `crm_azioni`: non vede i dati dei clienti |
| `crm_lettore` | `NOLOGIN`, stessi divieti | Proprietario delle funzioni di `crm_lettura` | `SELECT` sulle sole colonne di 1.1 |
| `crm_scrittore` | `NOLOGIN`, stessi divieti | Proprietario delle funzioni di `crm_azioni` | Parte 5.1 |
| `app_owner` (esistente) | invariato | Proprietario di schemi e tabelle, anche dei nuovi | — |
| `app_user` (esistente) | invariato | Il programma | **Niente** su `crm`, `crm_lettura`, `crm_azioni` |

**Dove nascono**. Non in una migrazione: le migrazioni girano come `app_owner`, che è `NOCREATEROLE`. Come per `app_owner` e `app_user`, li crea `assicuraRuoli()` in `packages/db/src/amministrazione.ts`, con il superutente, prima delle migrazioni:

- crea i quattro ruoli **senza accesso e senza password** se mancano; se esistono riallinea solo i divieti (`NOSUPERUSER`…), senza toccare `LOGIN` e password. La firma della funzione non cambia;
- **le password non passano dalla migrazione.** Il servizio delle migrazioni non riceve mai le password del CRM. Le imposta `installa.sh --crm` da root con `psql` come `postgres`, come già fa per `haccp_admin`: `ALTER ROLE crm_app LOGIN PASSWORD …` e lo stesso per `crm_ops`. Nella demo lo fa lo script della demo. Nei test del programma e nelle installazioni senza CRM i due ruoli restano senza accesso;
- nessuna migrazione contiene `PASSWORD` (S-48).

**Proprietà delle funzioni, senza appartenenze.** Le migrazioni creano le funzioni come `app_owner` con `REVOKE EXECUTE … FROM PUBLIC` e **senza** dare `EXECUTE` a nessuno: finché sono di `app_owner` non le può chiamare nessuno. Subito dopo le migrazioni, nello stesso `applicaMigrazioni`, un passo da superutente (come già `installaCodaJob` per lo schema della coda) per ogni funzione letta dal catalogo in `crm_lettura` e `crm_azioni`: `ALTER FUNCTION … OWNER TO crm_lettore` (o `crm_scrittore`), poi `GRANT EXECUTE … TO crm_app`. È idempotente e gira a ogni migrazione. Alternativa scartata: rendere `app_owner` membro dei due ruoli per fare `ALTER … OWNER` dentro la migrazione; funziona, ma crea un'appartenenza che il modello delle minacce non vuole.

Il CRM **non** usa mai `DATABASE_ADMIN_URL`, `DATABASE_URL`, `withTenant`, `withUtente`, né l'utente di sistema. All'avvio il servizio chiede al database `session_user` e gli attributi del ruolo: se non è `crm_app`, o è superutente o ha `BYPASSRLS`, non parte (S-39).

### 3.2 Schemi

| Schema | Contenuto | Chi lo usa |
|---|---|---|
| `crm` | Tabelle del CRM, trigger e verifica del registro | `crm_app`, `crm_ops` (`USAGE`); proprietario `app_owner` |
| `crm_lettura` | Funzioni di sola lettura sui dati del programma | `crm_app` |
| `crm_azioni` | Funzioni che cambiano stato, piano ed eccezioni | `crm_app` |

Per tutti e tre: `REVOKE ALL ON SCHEMA … FROM PUBLIC`; `REVOKE ALL` su tabelle e funzioni da `PUBLIC`; `REVOKE EXECUTE … FROM PUBLIC` su **ogni** funzione, ripetuto dal passo che assegna la proprietà (in PostgreSQL il privilegio predefinito di `PUBLIC` sulle funzioni non si toglie per schema: provato). `CONNECT` sul database a `crm_app` e `crm_ops` lo dà la migrazione (non `TEMPORARY`).

Le tabelle `crm` **non usano niente di `public`**: l'email dell'operatore è `text` con `CHECK (email = lower(email))` e indice unico, non `citext`. Non hanno RLS: lo schema non contiene dati divisi per cliente e i permessi bastano. Non hanno chiavi esterne verso `utente`, `membership`, `sessione` (S-03).

Il DDL di `crm` è scritto a mano in migrazioni `--custom`: `drizzle.config.ts` legge solo `src/schema.ts` e non si tocca. In `packages/db/src/crm/schema.ts` ci sono le definizioni Drizzle (`pgSchema('crm')`) usate solo per i tipi; un test confronta colonne dichiarate e colonne vere.

### 3.3 Funzioni di `crm_lettura`: firma, colonne lette, colonne in uscita

Tutte: `SECURITY DEFINER`, proprietario `crm_lettore`, `STABLE`, `SET search_path = pg_catalog, pg_temp`, `SET app.sedi = '*'`, ogni oggetto con lo schema davanti, nessun SQL costruito a pezzi, nessun uso di `app.user_id` o `app.tenant_id`, `EXECUTE` solo a `crm_app`.

| Funzione | Colonne lette | Colonne in uscita |
|---|---|---|
| `aziende(p_azienda uuid DEFAULT NULL)`: tutte le aziende, oppure una | `tenant`: tutte quelle di 1.1 · `sede (tenant_id, comune, archiviata_il)` | `azienda_id`, `ragione_sociale`, `piva`, `tipologia_attivita`, `piano`, `feature_flags`, `stato`, `iscritta_il`, `sedi_attive`, `comuni` |
| `sedi(p_azienda uuid)` | `sede (tenant_id, nome, comune, provincia, archiviata_il)` | `nome`, `comune`, `provincia`, `archiviata` |
| `utilizzo_aziende()` | `tenant (id, stato)` · `membership (tenant_id, utente_id, ruolo, stato, valido_dal, valido_al)` · `utente (id, stato, giro_iniziale_il)` · `invito (tenant_id, accettato_il)` · `audit_accessi (il, utente_id, azione)` · `audit_log (tenant_id, il, attore, utente_id, azione, entita_tipo)` · `sede (tenant_id, archiviata_il, creato_il)` · `file (tenant_id, dimensione)` | `azienda_id`, `adesso`, `ultimo_accesso` (giorno), `ultima_operazione` (giorno), `utenti_attivi_7`, `utenti_attivi_30`, `utenti_totali`, `primo_invito_accettato` (giorno), `giro_finito` (giorno), `prima_registrazione` (giorno), `sedi_attive`, `prima_sede` (giorno), `spazio_byte` |
| `operazioni_giornaliere(p_dal date, p_al date, p_azienda uuid)` | `tenant (id)` · `audit_log (tenant_id, il, attore, azione, entita_tipo)` | `azienda_id`, `giorno`, `entita_tipo`, `azione`, `operazioni` |
| `utenti_attivi_settimanali(p_azienda uuid, p_settimane int)` | Come `utilizzo_aziende()`, senza `invito`, `sede`, `file` | `settimana`, `utenti_attivi` |

Nessuna funzione restituisce colonne chiamate o derivate da `utente_id`, email, nomi, `ip`, `prima`, `dopo`, `motivo`.

**Precisazioni nate con la migrazione `crm_lettura`.** Per scrivere l'attributo `SET app.sedi = '*'` in una funzione, `app_owner` ha bisogno del permesso `SET` su quel solo parametro: lo concede `assicuraRuoli()` (`GRANT SET ON PARAMETER app.sedi TO app_owner`). Le funzioni di `crm_azioni` lo vogliono anche su `app.tenant_id` e `app.user_id`. È un permesso del cluster, non del database: `assicuraRuoli()` va eseguita prima delle migrazioni e prima di un ripristino su un server nuovo, altrimenti la creazione delle funzioni fallisce. `utilizzo_aziende()` restituisce già `ultimo_accesso` combinato (il più recente tra ultima operazione e ultimo accesso attribuito), in giorni di Roma. `operazioni_giornaliere` ha `p_dal` e `p_al` compresi e rifiuta un intervallo rovesciato o più lungo di 400 giorni. `utenti_attivi_settimanali` accetta da 1 a 53 settimane compresa quella in corso, restituisce anche le settimane a zero, e `settimana` è il lunedì. In `aziende()` lo `stato` esce come testo e `iscritta_il` come giorno.

Il servizio chiede a `utenti_attivi_settimanali` solo le settimane che la scheda mostra: 12, più quelle passate dall'ultimo calcolo, al massimo 53. La funzione legge operazioni e accessi una volta sola, qualunque sia il numero di settimane.

Dopo l'installazione le funzioni di `crm_lettura` e `crm_azioni` sono di `crm_lettore` e `crm_scrittore`: una migrazione che ne cambia una non può usare `CREATE OR REPLACE`, deve fare `DROP FUNCTION`, `CREATE FUNCTION` e `REVOKE ALL … FROM PUBLIC`. Proprietario e permesso li ridà il passo dopo le migrazioni; fino ad allora il CRM va tenuto fermo.

### 3.4 Tabelle di `crm`

Convenzioni: `id uuid` con `gen_random_uuid()` (è in `pg_catalog`), date `timestamptz`, colonna **`azienda_id`** e mai `tenant_id`. `azienda_id` ha la chiave esterna verso `public.tenant(id)` nelle tabelle di lavoro, **non** nel registro, che deve restare anche dopo un'eventuale cancellazione dell'azienda.

**Accesso: nel database solo hash, e il segreto TOTP cifrato (S-49)**

| Tabella | Colonne | Note |
|---|---|---|
| `crm.operatore` | `id`, `email` (unica, minuscola), `nome`, `password_hash`, `password_cambiata_il`, `totp_segreto`, `totp_attivato_il`, `totp_ultimo_passo`, `disattivato_il`, `creato_il`, `aggiornato_il` | `password_hash`: argon2id in formato PHC. `totp_segreto`: cifrato con AES-256-GCM, chiave solo nel file d'ambiente. `totp_ultimo_passo`: ultimo intervallo accettato (S-07). L'operatore è attivo se ha password e segreto e `disattivato_il` è vuoto: non c'è una colonna di stato che il servizio possa cambiare |
| `crm.attivazione` | `id`, `operatore_id`, `scopo` (`attivazione`, `nuova_password`, `nuovo_secondo_fattore`), `token_hash` (unico), `scade_il`, `tentativi`, `password_hash_provvisorio`, `totp_segreto_provvisorio`, `usato_il`, `annullato_il`, `creato_il` | `token_hash`: SHA-256 di 32 byte casuali. Vale 24 ore e una volta. Un collegamento nuovo annulla i precedenti dello stesso operatore (S-04) |
| `crm.codice_recupero` | `id`, `operatore_id`, `codice_hash`, `usato_il`, `creato_il` | Solo hash (6.3) |
| `crm.sfida` | `id`, `token_hash` (unico), `operatore_id` (vuoto se l'email non esiste), `tentativi`, `scade_il`, `creato_il` | Il passo tra password e codice (S-10): 5 minuti, 5 errori |
| `crm.sessione` | `id`, `token_hash` (unico), `operatore_id`, `creato_il`, `ultima_attivita_il`, `scade_il`, `chiusa_il`, `motivo_chiusura`, `ip`, `user_agent` (200 caratteri), `user_agent_hash`, `conferme_fallite` | Solo SHA-256 del token. `user_agent_hash` lega la sessione al browser (S-19). Scadenze calcolate sempre da queste colonne, mai da una copia in memoria (S-17) |
| `crm.blocco_accesso` | `chiave` (HMAC dell'email digitata, mai il testo), `falliti`, `finestra_dal`, `bloccato_fino`, `avvisato_il` | Il blocco per account sta nel database (S-21) e vale uguale per email che non esistono |

**Registro**

| Tabella | Colonne |
|---|---|
| `crm.registro` | `id bigserial`, `progressivo` (unico), `il`, `attore` (`operatore`, `comando`, `sistema`), `operatore_id`, `azione`, `esito` (`ok`, `negato`, `errore`), `azienda_id` (senza chiave esterna), `dettagli jsonb`, `ip`, `user_agent`, `request_id`, `hash_prec`, `hash` |
| `crm.registro_testa` | `unica boolean` (una riga), `progressivo`, `hash` |

Come `audit_accessi` (migrazione `0009`): un trigger `BEFORE INSERT` prende un lock, imposta `il = now()`, `progressivo`, `hash_prec` e `hash = SHA-256(hash_prec || JSON canonico della riga)` e aggiorna la testa; un trigger rifiuta `UPDATE`, `DELETE` e `TRUNCATE` a chiunque. `crm.registro_verifica()` restituisce numero di righe, primo anello rotto e motivo (`riga_alterata`, `catena_interrotta`, `coda_mancante`).

Gli accessi degli operatori vanno **solo qui**, mai in `audit_accessi`.

All'avvio e una volta al giorno il servizio del CRM (non il worker) ricalcola la catena, la confronta con l'ultima ancora e aggiunge la testa a un file fuori dal database, `CRM_ANCORE_DIR/registro.jsonl`, scrivibile solo dal suo utente, leggibile dal gruppo dei comandi e incluso nel backup (S-59). Se l'ancora manca o non si legge, la verifica lo dice e non dichiara riuscito il confronto. La verifica chiesta dalla pagina o dal comando confronta soltanto e non scrive l'ancora.

Regole su `dettagli` (S-60): mai password, codici, collegamenti, token, segreti; mai il testo di una nota o di un referente (solo id e nomi dei campi cambiati); per un accesso fallito mai il testo digitato come email, solo l'HMAC e se l'account esiste.

**Lavoro commerciale**

| Tabella | Colonne |
|---|---|
| `crm.azienda_scheda` | `azienda_id` (chiave), `stato_commerciale`, `fine_prova date`, `assegnatario_id`, `aggiornato_il`, `aggiornato_da` |
| `crm.referente` | `id`, `azienda_id`, `nome`, `ruolo`, `telefono`, `email`, `principale` (uno per azienda), `creato_il`, `creato_da`, `aggiornato_il`, `eliminato_il`, `versione` |
| `crm.nota` | `id`, `azienda_id`, `tipo` (`telefonata`, `email`, `demo`, `accordo`, `altro`), `testo`, `autore_id`, `creato_il`, `modificata_il`, `eliminata_il`, `modificata_da`, `versione` |
| `crm.promemoria` | `id`, `azienda_id`, `titolo`, `scadenza date`, `assegnatario_id`, `stato` (`aperto`, `completato`, `annullato`), `completato_il`, `completato_da`, `nota_esito_id`, `creato_da`, `creato_il`, `versione` |
| `crm.etichetta` | `id`, `nome` (unico senza distinguere maiuscole), `colore` (nome di un colore del tema) |
| `crm.azienda_etichetta` | `azienda_id`, `etichetta_id` |

Valori proposti per `stato_commerciale` (nostri, da confermare): `nuovo`, `contattato`, `in_trattativa`, `cliente`, `da_richiamare`, `perso`.

**Riepiloghi calcolati**

| Tabella | Colonne |
|---|---|
| `crm.riepilogo_azienda` | `azienda_id` (chiave), `ragione_sociale`, `piva`, `tipologia_attivita`, `stato`, `piano`, `eccezioni` (numero), `iscritta_il`, `sedi_attive`, `comuni`, `ultimo_accesso date`, `ultima_operazione date`, `utenti_attivi_7`, `utenti_attivi_30`, `utenti_totali`, `operazioni_7`, `operazioni_30`, `passo_sede date`, `passo_invito date`, `passo_giro date`, `passo_registrazione date`, `spazio_byte`, `indicatore` (`buono`, `da_seguire`, `a_rischio`, vuoto), `indicatore_regola` (0–7), `indicatore_numeri jsonb`, `calcolato_il` (è anche la versione della riga: la cambiano il calcolo e ogni cambio di stato, piano o eccezioni) |
| `crm.utilizzo_giornaliero` | `azienda_id`, `giorno`, `modulo`, `operazioni` (chiave: i primi tre). 400 giorni |
| `crm.calcolo` | `id`, `iniziato_il`, `finito_il`, `esito`, `aziende`, `durata_ms`, `errore` (testo breve, senza dati) |

Indici di `crm.riepilogo_azienda`: `(stato)`, `(indicatore)`, `(ultimo_accesso)`, `(iscritta_il)`, `(piano)`. La ricerca per nome, partita IVA o città confronta i due testi normalizzati (senza maiuscole né accenti, apostrofi uguali) con `strpos()`, quindi senza caratteri jolly (S-34) e senza estensioni, su 2.000 righe strette. Altri: `crm.promemoria (stato, scadenza)` e `(azienda_id)`, `crm.nota (azienda_id, creato_il desc)`, `crm.registro (il desc)`, `(azienda_id, il desc)`, `(operatore_id, il desc)`, `crm.sessione (operatore_id) WHERE chiusa_il IS NULL`, `crm.utilizzo_giornaliero (giorno)`.

**Come si calcolano i riepiloghi**. Nel processo del CRM, all'avvio e poi ogni ora; `apps/worker` non si tocca:

1. `pg_try_advisory_lock`: se un calcolo è in corso, salta;
2. `crm_lettura.aziende()` e `crm_lettura.utilizzo_aziende()`;
3. `crm_lettura.operazioni_giornaliere()` per gli ultimi 3 giorni, riscritti in `crm.utilizzo_giornaliero` (al primo avvio e con `crm:riepiloghi-ricalcola` 400 giorni);
4. indicatore calcolato in TypeScript (funzione pura con i suoi test, anche per i giorni di cambio dell'ora) e `crm.riepilogo_azienda` riscritta in una transazione, con `calcolato_il` = l'`adesso` restituito dalla funzione;
5. una riga in `crm.calcolo` e una nel registro (`attore = 'sistema'`).

Il limite di 15 secondi per query e di 10 connessioni di `crm_app` impedisce che un calcolo pesante fermi il programma (S-38). Se un calcolo fallisce o è più vecchio di 2 ore, l'API lo dice (`riepilogoVecchio: true`) e la pagina lo mostra (scenario E12 delle prove). Lo stesso calcolo si lancia a mano con il comando `crm:riepiloghi-ricalcola`, che serve anche alle prove.

**Precisazioni nate con la migrazione `crm_lavoro`.** `crm.nota` e `crm.promemoria` hanno `chiave_invio`, unica per autore, contro il doppio invio. `crm.etichetta` ha `creato_il`. `crm.calcolo.esito` vale `in_corso`, `ok` o `errore`. `crm.riepilogo_azienda.iscritta_il` è una data senza ora. Un promemoria `completato` ha sempre `completato_il` e `completato_da`. I riepiloghi (`crm.riepilogo_azienda`, `crm.utilizzo_giornaliero`) sono copie e spariscono con l'azienda; le tabelle di lavoro la trattengono. `crm.pulizia()` svuota i campi provvisori dei collegamenti scaduti e cancella sessioni, sfide e collegamenti finiti da più di 30 giorni; non tocca mai il registro. Le sole chiavi esterne da `crm` verso il programma sono `azienda_id → tenant`. `crm.nota.modificata_da` dice chi l'ha cambiata per ultimo ed è piena se e solo se lo è `modificata_il`. `versione` di note, referenti e promemoria parte da 1 e cresce a ogni modifica visibile: la mette un trigger, il servizio non può sceglierla.

### 3.5 Permessi sulle tabelle `crm` (`GRANT_ATTESI_CRM`)

S = `SELECT`, I = `INSERT`, U = `UPDATE`, D = `DELETE`. Tra parentesi le sole colonne aggiornabili.

| Tabella | `crm_app` (servizio) | `crm_ops` (comandi) |
|---|---|---|
| `operatore` | S, U (`password_hash`, `password_cambiata_il`, `totp_segreto`, `totp_attivato_il`, `totp_ultimo_passo`, `aggiornato_il`). **Niente I, niente D**, niente modifica di `email`, `nome`, `disattivato_il` | S, I, U |
| `attivazione` | S, U (`tentativi`, i due campi provvisori, `usato_il`, `annullato_il`). **Niente I**: il servizio non crea collegamenti | S, I, U |
| `codice_recupero` | S, I, U (`usato_il`), D | S, D |
| `sfida` | S, I, U (`tentativi`), D | — |
| `sessione` | S, I, U | S, U (`chiusa_il`, `motivo_chiusura`) |
| `blocco_accesso` | S, I, U, D | S, D (sblocco) |
| `registro` | S, I | S, I |
| `registro_testa` | — | — |
| `azienda_scheda`, `riepilogo_azienda`, `calcolo` | S, I, U | — |
| `nota` | S, I, U (`testo`, `tipo`, `modificata_il`, `modificata_da`, `eliminata_il`) | — |
| `promemoria` | S, I, U (`titolo`, `scadenza`, `assegnatario_id`, `stato`, `completato_il`, `completato_da`, `nota_esito_id`) | — |
| `referente` | S, I, U (`nome`, `ruolo`, `telefono`, `email`, `principale`, `aggiornato_il`, `eliminato_il`) | — |
| `etichetta`, `azienda_etichetta`, `utilizzo_giornaliero` | S, I, U, D | — |
| Funzioni `crm.registro_verifica()`, `crm.pulizia()` | `EXECUTE` | `EXECUTE` solo sulla verifica |

Autore, azienda e data di creazione di note, promemoria e referenti non si cambiano nemmeno dal servizio. Nemmeno la versione.

Conseguenza voluta (S-02): chi prende il controllo del servizio web **non può creare un operatore né un collegamento di attivazione**. Può sovrascrivere password e segreto di un operatore esistente: è il rischio residuo già scritto nel modello delle minacce, e lascia traccia e avviso.

`crm.pulizia()` (`SECURITY DEFINER`) cancella sessioni, sfide e attivazioni **scadute** da più di 30 giorni (conta la scadenza, che il servizio non può spostare, non la chiusura); cancella anche note e referenti eliminati da più di 30 giorni, scollegandoli dai promemoria; la chiama il calcolo orario. La data di eliminazione di note e referenti la mette il database (trigger) e non si sposta né si toglie: il servizio non può anticipare la cancellazione. Il registro non si cancella mai.

### 3.6 Prove dei permessi

Stanno nei blocchi B (S-38…S-50, S-58, S-59). Il progetto è fatto perché passino **senza eccezioni**: nessun permesso di tabella intera a `crm_lettore`, nessuna policy nuova fuori dai ruoli del CRM, nessuna policy esistente modificata, nessuna appartenenza tra ruoli, nessun `EXECUTE` a `PUBLIC`. In più, due prove nella PR delle funzioni di lettura: i numeri su un insieme piccolo di dati noti, e il contesto di sessione (`app.tenant_id`, `app.sedi`) identico prima e dopo ogni chiamata.

---

## 4. Rotte del server

Prefisso `/api`. Fastify e zod come `apps/api`. Tre livelli:

- **pubblica**: senza sessione. Sono solo quelle di S-01;
- **sessione**: cookie di sessione valido. Il controllo è un unico aggancio globale che gira prima di validazione e database (S-23, S-24): una rotta nuova nasce protetta;
- **sessione + conferma**: in più, nel corpo, la password attuale e/o un codice TOTP nuovo.

Ogni richiesta: `Host` tra quelli configurati (S-26). Ogni modifica: `Origin` uguale a `CRM_URL_PUBBLICO`, intestazione `x-requested-with: crm`, corpo JSON (S-25). Schemi con lunghezze massime e chiavi sconosciute rifiutate; operatore e autore vengono dalla sessione, mai dalla richiesta (S-33). I due operatori hanno gli stessi permessi.

### Pubbliche (elenco fisso `ROTTE_PUBBLICHE`)

| Metodo | Percorso | Ingresso | Uscita | Nel registro |
|---|---|---|---|---|
| POST | `/api/accesso/password` | `email`, `password` | Sempre 200 con il cookie della sfida, anche se email o password sono sbagliate (S-12); 429 se bloccato | — (l'esito si registra al passo dopo) |
| POST | `/api/accesso/codice` | `codice` (6 cifre) oppure `codiceRecupero` | 204 e cookie di sessione; 401 sempre uguale; 429 | `accesso.riuscito`, `accesso.fallito`, `accesso.bloccato`, `accesso.codice_recupero_usato` |
| POST | `/api/attivazione/verifica` | `token` | `scopo`, `nome`; oppure lo stesso rifiuto per scaduto, usato, sostituito, inventato | `attivazione.aperta` |
| POST | `/api/attivazione/prepara` | `token`, `password` (se prevista), `codice` attuale (se lo scopo è `nuova_password`) | Se serve un nuovo secondo fattore: `otpauth://`, chiave da copiare, matrice del QR | `attivazione.preparata` |
| POST | `/api/attivazione/completa` | `token`, `codice` del nuovo secondo fattore | Codici di recupero, una volta sola | `attivazione.completata` |
| GET | file statici della pagina (`/`, `/assets/*`) | — | Pagina e risorse, con le intestazioni di 6.7 | — |

Non c'è una rotta di salute: S-01 la ammette, ma non serve. `prova.sh` controlla il servizio con `GET /api/sessione`, che deve rispondere 401.

Nota sul primo passo: risponde allo stesso modo qualunque cosa riceva, quindi **non rivela se la password è giusta**. La password si verifica lì (con un hash finto se l'email non esiste) e l'esito resta nella sfida sul server; il rifiuto arriva solo al secondo passo. Vedi 6.4.

### Sessione e impostazioni

| Metodo | Percorso | Permesso | Ingresso | Uscita | Nel registro |
|---|---|---|---|---|---|
| GET | `/api/sessione` | sessione | — | `operatore` (`id`, `nome`), scadenze, `codiciRecuperoRimasti` (solo il numero), `riepilogoCalcolatoIl`, `riepilogoVecchio`, `novita` (il numero da cui parte il segnale) | — (eccezione motivata: è la richiesta di controllo della pagina) |
| GET | `/api/novita` | sessione | `dopo` (numero, facoltativo) | `numero`, `tutto`, `parti` (`parte`: `scheda`, `note`, `promemoria`, `etichette`; `aziendaId`) | — (eccezione motivata: non dà dati) |
| POST | `/api/uscita` | sessione | — | 204 | `accesso.uscita` |
| POST | `/api/uscita-ovunque` | sessione | — | 204 | `sessioni.chiuse_tutte` |
| GET | `/api/sessioni` | sessione | — | Le proprie sessioni: inizio, ultima attività, indirizzo, browser, quale è quella in uso | `sessioni.consultate` |
| DELETE | `/api/sessioni/:id` | sessione | — | 204 | `sessione.chiusa` |
| POST | `/api/profilo/password` | sessione + conferma | `passwordAttuale`, `passwordNuova`, `codice` | 204; chiude le altre sessioni; avviso a tutti | `profilo.password_cambiata` |
| POST | `/api/profilo/secondo-fattore/prepara` | sessione + conferma | `passwordAttuale`, `codice` o `codiceRecupero` | `otpauth://`, chiave, matrice | `profilo.secondo_fattore_preparato` |
| POST | `/api/profilo/secondo-fattore/conferma` | sessione | `codice` del nuovo dispositivo | Nuovi codici di recupero; chiude le altre sessioni; avviso | `profilo.secondo_fattore_cambiato` |
| POST | `/api/profilo/codici-recupero` | sessione + conferma | `passwordAttuale`, `codice` | Dieci codici nuovi; i vecchi non valgono; avviso | `profilo.codici_rigenerati` |
| GET | `/api/operatori` | sessione | — | `id`, `nome`, `attivo` di tutti gli operatori, anche disattivati; mai l'email | `operatori.consultati` |
| GET | `/api/opzioni` | sessione | — | Elenchi fissi: stati, piani, stati commerciali, causali, moduli, soglie; `passaggi` (`azione`, `da`, `a`, `causale`, `testo`), letti da `crm_azioni.passaggi()`; `configPiani` (per ogni piano `funzioni`, `sedi` e `storageGb`, `null` = senza limite) | — (eccezione motivata: nessun dato) |

### Aziende

La ricerca è una `POST` che non modifica nulla: il testo cercato può contenere dati di persone e così non finisce in indirizzi, log o registro. Ignora maiuscole e accenti e guarda nome, partita IVA e comuni.

| Metodo | Percorso | Permesso | Ingresso | Uscita | Nel registro |
|---|---|---|---|---|---|
| POST | `/api/aziende/cerca` | sessione, sola lettura | `cerca` (massimo 100 caratteri), `stato`, `piano`, `indicatore`, `statoCommerciale`, `etichetta`, `vista` (`in_scadenza`, `da_richiamare`), `ordina` (`nome`, `iscrizione`, `ultimo_accesso`, `indicatore`, `fine_prova`) e `direzione`, `pagina`, `perPagina` (massimo 100) | `aziende` (riepilogo, dati commerciali, etichette, `prossimoPromemoria`: scadenza del promemoria aperto più vicino, o `null`), `totale`, `conteggi` delle tre viste, `oggi` (giorno di Roma), `calcolatoIl`, `riepilogoVecchio` | `elenco.consultato` (filtri, numero di righe, se c'era una ricerca: mai il testo) |
| POST | `/api/aziende/esporta` | sessione + conferma | Gli stessi filtri, `codice` | CSV con `Content-Disposition: attachment` e nome fisso; celle protette dalle formule; solo le colonne dell'elenco approvato | `elenco.esportato` (filtri, righe, colonne, SHA-256 del file) |
| GET | `/api/aziende/:id` | sessione | — | Anagrafica con `nomeConferma`, stato, piano ed eccezioni e sedi letti al momento; numeri, indicatore e passi di avvio dell'ultimo calcolo, uguali all'elenco (`calcolatoIl`); dati commerciali, referenti, etichette | `azienda.aperta` |
| GET | `/api/aziende/:id/utilizzo` | sessione | `periodo` (7, 30, 90, 365) | Operazioni per modulo; per settimana nelle ultime 12; utenti attivi per settimana | `azienda.utilizzo_consultato` |
| GET | `/api/aziende/:id/attivita` | sessione | `dal`, `al` (al massimo 31 giorni), `modulo` | Cronologia per giorno, dal più recente: modulo e quante operazioni; `precedente`, l'ultimo giorno con operazioni prima di `dal`. Nessun tipo, azione, contenuto, autore, ora, identificativo | `azienda.attivita_consultata` |
| PUT | `/api/aziende/:id/commerciale` | sessione | Solo i campi da cambiare, almeno uno: `statoCommerciale`, `fineProva` o null, `assegnatarioId` o null | Dati commerciali aggiornati | `azienda.commerciale_modificata` (campi, prima e dopo); niente se non cambia nulla |
| PUT | `/api/aziende/:id/etichette` | sessione | Solo le differenze: `aggiungi`, `togli` (id); massimo 20 per azienda | Etichette dell'azienda | `azienda.etichette_modificate` (id aggiunti e tolti) |
| POST | `/api/aziende/:id/referenti` | sessione | `nome`, e se ci sono `ruolo`, `telefono`, `email`, `principale`; massimo 50 per azienda | Referente creato; se è principale, l'altro smette di esserlo | `referente.creato` (solo id) |
| PUT | `/api/referenti/:id` | sessione | Solo i campi da cambiare, almeno uno, più `versione` | Referente aggiornato | `referente.modificato` (nomi dei campi) |
| DELETE | `/api/referenti/:id` | sessione | `versione` | 204 | `referente.eliminato` |

### Note, promemoria, etichette

| Metodo | Percorso | Permesso | Ingresso | Uscita | Nel registro |
|---|---|---|---|---|---|
| GET | `/api/aziende/:id/note` | sessione | `primaDi` (id di una nota della stessa azienda) | 50 note per volta, dalla più recente, con autore, data, chi l'ha modificata per ultimo e `versione`; `altre` | `note.consultate` (righe) |
| POST | `/api/aziende/:id/note` | sessione | `tipo`, `testo` (massimo 5.000 caratteri), `chiave` (UUID, contro il doppio invio) | Nota creata, o quella già creata con la stessa chiave | `nota.creata` (id, tipo) |
| PUT | `/api/note/:id` | sessione | `tipo`, `testo`, `versione` | Nota aggiornata | `nota.modificata` (nomi dei campi, id dell'autore) |
| DELETE | `/api/note/:id` | sessione | `versione` | 204 (resta come eliminata per 30 giorni) | `nota.eliminata` (id, tipo, id dell'autore) |
| GET | `/api/promemoria` | sessione | `vista` (`scaduti`, `oggi`, `prossimi` a 7 giorni, `tutti` gli aperti, `fatti` negli ultimi 30 giorni), `assegnatarioId`, `aziendaId` | Al massimo 200 promemoria con il nome dell'azienda; `altri`, `conteggi`, `oggi` | `promemoria.consultati` (vista, righe) |
| POST | `/api/aziende/:id/promemoria` | sessione | `titolo`, `scadenza`, `assegnatarioId` (operatore attivo), `chiave` | Promemoria creato, o quello già creato con la stessa chiave | `promemoria.creato` (id, scadenza, assegnatario) |
| PUT | `/api/promemoria/:id` | sessione | Solo i campi da cambiare, almeno uno: `titolo`, `scadenza`, `assegnatarioId`, `stato` (`aperto`, `annullato`); più `versione` | Promemoria aggiornato; 409 se è completato, o se è annullato e non si chiede di riaprirlo | `promemoria.modificato` (campi; prima e dopo, tranne il titolo) |
| POST | `/api/promemoria/:id/completa` | sessione | `esito` facoltativo: `tipo`, `testo` | Promemoria completato e la nota, o null | `promemoria.completato` (id, id della nota) |
| POST | `/api/promemoria/:id/riapri` | sessione | — | Promemoria di nuovo aperto; la nota resta, non più collegata | `promemoria.riaperto` |
| GET | `/api/etichette` | sessione | — | Elenco, con quante aziende la usano | `etichette.consultate` |
| POST | `/api/etichette` | sessione | `nome`, `colore` (`successo`, `attenzione`, `critico`, `info`, `neutro`); massimo 100 in tutto | Etichetta creata; doppione rifiutato | `etichetta.creata` (id, colore) |
| PUT | `/api/etichette/:id` | sessione | `nome`, `colore` | Etichetta aggiornata; doppione rifiutato | `etichetta.modificata` (nomi dei campi) |
| DELETE | `/api/etichette/:id` | sessione | — | 204; si toglie da tutte le aziende | `etichetta.eliminata` (id, numero di aziende) |

**Modifiche insieme.** Note, referenti e promemoria portano una `versione`. Chi cambia o toglie manda quella che ha letto; se manca, 400. Se intanto la riga è cambiata: 409 `CAMBIATO_NEL_FRATTEMPO`, senza dati, e non si salva niente; la pagina rilegge e mostra la versione nuova. Se i campi mandati sono già così non si scrive niente e si risponde 204 senza dati. Per gli altri dati vale l'ultimo salvataggio.

### Stato e piano (solo se la domanda 3 resta sì)

| Metodo | Percorso | Permesso | Ingresso | Uscita | Nel registro |
|---|---|---|---|---|---|
| POST | `/api/aziende/:id/stato` | sessione + conferma | `statoAttuale`, `nuovoStato`, `causale` (codice da elenco), `motivo` (10-500 caratteri, solo per noi), `confermaNome`, `codice` | `prima` e `dopo`; 409 se `statoAttuale` non è più vero | `azienda.stato_cambiato` nel registro del CRM **e** riga nell'`audit_log` dell'azienda |
| POST | `/api/aziende/:id/piano` | sessione + conferma | `pianoAttuale`, `piano`, `causale`, `motivo`, `confermaNome`, `codice` | `prima` e `dopo`; 409 | `azienda.piano_cambiato`, due registri |
| POST | `/api/aziende/:id/eccezioni` | sessione + conferma | `eccezioniAttuali` (quelle mostrate), `modifiche` (solo le chiavi cambiate: `true`, `false`, `null` = torna al piano), `causale`, `motivo`, `confermaNome`, `codice` | `prima` e `dopo`, solo le eccezioni mostrabili; 409 | `azienda.eccezioni_cambiate`, due registri |

- `confermaNome` è il testo di `nomeConferma`, che arriva con la scheda. Nome vero e nome scritto si confrontano dopo la stessa pulizia: forma NFC, senza caratteri di controllo e invisibili, spazi ripetuti ridotti a uno, spazi ai bordi tolti; a capo e tabulazioni valgono come spazi. Maiuscole e punteggiatura contano (scenario P9). Se non resta nessuna lettera o cifra si scrivono le prime 8 cifre dell'identificativo.
- `motivo`: una riga sola, almeno 10 caratteri visibili, senza caratteri di controllo né che girano il testo. Resta per sempre nel registro del CRM e lo leggono tutti gli operatori; il cliente non lo vede mai.
- Nome, valore attuale e passaggio si controllano prima del codice: un errore lì non consuma il codice e non conta tra i cinque tentativi. Un codice sbagliato si conta, come nell'esportazione, e la riga del registro indica l'azienda.
- Errori: `NOME_DIVERSO` (400), `CAMBIO_NON_AMMESSO` (400), `CONFERMA_ERRATA` (403), `CAMBIATO_NEL_FRATTEMPO` (409), `OCCUPATO` (503). In tutti i casi non cambia niente.
- La stessa transazione aggiorna stato, piano, numero di eccezioni e indicatore nel riepilogo: scheda ed elenco dicono sempre lo stesso. Il riepilogo si scrive prima di chiamare la funzione, nello stesso ordine del calcolo (riepiloghi, poi registro).
- Un calcolo in corso non riscrive una riga cambiata dopo la sua partenza: la salta, e la aggiorna quello dopo.

### Registro e riepiloghi

| Metodo | Percorso | Permesso | Ingresso | Uscita | Nel registro |
|---|---|---|---|---|---|
| GET | `/api/registro` | sessione | `dal`, `al`, `operatoreId`, `gruppo` (`accessi`, `sicurezza`, `consultazioni`, `modifiche`, `esportazioni`, `comandi`, `sistema`), `aziendaId`, `automatiche` (`mostra`, di partenza, o `nascondi`), `primaDi` | 50 righe dalla più recente e se ce ne sono altre; si scorre con il progressivo dell'ultima riga vista. `dettagli` solo da un elenco chiuso per azione, mai sessione né impronte. Il nome dell'azienda manca se non esiste più; un accesso con email sconosciuta sta in `accessi`, le azioni non previste in `sistema` | `registro.consultato` |
| GET | `/api/registro/verifica` | sessione | — | Catena integra sì/no, righe, primo anello rotto, esito del confronto con l'ancora (`torna`, `non_torna`, `assente`, `scomparsa`, `illeggibile`, `non_configurata`); non la scrive. Una al minuto in tutto | `registro.verificato` |
| POST | `/api/riepiloghi/ricalcola` | sessione | — | 202; al massimo una volta ogni 5 minuti | `riepiloghi.ricalcolo_chiesto` |

Regole comuni:

- nessuna `GET` modifica dati; l'esportazione è una `POST` (S-37);
- errori nel formato di `apps/api` (`codice`, `messaggio`), senza dettagli interni; il 404 non ripete il percorso; niente `Server` né `X-Powered-By` (S-31);
- `multipart` rifiutato ovunque; nessuna intestazione `access-control-*`, nemmeno a `OPTIONS` (S-27, S-28);
- la riga del registro si scrive **nella stessa transazione** della modifica; per le letture, prima di rispondere. Se il registro non si può scrivere, l'azione fallisce e i dati non escono (S-57);
- i nomi dei campi di ogni risposta sono in un elenco in `docs/12-crm.md`, che la prova V4 delle prove confronta: si consegna insieme agli schemi zod nella PR di ogni gruppo di rotte.

---

**Precisazioni nate con il servizio (F-343).** «Resta dentro» è `POST /api/sessione/rinnova` (204, registrato come `sessione.rinnovata`): è l'unica richiesta senza azione dell'operatore che rinnova l'inattività. Il corpo d'errore è `{ errore: { codice, messaggio } }`; oltre ai codici già detti esistono `COLLEGAMENTO_NON_VALIDO` (404), `PASSWORD_NON_ACCETTATA` (400), `NIENTE_DA_CONFERMARE` (409), `OCCUPATO` (503 con `Retry-After`: tetto alle verifiche contemporanee, blocco del database non ottenuto in tempo, istruzione annullata), `HOST_NON_AMMESSO` (400), `RICHIESTA_NON_AMMESSA` (403). `crm:sblocca` toglie tutti i blocchi in corso, senza `--email`: il ruolo dei comandi non conosce il segreto con cui si calcola la chiave del blocco. Dopo una password sbagliata al primo passo, il codice sbagliato del secondo passo non si conta una seconda volta.

**Aggiornamento automatico tra i due operatori (F-358).**

- `GET /api/novita` dice solo quali parti rileggere, mai i dati. `tutto: true` se `dopo` manca, è più alto dell'ultimo numero, è indietro di oltre 1.000 righe o se le parti sono più di 50. Non rinnova la sessione.
- Le riletture che la pagina fa da sola portano l'intestazione `x-crm-automatica: 1`, ammessa solo su `GET /api/aziende/:id`, `GET /api/aziende/:id/note`, `GET /api/promemoria`, `POST /api/aziende/cerca` e `GET /api/etichette`. Altrove, o con un altro valore: 400 `AUTOMATICA_NON_AMMESSA`; senza sessione resta 401. Con l'intestazione la sessione non si rinnova.
- Nel registro quelle letture hanno `automatica: true` nei dettagli, e il raggruppamento di 5 minuti le conta a parte dai gesti dell'operatore. Il filtro `automatiche=nascondi` toglie solo quelle, mai una modifica, e resta scritto in `registro.consultato`.

## 5. Cambio di stato, piano ed eccezioni

### 5.1 Funzioni di `crm_azioni`

Proprietario `crm_scrittore`, `SECURITY DEFINER`, `SET search_path = pg_catalog, pg_temp`, `EXECUTE` solo a `crm_app`, nessun SQL costruito a pezzi.

```
crm_azioni.cambia_stato     (p_azienda uuid, p_atteso text,  p_nuovo text,  p_causale text, p_motivo text,
                             p_operatore uuid, p_sessione uuid, p_ip text, p_user_agent text, p_request_id text)
crm_azioni.cambia_piano     (p_azienda uuid, p_atteso text,  p_nuovo text,  …gli stessi)
crm_azioni.cambia_eccezioni (p_azienda uuid, p_atteso jsonb, p_modifiche jsonb, …gli stessi)
crm_azioni.passaggi         ()   passaggi ammessi, causali e testi: l'unico punto da cambiare
crm_azioni.sessione_valida  (p_operatore uuid, p_sessione uuid)
```

Per le eccezioni `p_atteso` è tutto `feature_flags`; `p_modifiche` ha solo le chiavi da cambiare: `true`, `false` o `null` (toglie l'eccezione). Le chiavi che il CRM non conosce restano come sono e non compaiono in nessun registro. Una chiave il cui valore attuale non è vero/falso non si può cambiare né togliere.

Controlli **dentro** la funzione, nell'ordine:

1. `p_operatore` attivo e `p_sessione` sua, aperta, non scaduta e usata negli ultimi 30 minuti (lette in `crm`). Il controllo si ripete come **ultima** istruzione, dopo le due righe di registro: una sessione chiusa durante un'attesa annulla tutto;
2. valore nuovo ammesso: stato tra i quattro e passaggio previsto dalla tabella sotto; piano in `base`, `pro`, `enterprise`; modifiche alle eccezioni come oggetto con da 1 a 50 chiavi `^[a-z][a-z0-9_]{0,63}$` e valori solo `true`, `false` o `null` (i nomi veri li controlla prima il server con `schemaFeatureFlags`);
3. `p_causale` nell'elenco chiuso; `p_motivo` tra 10 e 500 caratteri;
4. riga di `tenant` letta con `FOR NO KEY UPDATE` (con `FOR UPDATE` un salvataggio del cliente nello stesso istante può finire in un blocco reciproco); se il valore attuale è diverso da `p_atteso` ⇒ errore di conflitto, nulla cambia (S-52).

Poi, **in una sola transazione**:

5. `UPDATE public.tenant` della sola colonna interessata e di `aggiornato_il`;
6. `INSERT INTO public.audit_log`: `attore = 'piattaforma'`, `utente_id` vuoto, `azione` = `cambia_stato` / `cambia_piano` / `cambia_eccezioni`, `entita_tipo = 'azienda'`, `entita_id` = l'azienda, `prima` e `dopo` **costruiti dalla funzione** dai valori letti e scritti (mai ricevuti da fuori), `motivo` = il testo fisso della causale, `request_id`; `ip` e `user_agent` restano vuoti, anche per vincolo;
7. `INSERT INTO crm.registro` con operatore, sessione, indirizzo, causale e **motivo libero**;
8. `app.tenant_id` e `app.user_id` tornano com'erano, anche dopo un errore: sono attributi `SET … = ''` delle funzioni, quindi partono vuoti qualunque cosa abbia impostato chi chiama.

Per i passi 4–6 la funzione imposta `set_config('app.tenant_id', p_azienda, true)`: lo vogliono il trigger di `audit_log` e la policy `tenant_isolation`, che così bastano anche per leggere e aggiornare la riga di `tenant`. **Non serve nessuna policy nuova** per `crm_scrittore`. Il valore lo imposta la funzione, non lo riceve dal chiamante, e non usa mai `app.user_id`.

Permessi di `crm_scrittore` (S-50): `USAGE` sugli schemi `crm` e `crm_azioni`; `SELECT (id, stato, piano, feature_flags)` e `UPDATE (stato, piano, feature_flags, aggiornato_il)` su `tenant`; `SELECT (tenant_id, utente_id, stato, valido_dal, valido_al)` su `membership`, solo perché la regola `tenant_membro` di `tenant` vale per ogni ruolo e la consulta (nessuna funzione la legge); `INSERT` su 11 colonne di `audit_log`, senza `utente_id`, `ip` e `user_agent`, e uso della sua sequenza; `SELECT` su `crm.operatore (id, totp_attivato_il, disattivato_il)` (per sapere se è attivo, senza vedere hash né segreto) e su `crm.sessione (id, operatore_id, scade_il, chiusa_il, ultima_attivita_il)`; `INSERT` su `crm.registro`. Nient'altro.

Nota su `aggiornato_il`: S-50 nomina solo `stato`, `piano`, `feature_flags`. Si aggiunge perché il programma lo tiene aggiornato su ogni modifica di `tenant`. Da `tenant` le funzioni di scrittura leggono solo ciò che usano: non `ragione_sociale` (il nome di conferma lo confronta il server).

Passaggi di stato ammessi (proposta, da confermare con i titolari):

| Da | A | Nome nel CRM |
|---|---|---|
| `prova` | `attivo` | Attiva dopo la prova |
| `prova`, `attivo` | `sospeso` | Sospendi |
| `sospeso` | `attivo` | Riattiva |
| `prova`, `attivo`, `sospeso` | `disdetto` | Disdici |
| `disdetto` | `sospeso` | Ripristina (rimedio a un errore: torna in sola lettura) |

Nessun ritorno a `prova` (scenario P10).

### 5.2 Che cosa vede il cliente (S-55)

`audit_log` è il registro che l'amministratore del cliente consulta. Lì va **solo** il cambio e una causale fissa. Il motivo scritto dall'operatore e il suo nome restano nel registro del CRM; il collegamento tra le due righe è il `request_id`.

| Codice | Testo scritto in `audit_log.motivo` |
|---|---|
| `attivazione_dopo_prova` | Attivazione al termine della prova |
| `sospensione` | Sospensione dell'account |
| `riattivazione` | Riattivazione dell'account |
| `disdetta` | Disdetta del servizio |
| `ripristino` | Ripristino dopo una disdetta |
| `cambio_piano` | Cambio di piano |
| `cambio_funzioni` | Modifica delle funzioni incluse |
| `correzione` | Correzione di un errore |

I testi sono volutamente neutri («Sospensione dell'account», non il perché). L'elenco sta nella funzione, in una tabella `VALUES`: aggiungere una causale è una migrazione.

### 5.3 Testo delle modifiche al programma

Vanno nella migrazione `crm_azioni`, con l'aggiornamento di `docs/09`. Sono le uniche modifiche del CRM a oggetti del programma che proteggono dati.

**Vincolo `audit_log_attore`**

```sql
ALTER TABLE audit_log DROP CONSTRAINT audit_log_attore;
--> statement-breakpoint
ALTER TABLE audit_log ADD CONSTRAINT audit_log_attore CHECK (
     (attore = 'utente'      AND utente_id IS NOT NULL)
  OR (attore = 'sistema'     AND utente_id IS NULL)
  OR (attore = 'piattaforma' AND utente_id IS NULL
      AND azione IN ('cambia_stato', 'cambia_piano', 'cambia_eccezioni')
      AND entita_tipo = 'azienda' AND sede_id IS NULL)
);
```

Il testo in vigore, più stretto, è in `0207_audit_piattaforma.sql`: vuole anche `entita_id` uguale all'azienda, il motivo, e `ip`, `user_agent` e dispositivo vuoti. Niente `NOT VALID` e `VALIDATE`: le migrazioni girano in una transazione sola e non servirebbero. **La migrazione blocca `audit_log` finché non finisce:** va applicata a programma fermo o in un momento tranquillo. In `schema.ts` cambia la stessa espressione del `check` (riga esistente di un file caldo: da concordare con Gabriele).

**Trigger `audit_log_catena`**: il testo è quello in vigore (migrazione `0013`), con **un solo blocco aggiunto** tra il controllo di `sistema` e il lock. I due controlli esistenti restano identici, carattere per carattere.

```sql
CREATE OR REPLACE FUNCTION audit_log_catena() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
  DECLARE
    v_progressivo bigint;
    v_hash text;
  BEGIN
    IF NEW.tenant_id IS DISTINCT FROM app_tenant_id() THEN
      RAISE EXCEPTION 'audit_log: tenant_id diverso dal tenant del contesto'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.attore = 'sistema'
       AND app_user_id() IS DISTINCT FROM '00000000-0000-0000-0000-000000000000'::uuid THEN
      RAISE EXCEPTION 'audit_log: attore sistema consentito solo nel contesto di sistema'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    -- CRM: l'attore `piattaforma` è riservato alla connessione del CRM, e quella connessione
    -- non può scrivere nessun altro attore. Conta il ruolo con cui è aperta la connessione
    -- (session_user), che né app_user né un valore di sessione possono cambiare.
    IF (NEW.attore = 'piattaforma') IS DISTINCT FROM (session_user = 'crm_app') THEN
      RAISE EXCEPTION 'audit_log: attore piattaforma riservato al CRM'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('audit_log:' || NEW.tenant_id::text, 0));
    SELECT c.progressivo, c.hash INTO v_progressivo, v_hash
      FROM audit_catena c WHERE c.tenant_id = NEW.tenant_id;
    NEW.il := now();
    NEW.progressivo := coalesce(v_progressivo, 0) + 1;
    NEW.hash_prec := v_hash;
    NEW.hash := audit_hash(NEW);
    INSERT INTO audit_catena (tenant_id, progressivo, hash)
      VALUES (NEW.tenant_id, NEW.progressivo, NEW.hash)
      ON CONFLICT (tenant_id)
      DO UPDATE SET progressivo = EXCLUDED.progressivo, hash = EXCLUDED.hash;
    RETURN NEW;
  END
  $$;
```

Che cosa garantisce il blocco nuovo (S-54):

- `app_user` che scrive `piattaforma`, in qualunque contesto, anche con `0000…` ⇒ rifiutato (`session_user` è `app_user`);
- la connessione del CRM che scrive `utente` o `sistema` ⇒ rifiutata;
- `session_user` dentro una funzione `SECURITY DEFINER` resta il ruolo della connessione: per questo funziona anche se la riga la inserisce `crm_scrittore`;
- `crm_app` non ha comunque `INSERT` su `audit_log`: ci arriva solo attraverso le tre funzioni.

Altre conseguenze, verificate nel codice:

- `audit_hash` **non cambia**: dal `0013` l'attore entra nell'hash quando non è `utente`. Le catene esistenti restano valide; una prova mette una riga `piattaforma` in mezzo a una catena e chiama `verificaCatenaAudit` (S-53);
- `apps/api/src/audit/rotte.ts`, riga 34, oggi mostra come `utente` tutto ciò che non è `sistema`: serve il terzo valore, più lo schema in `@haccp/shared` e l'etichetta nella pagina del registro del programma (se quel file è della corsia A, issue per Gabriele). Vanno controllate anche le esportazioni dell'audit;
- effetti già presenti (`apps/api/src/tenant/ambito.ts`): `sospeso` ⇒ solo letture, il resto 403 `TENANT_SOSPESO`; `disdetto` ⇒ 404; i lavori automatici saltano le aziende disdette. L'effetto arriva alla richiesta successiva del cliente: non serve chiudergli le sessioni.

---

## 6. Accesso

### 6.1 Attivazione (S-04)

1. Sul server: `crm:operatore-crea --nome … --email …`. Chiede conferma, rifiuta se gli operatori attivi sono già `CRM_MAX_OPERATORI` (predefinito 2), crea l'operatore senza password e stampa **una volta** il collegamento. Nel database solo lo SHA-256 del token (32 byte casuali).
2. Il token è nel frammento dell'indirizzo (`…/attiva#<token>`) e poi nel corpo della richiesta: mai nel percorso, nei log o nel `Referer`.
3. `verifica` → `prepara` (password; il server genera il segreto provvisorio) → `completa` (codice a 6 cifre). Solo a `completa` riuscito, con un solo `UPDATE … WHERE usato_il IS NULL … RETURNING` (consumo atomico): password e segreto diventano definitivi, nascono i 10 codici di recupero.
4. 24 ore, una volta sola, annullato dopo 5 errori; un collegamento nuovo annulla i precedenti.
5. L'attivazione **non apre una sessione**: l'operatore entra dalla pagina di accesso.

Gli stessi passi servono dopo `crm:password-azzera` (nuova password, confermata con il codice TOTP che l'operatore ha ancora) e dopo `crm:secondo-fattore-azzera` (nuovo QR, confermato con la password). Non esiste recupero della password via email.

### 6.2 Password (S-05)

- Da 15 a 128 caratteri; una frase lunga con spazi e accenti va bene.
- Rifiutata se è nell'elenco locale di `@haccp/shared` (`password-comuni.ts`) o se contiene l'email o il nome dell'operatore. Nessun servizio esterno.
- argon2id con `@node-rs/argon2`, parametri **scritti nel codice**: 64 MiB, 3 passaggi, 1 filo. Sopra il minimo OWASP (19 MiB, 2 passaggi) che usa il programma: con due account il costo in più non si sente. L'hash finto per le email inesistenti usa gli stessi parametri, e le verifiche contemporanee hanno un tetto.

### 6.3 Codice a 6 cifre e codici di recupero (S-06…S-09)

- RFC 6238 con la libreria `otpauth`: SHA-1, 6 cifre, 30 secondi, tolleranza di un intervallo prima e dopo. Nessun «ricorda questo dispositivo», nessuna impostazione che lo spegne.
- Segreto di 160 bit dalla libreria, salvato **cifrato** con AES-256-GCM di `node:crypto` (vettore casuale per ogni cifratura, id dell'operatore come dato associato). La chiave è `CRM_CHIAVE_SEGRETI`, solo nel file d'ambiente del servizio. Dopo l'attivazione il segreto non esce più da nessuna rotta.
- Un codice vale una volta: `UPDATE crm.operatore SET totp_ultimo_passo = $passo WHERE id = $id AND (totp_ultimo_passo IS NULL OR totp_ultimo_passo < $passo) RETURNING id`. Due richieste insieme: ne passa una.
- QR: il server manda la matrice (libreria `qrcode`) e la pagina la disegna come SVG. Niente immagini `data:`.
- Codici di recupero: 10, da 16 caratteri (80 bit), mostrati una volta. Nel database l'HMAC-SHA-256 con `CRM_SEGRETO`: per valori casuali di 80 bit un hash lento non aggiunge difesa e la verifica resta un confronto diretto. Consumo atomico come sopra. L'uso manda un avviso a tutti.

### 6.4 I due passi dell'accesso (S-10, S-12, S-21)

1. **`POST /api/accesso/password`**. Controlla il blocco dell'account. Verifica la password con argon2 **sempre**: contro l'hash vero o contro un hash finto fisso se l'email non esiste, non è attivata o è disattivata. Crea una riga in `crm.sfida` (con `operatore_id` solo se tutto è giusto) e risponde **sempre** 200 con il cookie `__Host-crm_sfida` e lo stesso corpo. Chi prova password non impara niente: né se l'email esiste né se la password è giusta.
2. **`POST /api/accesso/codice`**. Con il cookie della sfida. Se la sfida ha un operatore e il codice (o il codice di recupero) è valido: sessione nuova, sfida cancellata, 204. Altrimenti 401 sempre uguale, e l'errore si somma agli errori dell'account.
3. La sfida vale 5 minuti e 5 codici sbagliati; con la sola sfida ogni rotta protetta risponde 401.
4. **Blocco** in `crm.blocco_accesso`, chiave = HMAC dell'email digitata: 5 errori in 15 minuti (password o codice, sommati) ⇒ 15 minuti di blocco, anche per le credenziali giuste e anche per email che non esistono. Sta nel database: un riavvio non lo azzera. Un avviso email per account e per finestra (`avvisato_il`).

Così S-10 è rispettato **e** il primo passo non fa da oracolo sulla password. Una password sbagliata si conta nel blocco e si scrive nel registro già al primo passo, anche se la risposta resta identica. Conseguenza da accettare: chi sbaglia la password lo scopre solo dopo aver scritto il codice.

### 6.5 Sessioni (S-13…S-19) e perché non Better Auth

- Cookie `__Host-crm_sessione`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, senza `Domain`, senza scadenza. Stessi attributi per `__Host-crm_sfida`. Nomi diversi da quelli dell'app.
- Valore: 32 byte casuali di `node:crypto`. Nel database solo lo SHA-256. Confronti a tempo costante.
- Identificativo nuovo a ogni accesso; un cookie presentato prima dell'accesso viene ignorato e sostituito.
- 30 minuti senza richieste e 12 ore dall'accesso, calcolati sul server dalle colonne della riga a **ogni** richiesta. `ultima_attivita_il` si aggiorna al massimo una volta al minuto.
- `User-Agent` diverso da quello dell'accesso ⇒ sessione chiusa e riga nel registro.
- Uscita, uscita da tutti i dispositivi, chiusura di una sessione, comando sul server. Cambio di password, secondo fattore o codici ⇒ chiuse tutte le altre.
- 5 conferme sbagliate (password o codice nelle azioni delicate) ⇒ sessione chiusa.

**Better Auth non si usa nel CRM.** Porterebbe rotte di iscrizione e recupero da tenere spente una per una, cookie `__Secure-` e non `__Host-`, scadenza che scorre senza limite assoluto e sessioni salvate in una forma diversa da quella richiesta da S-13. Le sessioni del CRM sono poche righe con `node:crypto` (casuale, SHA-256, HMAC, AES-GCM): funzioni standard, combinate in modi standard e ognuna con la sua prova. Per il TOTP si usa una libreria.

### 6.6 Limiti per indirizzo (S-20)

| Che cosa | Limite | Dove si conta |
|---|---|---|
| I due passi dell'accesso, per indirizzo | 30 in 15 minuti | In memoria |
| Rotte di attivazione, per indirizzo | 10 all'ora | In memoria |
| Esportazioni, per operatore | 10 all'ora | In memoria |
| Segnale `GET /api/novita`, per sessione | 60 al minuto | In memoria |
| Riletture automatiche, per sessione (a parte dai gesti, che non le consumano) | 60 al minuto | In memoria |

Risposta 429 con `Retry-After`. L'indirizzo è quello della connessione; `X-Forwarded-For` vale solo se è configurato un proxy fidato (con il tunnel non c'è).

Con il tunnel **tutte** le richieste arrivano da `127.0.0.1`: i due titolari e le prove end-to-end condividono lo stesso contatore. Per questo 30 e non 10. Per le prove c'è la variabile `CRM_LIMITE_ACCESSI_INDIRIZZO`, accettata solo tra 10 e 300: regola la soglia, non la spegne. In produzione un valore sopra 30 ferma l'avvio (S-71). Il blocco per account non è regolabile.

### 6.7 Nome host, `Host`, `Origin` e intestazioni (S-25, S-26, S-29)

- Il CRM si apre con un **nome dedicato**, non con `localhost`: i cookie non distinguono le porte, quindi su `localhost` il cookie del CRM arriverebbe a qualunque altro programma locale (per esempio una demo di sviluppo). Con `crm.localhost` il cookie `__Host-` resta di quel nome. Chrome, Edge e Firefox portano da soli `*.localhost` sul PC e lo trattano come origine sicura.
- `CRM_URL_PUBBLICO` fissa l'origine. Ogni richiesta con `Host` diverso è rifiutata, anche sulle rotte pubbliche: un sito ostile che fa puntare un proprio nome a `127.0.0.1` non ottiene risposta. Ogni modifica vuole `Origin` uguale, l'intestazione `x-requested-with: crm` e corpo JSON.
- Su **tutte** le risposte, comprese pagina, file statici ed errori: `Content-Security-Policy` senza origini esterne e senza `unsafe-inline`/`unsafe-eval` (per i dati `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`; per la pagina in più `script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Robots-Tag: noindex, nofollow`, `Permissions-Policy` con tutto spento, `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy: same-origin`, `Cache-Control: no-store` su dati e pagina, HSTS solo quando l'origine configurata è HTTPS. Se a `crm-interfaccia` servisse `style-src 'unsafe-inline'`, lo decide la revisione di sicurezza.
- Log senza cookie, corpi, password, codici, collegamenti e senza la parte dell'indirizzo dopo `?` (S-32).

### 6.8 Email di avviso (S-22, S-69)

A **tutti** gli indirizzi di `CRM_AVVISI_EMAIL`, a ogni: accesso riuscito, blocco (uno per account e per finestra), uso di un codice di recupero, cambio di password, secondo fattore o codici, comando sul server, e quando la verifica del registro trova un problema o non riesce a finire («Il registro del CRM non torna»). Solo testo: chi (il nome), quando (ora di Roma), che cosa. Nessun collegamento, nessun segreto, nessun dato dei clienti, nessun indirizzo del CRM. L'indirizzo di provenienza si scrive solo se non è locale, ed è quello della connessione: le intestazioni inoltrate non contano finché non si configura un proxy fidato. Con il CRM dietro un sito pubblico sulla stessa macchina va quindi configurato, altrimenti ogni accesso risulta locale.

Invio diretto dal CRM con `nodemailer` e la sua configurazione SMTP: la coda del programma è nello schema `pgboss`, dove `crm_app` non ha permessi. L'invio parte dopo la risposta, con 3 tentativi; l'esito va nel registro (`avviso.inviato`, `avviso.fallito`). Se l'email non parte l'accesso riesce comunque, e la pagina lo mostra (D-4 di la revisione di sicurezza: d'accordo, altrimenti un guasto dell'email chiude fuori entrambi).

### 6.9 Dipendenze, una per una (S-73)

Dati letti dal registro npm il 20/12/2026. La colonna delle vulnerabilità dice solo ciò che ho potuto controllare: la conferma è `pnpm audit` nella PR delle dipendenze.

| Libreria | Versione | Chi la mantiene | Quanto è usata | Vulnerabilità note | Alternative già nel repository | Perché |
|---|---|---|---|---|---|---|
| `otpauth` — **nuova** | 9.6.0 (11/2026) | Un solo manutentore, progetto pubblico `hectorm/otpauth` | Circa 4,9 milioni di scaricamenti a settimana | Non ne conosco; da confermare con `pnpm audit` | Nessuna: la TOTP dell'app è stata tolta (migrazione `0169`) | Genera e verifica i codici e l'indirizzo `otpauth://`. Una sola dipendenza (`@noble/hashes`). Scartata `otplib` 13.6.0: mantenuta, ma divisa in sei pacchetti |
| `@fastify/cookie` — **nuova** | 11.1.6 (12/2026) | Squadra ufficiale di Fastify | Circa 6,2 milioni a settimana | Come sopra | Nessuna: l'app passa da Better Auth | Legge e scrive i cookie senza analizzare le intestazioni a mano |
| `@fastify/static` — **nuova** | 11.0.0 (11/2026) | Squadra ufficiale di Fastify | Circa 9,7 milioni a settimana | Come sopra | Nessuna: i file dell'app li serve Caddy, che per il CRM non si tocca | Serve la pagina del CRM dallo stesso servizio. Alternativa senza libreria: servire a mano i pochi file della pagina; la sconsiglio, i percorsi dei file sono un punto dove sbagliare è facile |
| `qrcode` | ^1.5 (1.5.4, 11/2025) | — | — | — | Già in `apps/api` | Matrice del QR; nella demo il QR nel terminale |
| `@node-rs/argon2` | ^2.2.1 | — | — | — | Già in `apps/api` | Hash delle password |
| `nodemailer` | ^10.0.12 | — | — | — | Già in `apps/worker` | Email di avviso |
| `fastify`, `fastify-type-provider-zod`, `zod`, `tsx`, `postgres`, `@haccp/db`, `@haccp/shared` | Come `apps/api` | — | — | — | Già presenti | Server, validazione, query |

Non servono: `better-auth`, `@fastify/rate-limit`, `@fastify/swagger` (nessuna documentazione pubblica delle rotte del CRM).

La difesa del CSV dalle formule sta in `apps/api/src/csv.ts`, che il CRM non può importare (S-63). Si sposta in `@haccp/shared` (blocco B di `packages/shared/src/index.ts`) invece di copiarla: una sola versione, una sola serie di prove.

### 6.10 Comandi sul server (S-02, S-61, S-62)

In `apps/crm/scripts/`. Due gruppi, con utenti e ruoli diversi. Sul server si lanciano con `sudo haccp-crm-comando <nome>`, che sceglie utente e file d'ambiente; quelli che stampano un collegamento solo da un terminale.

| Comando | Utente Linux, ruolo, file d'ambiente | Che cosa fa | Che cosa stampa |
|---|---|---|---|
| `crm:operatore-crea --nome --email` | `haccp-crm-ops`, `crm_ops`, `crm-ops.env` | Crea l'operatore e il collegamento di attivazione | Il collegamento, una volta, solo sullo schermo |
| `crm:operatore-disattiva --email` | come sopra | Disattiva e chiude le sessioni | Conferma |
| `crm:password-azzera --email` | come sopra | Toglie la password, chiude le sessioni, crea il collegamento | Il collegamento |
| `crm:secondo-fattore-azzera --email` | come sopra | Toglie segreto e codici, chiude le sessioni, crea il collegamento | Il collegamento |
| `crm:sessioni-chiudi [--email … \| --tutte]` | come sopra | Chiude le sessioni aperte | Quante |
| `crm:sblocca` | come sopra | Toglie tutti i blocchi per troppi errori | Conferma |
| `crm:accessi [--limite 100]` | come sopra | Ultimi accessi riusciti e falliti, dal registro | Data, esito, operatore |
| `crm:registro-verifica` | come sopra | Ricalcola la catena e la confronta con l'ultima ancora | Esito, con codice d'uscita: 0 tutto torna (o installazione nuova, senza ancore), 3 catena o ancora che non tornano, 4 confronto non fatto |
| `crm:riepiloghi-ricalcola` | `haccp-crm`, `crm_app`, `crm.env` | Rifà subito il calcolo dei riepiloghi | `calcolato_il` |

Regole per tutti:

- si lanciano con `systemd-run` come gli `ops:*` attuali, da chi ha `sudo`; `crm-ops.env` è leggibile solo da root e **non** dall'utente del servizio;
- chiedono di digitare una conferma; non accettano e non stampano password; un argomento che sembra un segreto è rifiutato; il collegamento va solo sullo schermo, mai nei log del sistema;
- scrivono nel registro (`attore = 'comando'`, con l'utente del processo chiesto al sistema operativo e il nome in `SUDO_USER`) **nella stessa transazione** dell'effetto: se il registro non si può scrivere, non fanno nulla. Un comando che fallisce dopo essersi collegato lascia la riga `comando.fallito`, senza argomenti; gli errori precedenti (argomenti sbagliati, ruolo sbagliato) si vedono solo sullo schermo;
- `SUDO_USER` può essere impostato da chi lancia il comando: il registro del CRM dice sotto quale utente ha girato, mentre per sapere **chi** l'ha lanciato fa fede il log di `sudo` del server;
- `crm:riepiloghi-ricalcola` usa `crm_app`, che nel registro non può scrivere come `comando`: la sua riga ha `attore = 'sistema'` e `origine: comando` nei dettagli;
- creazioni e azzeramenti chiudono le sessioni dell'operatore e mandano l'avviso a tutti.

---

## 7. Installazione

### 7.1 Sul server

| Parte | Scelta |
|---|---|
| Opzione di `installa.sh` | `--crm`. Senza l'opzione l'installazione resta identica a oggi; le migrazioni si applicano comunque e i ruoli del CRM restano senza accesso. Dove il CRM è già installato si aggiorna anche senza `--crm` |
| Utenti di sistema | `haccp-crm` per il servizio e `haccp-crm-ops` per i comandi, entrambi **diversi** da `haccp`, senza shell (S-66) |
| Servizio | `haccp-crm.service`: `After=haccp-migra.service postgresql.service`, `Wants=haccp-migra.service`. Il programma non dipende dal CRM: se il CRM è fermo, api e worker funzionano |
| Protezioni systemd | Le stesse degli altri servizi (`NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome`, `PrivateTmp`, `PrivateDevices`), più `ReadWritePaths=/var/lib/haccp-crm/ancore`, `CapabilityBoundingSet=` vuoto, `RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX`, `SystemCallFilter=@system-service`, `MemoryMax=512M` |
| Indirizzo | `127.0.0.1:3200`. La configurazione rifiuta l'avvio con un indirizzo non locale (S-64) |
| File | Codice in `/opt/haccp/corrente/crm`, pagine costruite in `/opt/haccp/corrente/crm/dist/web`, dati in `/var/lib/haccp-crm/ancore` (`haccp-crm:haccp-crm-ops`, cartella `2750` perché i file prendano il gruppo, file `640`: i comandi leggono e non scrivono). La cartella sopra, `/var/lib/haccp-crm`, è di root (`755`) |
| Dopo un ripristino | Il servizio non parte finché esiste `/etc/haccp/crm-fermo`, creato da `ripristina.sh`. Si toglie a mano dopo i controlli di `infra/README.md` |
| **Caddy** | **Invariato.** Il `Caddyfile` non nomina il CRM né la sua porta (S-65). La pagina la serve il servizio stesso |
| **Firewall** | **Invariato**: SSH, 80, 443 |
| Ora del server | Il TOTP vuole l'orologio giusto: `prova.sh` e `infra/README.md` controllano che la sincronizzazione dell'ora sia attiva |

### 7.2 File d'ambiente

Nel repository solo esempi con segnaposto: `infra/vps/crm.env.example` e `infra/vps/crm-ops.env.example`.

| File sul server | Proprietario, permessi | Chi lo riceve |
|---|---|---|
| `/etc/haccp/crm.env` | root, `600` | Solo `haccp-crm.service` (lo legge systemd) |
| `/etc/haccp/crm-ops.env` | root, `600` | Solo i comandi degli account |

`haccp-api`, `haccp-worker` e `haccp-migra` non ricevono nessuno dei due; il servizio del CRM non riceve `haccp.env`, `migra.env`, `backup.env`. `prova.sh` tenta le letture incrociate con i vari utenti e devono fallire.

| Variabile di `crm.env` | Significato |
|---|---|
| `NODE_ENV`, `LOG_LEVEL` | — |
| `CRM_HOST=127.0.0.1`, `CRM_PORT=3200` | Dove ascolta |
| `CRM_URL_PUBBLICO` | L'indirizzo scritto nel browser. Decide `Origin`, `Host` ammesso e HSTS |
| `CRM_DATABASE_URL` | Ruolo `crm_app`; password generata da `installa.sh` |
| `CRM_SEGRETO` | Almeno 32 caratteri, generato. Per gli HMAC. Nome diverso da `AUTH_SECRET` |
| `CRM_CHIAVE_SEGRETI` | 32 byte, generata. Cifra i segreti TOTP |
| `SMTP_URL`, `EMAIL_MITTENTE` | Server di posta |
| `CRM_AVVISI_EMAIL` | Indirizzi dei titolari, separati da virgola |
| `CRM_ANCORE_DIR` | Teste del registro |
| `CRM_LIMITE_ACCESSI_INDIRIZZO` | Facoltativa, tra 10 e 300 (vedi 6.6) |

`crm-ops.env`: `CRM_OPS_DATABASE_URL` (ruolo `crm_ops`), `CRM_URL_PUBBLICO`, `SMTP_URL`, `EMAIL_MITTENTE`, `CRM_AVVISI_EMAIL`, `CRM_ANCORE_DIR` (sola lettura), `CRM_MAX_OPERATORI=2`. **Non** contiene `CRM_CHIAVE_SEGRETI` né `CRM_SEGRETO`: i comandi non ne hanno bisogno.

Regole della configurazione (S-67, S-71): una variabile sconosciuta che inizia con `CRM_` ferma l'avvio; in produzione fermano l'avvio i valori segnaposto (`DA_COMPILARE`), i segreti sotto i 32 caratteri, l'origine mancante. L'errore dice il nome della variabile, mai il valore. **Non esiste nessuna variabile che crea account, spegne il secondo fattore, i limiti o i controlli di origine.**

### 7.3 Come si raggiunge (domanda 2, provvisoria: tunnel SSH)

Il titolare apre il tunnel con la sua chiave (`ssh -N -L 3200:127.0.0.1:3200 …`; il comando esatto va nella guida, non nel repository) e apre `http://crm.localhost:3200`. Da internet non esiste nemmeno la pagina di accesso.

Consigliato: un utente SSH per titolare, senza shell, che può solo aprire quel tunnel (`PermitOpen 127.0.0.1:3200`, `ForceCommand`), con la sua chiave. `installa.sh --crm` può prepararlo; le chiavi le mettono i titolari. Chi lancia i comandi di gestione è un'altra utenza.

Limiti del tunnel, da scrivere nella guida:

- funziona con Chrome, Edge e Firefox, che accettano i cookie `Secure` e `__Host-` su `http://crm.localhost`. **Safari va provato** e storicamente li rifiuta: se non funziona, `Secure` non si toglie; si usa un altro browser;
- dal telefono è scomodo;
- HSTS non ha effetto su HTTP locale; il canale è cifrato da SSH.

Se i titolari scelgono il **sottodominio pubblico**, serve un sito in più in Caddy con il suo nome e il suo certificato: in quel caso S-65 («Caddy non nomina il CRM») va riscritto. Il nome non si scrive nel repository.

### 7.4 Modifiche ai file di `infra/`

| File | Modifica |
|---|---|
| `infra/vps/systemd/haccp-crm.service` | Nuovo |
| `infra/vps/crm.env.example`, `crm-ops.env.example` | Nuovi, solo segnaposto |
| `infra/vps/installa.sh` | Opzione `--crm`: utenti, cartelle, segreti casuali, password dei due ruoli impostate da root via `psql`, costruzione delle pagine, servizio; si ferma se restano `DA_COMPILARE` |
| `infra/vps/Caddyfile`, regole `ufw` | **Nessuna** |
| `infra/vps/systemd/haccp-migra.service` | **Nessuna** (le password non passano di lì) |
| `infra/vps/haccp-crm-comando.sh` | Nuovo: lancia i comandi del CRM con l'utente e il file d'ambiente giusti |
| `infra/vps/sshd-haccp-crm.conf` | Nuovo: il gruppo `haccp-crm-tunnel` apre solo il tunnel verso il CRM; lo installa `installa.sh --crm` |
| `infra/vps/systemd/haccp-prova-ripristino.service` | Pulizia dopo un'interruzione |
| `infra/vps/backup/backup.sh` | Copia le ancore **prima** di `pg_dump` e salva la copia. CRM installato e cartella mancante = errore. Mai `crm.env` né `crm-ops.env` (S-68). Conservazione raggruppata per macchina |
| `infra/vps/backup/ripristina.sh` | Prima di cancellare controlla dump e ruoli, ferma i servizi, mette da parte registro, operatori e ancore. Dopo la creazione dà `CONNECT` a `crm_app` e `crm_ops`: la migrazione che lo dà non si ripete. Lascia il CRM fermo. Se non finisce, programma e CRM restano fermi anche al riavvio |
| `infra/vps/backup/prova-ripristino.sh` | Dopo il ripristino: `crm.registro_verifica()` senza anelli rotti; l'ultima ancora corrisponde alla **sua riga** in `crm.registro` |
| `.github/workflows/vps.yml` | `prova.sh` fa tre giri: senza CRM, con `--crm`, aggiornamento senza opzioni |
| `infra/README.md` | Sezione CRM: installazione, tunnel, comandi, ripristino, che cosa fare se non parte |

Backup: `pg_dump` dell'intero database comprende già gli schemi nuovi. Il file con la chiave dei segreti TOTP **non** è nello stesso backup: chi ruba il backup non ottiene i segreti. Il prezzo: dopo un ripristino su un server nuovo i due operatori rifanno password e secondo fattore con i comandi (`infra/README.md`).

`prova.sh` aggiunge, sulla macchina usa e getta della CI:

1. la porta 3200 ascolta solo su `127.0.0.1` / `::1`;
2. attraverso Caddy e dall'indirizzo pubblico nessun percorso e nessun `Host` porta al CRM; regole del firewall uguali a prima;
3. `GET /api/sessione` in locale risponde 401; una modifica senza `Origin` 403; un `Host` sconosciuto è rifiutato;
4. file d'ambiente con proprietario e permessi giusti; letture incrociate negate; proprietà dell'unità lette con `systemctl show`;
5. con `psql`: `app_user` non legge `crm.operatore` e non esegue le funzioni del CRM; `crm_app` non legge `public.tenant` e non inserisce in `crm.operatore`; `crm_ops` non esegue le funzioni di lettura;
6. `crm:operatore-crea` funziona e scrive nel registro; `crm:registro-verifica` dice che la catena è integra;
7. backup e ripristino: dopo il ripristino il CRM resta fermo finché non si toglie `/etc/haccp/crm-fermo`, e l'elenco dei file del backup non contiene `crm.env`;
8. `systemctl stop haccp-crm` non ferma `haccp-api`.

### 7.5 Demo sul PC (S-71, S-72)

`pnpm crm:demo` → `demo/crm.ts`. I **due** operatori di prova non si attivano da soli: lo script stampa i collegamenti di attivazione; con `--attiva` li attiva e stampa le credenziali. `pnpm crm:demo:codice` stampa il codice a 6 cifre del primo, `pnpm crm:demo:codice -- due` quello del secondo. `--sviluppo` serve le pagine con Vite. **Il servizio non contiene codice di prova**: tutto ciò che è «da demo» sta nello script.

1. Avvia l'ambiente di `pnpm demo` (`avviaAmbiente`: PostgreSQL embedded, migrazioni, api, worker, web, dati di esempio). Rifiuta di partire con `NODE_ENV=production` o se l'indirizzo del database non è locale.
2. Con il superutente **locale** dà una password casuale a `crm_app` e `crm_ops`, poi avvia il servizio del CRM con le variabili normali.
3. Al primo avvio crea i due operatori di prova **con lo stesso comando della produzione** (`crm:operatore-crea`, ruolo `crm_ops`), poi completa l'attivazione chiamando le rotte pubbliche come farebbe un browser: password casuale generata al momento, segreto ricevuto dal servizio, codice calcolato con `otpauth`. Stampa email, password, QR e codici di recupero nel terminale e li salva in `<cartella demo>/crm-credenziali.json` (permessi `600`, cartella ignorata da git): il primo sta in cima, il secondo sotto `due`.
4. `pnpm crm:demo:codice` stampa il codice a 6 cifre valido in quel momento; con `-- due` quello del secondo operatore.
5. Email di avviso: lo script avvia un piccolo ricevitore SMTP locale che le stampa nel terminale e le salva nella cartella della demo; il servizio conosce solo `SMTP_URL`. È anche la casella di prova per le prove end-to-end. Da decidere nella PR se scriverlo con `node:net` o con una dipendenza di sviluppo.
6. Lancia `crm:riepiloghi-ricalcola`, così l'elenco è pieno.

`pnpm demo:reset` cancella anche i dati del CRM.

Per le prove end-to-end: `e2e/server.ts` (file comune) richiama la stessa funzione di avvio, crea un operatore per ogni processo di Playwright e scrive `crm.json` nella cartella di stato; la porta «pronto» risponde solo quando anche il CRM è pronto. Le prove che devono far passare 30 minuti o 12 ore spostano indietro le colonne della sessione con la connessione di amministratore: funziona perché le scadenze si calcolano sempre dal database. I dati di esempio dello schema `crm` (fine prova, referenti, note, promemoria, etichette; dubbio 9) li carica `demo/dati/crm.ts` con la stessa connessione di amministratore della demo, usando le funzioni di `packages/db/src/crm/`.

Porte, da aggiungere a `demo/porte.ts` (stesso `HACCP_OFFSET_PORTE`):

| Uso | Porta | Con offset 30 |
|---|---|---|
| Demo: servizio del CRM (dati e pagina costruita) | 3200 + offset | 3230 |
| Demo: pagine in sviluppo (Vite, `/api` inoltrato) | 5176 + offset | 5206 |
| E2E: servizio del CRM | 3300 + offset | 3330 |
| E2E: pagine in sviluppo | 5177 + offset | 5207 |

Non si scontrano con 3000, 3100, 5173, 5174, 5175 più offset. Va esteso `demo/porte.test.ts`. Anche nella demo l'indirizzo è `http://crm.localhost:<porta>`.

### 7.6 Dati demo con date nel passato (punto 8)

I trigger mettono sempre `il = now()` e le due tabelle sono solo in aggiunta: le aziende «ferme da 20 giorni» non si creano dall'api. Si inseriscono nel caricamento della demo, con cinque condizioni.

Variante: invece di `ALTER TABLE … DISABLE TRIGGER`, nella transazione di caricamento `SET LOCAL session_replication_role = replica`. Sospende i trigger **solo per quella transazione**, solo per un superutente, senza modificare la tabella: un caricamento interrotto non può lasciare un trigger spento, e non serve un lock esclusivo. Le righe si inseriscono in ordine con `progressivo`, `hash_prec` e `hash` calcolati chiamando `audit_hash()` / `audit_accessi_hash()`, poi si aggiorna la testa.

Condizioni:

1. il codice sta **solo** in `demo/`, mai in `apps/` o `packages/`;
2. usa solo il superutente locale della demo, che né il programma né il CRM hanno mai;
3. si rifiuta con `NODE_ENV=production` o con un database non locale (S-72);
4. alla fine chiama `verificaCatenaAudit` per ogni azienda toccata e `verificaCatenaAccessi`: se una catena non torna, il caricamento fallisce;
5. in quella modalità sono sospesi anche i controlli delle chiavi esterne: il caricamento deve inserire solo righe coerenti, e una prova conta le righe orfane.

Da provare subito: in `audit_accessi` la catena è unica, quindi le righe vecchie avranno `progressivo` alto e `il` nel passato. La verifica guarda gli hash e i progressivi, non l'ordine delle date; le mie funzioni non dipendono dall'ordine. Va controllato anche il lavoro settimanale di ancoraggio.

Scartate: l'orologio finto per ogni giorno (lento e fragile) e un «adesso» passato alle funzioni del CRM (una leva pericolosa dentro il prodotto: per questo nessuna funzione lo accetta).
---

## 8. Interfaccia

Le pagine stanno in `apps/crm/src/web/` (React, Vite, TanStack Router come `apps/web`) e le serve il servizio del CRM stesso.

- **Grafica:** `@haccp/ui` e `tema.css` usati così come sono, mai modificati; `lucide-react` e Inter come in `apps/web/src/stili.css`; tema chiaro e scuro; usabile da 360 px.
- **Testi:** solo in `apps/crm/src/web/i18n/it.ts`. Le regole che oggi valgono solo per `apps/web` (prova contro i testi scritti nei `.tsx`, regole react-hooks in `eslint.config.js`) si estendono ad `apps/crm`.
- **Pagine:** Accesso (due passi) e Attivazione (password, QR, codici di recupero) · Clienti (elenco con viste, filtri, ricerca, ordinamento, «calcolato alle…», esportazione CSV) · Scheda del cliente (dati, sedi, referente, utilizzo, passi di avvio, attività per giorno e per modulo, note, promemoria, etichette, stato e piano) · Promemoria · Registro · Impostazioni (sessioni, password, secondo fattore).
- **Componenti propri del CRM**, perché quelli equivalenti stanno in `apps/web/src/componenti/` e non si importano da un'altra app: guscio con barra laterale e barra inferiore, campo con etichetta, barra degli strumenti, tabella-elenco, misura della password, campo del codice, QR e codici di recupero, grafico SVG dell'utilizzo, passi di avvio, etichette.
- **Regole di sicurezza visibili in pagina:** un solo messaggio d'errore all'accesso, che non dice se l'email esiste; si mostra l'ora di sblocco ma non quanti tentativi restano; i codici di recupero hanno «Copia» e «Stampa»; la chiave manuale del TOTP compare solo in attivazione e dietro un clic; tra due azioni che chiedono il codice bisogna aspettare il codice successivo, e la pagina lo dice; la conferma del cambio di stato chiede il nome dell'azienda scritto per intero.

## 9. Prove

| Che cosa | Dove | Che cosa dimostra |
|---|---|---|
| Permessi del database nei due sensi | Blocchi B di `packages/db/src/isolamento.test.ts` e `rls.test.ts` | `app_user` e `PUBLIC` non leggono `crm` né eseguono le sue funzioni; i ruoli del CRM non leggono niente oltre le colonne elencate in 1.1 |
| Sicurezza del server | `apps/crm/src/server/**/*.sicurezza.test.ts` | Un requisito `S-…`, una prova. L'elenco delle rotte si ricava in automatico: ogni rotta fuori da `ROTTE_PUBBLICHE` risponde 401 senza sessione |
| Numeri | Prove delle funzioni di lettura e `e2e/crm/` | Le misure della parte 2 coincidono con un calcolo indipendente sulle aziende di esempio |
| Riservatezza | `e2e/crm/` | Dati «sentinella» messi nei contenuti dei clienti non compaiono mai in nessuna risposta, pagina o CSV |
| Funzioni | `e2e/crm/`, progetti `desktop` e `mobile` 360×740 | Scenari per accesso, elenco, scheda, dati commerciali, stato e piano, esportazione, registro, avvisi |
| Velocità | `e2e/crm/` con 2.000 aziende generate a seme fisso | L'elenco si apre in meno di un secondo |
| Attacco da fuori | `e2e/crm/sicurezza/` | Intestazioni, origine, cookie, tentativi, enumerazione |
| Installazione | `infra/vps/prova.sh` sul server usa e getta della CI | Il servizio parte, ascolta solo su indirizzo locale, il firewall non cambia |

Le aziende di esempio stanno in `demo/dati/crm.ts`: nomi palesemente finti, date relative, nessun dato vero.

## 10. Vincoli di realizzazione

Regole che valgono per chi scrive il codice, oltre ai requisiti `S-…`.

1. Le richieste che la pagina fa da sola (per esempio `GET /api/sessione`) non rinnovano l'inattività della sessione.
2. Il trigger del registro del CRM fissa l'attore da `session_user`: il servizio non può scrivere righe «da comando» e viceversa.
3. I segreti provvisori dell'attivazione sono cifrati come quelli definitivi e si svuotano a completamento, annullamento e scadenza.
4. Ogni uso del segreto del servizio come HMAC porta un'etichetta di scopo diversa.
5. Proprietà ed `EXECUTE` delle funzioni si assegnano nello stesso passo e nella stessa transazione. **Una migrazione che cambia una funzione del CRM la elimina e la ricrea**: `app_owner` non può fare `CREATE OR REPLACE` su una funzione che non è più sua. Tutti i punti che applicano migrazioni (prove, demo, `pnpm db:migrate`, ripristino) creano prima i ruoli.
6. Le password dei ruoli non passano mai come argomento di un comando né dal servizio delle migrazioni.
7. Gli avvisi di blocco hanno un tetto orario complessivo, oltre a quello per account.
8. I file statici: cartella fissa, file nascosti negati, nessun elenco di cartelle, stesse intestazioni di sicurezza.
9. Demo e dati con date nel passato usano solo il database che lo script stesso avvia.
10. Il terzo attore `piattaforma` compare con il suo nome anche nel registro e nelle esportazioni che il cliente vede.

## 11. Da provare per primi

Il progetto poggia su alcuni comportamenti di PostgreSQL e dei browser che vanno provati prima di scrivere il resto. Se uno dei primi due fallisce ci si ferma: **non** si modificano policy esistenti e **non** si toglie `Secure` dai cookie.

1. `SET app.sedi = '*'` come attributo di funzione basta a superare le policy `sede_scope` restrittive per un ruolo che non è proprietario delle tabelle, purché chi crea la funzione abbia il permesso `SET` sul parametro. **Provato: funziona.**
2. I cookie `__Host-` con `Secure` funzionano sul nome locale dedicato in Chrome, Edge e Firefox.
3. Le sei policy nuove riservate a `crm_lettore` non fanno fallire le prove esistenti che elencano le policy.
4. `azione` ed `entita_tipo` di `audit_log` non contengono mai testo scritto dagli utenti.
5. Il passo da superutente che assegna la proprietà delle funzioni è ripetibile e funziona da zero.
6. I vettori dell'RFC 6238 passano con la libreria TOTP scelta.

## 12. Voci e ordine di lavoro

Le voci sono nella sezione CRM di `docs/backlog/corsia-b.md`. Ordine: documenti → dipendenze → ruoli e migrazioni → servizio e accesso → pagine di accesso → **cancello di sicurezza** (tutte le prove dei requisiti di accesso verdi e approvate) → elenco → scheda → lavoro commerciale → stato e piano → installazione → collaudo finale.
