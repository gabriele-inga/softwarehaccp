-- F-103: durata interna per ricetta (dato aziendale, senza sede: come `ricetta`; upsert, mai
-- cancellata) e registro di sede delle etichette interne stampate (solo inserimento: è un
-- registro).
ALTER TABLE durata_interna ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE durata_interna FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON durata_interna
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON durata_interna TO app_user;
--> statement-breakpoint
ALTER TABLE etichetta_interna ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE etichetta_interna FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON etichetta_interna
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON etichetta_interna AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON etichetta_interna TO app_user;
