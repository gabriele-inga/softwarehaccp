-- F-029: controlli attesi. Tenant + sede in ambito; nessun DELETE (si annullano).
ALTER TABLE controllo_atteso ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE controllo_atteso FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON controllo_atteso
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON controllo_atteso AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON controllo_atteso TO app_user;
