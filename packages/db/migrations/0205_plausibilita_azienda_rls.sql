-- F-407: RLS su intervallo_plausibilita (configurazione aziendale, nessun sede_id). La riga non
-- si cancella: «torna al valore di esempio» salva min e max vuoti (prima/dopo nell'audit log).
ALTER TABLE intervallo_plausibilita ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE intervallo_plausibilita FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON intervallo_plausibilita
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON intervallo_plausibilita TO app_user;
