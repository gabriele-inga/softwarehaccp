-- F-124: "I miei accessi" mostra solo gli eventi riusciti dell'utente (niente tentativi falliti,
-- che possono essere di altri). La consultazione completa (falliti ed email tentate) è solo
-- dell'operatore della piattaforma, dal comando `ops:accessi` nel contesto di sistema.
CREATE OR REPLACE FUNCTION accessi_propri()
  RETURNS TABLE (il timestamptz, azione text, ip text, user_agent text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT a.il, a.azione, a.ip, a.user_agent
    FROM audit_accessi a
    WHERE a.utente_id = app_user_id()
      AND app_user_id() <> '00000000-0000-0000-0000-000000000000'::uuid
      AND a.azione NOT LIKE '%fallito'
    ORDER BY a.il
  $$;
--> statement-breakpoint
CREATE FUNCTION accessi_operatore(p_email text, p_limite integer)
  RETURNS TABLE (
    il timestamptz, azione text, email text, utente_id uuid, ip text, user_agent text, operatore text
  )
  LANGUAGE plpgsql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
BEGIN
  IF app_user_id() IS DISTINCT FROM '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'solo il contesto di sistema' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT a.il, a.azione, a.email::text, a.utente_id, a.ip, a.user_agent, a.operatore
    FROM audit_accessi a
    LEFT JOIN utente u ON u.id = a.utente_id
    WHERE a.email = p_email::citext OR u.email = p_email::citext
    ORDER BY a.il DESC
    LIMIT least(greatest(p_limite, 1), 10000);
END $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION accessi_operatore(text, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION accessi_operatore(text, integer) TO app_user;
