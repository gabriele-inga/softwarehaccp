-- F-059: attestati di formazione, aziendali (gli addetti possono non avere sede). Si archiviano.
ALTER TABLE attestato_formazione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE attestato_formazione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON attestato_formazione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON attestato_formazione TO app_user;
