-- F-226: planimetria del locale con attrezzature, punti e flussi. Una per locale: si aggiorna
-- (anche svuotandola), mai cancellata da app_user.
ALTER TABLE planimetria_locale ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE planimetria_locale FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON planimetria_locale
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON planimetria_locale AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON planimetria_locale TO app_user;
