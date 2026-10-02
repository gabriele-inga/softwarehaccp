-- F-152: proposte di aggiornamento del piano (aziendali come il piano). Non si cancellano.
ALTER TABLE proposta_piano ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE proposta_piano FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON proposta_piano
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON proposta_piano TO app_user;
