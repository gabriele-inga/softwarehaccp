-- F-322: scheda del prodotto finito (dato aziendale, senza sede: come `ricetta`).
-- SELECT/INSERT/UPDATE: upsert, mai cancellata (storia nell'audit log).
ALTER TABLE scheda_prodotto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE scheda_prodotto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON scheda_prodotto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON scheda_prodotto TO app_user;
