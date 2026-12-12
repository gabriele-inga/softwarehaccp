-- F-311: traduzioni dei testi di etichetta (dato aziendale, senza sede; upsert, mai cancellate:
-- storia nell'audit log).
ALTER TABLE traduzione_etichetta ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE traduzione_etichetta FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON traduzione_etichetta
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON traduzione_etichetta TO app_user;
