-- F-051: non conformità (tenant + sede), storico append-only e contatore dei codici.
ALTER TABLE non_conformita ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE non_conformita FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON non_conformita
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON non_conformita AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON non_conformita TO app_user;
--> statement-breakpoint
ALTER TABLE nc_evento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE nc_evento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON nc_evento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON nc_evento AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
-- Storico immutabile: solo inserimento e lettura.
GRANT SELECT, INSERT ON nc_evento TO app_user;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE nc_evento_id_seq TO app_user;
--> statement-breakpoint
ALTER TABLE nc_contatore ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE nc_contatore FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON nc_contatore
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON nc_contatore TO app_user;
