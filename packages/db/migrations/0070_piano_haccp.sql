CREATE TABLE "piano" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"titolo" text NOT NULL,
	"versione_corrente_id" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "piano_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "piano_sezione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"versione_id" uuid NOT NULL,
	"chiave" text NOT NULL,
	"titolo" text NOT NULL,
	"contenuto" text DEFAULT '' NOT NULL,
	"ordine" integer DEFAULT 0 NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "piano_sezione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "piano_sezione_chiave_key" UNIQUE("versione_id","chiave")
);
--> statement-breakpoint
CREATE TABLE "piano_versione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"piano_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"stato" text DEFAULT 'bozza' NOT NULL,
	"note_revisione" text,
	"snapshot" jsonb,
	"hash_snapshot" text,
	"inviata_il" timestamp with time zone,
	"approvata_il" timestamp with time zone,
	"approvata_da" uuid,
	"firma_id" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "piano_versione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "piano_versione_numero_key" UNIQUE("piano_id","numero"),
	CONSTRAINT "piano_versione_stato" CHECK ("piano_versione"."stato" IN ('bozza', 'in_approvazione', 'approvata', 'superata', 'rifiutata'))
);
--> statement-breakpoint
ALTER TABLE "piano" ADD CONSTRAINT "piano_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "piano" ADD CONSTRAINT "piano_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "piano_sezione" ADD CONSTRAINT "piano_sezione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "piano_sezione" ADD CONSTRAINT "piano_sezione_versione_fk" FOREIGN KEY ("tenant_id","versione_id") REFERENCES "public"."piano_versione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "piano_versione" ADD CONSTRAINT "piano_versione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "piano_versione" ADD CONSTRAINT "piano_versione_approvata_da_utente_id_fk" FOREIGN KEY ("approvata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "piano_versione" ADD CONSTRAINT "piano_versione_piano_fk" FOREIGN KEY ("tenant_id","piano_id") REFERENCES "public"."piano"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "piano_sezione_ordine_idx" ON "piano_sezione" USING btree ("versione_id","ordine");