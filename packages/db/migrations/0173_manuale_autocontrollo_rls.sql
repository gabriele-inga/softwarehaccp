-- F-210: bozza del manuale di autocontrollo della sede (una per sede). Si aggiorna, mai
-- cancellata da app_user (le versioni generate sono nell'archivio documenti, F-174).
ALTER TABLE manuale_autocontrollo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE manuale_autocontrollo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON manuale_autocontrollo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON manuale_autocontrollo AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON manuale_autocontrollo TO app_user;
