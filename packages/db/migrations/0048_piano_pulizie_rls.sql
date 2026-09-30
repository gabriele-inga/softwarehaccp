-- F-041: voci del piano pulizie, di sede. Nessun DELETE: si disattiva il punto collegato.
ALTER TABLE voce_piano_pulizie ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE voce_piano_pulizie FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON voce_piano_pulizie
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON voce_piano_pulizie AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON voce_piano_pulizie TO app_user;
