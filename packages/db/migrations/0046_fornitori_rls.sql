-- F-038: fornitori aziendali (nessuna sede). Nessun DELETE: si disattivano.
ALTER TABLE fornitore ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE fornitore FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON fornitore
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON fornitore TO app_user;
