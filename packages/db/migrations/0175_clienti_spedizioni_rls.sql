-- F-205: clienti delle spedizioni (aziendali) e spedizioni con le righe dei lotti (per sede).
-- I clienti non si cancellano (si disattivano: restano nelle spedizioni e nei richiami); una
-- spedizione si cancella con le sue righe (in cascata) e il residuo dei lotti torna disponibile.
ALTER TABLE cliente ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE cliente FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON cliente
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON cliente TO app_user;
--> statement-breakpoint
ALTER TABLE spedizione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE spedizione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON spedizione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON spedizione AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON spedizione TO app_user;
--> statement-breakpoint
ALTER TABLE spedizione_riga ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE spedizione_riga FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON spedizione_riga
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON spedizione_riga AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON spedizione_riga TO app_user;
