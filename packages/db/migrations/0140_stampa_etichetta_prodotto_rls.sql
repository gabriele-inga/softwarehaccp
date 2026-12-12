-- F-307: registro delle stampe delle etichette di prodotto (dato aziendale, senza sede); righe
-- mai modificate né cancellate: solo SELECT e INSERT.
ALTER TABLE stampa_etichetta_prodotto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE stampa_etichetta_prodotto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON stampa_etichetta_prodotto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON stampa_etichetta_prodotto TO app_user;
