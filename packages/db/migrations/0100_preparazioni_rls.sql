-- F-142: ricette (aziendali), preparazioni e loro ingredienti (per sede).
ALTER TABLE ricetta ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ricetta FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON ricetta
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ricetta TO app_user;
--> statement-breakpoint
ALTER TABLE preparazione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE preparazione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON preparazione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON preparazione AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON preparazione TO app_user;
--> statement-breakpoint
ALTER TABLE preparazione_ingrediente ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE preparazione_ingrediente FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON preparazione_ingrediente
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON preparazione_ingrediente AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON preparazione_ingrediente TO app_user;
