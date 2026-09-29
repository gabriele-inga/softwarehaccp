-- F-123: ancoraggio esterno della catena di piattaforma degli accessi. app_user non legge
-- audit_accessi né la sua testa: queste funzioni espongono solo progressivo e hash.
CREATE FUNCTION audit_accessi_testa_attuale()
  RETURNS TABLE (progressivo bigint, hash text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT t.progressivo, t.hash FROM audit_accessi_testa t $$;
--> statement-breakpoint
CREATE FUNCTION audit_accessi_hash_a(p_progressivo bigint)
  RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT a.hash FROM audit_accessi a WHERE a.progressivo = p_progressivo $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION audit_accessi_testa_attuale() FROM PUBLIC;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION audit_accessi_hash_a(bigint) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION audit_accessi_testa_attuale() TO app_user;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION audit_accessi_hash_a(bigint) TO app_user;
