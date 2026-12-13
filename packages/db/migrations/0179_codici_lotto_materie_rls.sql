-- F-240: codici delle materie prime (aziendali, come codice_prodotto: si assegnano, cambiano e
-- tolgono) e codici lotto interni dei lotti ricevuti (per sede, solo aggiunte: il codice interno
-- non cambia e non si cancella).
ALTER TABLE codice_materia_prima ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE codice_materia_prima FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON codice_materia_prima
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON codice_materia_prima TO app_user;
--> statement-breakpoint
ALTER TABLE lotto_interno ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE lotto_interno FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON lotto_interno
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON lotto_interno AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON lotto_interno TO app_user;
