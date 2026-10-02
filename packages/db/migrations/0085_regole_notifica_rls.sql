-- F-067: regole di notifica (aziendali o di sede). Lo smistamento le legge come sistema.
ALTER TABLE regola_notifica ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE regola_notifica FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON regola_notifica
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON regola_notifica TO app_user;
