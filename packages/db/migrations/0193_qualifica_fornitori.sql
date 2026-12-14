CREATE TABLE "criterio_qualifica" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"descrizione" text,
	"tipo_risposta" text NOT NULL,
	"punteggio_max" integer,
	"categoria_documento_id" uuid,
	"obbligatorio" boolean DEFAULT false NOT NULL,
	"tipi_fornitore" text[] DEFAULT '{}'::text[] NOT NULL,
	"fonte" text,
	"esempio" boolean DEFAULT false NOT NULL,
	"attivo" boolean DEFAULT true NOT NULL,
	"ordine" integer DEFAULT 0 NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "criterio_qualifica_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "criterio_qualifica_tipo" CHECK ("criterio_qualifica"."tipo_risposta" IN ('si_no', 'punteggio', 'documento')),
	CONSTRAINT "criterio_qualifica_punteggio" CHECK (("criterio_qualifica"."tipo_risposta" = 'punteggio') = ("criterio_qualifica"."punteggio_max" IS NOT NULL) AND ("criterio_qualifica"."punteggio_max" IS NULL OR "criterio_qualifica"."punteggio_max" BETWEEN 1 AND 100)),
	CONSTRAINT "criterio_qualifica_documento" CHECK ("criterio_qualifica"."tipo_risposta" <> 'documento' OR "criterio_qualifica"."categoria_documento_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "qualifica_fornitori_config" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"attiva" boolean DEFAULT false NOT NULL,
	"tipi_fornitore" text[] DEFAULT '{}'::text[] NOT NULL,
	"con_riserva" boolean DEFAULT true NOT NULL,
	"azione_ricevimento" text DEFAULT 'avviso' NOT NULL,
	"soglia_nc_riesame" integer,
	"rivalutazione_intervallo" jsonb,
	"preavviso_rivalutazione_giorni" integer,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "qualifica_fornitori_config_azione" CHECK ("qualifica_fornitori_config"."azione_ricevimento" IN ('avviso', 'blocco')),
	CONSTRAINT "qualifica_fornitori_config_soglia" CHECK ("qualifica_fornitori_config"."soglia_nc_riesame" IS NULL OR "qualifica_fornitori_config"."soglia_nc_riesame" BETWEEN 1 AND 1000),
	CONSTRAINT "qualifica_fornitori_config_preavviso" CHECK ("qualifica_fornitori_config"."preavviso_rivalutazione_giorni" IS NULL OR "qualifica_fornitori_config"."preavviso_rivalutazione_giorni" BETWEEN 1 AND 365)
);
--> statement-breakpoint
CREATE TABLE "valutazione_fornitore" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"fornitore_id" uuid NOT NULL,
	"stato_precedente" text,
	"stato" text NOT NULL,
	"motivazione" text NOT NULL,
	"esiti" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"nc_periodo" integer,
	"prossima_rivalutazione_il" date,
	"valutato_da" uuid NOT NULL,
	"valutato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "valutazione_fornitore_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "valutazione_fornitore_stato" CHECK ("valutazione_fornitore"."stato" IN ('da_valutare', 'qualificato', 'qualificato_con_riserva', 'sospeso', 'non_qualificato')),
	CONSTRAINT "valutazione_fornitore_motivazione" CHECK (length(trim("valutazione_fornitore"."motivazione")) > 0)
);
--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" DROP CONSTRAINT "scadenza_avvisata_tipo";--> statement-breakpoint
ALTER TABLE "documento" ADD COLUMN "fornitore_id" uuid;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "tipo" text;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "indirizzo" text;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "stabilimento" text;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "numero_registrazione" text;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "numero_riconoscimento" text;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "numero_verificato_il" date;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "numero_verificato_dove" text;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "origine_animale" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "trasporto" text;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "temperatura_controllata" boolean;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "acquisto_occasionale" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "stato_qualifica" text;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "stato_qualifica_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fornitore" ADD COLUMN "prossima_rivalutazione_il" date;--> statement-breakpoint
ALTER TABLE "criterio_qualifica" ADD CONSTRAINT "criterio_qualifica_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "criterio_qualifica" ADD CONSTRAINT "criterio_qualifica_categoria_fk" FOREIGN KEY ("tenant_id","categoria_documento_id") REFERENCES "public"."categoria_documento"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qualifica_fornitori_config" ADD CONSTRAINT "qualifica_fornitori_config_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valutazione_fornitore" ADD CONSTRAINT "valutazione_fornitore_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valutazione_fornitore" ADD CONSTRAINT "valutazione_fornitore_valutato_da_utente_id_fk" FOREIGN KEY ("valutato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valutazione_fornitore" ADD CONSTRAINT "valutazione_fornitore_fornitore_fk" FOREIGN KEY ("tenant_id","fornitore_id") REFERENCES "public"."fornitore"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "valutazione_fornitore_idx" ON "valutazione_fornitore" USING btree ("tenant_id","fornitore_id","valutato_il");--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_fornitore_fk" FOREIGN KEY ("tenant_id","fornitore_id") REFERENCES "public"."fornitore"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "documento_fornitore_idx" ON "documento" USING btree ("tenant_id","fornitore_id");--> statement-breakpoint
ALTER TABLE "fornitore" ADD CONSTRAINT "fornitore_trasporto" CHECK ("fornitore"."trasporto" IS NULL OR "fornitore"."trasporto" IN ('proprio', 'vettore'));--> statement-breakpoint
ALTER TABLE "fornitore" ADD CONSTRAINT "fornitore_stato_qualifica" CHECK ("fornitore"."stato_qualifica" IS NULL OR "fornitore"."stato_qualifica" IN ('da_valutare', 'qualificato', 'qualificato_con_riserva', 'sospeso', 'non_qualificato'));--> statement-breakpoint
ALTER TABLE "scadenza_avvisata" ADD CONSTRAINT "scadenza_avvisata_tipo" CHECK ("scadenza_avvisata"."entita_tipo" IN ('documento', 'attestato_formazione', 'manutenzione_piano', 'strumento_misura', 'riesame_piano', 'voce_campionamento', 'fornitore_rivalutazione'));