-- Isolamento multi-tenant (docs/04 "Strategia multi-tenant", docs/05 "Isolamento tenant").
-- Eseguita come app_owner (proprietario delle tabelle). I ruoli app_owner/app_user sono
-- creati dagli script db:reset/db:migrate perché sono oggetti del cluster, non del database.

-- Contesto impostato da withTenant()/withUtente() con set_config(..., true) (vale solo nella
-- transazione). Contesto assente o vuoto ⇒ NULL ⇒ nessuna riga visibile (fail-closed).
CREATE FUNCTION app_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE FUNCTION app_user_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
--> statement-breakpoint
-- `app.sedi` = '*' (tutte le sedi del tenant) oppure elenco di uuid separati da virgola.
CREATE FUNCTION app_sede_consentita(p_sede_id uuid) RETURNS boolean
  LANGUAGE sql STABLE
  AS $$
    SELECT CASE
      WHEN p_sede_id IS NULL THEN false
      WHEN coalesce(current_setting('app.sedi', true), '') = '' THEN false
      WHEN current_setting('app.sedi', true) = '*' THEN true
      ELSE p_sede_id = ANY (string_to_array(current_setting('app.sedi', true), ',')::uuid[])
    END
  $$;
--> statement-breakpoint

-- tenant: visibile e modificabile solo il tenant del contesto (anche in creazione:
-- chi registra un'azienda imposta prima app.tenant_id con l'id generato dall'applicazione).
ALTER TABLE tenant ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE tenant FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON tenant
  USING (id = app_tenant_id())
  WITH CHECK (id = app_tenant_id());
--> statement-breakpoint

-- sede: tenant + ambito sede (la riga è la sede stessa).
ALTER TABLE sede ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE sede FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON sede
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON sede AS RESTRICTIVE
  USING (app_sede_consentita(id))
  WITH CHECK (app_sede_consentita(id));
--> statement-breakpoint

-- membership: righe del tenant corrente; in più, in sola lettura, le membership dell'utente
-- del contesto in tutti i tenant (serve a risolvere /t/:tenantId e l'elenco delle aziende).
ALTER TABLE membership ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE membership FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON membership
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY membership_propria ON membership FOR SELECT
  USING (utente_id = app_user_id());
--> statement-breakpoint

ALTER TABLE membership_sede ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE membership_sede FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON membership_sede
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint

-- GRANT minimi ad app_user. Nessun DELETE sulle anagrafiche (si archivia / si cambia stato);
-- le assegnazioni membership_sede invece si rimuovono.
GRANT SELECT, INSERT, UPDATE ON tenant, sede, utente, membership TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON membership_sede TO app_user;
