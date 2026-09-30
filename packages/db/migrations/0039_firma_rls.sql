-- F-035: firme elettroniche semplici, aziendali e append-only (app_user solo INSERT/SELECT).
ALTER TABLE firma ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE firma FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON firma
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON firma TO app_user;
