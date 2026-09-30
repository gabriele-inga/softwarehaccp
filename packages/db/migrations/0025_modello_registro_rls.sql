-- F-026: modelli di registro (aziendali, niente sede). Le versioni sono immutabili: app_user
-- può solo inserirle e leggerle.
ALTER TABLE modello_registro ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE modello_registro FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON modello_registro
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
ALTER TABLE modello_registro_versione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE modello_registro_versione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON modello_registro_versione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON modello_registro TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT ON modello_registro_versione TO app_user;
