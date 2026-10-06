ALTER TABLE "compilazione_documento" ADD COLUMN "archivia" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "compilazione_documento" ADD COLUMN "categoria_id" uuid;--> statement-breakpoint
ALTER TABLE "compilazione_documento" ADD COLUMN "documento_id" uuid;--> statement-breakpoint
CREATE INDEX "compilazione_documento_documento_idx" ON "compilazione_documento" USING btree ("tenant_id","documento_id");