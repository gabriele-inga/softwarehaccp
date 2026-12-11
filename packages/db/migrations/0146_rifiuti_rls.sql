-- F-224 (corsia B): contenitori dei rifiuti, di sede. Nessun DELETE: si disattiva il punto
-- collegato.
ALTER TABLE contenitore_rifiuti ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE contenitore_rifiuti FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON contenitore_rifiuti
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON contenitore_rifiuti AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON contenitore_rifiuti TO app_user;
