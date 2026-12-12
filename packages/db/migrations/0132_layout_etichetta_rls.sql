-- F-308: impaginazione delle etichette di prodotto (dato aziendale, senza sede; upsert, mai
-- cancellata: storia nell'audit log).
ALTER TABLE layout_etichetta ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE layout_etichetta FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON layout_etichetta
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON layout_etichetta TO app_user;
