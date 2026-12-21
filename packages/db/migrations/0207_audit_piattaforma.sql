-- F-352: terzo attore nel registro delle attività dell'azienda, `piattaforma` (noi). Scrive solo
-- il CRM interno, e solo quando cambia stato, piano o funzioni incluse (docs/12-crm.md §5). Il
-- vincolo tiene fuori dati dell'operatore: niente utente, indirizzo o browser.
ALTER TABLE "audit_log" DROP CONSTRAINT "audit_log_attore";
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_attore" CHECK (("audit_log"."attore" = 'utente' AND "audit_log"."utente_id" IS NOT NULL) OR ("audit_log"."attore" = 'sistema' AND "audit_log"."utente_id" IS NULL) OR ("audit_log"."attore" = 'piattaforma' AND "audit_log"."utente_id" IS NULL AND "audit_log"."azione" IN ('cambia_stato', 'cambia_piano', 'cambia_eccezioni') AND "audit_log"."entita_tipo" = 'azienda' AND "audit_log"."entita_id" IS NOT NULL AND "audit_log"."entita_id" = "audit_log"."tenant_id" AND "audit_log"."sede_id" IS NULL AND "audit_log"."dispositivo_id" IS NULL AND "audit_log"."motivo" IS NOT NULL AND "audit_log"."ip" IS NULL AND "audit_log"."user_agent" IS NULL));
--> statement-breakpoint

-- Uguale alla versione in vigore (0013), con un solo controllo in più prima del lock.
-- `audit_hash` non cambia: le catene esistenti restano valide.
CREATE OR REPLACE FUNCTION audit_log_catena() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
  DECLARE
    v_progressivo bigint;
    v_hash text;
  BEGIN
    IF NEW.tenant_id IS DISTINCT FROM app_tenant_id() THEN
      RAISE EXCEPTION 'audit_log: tenant_id diverso dal tenant del contesto'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.attore = 'sistema'
       AND app_user_id() IS DISTINCT FROM '00000000-0000-0000-0000-000000000000'::uuid THEN
      RAISE EXCEPTION 'audit_log: attore sistema consentito solo nel contesto di sistema'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    -- CRM: l'attore `piattaforma` è riservato alla connessione del CRM, e quella connessione
    -- non può scrivere nessun altro attore. Conta il ruolo con cui è aperta la connessione
    -- (session_user), che né app_user né un valore di sessione possono cambiare.
    IF (NEW.attore = 'piattaforma') IS DISTINCT FROM (session_user = 'crm_app') THEN
      RAISE EXCEPTION 'audit_log: attore piattaforma riservato al CRM'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('audit_log:' || NEW.tenant_id::text, 0));
    SELECT c.progressivo, c.hash INTO v_progressivo, v_hash
      FROM audit_catena c WHERE c.tenant_id = NEW.tenant_id;
    NEW.il := now();
    NEW.progressivo := coalesce(v_progressivo, 0) + 1;
    NEW.hash_prec := v_hash;
    NEW.hash := audit_hash(NEW);
    INSERT INTO audit_catena (tenant_id, progressivo, hash)
      VALUES (NEW.tenant_id, NEW.progressivo, NEW.hash)
      ON CONFLICT (tenant_id)
      DO UPDATE SET progressivo = EXCLUDED.progressivo, hash = EXCLUDED.hash;
    RETURN NEW;
  END
  $$;
