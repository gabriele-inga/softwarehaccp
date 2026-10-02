-- F-140: DDT del ricevimento, per sede.
ALTER TABLE ddt ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ddt FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON ddt
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON ddt AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON ddt TO app_user;
