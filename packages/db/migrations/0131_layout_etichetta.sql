CREATE TABLE "layout_etichetta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ordine" text[] NOT NULL,
	"scala" integer NOT NULL,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "layout_etichetta_tenant_key" UNIQUE("tenant_id"),
	CONSTRAINT "layout_etichetta_scala" CHECK ("layout_etichetta"."scala" BETWEEN 100 AND 200)
);
--> statement-breakpoint
ALTER TABLE "layout_etichetta" ADD CONSTRAINT "layout_etichetta_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layout_etichetta" ADD CONSTRAINT "layout_etichetta_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;