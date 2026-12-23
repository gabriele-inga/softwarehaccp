-- F-436: RLS su verbale_visita (tenant + sede) e chiusura definitiva. Mai cancellato da app_user:
-- il verbale resta all'azienda anche quando il consulente non ne fa più parte.
ALTER TABLE verbale_visita ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE verbale_visita FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON verbale_visita
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON verbale_visita AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON verbale_visita TO app_user;
--> statement-breakpoint
-- Un verbale chiuso non si cambia più: resta modificabile solo `fattaIl` delle azioni concordate
-- (l'azione fatta dopo la visita), e `aggiornato_il`. Vale per chiunque, anche fuori dall'api.
CREATE OR REPLACE FUNCTION verbale_visita_chiuso() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.stato = 'chiuso' THEN
    IF (to_jsonb(NEW) - 'azioni' - 'aggiornato_il') IS DISTINCT FROM
         (to_jsonb(OLD) - 'azioni' - 'aggiornato_il')
       OR (SELECT coalesce(jsonb_agg(a - 'fattaIl' ORDER BY n), '[]'::jsonb)
             FROM jsonb_array_elements(NEW.azioni) WITH ORDINALITY AS x(a, n))
          IS DISTINCT FROM
          (SELECT coalesce(jsonb_agg(a - 'fattaIl' ORDER BY n), '[]'::jsonb)
             FROM jsonb_array_elements(OLD.azioni) WITH ORDINALITY AS x(a, n))
    THEN
      RAISE EXCEPTION 'verbale_visita: il verbale chiuso non si modifica'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER verbale_visita_chiuso BEFORE UPDATE ON verbale_visita
  FOR EACH ROW EXECUTE FUNCTION verbale_visita_chiuso();
