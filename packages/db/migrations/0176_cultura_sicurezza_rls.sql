-- F-233: cultura della sicurezza alimentare. Tutte le tabelle hanno sede_id: tenant_isolation +
-- sede_scope. Impostazioni ed evidenze si aggiornano (le evidenze si eliminano in modo logico),
-- comunicazioni e prese visione sono in sola aggiunta, le segnalazioni cambiano solo stato.
-- Nessun DELETE per app_user.
ALTER TABLE cultura_impostazioni ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE cultura_impostazioni FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON cultura_impostazioni
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON cultura_impostazioni AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON cultura_impostazioni TO app_user;
--> statement-breakpoint
ALTER TABLE evidenza_cultura ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE evidenza_cultura FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON evidenza_cultura
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON evidenza_cultura AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON evidenza_cultura TO app_user;
--> statement-breakpoint
ALTER TABLE comunicazione_personale ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE comunicazione_personale FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON comunicazione_personale
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON comunicazione_personale AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON comunicazione_personale TO app_user;
--> statement-breakpoint
ALTER TABLE presa_visione_comunicazione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE presa_visione_comunicazione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON presa_visione_comunicazione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON presa_visione_comunicazione AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON presa_visione_comunicazione TO app_user;
--> statement-breakpoint
ALTER TABLE segnalazione_personale ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE segnalazione_personale FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON segnalazione_personale
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON segnalazione_personale AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON segnalazione_personale TO app_user;
