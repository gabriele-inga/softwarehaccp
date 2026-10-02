CREATE TABLE "regola_notifica" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"evento" text NOT NULL,
	"ruoli" text[] DEFAULT '{}'::text[] NOT NULL,
	"utenti" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"canali" text[] DEFAULT '{in_app}'::text[] NOT NULL,
	"anticipo_minuti" integer,
	"attiva" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "regola_notifica_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "regola_notifica_evento_key" UNIQUE NULLS NOT DISTINCT("tenant_id","sede_id","evento"),
	CONSTRAINT "regola_notifica_anticipo" CHECK ("regola_notifica"."anticipo_minuti" IS NULL OR "regola_notifica"."anticipo_minuti" BETWEEN 0 AND 525600)
);
--> statement-breakpoint
ALTER TABLE "regola_notifica" ADD CONSTRAINT "regola_notifica_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "regola_notifica" ADD CONSTRAINT "regola_notifica_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;