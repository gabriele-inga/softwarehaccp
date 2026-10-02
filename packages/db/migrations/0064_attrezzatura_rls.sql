-- F-047: attrezzature di sede. Nessun DELETE: si disattivano.
ALTER TABLE attrezzatura ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE attrezzatura FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON attrezzatura
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON attrezzatura AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON attrezzatura TO app_user;
