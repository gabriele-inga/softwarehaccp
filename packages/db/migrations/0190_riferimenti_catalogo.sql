ALTER TABLE "riferimento_normativo" ADD COLUMN "verificato_il" date;--> statement-breakpoint
ALTER TABLE "riferimento_normativo" ADD COLUMN "codice_catalogo" text;--> statement-breakpoint
ALTER TABLE "riferimento_normativo" ADD CONSTRAINT "riferimento_normativo_catalogo_key" UNIQUE("tenant_id","codice_catalogo");