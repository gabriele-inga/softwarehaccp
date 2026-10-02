-- F-139: materie prime (aziendali) e lotti ricevuti (per sede).
ALTER TABLE materia_prima ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE materia_prima FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON materia_prima
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON materia_prima TO app_user;
--> statement-breakpoint
ALTER TABLE lotto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE lotto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON lotto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON lotto AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON lotto TO app_user;
