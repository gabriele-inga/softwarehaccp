-- F-172: link in sola lettura per l'organo di controllo. RLS tenant + ambito sede; al più un
-- link non revocato per sede. Chi apre il link non ha sessione né contesto aziendale: la funzione
-- SECURITY DEFINER `accesso_ispettore_per_token` cerca per hash SHA-256 del token e restituisce
-- solo id, azienda e sede di un link non revocato, non scaduto e di un'azienda non disdetta;
-- tutto il resto si legge poi con `withTenant` limitato a quella sede.
ALTER TABLE accesso_ispettore ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE accesso_ispettore FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON accesso_ispettore
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON accesso_ispettore AS RESTRICTIVE TO app_user
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
CREATE POLICY accesso_ispettore_per_token_sistema ON accesso_ispettore FOR SELECT TO app_owner
  USING (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON accesso_ispettore TO app_user;
--> statement-breakpoint
CREATE UNIQUE INDEX accesso_ispettore_attivo_key ON accesso_ispettore (tenant_id, sede_id)
  WHERE revocato_il IS NULL;
--> statement-breakpoint
CREATE FUNCTION accesso_ispettore_per_token(p_hash text)
  RETURNS TABLE (id uuid, tenant_id uuid, sede_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT a.id, a.tenant_id, a.sede_id
    FROM accesso_ispettore a JOIN tenant t ON t.id = a.tenant_id
    WHERE a.token_hash = p_hash
      AND a.revocato_il IS NULL
      AND a.scade_il > now()
      AND t.stato <> 'disdetto'
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION accesso_ispettore_per_token(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION accesso_ispettore_per_token(text) TO app_user;
