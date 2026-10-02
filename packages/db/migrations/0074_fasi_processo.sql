CREATE TABLE "fase_processo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"versione_id" uuid NOT NULL,
	"codice" text,
	"nome" text NOT NULL,
	"descrizione" text,
	"ordine" integer DEFAULT 0 NOT NULL,
	"fasi_precedenti" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fase_processo_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "piano_versione" ADD COLUMN "diagramma_file_id" uuid;--> statement-breakpoint
ALTER TABLE "fase_processo" ADD CONSTRAINT "fase_processo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fase_processo" ADD CONSTRAINT "fase_processo_versione_fk" FOREIGN KEY ("tenant_id","versione_id") REFERENCES "public"."piano_versione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fase_processo_ordine_idx" ON "fase_processo" USING btree ("versione_id","ordine");