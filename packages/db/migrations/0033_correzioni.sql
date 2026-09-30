ALTER TABLE "sede" ADD COLUMN "finestra_correzione_minuti" integer;--> statement-breakpoint
ALTER TABLE "registrazione" ADD CONSTRAINT "registrazione_sostituisce_unica" UNIQUE("sostituisce_id");--> statement-breakpoint
ALTER TABLE "registrazione" ADD CONSTRAINT "registrazione_correzione_motivata" CHECK ("registrazione"."sostituisce_id" IS NULL OR "registrazione"."motivo_correzione" IS NOT NULL);