-- F-300: composizione delle ricette (dato aziendale, senza sede: come `ricetta`).
-- GRANT SELECT, INSERT, DELETE: la composizione si salva riscrivendo tutte le righe della
-- ricetta in una transazione (la storia sta nell'audit log, con prima/dopo).
ALTER TABLE ricetta_ingrediente ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ricetta_ingrediente FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON ricetta_ingrediente
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON ricetta_ingrediente TO app_user;
