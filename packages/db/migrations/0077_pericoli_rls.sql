-- F-062: matrice del rischio (una per tenant) e pericoli del piano (aziendali come il piano).
ALTER TABLE matrice_rischio ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE matrice_rischio FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON matrice_rischio
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON matrice_rischio TO app_user;
--> statement-breakpoint
ALTER TABLE pericolo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE pericolo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON pericolo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON pericolo TO app_user;
