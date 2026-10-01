-- F-132: spazio occupato dai file dell'azienda (caricati e in attesa) calcolato su tutto il
-- tenant, anche per chi vede solo alcune sedi: SECURITY DEFINER che restituisce solo la somma.
-- Il filtro di sede vale per app_user; la funzione (app_owner) resta limitata al tenant.
ALTER POLICY sede_scope ON file TO app_user;
--> statement-breakpoint
CREATE FUNCTION spazio_file_tenant() RETURNS bigint
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT coalesce(sum(dimensione), 0)::bigint FROM file WHERE tenant_id = app_tenant_id()
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION spazio_file_tenant() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION spazio_file_tenant() TO app_user;
