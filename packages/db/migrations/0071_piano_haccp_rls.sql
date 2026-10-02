-- F-060: piano HACCP (aziendale o di sede: l'ambito di sede lo verifica l'api come per i
-- documenti), versioni e sezioni. Le sezioni di una bozza si possono eliminare.
ALTER TABLE piano ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE piano FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON piano
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON piano TO app_user;
--> statement-breakpoint
ALTER TABLE piano_versione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE piano_versione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON piano_versione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON piano_versione TO app_user;
--> statement-breakpoint
ALTER TABLE piano_sezione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE piano_sezione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON piano_sezione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON piano_sezione TO app_user;
