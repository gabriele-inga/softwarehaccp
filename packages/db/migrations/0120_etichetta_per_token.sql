-- F-309: pagina pubblica dell'etichetta (e-label). Chi apre il link non ha un contesto
-- aziendale: la funzione SECURITY DEFINER `etichetta_per_token` restituisce solo tenant e
-- ricetta dell'etichetta con quel token (attiva), e nient'altro.
CREATE POLICY etichetta_per_token_sistema ON etichetta_prodotto FOR SELECT TO app_owner USING (true);
--> statement-breakpoint
CREATE FUNCTION etichetta_per_token(p_token text)
  RETURNS TABLE (tenant_id uuid, ricetta_id uuid)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT e.tenant_id, e.ricetta_id
    FROM etichetta_prodotto e
    WHERE e.token_pubblico IS NOT NULL AND e.token_pubblico = p_token
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION etichetta_per_token(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION etichetta_per_token(text) TO app_user;
