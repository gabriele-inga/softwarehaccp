CREATE TABLE "notifica" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"utente_id" uuid NOT NULL,
	"sede_id" uuid,
	"evento" text NOT NULL,
	"titolo" text NOT NULL,
	"corpo" text,
	"link" text NOT NULL,
	"chiave_dedup" text NOT NULL,
	"letta_il" timestamp with time zone,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifica_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "notifica_utente_chiave_key" UNIQUE("utente_id","chiave_dedup")
);
--> statement-breakpoint
CREATE TABLE "notifica_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"evento" text NOT NULL,
	"chiave" text NOT NULL,
	"titolo" text NOT NULL,
	"corpo" text,
	"link" text NOT NULL,
	"destinatari" jsonb NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"elaborata_il" timestamp with time zone,
	CONSTRAINT "notifica_outbox_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "notifica" ADD CONSTRAINT "notifica_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifica" ADD CONSTRAINT "notifica_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifica_outbox" ADD CONSTRAINT "notifica_outbox_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifica_utente_idx" ON "notifica" USING btree ("tenant_id","utente_id","creata_il");--> statement-breakpoint
CREATE INDEX "notifica_outbox_da_elaborare_idx" ON "notifica_outbox" USING btree ("tenant_id","creata_il") WHERE elaborata_il IS NULL;