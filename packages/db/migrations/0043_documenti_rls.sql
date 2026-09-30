-- F-055: archivio documenti. Categorie aziendali; documenti e versioni aziendali (sede nulla,
-- visibili a tutto il tenant) o di una sede (solo a chi ha la sede nell'ambito). Le versioni
-- non si eliminano (nessun DELETE).
ALTER TABLE categoria_documento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE categoria_documento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON categoria_documento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON categoria_documento TO app_user;
--> statement-breakpoint
ALTER TABLE documento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE documento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON documento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON documento AS RESTRICTIVE
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON documento TO app_user;
--> statement-breakpoint
ALTER TABLE documento_versione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE documento_versione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON documento_versione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON documento_versione AS RESTRICTIVE
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON documento_versione TO app_user;
