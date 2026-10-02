-- F-080: export dei dati personali. app_user può solo inserire in audit_accessi: questa
-- funzione restituisce all'utente del contesto (`withUtente`) soltanto i propri eventi di
-- accesso, senza i campi della catena.
CREATE FUNCTION accessi_propri()
  RETURNS TABLE (il timestamptz, azione text, ip text, user_agent text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT a.il, a.azione, a.ip, a.user_agent
    FROM audit_accessi a
    WHERE a.utente_id = app_user_id()
      AND app_user_id() <> '00000000-0000-0000-0000-000000000000'::uuid
    ORDER BY a.il
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION accessi_propri() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION accessi_propri() TO app_user;
