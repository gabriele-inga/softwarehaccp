-- F-145: formati di stampa delle etichette (dato aziendale, senza sede; mai cancellati, si
-- disattivano: storia nell'audit log).
ALTER TABLE formato_stampa_etichetta ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE formato_stampa_etichetta FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON formato_stampa_etichetta
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON formato_stampa_etichetta TO app_user;
