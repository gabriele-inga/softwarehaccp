-- F-065: riferimenti normativi del tenant e loro associazioni (aziendali).
ALTER TABLE riferimento_normativo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE riferimento_normativo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON riferimento_normativo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON riferimento_normativo TO app_user;
--> statement-breakpoint
ALTER TABLE riferimento_collegamento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE riferimento_collegamento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON riferimento_collegamento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON riferimento_collegamento TO app_user;
