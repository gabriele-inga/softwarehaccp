-- F-228: riesame periodico del piano HACCP. Come proposta_piano non ha sede_id: la sede è quella
-- del piano (aziendale o di sede), verificata dall'api. In bozza si aggiorna, con la firma si
-- chiude (l'api rifiuta le modifiche dopo); mai cancellato da app_user.
ALTER TABLE riesame_piano ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE riesame_piano FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON riesame_piano
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON riesame_piano TO app_user;
