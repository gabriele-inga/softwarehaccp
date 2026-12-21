-- F-341: CRM interno, lavoro commerciale e riepiloghi (docs/12-crm.md §3.4, §3.5).
-- Eseguita come app_owner. Le tabelle di lavoro si agganciano all'azienda con `azienda_id`
-- (chiave esterna verso public.tenant): è l'unico riferimento allo schema del programma.
-- Nessun dato del programma viene copiato qui da questa migrazione.

-- ── Scheda commerciale: un dato nostro per azienda ───────────────────────────────────────
CREATE TABLE crm.azienda_scheda (
  azienda_id uuid PRIMARY KEY REFERENCES public.tenant (id),
  stato_commerciale text NOT NULL DEFAULT 'nuovo',
  fine_prova date,
  assegnatario_id uuid REFERENCES crm.operatore (id),
  aggiornato_il timestamptz NOT NULL DEFAULT pg_catalog.now(),
  aggiornato_da uuid REFERENCES crm.operatore (id),
  CONSTRAINT azienda_scheda_stato_commerciale CHECK (stato_commerciale IN (
    'nuovo', 'contattato', 'in_trattativa', 'cliente', 'da_richiamare', 'perso'))
);
--> statement-breakpoint
CREATE INDEX azienda_scheda_fine_prova_idx ON crm.azienda_scheda (fine_prova);
--> statement-breakpoint

-- ── Referenti: i soli contatti che il CRM conserva ───────────────────────────────────────
CREATE TABLE crm.referente (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  azienda_id uuid NOT NULL REFERENCES public.tenant (id),
  nome text NOT NULL,
  ruolo text,
  telefono text,
  email text,
  principale boolean NOT NULL DEFAULT false,
  creato_il timestamptz NOT NULL DEFAULT pg_catalog.now(),
  creato_da uuid NOT NULL REFERENCES crm.operatore (id),
  aggiornato_il timestamptz NOT NULL DEFAULT pg_catalog.now(),
  eliminato_il timestamptz,
  versione integer NOT NULL DEFAULT 1,
  CONSTRAINT referente_nome CHECK (pg_catalog.length(pg_catalog.btrim(nome)) BETWEEN 1 AND 200),
  CONSTRAINT referente_ruolo CHECK (ruolo IS NULL OR pg_catalog.length(ruolo) <= 120),
  CONSTRAINT referente_telefono CHECK (telefono IS NULL OR pg_catalog.length(telefono) <= 40),
  CONSTRAINT referente_email CHECK (email IS NULL OR pg_catalog.length(email) <= 254)
);
--> statement-breakpoint
CREATE INDEX referente_azienda_idx ON crm.referente (azienda_id);
--> statement-breakpoint
CREATE UNIQUE INDEX referente_un_principale ON crm.referente (azienda_id)
  WHERE principale AND eliminato_il IS NULL;
--> statement-breakpoint

-- ── Note ─────────────────────────────────────────────────────────────────────────────────
-- `chiave_invio` evita la nota doppia quando la stessa richiesta arriva due volte. Ogni operatore
-- modifica ed elimina le note di tutti: `modificata_da` dice chi, `autore_id` resta chi l'ha scritta.
CREATE TABLE crm.nota (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  azienda_id uuid NOT NULL REFERENCES public.tenant (id),
  tipo text NOT NULL,
  testo text NOT NULL,
  autore_id uuid NOT NULL REFERENCES crm.operatore (id),
  chiave_invio text,
  creato_il timestamptz NOT NULL DEFAULT pg_catalog.now(),
  modificata_il timestamptz,
  modificata_da uuid REFERENCES crm.operatore (id),
  eliminata_il timestamptz,
  versione integer NOT NULL DEFAULT 1,
  CONSTRAINT nota_tipo CHECK (tipo IN ('telefonata', 'email', 'demo', 'accordo', 'altro')),
  CONSTRAINT nota_testo CHECK (pg_catalog.length(pg_catalog.btrim(testo)) BETWEEN 1 AND 5000),
  CONSTRAINT nota_modificata CHECK ((modificata_il IS NULL) = (modificata_da IS NULL)),
  CONSTRAINT nota_chiave_invio CHECK (
    chiave_invio IS NULL OR pg_catalog.length(chiave_invio) BETWEEN 8 AND 64)
);
--> statement-breakpoint
CREATE INDEX nota_azienda_creato_idx ON crm.nota (azienda_id, creato_il DESC);
--> statement-breakpoint
CREATE UNIQUE INDEX nota_chiave_invio_unica ON crm.nota (autore_id, chiave_invio)
  WHERE chiave_invio IS NOT NULL;
