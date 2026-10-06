-- F-166: modelli di documento compilati (aziendali o di una sede).
ALTER TABLE compilazione_documento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE compilazione_documento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON compilazione_documento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON compilazione_documento AS RESTRICTIVE
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON compilazione_documento TO app_user;
