-- F-071: invii email (tenant), preferenze e digest dell'utente (globali: ognuno le proprie, il
-- contesto di sistema del worker tutte). Il digest è unico per tutte le aziende dell'utente: le
-- funzioni SECURITY DEFINER leggono le notifiche fuori dal contesto del tenant, solo per il
-- contesto di sistema; la disiscrizione dal link dell'email passa da `disiscrivi_digest(token)`.
ALTER TABLE notifica_invio ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE notifica_invio FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON notifica_invio
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notifica_invio TO app_user;
--> statement-breakpoint
ALTER TABLE preferenza_notifica ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE preferenza_notifica FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY preferenza_propria ON preferenza_notifica
  USING (
    utente_id = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  )
  WITH CHECK (utente_id = app_user_id());
--> statement-breakpoint
CREATE POLICY preferenza_sistema ON preferenza_notifica FOR SELECT TO app_owner USING (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON preferenza_notifica TO app_user;
--> statement-breakpoint
ALTER TABLE impostazione_digest ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE impostazione_digest FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY digest_proprio ON impostazione_digest
  USING (
    utente_id = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  )
  WITH CHECK (
    utente_id = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  );
--> statement-breakpoint
CREATE POLICY digest_sistema ON impostazione_digest TO app_owner USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON impostazione_digest TO app_user;
--> statement-breakpoint
CREATE POLICY notifica_sistema ON notifica TO app_owner USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY membership_sistema ON membership FOR SELECT TO app_owner USING (true);
--> statement-breakpoint
-- Notifiche non lette e non ancora in un digest degli ultimi 7 giorni, di aziende non disdette in
-- cui l'utente ha ancora una membership attiva e valida, esclusi gli eventi tolti dal digest.
CREATE FUNCTION notifiche_digest_candidate()
  RETURNS TABLE (id uuid, utente_id uuid, tenant_id uuid, azienda text, titolo text, creata_il timestamptz)
  LANGUAGE plpgsql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
BEGIN
  IF app_user_id() IS DISTINCT FROM '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'solo il contesto di sistema' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT n.id, n.utente_id, n.tenant_id, t.ragione_sociale, n.titolo, n.creata_il
    FROM notifica n
    JOIN tenant t ON t.id = n.tenant_id AND t.stato <> 'disdetto'
    JOIN utente u ON u.id = n.utente_id AND u.stato = 'attivo'
    WHERE n.letta_il IS NULL
      AND n.in_digest_il IS NULL
      AND n.creata_il > now() - interval '7 days'
      AND EXISTS (
        SELECT 1 FROM membership m
        WHERE m.utente_id = n.utente_id AND m.tenant_id = n.tenant_id AND m.stato = 'attivo'
          AND (m.valido_al IS NULL OR m.valido_al > now())
      )
      AND NOT EXISTS (
        SELECT 1 FROM preferenza_notifica p
        WHERE p.utente_id = n.utente_id AND p.evento = n.evento AND p.canale = 'digest'
          AND NOT p.attiva
      )
    ORDER BY n.utente_id, t.ragione_sociale, n.creata_il;
END $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION notifiche_digest_candidate() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION notifiche_digest_candidate() TO app_user;
--> statement-breakpoint
CREATE FUNCTION segna_notifiche_in_digest(p_utente uuid, p_ids uuid[])
  RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
BEGIN
  IF app_user_id() IS DISTINCT FROM '00000000-0000-0000-0000-000000000000'::uuid THEN
    RAISE EXCEPTION 'solo il contesto di sistema' USING ERRCODE = '42501';
  END IF;
  UPDATE notifica SET in_digest_il = now() WHERE utente_id = p_utente AND id = ANY (p_ids);
END $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION segna_notifiche_in_digest(uuid, uuid[]) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION segna_notifiche_in_digest(uuid, uuid[]) TO app_user;
--> statement-breakpoint
CREATE FUNCTION disiscrivi_digest(p_token text)
  RETURNS boolean
  LANGUAGE sql VOLATILE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    WITH r AS (
      UPDATE impostazione_digest SET attivo = false, aggiornato_il = now()
      WHERE token_disiscrizione = p_token AND length(p_token) = 64
      RETURNING 1
    )
    SELECT EXISTS (SELECT 1 FROM r)
  $$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION disiscrivi_digest(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION disiscrivi_digest(text) TO app_user;
