-- F-126: i job ricorrenti del worker si espandono su tutti i tenant ("fan-out"). app_user non
-- legge `tenant` fuori contesto (RLS): questa funzione SECURITY DEFINER restituisce solo gli id
-- dei tenant non disdetti, nessun altro campo. `tenant` ha FORCE RLS: anche il proprietario
-- (app_owner, NOLOGIN, raggiungibile solo dalle migrazioni e dalle funzioni SECURITY DEFINER)
-- serve una policy di sola lettura, limitata a quel ruolo.
CREATE POLICY tenant_elenco_sistema ON tenant FOR SELECT TO app_owner USING (true);
--> statement-breakpoint
CREATE FUNCTION tenant_da_elaborare()
  RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT t.id FROM tenant t WHERE t.stato <> 'disdetto' ORDER BY t.id $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION tenant_da_elaborare() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION tenant_da_elaborare() TO app_user;
