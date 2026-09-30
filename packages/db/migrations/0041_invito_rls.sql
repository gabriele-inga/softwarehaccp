-- F-020: inviti per tenant (RLS tenant). Chi accetta non ha ancora un contesto aziendale: la
-- funzione SECURITY DEFINER `invito_per_token` restituisce solo l'invito del token indicato
-- (hash SHA-256), con la ragione sociale, e nient'altro.
ALTER TABLE invito ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invito FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON invito
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY invito_per_token_sistema ON invito FOR SELECT TO app_owner USING (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON invito TO app_user;
--> statement-breakpoint
CREATE FUNCTION invito_per_token(p_hash text)
  RETURNS TABLE (
    id uuid, tenant_id uuid, email text, ruolo text, scade_il timestamptz,
    accettato_il timestamptz, revocato_il timestamptz, ragione_sociale text
  )
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT i.id, i.tenant_id, i.email::text, i.ruolo::text, i.scade_il, i.accettato_il,
      i.revocato_il, t.ragione_sociale
    FROM invito i JOIN tenant t ON t.id = i.tenant_id
    WHERE i.token_hash = p_hash
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION invito_per_token(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION invito_per_token(text) TO app_user;
