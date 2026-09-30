CREATE TABLE "modello_registro" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"nome" text NOT NULL,
	"template" text,
	"versione_corrente" integer DEFAULT 1 NOT NULL,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "modello_registro_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
CREATE TABLE "modello_registro_versione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"modello_id" uuid NOT NULL,
	"versione" integer NOT NULL,
	"campi" jsonb NOT NULL,
	"creata_da" uuid,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "modello_registro_versione_key" UNIQUE("modello_id","versione"),
	CONSTRAINT "modello_registro_versione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "modello_registro_versione_positiva" CHECK ("modello_registro_versione"."versione" > 0)
);
--> statement-breakpoint
ALTER TABLE "modello_registro" ADD CONSTRAINT "modello_registro_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modello_registro_versione" ADD CONSTRAINT "modello_registro_versione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modello_registro_versione" ADD CONSTRAINT "modello_registro_versione_creata_da_utente_id_fk" FOREIGN KEY ("creata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modello_registro_versione" ADD CONSTRAINT "modello_registro_versione_modello_fk" FOREIGN KEY ("tenant_id","modello_id") REFERENCES "public"."modello_registro"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "modello_registro_tenant_idx" ON "modello_registro" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "modello_registro_versione_creata_da_idx" ON "modello_registro_versione" USING btree ("creata_da");