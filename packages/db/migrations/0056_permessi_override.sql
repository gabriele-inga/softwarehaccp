CREATE TABLE "permesso_override" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"sede_id" uuid,
	"funzionalita" text NOT NULL,
	"livello" text NOT NULL,
	"approvazione" boolean DEFAULT false NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permesso_override_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "permesso_override_chiave" UNIQUE NULLS NOT DISTINCT("membership_id","sede_id","funzionalita"),
	CONSTRAINT "permesso_override_livello" CHECK ("permesso_override"."livello" IN ('nessuno', 'lettura', 'scrittura', 'gestione'))
);
--> statement-breakpoint
ALTER TABLE "permesso_override" ADD CONSTRAINT "permesso_override_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permesso_override" ADD CONSTRAINT "permesso_override_membership_fk" FOREIGN KEY ("tenant_id","membership_id") REFERENCES "public"."membership"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permesso_override" ADD CONSTRAINT "permesso_override_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;