-- F-106: RLS su conservazione_dati (configurazione aziendale, nessun sede_id).
ALTER TABLE conservazione_dati ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE conservazione_dati FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON conservazione_dati
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON conservazione_dati TO app_user;
