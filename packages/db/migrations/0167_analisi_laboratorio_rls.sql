-- F-222: piano di campionamento della sede e registro degli esiti di laboratorio.
-- voce_campionamento: si aggiorna (dati, criteri, scadenze, riepilogo dell'ultimo esito) e si
-- disattiva, mai cancellata da app_user. esito_analisi: si inserisce; si aggiorna solo per
-- completare la valutazione di un esito "da valutare" o collegare la NC (controllo nell'api).
ALTER TABLE voce_campionamento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE voce_campionamento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON voce_campionamento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON voce_campionamento AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON voce_campionamento TO app_user;
--> statement-breakpoint
ALTER TABLE esito_analisi ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE esito_analisi FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON esito_analisi
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON esito_analisi AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON esito_analisi TO app_user;
