-- F-225 (corsia B): anagrafica aziendale dei prodotti di pulizia e sanificazione. Non si
-- cancellano (si disattivano): nessun DELETE per app_user.
ALTER TABLE prodotto_pulizia ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE prodotto_pulizia FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON prodotto_pulizia
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON prodotto_pulizia TO app_user;
