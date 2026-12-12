-- F-174: manuale HACCP della sede (collegamento al documento dell'archivio). Si aggiorna
-- (nuovo documento se il precedente è archiviato), mai cancellato da app_user.
ALTER TABLE manuale_haccp ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE manuale_haccp FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON manuale_haccp
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON manuale_haccp AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON manuale_haccp TO app_user;
