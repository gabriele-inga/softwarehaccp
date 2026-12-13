-- F-244: registro di simulazioni, ritiri e richiami della sede. Si apre e si chiude (UPDATE),
-- non si cancella.
ALTER TABLE richiamo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE richiamo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON richiamo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON richiamo AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON richiamo TO app_user;
