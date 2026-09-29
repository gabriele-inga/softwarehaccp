-- F-121: eventi di accesso con catena hash di piattaforma (docs/09 "Accessi", docs/05 §7).
-- Stesso schema della catena per tenant di 0007_audit_log.sql, ma unica e senza RLS: gli
-- eventi non appartengono a un tenant e app_user non può leggerli. Eseguita come app_owner.

CREATE FUNCTION audit_accessi_hash(r audit_accessi) RETURNS text
  LANGUAGE sql STABLE
  AS $$
    SELECT encode(sha256(convert_to(
      coalesce(r.hash_prec, '') || jsonb_build_object(
        'progressivo', r.progressivo,
        'il', to_char(r.il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'utente_id', r.utente_id,
        'azione', r.azione,
        'email', r.email,
        'ip', r.ip,
        'user_agent', r.user_agent,
        'request_id', r.request_id
      )::text, 'UTF8')), 'hex')
  $$;
--> statement-breakpoint

-- SECURITY DEFINER (app_owner) per leggere e aggiornare la testa, su cui app_user non ha GRANT.
-- Il lock advisory serializza gli inserimenti concorrenti; `il` è sempre l'ora del server.
CREATE FUNCTION audit_accessi_catena() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
  DECLARE
    v_progressivo bigint;
    v_hash text;
  BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended('audit_accessi', 0));
    SELECT t.progressivo, t.hash INTO v_progressivo, v_hash FROM audit_accessi_testa t;
    NEW.il := now();
    NEW.progressivo := coalesce(v_progressivo, 0) + 1;
    NEW.hash_prec := v_hash;
    NEW.hash := audit_accessi_hash(NEW);
    INSERT INTO audit_accessi_testa (unica, progressivo, hash)
      VALUES (true, NEW.progressivo, NEW.hash)
      ON CONFLICT (unica)
      DO UPDATE SET progressivo = EXCLUDED.progressivo, hash = EXCLUDED.hash;
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER audit_accessi_catena BEFORE INSERT ON audit_accessi
  FOR EACH ROW EXECUTE FUNCTION audit_accessi_catena();
--> statement-breakpoint

-- Append-only: stessa funzione di audit_log, ora con il nome della tabella nel messaggio.
CREATE OR REPLACE FUNCTION audit_log_immutabile() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    RAISE EXCEPTION '% è append-only: % non consentito', TG_TABLE_NAME, TG_OP
      USING ERRCODE = 'insufficient_privilege';
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER audit_accessi_immutabile BEFORE UPDATE OR DELETE ON audit_accessi
  FOR EACH ROW EXECUTE FUNCTION audit_log_immutabile();
--> statement-breakpoint
CREATE TRIGGER audit_accessi_immutabile_truncate BEFORE TRUNCATE ON audit_accessi
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_immutabile();
--> statement-breakpoint

-- Verifica della catena: primo anello rotto (o coda mancante rispetto alla testa). Espone solo
-- numeri e motivo, quindi è eseguibile da app_user (job di F-123) senza leggere le righe.
CREATE FUNCTION audit_accessi_verifica()
  RETURNS TABLE (righe bigint, primo_anello_rotto bigint, motivo text)
  LANGUAGE plpgsql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
  DECLARE
    v_righe bigint;
    v_ultimo bigint;
    v_hash_ultimo text;
    v_testa_progressivo bigint;
    v_testa_hash text;
    v_rotto_progressivo bigint;
    v_rotto_alterata boolean;
  BEGIN
    SELECT count(*), max(a.progressivo) INTO v_righe, v_ultimo FROM audit_accessi a;
    SELECT a.hash INTO v_hash_ultimo FROM audit_accessi a ORDER BY a.progressivo DESC LIMIT 1;
    SELECT t.progressivo, t.hash INTO v_testa_progressivo, v_testa_hash FROM audit_accessi_testa t;
    SELECT r.progressivo, r.hash <> r.ricalcolato INTO v_rotto_progressivo, v_rotto_alterata
      FROM (
        SELECT a.progressivo, a.hash, a.hash_prec, audit_accessi_hash(a) AS ricalcolato,
               lag(a.progressivo) OVER w AS progressivo_prec, lag(a.hash) OVER w AS hash_atteso
        FROM audit_accessi a
        WINDOW w AS (ORDER BY a.progressivo)
      ) r
      WHERE r.hash <> r.ricalcolato
         OR r.progressivo <> coalesce(r.progressivo_prec, 0) + 1
         OR r.hash_prec IS DISTINCT FROM r.hash_atteso
      ORDER BY r.progressivo
      LIMIT 1;
    IF v_rotto_progressivo IS NOT NULL THEN
      RETURN QUERY SELECT v_righe, v_rotto_progressivo,
        CASE WHEN v_rotto_alterata THEN 'riga_alterata' ELSE 'catena_interrotta' END;
    ELSIF v_testa_progressivo IS NOT NULL
      AND (v_testa_progressivo <> coalesce(v_ultimo, 0)
           OR v_testa_hash IS DISTINCT FROM v_hash_ultimo) THEN
      RETURN QUERY SELECT v_righe, coalesce(v_ultimo, 0) + 1, 'coda_mancante'::text;
    ELSE
      RETURN QUERY SELECT v_righe, NULL::bigint, NULL::text;
    END IF;
  END
  $$;
--> statement-breakpoint

-- app_user: solo INSERT su audit_accessi (nessuna lettura), nulla sulla testa.
GRANT INSERT ON audit_accessi TO app_user;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE audit_accessi_id_seq TO app_user;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION audit_accessi_verifica() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION audit_accessi_verifica() TO app_user;
