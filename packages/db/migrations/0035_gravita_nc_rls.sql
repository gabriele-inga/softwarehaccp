-- F-050: gravità delle NC per tenant (aziendali, niente sede). Nessun DELETE: si disattivano.
ALTER TABLE gravita_nc ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE gravita_nc FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON gravita_nc
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON gravita_nc TO app_user;
