-- F-018: locali/aree. Tenant + sede in ambito; nessun DELETE (si archiviano).
ALTER TABLE locale ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE locale FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON locale
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON locale AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON locale TO app_user;
