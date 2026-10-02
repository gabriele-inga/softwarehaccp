-- F-061: fasi di processo del piano (aziendali come il piano; l'ambito lo verifica l'api).
ALTER TABLE fase_processo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE fase_processo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON fase_processo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON fase_processo TO app_user;
