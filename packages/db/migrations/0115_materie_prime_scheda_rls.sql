-- F-301: scheda delle materie prime (dato aziendale, senza sede: come `materia_prima`).
-- GRANT SELECT, INSERT, UPDATE: una riga per materia prima, aggiornata con upsert; mai
-- cancellata (la storia sta nell'audit log, con prima/dopo).
ALTER TABLE materia_prima_scheda ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE materia_prima_scheda FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON materia_prima_scheda
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON materia_prima_scheda TO app_user;
