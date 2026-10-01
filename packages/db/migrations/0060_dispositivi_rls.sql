-- F-022: dispositivi condivisi (di sede). L'abbinamento e il riconoscimento del dispositivo
-- avvengono senza contesto aziendale: due funzioni SECURITY DEFINER lavorano solo per hash del
-- codice o del token e restituiscono il minimo indispensabile.
ALTER TABLE dispositivo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE dispositivo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON dispositivo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON dispositivo AS RESTRICTIVE TO app_user
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
CREATE POLICY dispositivo_sistema ON dispositivo TO app_owner USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON dispositivo TO app_user;
--> statement-breakpoint
CREATE FUNCTION abbina_dispositivo(p_codice_hash text, p_token_hash text)
  RETURNS TABLE (id uuid, tenant_id uuid, sede_id uuid, nome text)
  LANGUAGE sql VOLATILE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    UPDATE dispositivo d
    SET token_hash = p_token_hash, codice_hash = NULL, codice_scade_il = NULL, abbinato_il = now()
    WHERE d.codice_hash = p_codice_hash AND d.codice_scade_il > now() AND d.revocato_il IS NULL
    RETURNING d.id, d.tenant_id, d.sede_id, d.nome
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION abbina_dispositivo(text, text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION abbina_dispositivo(text, text) TO app_user;
--> statement-breakpoint
CREATE FUNCTION dispositivo_per_token(p_token_hash text)
  RETURNS TABLE (id uuid, tenant_id uuid, sede_id uuid, nome text, timeout_inattivita_sec integer)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT d.id, d.tenant_id, d.sede_id, d.nome, d.timeout_inattivita_sec
    FROM dispositivo d
    WHERE d.token_hash = p_token_hash AND d.revocato_il IS NULL
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION dispositivo_per_token(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION dispositivo_per_token(text) TO app_user;
