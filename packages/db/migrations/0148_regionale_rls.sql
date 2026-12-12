-- F-230 (corsia B): profilo regionale e adempimenti regionali, dell'azienda (senza sede).
-- Nessun DELETE: gli adempimenti si disattivano, la Regione si cambia.
ALTER TABLE profilo_regionale ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE profilo_regionale FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON profilo_regionale
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON profilo_regionale TO app_user;
--> statement-breakpoint
ALTER TABLE adempimento_regionale ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE adempimento_regionale FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON adempimento_regionale
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON adempimento_regionale TO app_user;
