-- F-064: lo snapshot di una versione approvata (e il suo hash, la firma e l'approvazione) non
-- cambia più; da `approvata` si passa solo a `superata`.
CREATE FUNCTION piano_versione_immutabile() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.snapshot IS NOT NULL AND (
    NEW.snapshot IS DISTINCT FROM OLD.snapshot
    OR NEW.hash_snapshot IS DISTINCT FROM OLD.hash_snapshot
    OR NEW.firma_id IS DISTINCT FROM OLD.firma_id
    OR NEW.approvata_il IS DISTINCT FROM OLD.approvata_il
    OR NEW.approvata_da IS DISTINCT FROM OLD.approvata_da
  ) THEN
    RAISE EXCEPTION 'snapshot della versione approvata immutabile' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.stato = 'approvata' AND NEW.stato NOT IN ('approvata', 'superata') THEN
    RAISE EXCEPTION 'una versione approvata può solo essere superata' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.stato = 'superata' AND NEW.stato <> 'superata' THEN
    RAISE EXCEPTION 'una versione superata non cambia stato' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER piano_versione_immutabile BEFORE UPDATE ON piano_versione
  FOR EACH ROW EXECUTE FUNCTION piano_versione_immutabile();
