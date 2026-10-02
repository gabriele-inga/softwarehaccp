CREATE TABLE "ddt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"fornitore_id" uuid,
	"numero" text NOT NULL,
	"data" date NOT NULL,
	"registrazione_id" uuid,
	"pagine" uuid[] NOT NULL,
	"note" text,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ddt_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "ddt_pagine" CHECK (cardinality("ddt"."pagine") BETWEEN 1 AND 20)
);
--> statement-breakpoint
ALTER TABLE "ddt" ADD CONSTRAINT "ddt_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ddt" ADD CONSTRAINT "ddt_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ddt" ADD CONSTRAINT "ddt_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ddt" ADD CONSTRAINT "ddt_fornitore_fk" FOREIGN KEY ("tenant_id","fornitore_id") REFERENCES "public"."fornitore"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ddt" ADD CONSTRAINT "ddt_registrazione_fk" FOREIGN KEY ("tenant_id","registrazione_id") REFERENCES "public"."registrazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ddt_sede_data_idx" ON "ddt" USING btree ("tenant_id","sede_id","data");