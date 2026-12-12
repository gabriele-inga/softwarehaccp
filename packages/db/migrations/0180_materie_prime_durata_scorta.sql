ALTER TABLE "materia_prima" ADD COLUMN "durata_giorni" integer;--> statement-breakpoint
ALTER TABLE "materia_prima" ADD COLUMN "scorta_minima" numeric(12, 3);--> statement-breakpoint
ALTER TABLE "materia_prima" ADD CONSTRAINT "materia_prima_durata" CHECK ("materia_prima"."durata_giorni" IS NULL OR "materia_prima"."durata_giorni" BETWEEN 1 AND 3650);--> statement-breakpoint
ALTER TABLE "materia_prima" ADD CONSTRAINT "materia_prima_scorta" CHECK ("materia_prima"."scorta_minima" IS NULL OR "materia_prima"."scorta_minima" >= 0);