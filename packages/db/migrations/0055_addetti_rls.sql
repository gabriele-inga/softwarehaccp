-- F-019: addetti (aziendali), loro sedi e storico dei Responsabili HACCP. Le sedi delle righe
-- di storico per sede seguono l'ambito di chi legge; quelle aziendali (sede nulla) sono visibili
-- a tutto il tenant. Nessun DELETE sullo storico.
ALTER TABLE addetto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE addetto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON addetto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON addetto TO app_user;
--> statement-breakpoint
ALTER TABLE addetto_sede ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE addetto_sede FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON addetto_sede
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON addetto_sede TO app_user;
--> statement-breakpoint
ALTER TABLE responsabile_haccp ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE responsabile_haccp FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON responsabile_haccp
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON responsabile_haccp AS RESTRICTIVE TO app_user
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON responsabile_haccp TO app_user;
