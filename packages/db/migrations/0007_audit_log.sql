-- F-005: audit log append-only con catena hash per tenant (docs/09 parte B, docs/05 §7).
-- Eseguita come app_owner.

-- Hash di una riga: SHA-256 (hex) di hash_prec || JSON canonico della riga. Il JSON canonico è
-- il testo di un jsonb (chiavi in ordine deterministico) con `il` in UTC a microsecondi, così il
-- risultato non dipende dal fuso della sessione. Usata dal trigger e dalla verifica.
CREATE FUNCTION audit_hash(r audit_log) RETURNS text
  LANGUAGE sql STABLE
  AS $$
    SELECT encode(sha256(convert_to(
      coalesce(r.hash_prec, '') || jsonb_build_object(
        'tenant_id', r.tenant_id,
        'progressivo', r.progressivo,
        'il', to_char(r.il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'sede_id', r.sede_id,
        'utente_id', r.utente_id,
        'dispositivo_id', r.dispositivo_id,
        'azione', r.azione,
        'entita_tipo', r.entita_tipo,
        'entita_id', r.entita_id,
        'prima', r.prima,
        'dopo', r.dopo,
        'motivo', r.motivo,
        'ip', r.ip,
        'user_agent', r.user_agent,
        'request_id', r.request_id
      )::text, 'UTF8')), 'hex')
  $$;
--> statement-breakpoint

-- Concatena la nuova riga all'ultima del tenant. SECURITY DEFINER (app_owner) per leggere e
-- aggiornare audit_catena, su cui app_user non ha GRANT; la RLS resta attiva (FORCE) e il lock
-- advisory per tenant serializza gli inserimenti concorrenti. `il` è sempre l'ora del server.
CREATE FUNCTION audit_log_catena() RETURNS trigger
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
--> statement-breakpoint
CREATE TRIGGER audit_log_catena BEFORE INSERT ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_catena();
--> statement-breakpoint

-- Append-only anche per chi avesse i privilegi (proprietario, errori di manutenzione).
CREATE FUNCTION audit_log_immutabile() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    RAISE EXCEPTION 'audit_log è append-only: % non consentito', TG_OP
      USING ERRCODE = 'insufficient_privilege';
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER audit_log_immutabile BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_immutabile();
--> statement-breakpoint
CREATE TRIGGER audit_log_immutabile_truncate BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_immutabile();
--> statement-breakpoint

-- Testa della catena del tenant del contesto, per la verifica (rileva la coda cancellata).
CREATE FUNCTION audit_catena_testa() RETURNS TABLE (progressivo bigint, hash text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT c.progressivo, c.hash FROM audit_catena c WHERE c.tenant_id = app_tenant_id() $$;
--> statement-breakpoint

-- RLS. Lettura: tenant + ambito sede (le righe senza sede solo a chi ha tutte le sedi).
-- Scrittura: tenant + sede nulla o consentita. `audit()` non usa RETURNING, così anche chi ha
-- un ambito limitato può scrivere eventi senza sede (che poi non legge).
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON audit_log
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON audit_log AS RESTRICTIVE FOR SELECT
  USING (
    app_sede_consentita(sede_id)
    OR (sede_id IS NULL AND current_setting('app.sedi', true) = '*')
  );
--> statement-breakpoint
CREATE POLICY sede_scope_scrittura ON audit_log AS RESTRICTIVE FOR INSERT
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint

ALTER TABLE audit_catena ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE audit_catena FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON audit_catena
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint

-- app_user: solo INSERT e SELECT su audit_log, nulla su audit_catena.
GRANT SELECT, INSERT ON audit_log TO app_user;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE audit_log_id_seq TO app_user;
