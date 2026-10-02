ALTER TABLE "manutenzione_piano" ADD COLUMN "preavviso_giorni" integer;--> statement-breakpoint
ALTER TABLE "manutenzione_piano" ADD COLUMN "notificata_scadenza" date;--> statement-breakpoint
ALTER TABLE "manutenzione_piano" ADD CONSTRAINT "manutenzione_piano_preavviso" CHECK ("manutenzione_piano"."preavviso_giorni" IS NULL OR "manutenzione_piano"."preavviso_giorni" BETWEEN 1 AND 365);