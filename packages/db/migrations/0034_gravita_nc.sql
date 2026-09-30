CREATE TABLE "gravita_nc" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"ordine" integer NOT NULL,
	"colore" text NOT NULL,
	"attiva" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gravita_nc_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "gravita_nc_colore" CHECK ("gravita_nc"."colore" IN ('giallo', 'rosso'))
);
--> statement-breakpoint
ALTER TABLE "gravita_nc" ADD CONSTRAINT "gravita_nc_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gravita_nc_tenant_idx" ON "gravita_nc" USING btree ("tenant_id","ordine");--> statement-breakpoint
ALTER TABLE "punto_controllo" ADD CONSTRAINT "punto_controllo_gravita_fk" FOREIGN KEY ("tenant_id","gravita_nc_id") REFERENCES "public"."gravita_nc"("tenant_id","id") ON DELETE no action ON UPDATE no action;