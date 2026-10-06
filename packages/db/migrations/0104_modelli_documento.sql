CREATE TABLE "modello_documento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"titolo" text NOT NULL,
	"descrizione" text,
	"categoria_id" uuid,
	"sezioni" jsonb NOT NULL,
	"da_modello" text,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "modello_documento_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "modello_documento" ADD CONSTRAINT "modello_documento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modello_documento" ADD CONSTRAINT "modello_documento_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modello_documento" ADD CONSTRAINT "modello_documento_categoria_fk" FOREIGN KEY ("tenant_id","categoria_id") REFERENCES "public"."categoria_documento"("tenant_id","id") ON DELETE no action ON UPDATE no action;