-- F-070: soglie di scadenza già avvisate (scritte dal worker come sistema).
ALTER TABLE scadenza_avvisata ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE scadenza_avvisata FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON scadenza_avvisata
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON scadenza_avvisata TO app_user;
