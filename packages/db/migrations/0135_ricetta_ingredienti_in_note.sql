-- F-315: prima di togliere ricetta.ingredienti (uuid[], F-142), le ricette senza composizione
-- (F-300) conservano nelle note i nomi delle materie prime indicate, senza inventare quantità.
-- Senza composizione gli allergeni restano «da verificare» (completo = false, F-303).
-- FORCE RLS vale anche per il proprietario: si sospende solo per l'UPDATE (come 0020).
ALTER TABLE "ricetta" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ricetta_ingrediente" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "materia_prima" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
UPDATE "ricetta" AS r
SET "note" = left(
  concat_ws(
    E'\n',
    nullif(r."note", ''),
    'Ingredienti indicati prima della composizione (senza quantità): ' || (
      SELECT string_agg(m."nome", ', ' ORDER BY u.ord)
      FROM unnest(r."ingredienti") WITH ORDINALITY AS u(id, ord)
      JOIN "materia_prima" AS m ON m."id" = u.id AND m."tenant_id" = r."tenant_id"
    )
  ),
  500
)
WHERE cardinality(r."ingredienti") > 0
  AND NOT EXISTS (SELECT 1 FROM "ricetta_ingrediente" AS ri WHERE ri."ricetta_id" = r."id");--> statement-breakpoint
ALTER TABLE "materia_prima" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ricetta_ingrediente" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ricetta" FORCE ROW LEVEL SECURITY;
