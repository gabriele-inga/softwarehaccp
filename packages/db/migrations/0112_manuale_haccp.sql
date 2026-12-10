CREATE TABLE "manuale_haccp" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"documento_id" uuid NOT NULL,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "manuale_haccp_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "manuale_haccp_sede_key" UNIQUE("tenant_id","sede_id")
);
--> statement-breakpoint
ALTER TABLE "manuale_haccp" ADD CONSTRAINT "manuale_haccp_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manuale_haccp" ADD CONSTRAINT "manuale_haccp_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manuale_haccp" ADD CONSTRAINT "manuale_haccp_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manuale_haccp" ADD CONSTRAINT "manuale_haccp_documento_fk" FOREIGN KEY ("tenant_id","documento_id") REFERENCES "public"."documento"("tenant_id","id") ON DELETE no action ON UPDATE no action;