-- F-030: registrazioni immutabili. app_user può solo inserire e leggere; un trigger rifiuta
-- UPDATE e DELETE (anche del proprietario) e un altro calcola l'hash del contenuto e fissa
-- l'orario di ricezione del server. Le correzioni sono nuove righe (F-031).
ALTER TABLE registrazione ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE registrazione FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON registrazione
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON registrazione AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON registrazione TO app_user;
--> statement-breakpoint
-- Contenuto canonico su cui si calcola l'hash (anche per le verifiche successive).
CREATE FUNCTION registrazione_contenuto(r registrazione) RETURNS text
  LANGUAGE sql IMMUTABLE
  AS $$
    SELECT jsonb_build_object(
      'id', r.id, 'tenant_id', r.tenant_id, 'sede_id', r.sede_id,
      'punto_controllo_id', r.punto_controllo_id, 'modello_id', r.modello_id,
      'modello_versione', r.modello_versione, 'controllo_atteso_id', r.controllo_atteso_id,
      'eseguita_il', to_char(r.eseguita_il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'ricevuta_il', to_char(r.ricevuta_il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'eseguita_da', r.eseguita_da, 'dispositivo_id', r.dispositivo_id, 'valori', r.valori,
      'esito', r.esito, 'campi_fuori_limite', to_jsonb(r.campi_fuori_limite),
      'azione_correttiva', r.azione_correttiva, 'note', r.note, 'tardiva', r.tardiva,
      'motivo_ritardo', r.motivo_ritardo, 'offline', r.offline, 'versione', r.versione,
      'sostituisce_id', r.sostituisce_id, 'motivo_correzione', r.motivo_correzione,
      'firma_id', r.firma_id
    )::text
  $$;
--> statement-breakpoint
CREATE FUNCTION registrazione_prima_di_inserire() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    NEW.ricevuta_il := now();
    NEW.hash := encode(sha256(convert_to(registrazione_contenuto(NEW), 'UTF8')), 'hex');
    RETURN NEW;
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER registrazione_hash BEFORE INSERT ON registrazione
  FOR EACH ROW EXECUTE FUNCTION registrazione_prima_di_inserire();
--> statement-breakpoint
CREATE FUNCTION registrazione_immutabile() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  BEGIN
    RAISE EXCEPTION 'le registrazioni non si modificano né si cancellano: si corregge con una nuova versione'
      USING ERRCODE = 'check_violation';
  END
  $$;
--> statement-breakpoint
CREATE TRIGGER registrazione_immutabile BEFORE UPDATE OR DELETE ON registrazione
  FOR EACH ROW EXECUTE FUNCTION registrazione_immutabile();
--> statement-breakpoint
-- Il controllo atteso eseguito punta alla sua registrazione (stesso tenant).
ALTER TABLE controllo_atteso ADD CONSTRAINT controllo_atteso_registrazione_fk
  FOREIGN KEY (tenant_id, registrazione_id) REFERENCES registrazione (tenant_id, id);
