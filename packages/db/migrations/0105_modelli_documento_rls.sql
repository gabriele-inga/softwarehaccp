-- F-164: modelli di documento dell'azienda.
ALTER TABLE modello_documento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE modello_documento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON modello_documento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON modello_documento TO app_user;
