-- F-204: formato del codice lotto e progressivi (aziendali), codici prodotto (aziendali), lotti
-- di produzione e loro consumi (per sede). Il progressivo si incrementa con
-- INSERT … ON CONFLICT DO UPDATE (atomico). Un lotto di produzione si cancella (con i suoi
-- consumi, in cascata) solo se non è stato consumato altrove: lo garantisce la FK
-- `lotto_produzione_consumo_da_fk` (controllo anche nell'api). I consumi non si modificano.
ALTER TABLE formato_codice_lotto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE formato_codice_lotto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON formato_codice_lotto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON formato_codice_lotto TO app_user;
--> statement-breakpoint
ALTER TABLE contatore_codice_lotto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE contatore_codice_lotto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON contatore_codice_lotto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON contatore_codice_lotto TO app_user;
--> statement-breakpoint
ALTER TABLE codice_prodotto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE codice_prodotto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON codice_prodotto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON codice_prodotto TO app_user;
--> statement-breakpoint
ALTER TABLE lotto_produzione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE lotto_produzione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON lotto_produzione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON lotto_produzione AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON lotto_produzione TO app_user;
--> statement-breakpoint
ALTER TABLE lotto_produzione_consumo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE lotto_produzione_consumo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON lotto_produzione_consumo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON lotto_produzione_consumo AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON lotto_produzione_consumo TO app_user;
