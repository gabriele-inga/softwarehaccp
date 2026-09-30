CREATE TABLE "categoria_documento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"richiede_approvazione" boolean DEFAULT false NOT NULL,
	"preavviso_scadenza_giorni" integer,
	"visibile_dipendenti" boolean DEFAULT false NOT NULL,
	"attiva" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categoria_documento_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "categoria_documento_preavviso" CHECK ("categoria_documento"."preavviso_scadenza_giorni" IS NULL OR "categoria_documento"."preavviso_scadenza_giorni" BETWEEN 1 AND 365)
);
--> statement-breakpoint
CREATE TABLE "documento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"categoria_id" uuid NOT NULL,
	"titolo" text NOT NULL,
	"descrizione" text,
	"scadenza" date,
	"versione_corrente_id" uuid,
	"stato" text DEFAULT 'attivo' NOT NULL,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documento_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "documento_stato" CHECK ("documento"."stato" IN ('attivo', 'archiviato'))
);
--> statement-breakpoint
CREATE TABLE "documento_versione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"documento_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"file_id" uuid NOT NULL,
	"note" text,
	"caricata_da" uuid NOT NULL,
	"caricata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"stato" text NOT NULL,
	"approvata_da" uuid,
	"approvata_il" timestamp with time zone,
	"nota_rifiuto" text,
	"firma_id" uuid,
	CONSTRAINT "documento_versione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "documento_versione_numero_key" UNIQUE("documento_id","numero"),
	CONSTRAINT "documento_versione_stato" CHECK ("documento_versione"."stato" IN ('bozza', 'approvata', 'rifiutata'))
);
--> statement-breakpoint
ALTER TABLE "categoria_documento" ADD CONSTRAINT "categoria_documento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento" ADD CONSTRAINT "documento_categoria_fk" FOREIGN KEY ("tenant_id","categoria_id") REFERENCES "public"."categoria_documento"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_versione" ADD CONSTRAINT "documento_versione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_versione" ADD CONSTRAINT "documento_versione_caricata_da_utente_id_fk" FOREIGN KEY ("caricata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_versione" ADD CONSTRAINT "documento_versione_approvata_da_utente_id_fk" FOREIGN KEY ("approvata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_versione" ADD CONSTRAINT "documento_versione_documento_fk" FOREIGN KEY ("tenant_id","documento_id") REFERENCES "public"."documento"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_versione" ADD CONSTRAINT "documento_versione_file_fk" FOREIGN KEY ("tenant_id","file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "documento_scadenza_idx" ON "documento" USING btree ("tenant_id","scadenza");