CREATE TABLE "procedura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"modello_codice" text,
	"modello_versione" text,
	"titolo" text NOT NULL,
	"tipologie" text[] DEFAULT '{}'::text[] NOT NULL,
	"sezioni" jsonb NOT NULL,
	"sezioni_piano" text[] DEFAULT '{}'::text[] NOT NULL,
	"modelli_registro" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"punti_controllo" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"stato" text DEFAULT 'bozza' NOT NULL,
	"archiviata" boolean DEFAULT false NOT NULL,
	"creata_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedura_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "procedura_stato" CHECK ("procedura"."stato" IN ('bozza', 'approvata'))
);
--> statement-breakpoint
CREATE TABLE "procedura_versione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"procedura_id" uuid NOT NULL,
	"sede_id" uuid,
	"numero" integer NOT NULL,
	"contenuto" jsonb NOT NULL,
	"firma_id" uuid NOT NULL,
	"approvata_da" uuid NOT NULL,
	"approvata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "procedura_versione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "procedura_versione_numero_key" UNIQUE("procedura_id","numero"),
	CONSTRAINT "procedura_versione_numero_positivo" CHECK ("procedura_versione"."numero" > 0)
);
--> statement-breakpoint
ALTER TABLE "procedura" ADD CONSTRAINT "procedura_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procedura" ADD CONSTRAINT "procedura_creata_da_utente_id_fk" FOREIGN KEY ("creata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procedura" ADD CONSTRAINT "procedura_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procedura_versione" ADD CONSTRAINT "procedura_versione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procedura_versione" ADD CONSTRAINT "procedura_versione_approvata_da_utente_id_fk" FOREIGN KEY ("approvata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procedura_versione" ADD CONSTRAINT "procedura_versione_procedura_fk" FOREIGN KEY ("tenant_id","procedura_id") REFERENCES "public"."procedura"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "procedura_versione" ADD CONSTRAINT "procedura_versione_firma_fk" FOREIGN KEY ("tenant_id","firma_id") REFERENCES "public"."firma"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "procedura_tenant_sede_idx" ON "procedura" USING btree ("tenant_id","sede_id");