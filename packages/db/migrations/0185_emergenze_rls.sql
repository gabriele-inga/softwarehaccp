-- F-209: tipi di emergenza (aziendali: si scrivono e si cambiano), emergenze della sede
-- (si attivano e si chiudono) e timeline (solo aggiunte).
ALTER TABLE emergenza_tipo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE emergenza_tipo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON emergenza_tipo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON emergenza_tipo TO app_user;
--> statement-breakpoint
ALTER TABLE emergenza ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE emergenza FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON emergenza
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON emergenza AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON emergenza TO app_user;
--> statement-breakpoint
ALTER TABLE emergenza_evento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE emergenza_evento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON emergenza_evento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON emergenza_evento AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON emergenza_evento TO app_user;
