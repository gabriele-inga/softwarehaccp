CREATE TABLE "fornitore" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ragione_sociale" text NOT NULL,
	"partita_iva" text,
	"categorie" text[] DEFAULT '{}'::text[] NOT NULL,
	"contatti" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"note" text,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fornitore_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "fornitore" ADD CONSTRAINT "fornitore_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fornitore_nome_idx" ON "fornitore" USING btree ("tenant_id","ragione_sociale");