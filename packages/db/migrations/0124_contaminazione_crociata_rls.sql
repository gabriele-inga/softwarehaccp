-- F-321: matrice della contaminazione crociata, di sede. Nessun DELETE: si disattiva la riga
-- (storia nell'audit log).
ALTER TABLE contaminazione_crociata ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE contaminazione_crociata FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON contaminazione_crociata
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON contaminazione_crociata AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON contaminazione_crociata TO app_user;
