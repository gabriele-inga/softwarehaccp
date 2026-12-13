-- F-207: parametri del food cost dei prodotti (aziendali: si scrivono e si cambiano) e costo
-- d'acquisto dei lotti ricevuti (per sede; si scrive all'arrivo e si corregge).
ALTER TABLE food_cost_prodotto ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE food_cost_prodotto FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON food_cost_prodotto
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON food_cost_prodotto TO app_user;
--> statement-breakpoint
ALTER TABLE lotto_costo ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE lotto_costo FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON lotto_costo
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON lotto_costo AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON lotto_costo TO app_user;
