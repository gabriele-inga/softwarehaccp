CREATE TABLE "proposta_piano" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"piano_id" uuid NOT NULL,
	"evento" text NOT NULL,
	"entita_tipo" text NOT NULL,
	"entita_id" uuid NOT NULL,
	"descrizione" text NOT NULL,
	"sezioni" text[] DEFAULT '{}'::text[] NOT NULL,
	"stato" text DEFAULT 'aperta' NOT NULL,
	"versione_id" uuid,
	"gestita_il" timestamp with time zone,
	"gestita_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposta_piano_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "proposta_piano_stato" CHECK ("proposta_piano"."stato" IN ('aperta', 'accolta', 'ignorata'))
);
--> statement-breakpoint
ALTER TABLE "proposta_piano" ADD CONSTRAINT "proposta_piano_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposta_piano" ADD CONSTRAINT "proposta_piano_gestita_da_utente_id_fk" FOREIGN KEY ("gestita_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposta_piano" ADD CONSTRAINT "proposta_piano_piano_fk" FOREIGN KEY ("tenant_id","piano_id") REFERENCES "public"."piano"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proposta_piano_aperte_idx" ON "proposta_piano" USING btree ("tenant_id","piano_id","stato");