--> statement-breakpoint

-- ── Promemoria ───────────────────────────────────────────────────────────────────────────
CREATE TABLE crm.promemoria (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  azienda_id uuid NOT NULL REFERENCES public.tenant (id),
  titolo text NOT NULL,
  scadenza date NOT NULL,
  assegnatario_id uuid NOT NULL REFERENCES crm.operatore (id),
  stato text NOT NULL DEFAULT 'aperto',
  completato_il timestamptz,
  completato_da uuid REFERENCES crm.operatore (id),
  nota_esito_id uuid REFERENCES crm.nota (id),
  chiave_invio text,
  creato_da uuid NOT NULL REFERENCES crm.operatore (id),
  creato_il timestamptz NOT NULL DEFAULT pg_catalog.now(),
  versione integer NOT NULL DEFAULT 1,
  CONSTRAINT promemoria_titolo CHECK (pg_catalog.length(pg_catalog.btrim(titolo)) BETWEEN 1 AND 200),
  CONSTRAINT promemoria_stato CHECK (stato IN ('aperto', 'completato', 'annullato')),
  CONSTRAINT promemoria_completato CHECK (
    (stato = 'completato') = (completato_il IS NOT NULL)
    AND (completato_il IS NULL) = (completato_da IS NULL)),
  CONSTRAINT promemoria_chiave_invio CHECK (
    chiave_invio IS NULL OR pg_catalog.length(chiave_invio) BETWEEN 8 AND 64)
);
--> statement-breakpoint
CREATE INDEX promemoria_stato_scadenza_idx ON crm.promemoria (stato, scadenza);
--> statement-breakpoint
CREATE INDEX promemoria_azienda_idx ON crm.promemoria (azienda_id);
--> statement-breakpoint
CREATE UNIQUE INDEX promemoria_chiave_invio_unica ON crm.promemoria (creato_da, chiave_invio)
  WHERE chiave_invio IS NOT NULL;
--> statement-breakpoint

