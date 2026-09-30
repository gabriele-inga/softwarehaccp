-- F-028: punti di controllo. Tenant + sede in ambito; nessun DELETE (si disattivano).
ALTER TABLE punto_controllo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE punto_controllo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON punto_controllo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON punto_controllo AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON punto_controllo TO app_user;
