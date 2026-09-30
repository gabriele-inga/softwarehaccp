-- F-066: outbox delle notifiche (tenant) e notifiche in-app: ogni utente vede solo le proprie;
-- il contesto di sistema del worker (utente nullo) le crea per tutti i destinatari.
ALTER TABLE notifica_outbox ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE notifica_outbox FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON notifica_outbox
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notifica_outbox TO app_user;
--> statement-breakpoint
ALTER TABLE notifica ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE notifica FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON notifica
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY solo_proprie ON notifica AS RESTRICTIVE
  USING (
    utente_id = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  )
  WITH CHECK (
    utente_id = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  );
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notifica TO app_user;
