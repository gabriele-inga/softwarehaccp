CREATE TABLE "verbale_visita" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"data_visita" date NOT NULL,
	"presenti" text,
	"punti_verificati" text,
	"rilievi" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"azioni" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"note" text,
	"stato" text DEFAULT 'bozza' NOT NULL,
	"redatto_da" uuid NOT NULL,
	"chiuso_il" timestamp with time zone,
	"chiuso_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verbale_visita_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "verbale_visita_stato" CHECK ("verbale_visita"."stato" IN ('bozza', 'chiuso')),
	CONSTRAINT "verbale_visita_chiusura" CHECK (("verbale_visita"."stato" = 'chiuso') = ("verbale_visita"."chiuso_il" IS NOT NULL AND "verbale_visita"."chiuso_da" IS NOT NULL)),
	CONSTRAINT "verbale_visita_elenchi" CHECK (jsonb_typeof("verbale_visita"."rilievi") = 'array' AND jsonb_typeof("verbale_visita"."azioni") = 'array')
);
--> statement-breakpoint
ALTER TABLE "verbale_visita" ADD CONSTRAINT "verbale_visita_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verbale_visita" ADD CONSTRAINT "verbale_visita_redatto_da_utente_id_fk" FOREIGN KEY ("redatto_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verbale_visita" ADD CONSTRAINT "verbale_visita_chiuso_da_utente_id_fk" FOREIGN KEY ("chiuso_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verbale_visita" ADD CONSTRAINT "verbale_visita_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verbale_visita_sede_idx" ON "verbale_visita" USING btree ("tenant_id","sede_id","data_visita");