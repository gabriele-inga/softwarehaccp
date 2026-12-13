-- F-238: testo dei documenti scritti nel software. Come documento e documento_versione:
-- aziendale (sede nulla) o di una sede; nessun DELETE (il testo segue il documento).
ALTER TABLE documento_testo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE documento_testo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON documento_testo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON documento_testo AS RESTRICTIVE
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON documento_testo TO app_user;
