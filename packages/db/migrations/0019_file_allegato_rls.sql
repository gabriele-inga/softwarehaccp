-- F-012: file e allegati. Isolamento per tenant; i file di una sede sono visibili solo a chi
-- ha quella sede nell'ambito (i file aziendali, senza sede, a tutto il tenant). Un allegato è
-- visibile solo se lo è il suo file (la sottoquery passa dalla RLS di `file`).
ALTER TABLE file ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE file FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON file
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON file AS RESTRICTIVE
  USING (sede_id IS NULL OR app_sede_consentita(sede_id))
  WITH CHECK (sede_id IS NULL OR app_sede_consentita(sede_id));
--> statement-breakpoint
ALTER TABLE allegato ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE allegato FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON allegato
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY file_visibile ON allegato AS RESTRICTIVE
  USING (EXISTS (SELECT 1 FROM file f WHERE f.id = allegato.file_id))
  WITH CHECK (EXISTS (SELECT 1 FROM file f WHERE f.id = allegato.file_id));
--> statement-breakpoint
-- DELETE su `file` solo per i caricamenti non confermati o rifiutati (l'applicazione non
-- elimina file confermati: si scollegano gli allegati).
GRANT SELECT, INSERT, UPDATE, DELETE ON file TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON allegato TO app_user;
