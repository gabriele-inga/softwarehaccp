-- F-320: menu per cartello e scheda allergeni (dato aziendale, senza sede: come `ricetta`).
-- `menu_allergeni`: SELECT/INSERT/UPDATE (mai cancellato, si disattiva; storia nell'audit).
-- `menu_allergeni_voce`: SELECT/INSERT/DELETE (le voci si riscrivono in blocco, come la
-- composizione delle ricette).
ALTER TABLE menu_allergeni ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE menu_allergeni FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON menu_allergeni
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON menu_allergeni TO app_user;
--> statement-breakpoint
ALTER TABLE menu_allergeni_voce ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE menu_allergeni_voce FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON menu_allergeni_voce
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON menu_allergeni_voce TO app_user;
