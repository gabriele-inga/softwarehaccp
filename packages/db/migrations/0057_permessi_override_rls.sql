-- F-021: override dei permessi. Si gestiscono nel tenant; in più, in sola lettura, l'utente legge
-- i propri (risoluzione del contesto di /t/:tenantId con withUtente, come membership_sede).
ALTER TABLE permesso_override ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE permesso_override FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON permesso_override
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY permesso_override_propri ON permesso_override FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM membership m
      WHERE m.id = permesso_override.membership_id AND m.utente_id = app_user_id()
    )
  );
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON permesso_override TO app_user;
