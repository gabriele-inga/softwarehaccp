-- F-232: qualifica fornitori. Tabelle aziendali (nessun sede_id, come fornitore): configurazione
-- (una riga per tenant), catalogo dei criteri (si disattivano, mai cancellati) e storico delle
-- valutazioni (immutabile: solo SELECT e INSERT).
ALTER TABLE qualifica_fornitori_config ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE qualifica_fornitori_config FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON qualifica_fornitori_config
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON qualifica_fornitori_config TO app_user;
--> statement-breakpoint
ALTER TABLE criterio_qualifica ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE criterio_qualifica FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON criterio_qualifica
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON criterio_qualifica TO app_user;
--> statement-breakpoint
ALTER TABLE valutazione_fornitore ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE valutazione_fornitore FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON valutazione_fornitore
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT ON valutazione_fornitore TO app_user;
