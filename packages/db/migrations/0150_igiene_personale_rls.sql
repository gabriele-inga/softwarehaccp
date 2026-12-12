-- F-220 (corsia B): non disponibilità alla manipolazione (dato relativo alla salute) e
-- impostazioni di conservazione. RLS per tenant; l'accesso per ruolo (Amministratore,
-- Responsabile HACCP, l'addetto per sé) lo verifica l'api. DELETE: cancellazione a fine
-- conservazione (GDPR art. 5 par. 1 lett. e).
ALTER TABLE idoneita_manipolazione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE idoneita_manipolazione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON idoneita_manipolazione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON idoneita_manipolazione TO app_user;
--> statement-breakpoint
ALTER TABLE impostazioni_igiene_personale ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE impostazioni_igiene_personale FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON impostazioni_igiene_personale
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON impostazioni_igiene_personale TO app_user;
