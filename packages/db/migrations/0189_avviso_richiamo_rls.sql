-- F-249: avviso al consumatore e avviso di revoca di un richiamo. Si crea e si modifica
-- (UPDATE), non si cancella.
ALTER TABLE avviso_richiamo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE avviso_richiamo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON avviso_richiamo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON avviso_richiamo AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON avviso_richiamo TO app_user;
