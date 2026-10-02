CREATE TABLE "manutenzione_intervento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"attrezzatura_id" uuid NOT NULL,
	"piano_id" uuid,
	"tipo" text NOT NULL,
	"eseguito_il" date NOT NULL,
	"eseguito_da_testo" text NOT NULL,
	"esito" text NOT NULL,
	"note" text,
	"allegati" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"nc_id" uuid,
	"registrato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manutenzione_intervento_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "manutenzione_intervento_tipo" CHECK ("manutenzione_intervento"."tipo" IN ('programmata', 'straordinaria')),
	CONSTRAINT "manutenzione_intervento_esito" CHECK ("manutenzione_intervento"."esito" IN ('positivo', 'negativo')),
	CONSTRAINT "manutenzione_intervento_piano" CHECK (("manutenzione_intervento"."tipo" = 'programmata') = ("manutenzione_intervento"."piano_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "manutenzione_piano" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"attrezzatura_id" uuid NOT NULL,
	"descrizione" text NOT NULL,
	"frequenza" jsonb NOT NULL,
	"prossima_il" date NOT NULL,
	"fornitore_id" uuid,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manutenzione_piano_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "manutenzione_intervento" ADD CONSTRAINT "manutenzione_intervento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_intervento" ADD CONSTRAINT "manutenzione_intervento_registrato_da_utente_id_fk" FOREIGN KEY ("registrato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_intervento" ADD CONSTRAINT "manutenzione_intervento_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_intervento" ADD CONSTRAINT "manutenzione_intervento_attrezzatura_fk" FOREIGN KEY ("tenant_id","attrezzatura_id") REFERENCES "public"."attrezzatura"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_intervento" ADD CONSTRAINT "manutenzione_intervento_piano_fk" FOREIGN KEY ("tenant_id","piano_id") REFERENCES "public"."manutenzione_piano"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_intervento" ADD CONSTRAINT "manutenzione_intervento_nc_fk" FOREIGN KEY ("tenant_id","nc_id") REFERENCES "public"."non_conformita"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_piano" ADD CONSTRAINT "manutenzione_piano_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_piano" ADD CONSTRAINT "manutenzione_piano_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_piano" ADD CONSTRAINT "manutenzione_piano_attrezzatura_fk" FOREIGN KEY ("tenant_id","attrezzatura_id") REFERENCES "public"."attrezzatura"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manutenzione_piano" ADD CONSTRAINT "manutenzione_piano_fornitore_fk" FOREIGN KEY ("tenant_id","fornitore_id") REFERENCES "public"."fornitore"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "manutenzione_intervento_attrezzatura_idx" ON "manutenzione_intervento" USING btree ("tenant_id","attrezzatura_id","eseguito_il");--> statement-breakpoint
CREATE INDEX "manutenzione_piano_prossima_idx" ON "manutenzione_piano" USING btree ("tenant_id","prossima_il");