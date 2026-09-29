-- F-127: voci di audit scritte dai job di sistema (attore = 'sistema', utente_id nullo).
-- L'hash include `attore` solo quando non è 'utente': le righe esistenti mantengono lo stesso
-- hash e la catena resta verificabile, mentre cambiare l'attore di una riga la rompe.
CREATE OR REPLACE FUNCTION audit_hash(r audit_log) RETURNS text
  LANGUAGE sql STABLE
  AS $$
    SELECT encode(sha256(convert_to(
      coalesce(r.hash_prec, '') || (jsonb_build_object(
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
      ) || CASE WHEN r.attore = 'utente' THEN '{}'::jsonb
                ELSE jsonb_build_object('attore', r.attore) END)::text, 'UTF8')), 'hex')
  $$;
--> statement-breakpoint

-- Solo il contesto di sistema del worker (app.user_id = uuid nullo) può scrivere come 'sistema';
-- una richiesta HTTP, che ha sempre l'utente autenticato nel contesto, non può fingersi sistema.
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
