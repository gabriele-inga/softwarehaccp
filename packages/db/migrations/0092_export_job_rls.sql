-- F-076: esportazioni. Tenant + sede (se presente); ognuno vede solo le proprie, il worker
-- (contesto di sistema) tutte quelle del tenant.
ALTER TABLE export_job ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE export_job FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON export_job
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON export_job AS RESTRICTIVE
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
CREATE POLICY solo_proprie ON export_job AS RESTRICTIVE
  USING (
    richiesto_da = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  )
  WITH CHECK (
    richiesto_da = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  );
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON export_job TO app_user;
