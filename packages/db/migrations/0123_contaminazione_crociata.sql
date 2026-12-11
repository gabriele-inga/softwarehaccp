CREATE TABLE "contaminazione_crociata" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"sorgente" text NOT NULL,
	"destinazione" text NOT NULL,
	"tipo" text NOT NULL,
	"allergeni" text[] DEFAULT '{}'::text[] NOT NULL,
	"categoria_pericolo" text NOT NULL,
	"misure" text[] DEFAULT '{}'::text[] NOT NULL,
	"descrizione_misure" text,
	"responsabile" text,
	"voce_pulizia_id" uuid,
	"attiva" boolean DEFAULT true NOT NULL,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contaminazione_crociata_tipo" CHECK ("contaminazione_crociata"."tipo" IN ('crudo_cotto', 'allergene', 'utensile', 'altro')),
	CONSTRAINT "contaminazione_crociata_categoria" CHECK ("contaminazione_crociata"."categoria_pericolo" IN ('biologico', 'chimico', 'fisico', 'allergene', 'altro')),
	CONSTRAINT "contaminazione_crociata_misure" CHECK ("contaminazione_crociata"."misure" <@ ARRAY['separazione_spaziale', 'separazione_temporale', 'utensili_dedicati', 'contenitori_dedicati', 'pulizia', 'altro']::text[])
);
--> statement-breakpoint
ALTER TABLE "contaminazione_crociata" ADD CONSTRAINT "contaminazione_crociata_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contaminazione_crociata" ADD CONSTRAINT "contaminazione_crociata_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contaminazione_crociata" ADD CONSTRAINT "contaminazione_crociata_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contaminazione_crociata" ADD CONSTRAINT "contaminazione_crociata_voce_pulizia_fk" FOREIGN KEY ("tenant_id","voce_pulizia_id") REFERENCES "public"."voce_piano_pulizie"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contaminazione_crociata_sede_idx" ON "contaminazione_crociata" USING btree ("tenant_id","sede_id");