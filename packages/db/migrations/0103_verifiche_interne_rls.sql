-- F-098: checklist degli audit interni (aziendali) e audit interni (per sede).
ALTER TABLE checklist_verifica ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE checklist_verifica FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON checklist_verifica
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON checklist_verifica TO app_user;
--> statement-breakpoint
ALTER TABLE verifica_interna ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE verifica_interna FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON verifica_interna
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON verifica_interna AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON verifica_interna TO app_user;
