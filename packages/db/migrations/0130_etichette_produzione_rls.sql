-- F-144: campi facoltativi delle etichette interne dell'azienda (dato aziendale, senza sede;
-- upsert, mai cancellato: storia nell'audit log).
ALTER TABLE impostazioni_etichetta_interna ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE impostazioni_etichetta_interna FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON impostazioni_etichetta_interna
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON impostazioni_etichetta_interna TO app_user;
