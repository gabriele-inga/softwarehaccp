-- F-146: giacenze etichettate (di sede, mai cancellate) e anticipo dell'avviso (aziendale).
-- Le preparazioni già etichettate entrano in giacenza con la scadenza dell'ultima etichetta;
-- quelle già scadute risultano avvisate, per non mandare una raffica di notifiche al rilascio
-- (restano nell'elenco, da chiudere a mano).
INSERT INTO giacenza_etichettata (
  tenant_id, sede_id, preparazione_id, scadenza, conservazione,
  avvisata_in_scadenza, avvisata_scaduta, creato_il, aggiornato_il
)
SELECT DISTINCT ON (e.tenant_id, e.preparazione_id)
  e.tenant_id, e.sede_id, e.preparazione_id, e.scadenza, e.conservazione,
  CASE WHEN e.scadenza < current_date THEN e.scadenza END,
  CASE WHEN e.scadenza < current_date THEN e.scadenza END,
  e.stampata_il, e.stampata_il
FROM etichetta_interna e
ORDER BY e.tenant_id, e.preparazione_id, e.stampata_il DESC;
--> statement-breakpoint
ALTER TABLE giacenza_etichettata ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE giacenza_etichettata FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON giacenza_etichettata
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON giacenza_etichettata AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON giacenza_etichettata TO app_user;
--> statement-breakpoint
ALTER TABLE impostazioni_giacenze ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE impostazioni_giacenze FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON impostazioni_giacenze
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON impostazioni_giacenze TO app_user;