-- ── Etichette ────────────────────────────────────────────────────────────────────────────
-- `colore` è il nome di un colore del tema, non un valore libero.
CREATE TABLE crm.etichetta (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  nome text NOT NULL,
  colore text NOT NULL,
  creato_il timestamptz NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT etichetta_nome CHECK (pg_catalog.length(pg_catalog.btrim(nome)) BETWEEN 1 AND 40),
  CONSTRAINT etichetta_colore CHECK (colore ~ '^[a-z][a-z0-9_-]{0,23}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX etichetta_nome_unico ON crm.etichetta (pg_catalog.lower(pg_catalog.btrim(nome)));
--> statement-breakpoint
CREATE TABLE crm.azienda_etichetta (
  azienda_id uuid NOT NULL REFERENCES public.tenant (id),
  etichetta_id uuid NOT NULL REFERENCES crm.etichetta (id) ON DELETE CASCADE,
  PRIMARY KEY (azienda_id, etichetta_id)
);
--> statement-breakpoint
CREATE INDEX azienda_etichetta_etichetta_idx ON crm.azienda_etichetta (etichetta_id);
--> statement-breakpoint

-- ── Riepiloghi calcolati ─────────────────────────────────────────────────────────────────
-- Li riscrive il calcolo periodico del servizio a partire dalle funzioni di crm_lettura. Sono
-- copie: spariscono con l'azienda. Le date dell'attività dei clienti sono al giorno, senza ora.
CREATE TABLE crm.riepilogo_azienda (
  azienda_id uuid PRIMARY KEY REFERENCES public.tenant (id) ON DELETE CASCADE,
  ragione_sociale text NOT NULL,
  piva text,
  tipologia_attivita text,
  stato text NOT NULL,
  piano text NOT NULL,
  eccezioni integer NOT NULL DEFAULT 0,
  iscritta_il date NOT NULL,
  sedi_attive integer NOT NULL DEFAULT 0,
  comuni text[] NOT NULL DEFAULT '{}'::text[],
  ultimo_accesso date,
  ultima_operazione date,
  utenti_attivi_7 integer NOT NULL DEFAULT 0,
  utenti_attivi_30 integer NOT NULL DEFAULT 0,
  utenti_totali integer NOT NULL DEFAULT 0,
  operazioni_7 integer NOT NULL DEFAULT 0,
  operazioni_30 integer NOT NULL DEFAULT 0,
  passo_sede date,
  passo_invito date,
  passo_giro date,
  passo_registrazione date,
  spazio_byte bigint NOT NULL DEFAULT 0,
  indicatore text,
  indicatore_regola smallint,
  indicatore_numeri jsonb NOT NULL DEFAULT '{}'::jsonb,
  calcolato_il timestamptz NOT NULL,
  CONSTRAINT riepilogo_stato CHECK (stato IN ('prova', 'attivo', 'sospeso', 'disdetto')),
  CONSTRAINT riepilogo_indicatore CHECK (
    indicatore IS NULL OR indicatore IN ('buono', 'da_seguire', 'a_rischio')),
  CONSTRAINT riepilogo_indicatore_regola CHECK (
    indicatore_regola IS NULL OR indicatore_regola BETWEEN 0 AND 7),
  CONSTRAINT riepilogo_numeri CHECK (
    eccezioni >= 0 AND sedi_attive >= 0 AND utenti_attivi_7 >= 0 AND utenti_attivi_30 >= 0
    AND utenti_totali >= 0 AND operazioni_7 >= 0 AND operazioni_30 >= 0 AND spazio_byte >= 0)
);
--> statement-breakpoint
CREATE INDEX riepilogo_stato_idx ON crm.riepilogo_azienda (stato);
--> statement-breakpoint
CREATE INDEX riepilogo_indicatore_idx ON crm.riepilogo_azienda (indicatore);
--> statement-breakpoint
CREATE INDEX riepilogo_ultimo_accesso_idx ON crm.riepilogo_azienda (ultimo_accesso);
--> statement-breakpoint
CREATE INDEX riepilogo_iscritta_idx ON crm.riepilogo_azienda (iscritta_il);
--> statement-breakpoint
CREATE INDEX riepilogo_piano_idx ON crm.riepilogo_azienda (piano);
--> statement-breakpoint
CREATE TABLE crm.utilizzo_giornaliero (
  azienda_id uuid NOT NULL REFERENCES public.tenant (id) ON DELETE CASCADE,
  giorno date NOT NULL,
  modulo text NOT NULL,
  operazioni integer NOT NULL,
  PRIMARY KEY (azienda_id, giorno, modulo),
  CONSTRAINT utilizzo_modulo CHECK (modulo ~ '^[a-z][a-z0-9_]{0,39}$'),
  CONSTRAINT utilizzo_operazioni CHECK (operazioni >= 0)
);
--> statement-breakpoint
CREATE INDEX utilizzo_giornaliero_giorno_idx ON crm.utilizzo_giornaliero (giorno);
--> statement-breakpoint
CREATE TABLE crm.calcolo (
  id uuid PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  iniziato_il timestamptz NOT NULL DEFAULT pg_catalog.now(),
  finito_il timestamptz,
  esito text NOT NULL DEFAULT 'in_corso',
  aziende integer,
  durata_ms integer,
  errore text,
  CONSTRAINT calcolo_esito CHECK (esito IN ('in_corso', 'ok', 'errore')),
  CONSTRAINT calcolo_errore CHECK (errore IS NULL OR pg_catalog.length(errore) <= 500)
);
--> statement-breakpoint
CREATE INDEX calcolo_iniziato_idx ON crm.calcolo (iniziato_il DESC);
--> statement-breakpoint

-- ── Data di eliminazione ─────────────────────────────────────────────────────────────────
-- Da questa data partono i 30 giorni della cancellazione vera (`crm.pulizia`): la mette il
-- database, e una volta messa non si sposta né si toglie. Così il servizio non può far sparire
-- subito una nota o un referente scrivendo una data vecchia.
CREATE FUNCTION crm.nota_eliminata_il() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
  AS $$
  BEGIN
    IF TG_OP = 'UPDATE' AND OLD.eliminata_il IS NOT NULL THEN
      NEW.eliminata_il := OLD.eliminata_il;
    ELSIF NEW.eliminata_il IS NOT NULL THEN
      NEW.eliminata_il := pg_catalog.now();
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER nota_eliminata_il BEFORE INSERT OR UPDATE ON crm.nota
  FOR EACH ROW EXECUTE FUNCTION crm.nota_eliminata_il();
--> statement-breakpoint
CREATE FUNCTION crm.referente_eliminato_il() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
  AS $$
  BEGIN
    IF TG_OP = 'UPDATE' AND OLD.eliminato_il IS NOT NULL THEN
      NEW.eliminato_il := OLD.eliminato_il;
    ELSIF NEW.eliminato_il IS NOT NULL THEN
      NEW.eliminato_il := pg_catalog.now();
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER referente_eliminato_il BEFORE INSERT OR UPDATE ON crm.referente
  FOR EACH ROW EXECUTE FUNCTION crm.referente_eliminato_il();
--> statement-breakpoint
REVOKE ALL ON FUNCTION crm.nota_eliminata_il(), crm.referente_eliminato_il() FROM PUBLIC;
--> statement-breakpoint

-- ── Versione ─────────────────────────────────────────────────────────────────────────────
-- Cresce a ogni modifica di ciò che un operatore vede: chi salva manda quella che ha letto, e il
-- servizio si accorge se intanto un altro ha cambiato la riga. La mette il database: il servizio
-- non può sceglierla. Il collegamento alla nota d'esito, che la pulizia toglie, non conta.
CREATE FUNCTION crm.versione_avanti() RETURNS trigger
  LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp
  AS $$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      NEW.versione := 1;
    ELSE
      NEW.versione := OLD.versione + 1;
    END IF;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER nota_versione
  BEFORE INSERT OR UPDATE OF tipo, testo, modificata_il, modificata_da, eliminata_il ON crm.nota
  FOR EACH ROW EXECUTE FUNCTION crm.versione_avanti();
--> statement-breakpoint
CREATE TRIGGER referente_versione
  BEFORE INSERT OR UPDATE OF nome, ruolo, telefono, email, principale, eliminato_il ON crm.referente
  FOR EACH ROW EXECUTE FUNCTION crm.versione_avanti();
--> statement-breakpoint
CREATE TRIGGER promemoria_versione
  BEFORE INSERT OR UPDATE OF titolo, scadenza, assegnatario_id, stato, completato_il, completato_da
  ON crm.promemoria
  FOR EACH ROW EXECUTE FUNCTION crm.versione_avanti();
--> statement-breakpoint
REVOKE ALL ON FUNCTION crm.versione_avanti() FROM PUBLIC;
--> statement-breakpoint

-- ── Pulizia ──────────────────────────────────────────────────────────────────────────────
-- Il servizio non può cancellare sessioni, collegamenti di attivazione, note né referenti: lo fa
-- questa funzione, con regole fisse. Svuota subito i campi provvisori dei collegamenti scaduti; cancella sessioni,
-- sfide e collegamenti finiti da più di 30 giorni; cancella note e referenti eliminati da più di
-- 30 giorni, togliendo prima il collegamento dai promemoria. Il registro non si cancella mai.
CREATE FUNCTION crm.pulizia()
  RETURNS TABLE (provvisori_svuotati bigint, sessioni bigint, sfide bigint, attivazioni bigint,
    note bigint, referenti bigint)
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  AS $$
  DECLARE
    v_provvisori bigint;
    v_sessioni bigint;
    v_sfide bigint;
    v_attivazioni bigint;
    v_note bigint;
    v_referenti bigint;
    v_limite timestamptz := pg_catalog.now() - interval '30 days';
  BEGIN
    UPDATE crm.attivazione a
      SET password_hash_provvisorio = NULL, totp_segreto_provvisorio = NULL
      WHERE a.scade_il < pg_catalog.now()
        AND (a.password_hash_provvisorio IS NOT NULL OR a.totp_segreto_provvisorio IS NOT NULL);
    GET DIAGNOSTICS v_provvisori = ROW_COUNT;
    -- Conta solo la scadenza: `chiusa_il` la scrive il servizio, che mettendola nel passato
    -- potrebbe far sparire una sessione appena usata. Una sessione chiusa scade entro 12 ore.
    DELETE FROM crm.sessione s WHERE s.scade_il < v_limite;
    GET DIAGNOSTICS v_sessioni = ROW_COUNT;
    DELETE FROM crm.sfida f WHERE f.scade_il < v_limite;
    GET DIAGNOSTICS v_sfide = ROW_COUNT;
    DELETE FROM crm.attivazione a WHERE a.scade_il < v_limite;
    GET DIAGNOSTICS v_attivazioni = ROW_COUNT;
    UPDATE crm.promemoria p SET nota_esito_id = NULL
      FROM crm.nota n WHERE n.id = p.nota_esito_id AND n.eliminata_il < v_limite;
    DELETE FROM crm.nota n WHERE n.eliminata_il < v_limite;
    GET DIAGNOSTICS v_note = ROW_COUNT;
    DELETE FROM crm.referente r WHERE r.eliminato_il < v_limite;
    GET DIAGNOSTICS v_referenti = ROW_COUNT;
    RETURN QUERY SELECT v_provvisori, v_sessioni, v_sfide, v_attivazioni, v_note, v_referenti;
  END
  $$;
--> statement-breakpoint

-- ── Permessi ─────────────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION crm.pulizia() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION crm.pulizia() TO crm_app;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA crm FROM PUBLIC;
--> statement-breakpoint
-- Solo il servizio: i comandi sul server non vedono il lavoro commerciale né i riepiloghi.
-- Scheda e promemoria non si cancellano. Referenti e note il servizio li segna solo come eliminati:
-- la cancellazione vera, dopo 30 giorni, la fa `crm.pulizia`.
GRANT SELECT, INSERT, UPDATE ON crm.azienda_scheda, crm.riepilogo_azienda, crm.calcolo TO crm_app;
--> statement-breakpoint
-- Di referenti, note e promemoria si aggiornano contenuto e stato: autore, azienda e data di
-- creazione restano quelli della prima scrittura. La versione la cambia solo il trigger.
GRANT SELECT, INSERT ON crm.referente, crm.nota, crm.promemoria TO crm_app;
--> statement-breakpoint
GRANT UPDATE (nome, ruolo, telefono, email, principale, aggiornato_il, eliminato_il)
  ON crm.referente TO crm_app;
--> statement-breakpoint
GRANT UPDATE (tipo, testo, modificata_il, modificata_da, eliminata_il) ON crm.nota TO crm_app;
--> statement-breakpoint
GRANT UPDATE (titolo, scadenza, assegnatario_id, stato, completato_il, completato_da, nota_esito_id)
  ON crm.promemoria TO crm_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON crm.etichetta, crm.azienda_etichetta,
  crm.utilizzo_giornaliero TO crm_app;
