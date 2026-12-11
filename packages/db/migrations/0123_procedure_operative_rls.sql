-- F-231: procedure operative dell'azienda e loro versioni approvate.
-- procedura: sede nulla = procedura aziendale (visibile a chi ha `piano` in lettura su almeno una
-- sede, come i documenti aziendali); si aggiorna e si archivia, mai cancellata da app_user.
-- procedura_versione: versioni approvate con firma, in sola aggiunta (sede copiata dalla procedura).
ALTER TABLE procedura ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE procedura FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON procedura
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON procedura AS RESTRICTIVE
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON procedura TO app_user;
--> statement-breakpoint
ALTER TABLE procedura_versione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE procedura_versione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON procedura_versione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON procedura_versione AS RESTRICTIVE
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON procedura_versione TO app_user;
