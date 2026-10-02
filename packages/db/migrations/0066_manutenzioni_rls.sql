-- F-048: piani di manutenzione (si disattivano) e interventi (registro: solo inserimento).
ALTER TABLE manutenzione_piano ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE manutenzione_piano FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON manutenzione_piano
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON manutenzione_piano AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON manutenzione_piano TO app_user;
--> statement-breakpoint
ALTER TABLE manutenzione_intervento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE manutenzione_intervento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON manutenzione_intervento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON manutenzione_intervento AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON manutenzione_intervento TO app_user;
