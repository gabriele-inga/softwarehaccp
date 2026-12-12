-- F-304: dati di etichetta del prodotto (dato aziendale, senza sede: come `ricetta`).
-- GRANT SELECT, INSERT, UPDATE: una riga per ricetta, aggiornata con upsert; mai
-- cancellata (la storia sta nell'audit log, con prima/dopo).
ALTER TABLE etichetta_prodotto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE etichetta_prodotto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON etichetta_prodotto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON etichetta_prodotto TO app_user;
