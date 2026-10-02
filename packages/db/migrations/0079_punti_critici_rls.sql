-- F-063: punti critici del piano (aziendali come il piano; l'ambito lo verifica l'api).
ALTER TABLE punto_critico ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE punto_critico FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON punto_critico
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON punto_critico TO app_user;
