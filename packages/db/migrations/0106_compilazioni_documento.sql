CREATE TABLE "compilazione_documento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"modello_id" text NOT NULL,
	"titolo" text NOT NULL,
	"sezioni" jsonb NOT NULL,
	"valori" jsonb NOT NULL,
	"compilato_da" uuid NOT NULL,
	"compilato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"export_id" uuid,
	CONSTRAINT "compilazione_documento_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "compilazione_documento" ADD CONSTRAINT "compilazione_documento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compilazione_documento" ADD CONSTRAINT "compilazione_documento_compilato_da_utente_id_fk" FOREIGN KEY ("compilato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compilazione_documento" ADD CONSTRAINT "compilazione_documento_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "compilazione_documento_modello_idx" ON "compilazione_documento" USING btree ("tenant_id","modello_id","compilato_il");