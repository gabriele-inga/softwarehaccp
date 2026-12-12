-- F-241 (corsia A): scorta minima delle materie prime per sede. DELETE serve a togliere il
-- minimo (la configurazione non è un registro HACCP: la storia resta nell'audit log).
ALTER TABLE scorta_minima_materia ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE scorta_minima_materia FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON scorta_minima_materia
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON scorta_minima_materia AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON scorta_minima_materia TO app_user;
