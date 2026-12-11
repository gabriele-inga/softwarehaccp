-- F-171: dati legali dell'azienda (titolare, sede legale, REA, PEC, visura) e SCIA della sede.
-- Si aggiornano, mai cancellati da app_user (la cancellazione dei dati personali del titolare
-- svuota i campi con un UPDATE).
ALTER TABLE dati_legali_azienda ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE dati_legali_azienda FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON dati_legali_azienda
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON dati_legali_azienda TO app_user;
--> statement-breakpoint
ALTER TABLE scia_sede ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE scia_sede FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON scia_sede
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON scia_sede AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON scia_sede TO app_user;
