-- F-206: blocco dei lotti ricevuti (per sede). Lo sblocco cancella la riga: la traccia resta
-- nell'audit (azioni `blocca` / `sblocca` sul lotto); nessuna modifica in place.
ALTER TABLE lotto_blocco ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE lotto_blocco FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON lotto_blocco
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON lotto_blocco AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON lotto_blocco TO app_user;
