CREATE TABLE "checklist_verifica" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"descrizione" text,
	"voci" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"attiva" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checklist_verifica_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "checklist_verifica_nome_key" UNIQUE("tenant_id","nome")
);
--> statement-breakpoint
CREATE TABLE "verifica_interna" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"checklist_id" uuid NOT NULL,
	"titolo" text NOT NULL,
	"voci" jsonb NOT NULL,
	"pianificata_il" date NOT NULL,
	"stato" text DEFAULT 'pianificata' NOT NULL,
	"auditore" text,
	"esiti" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"note" text,
	"eseguita_il" timestamp with time zone,
	"completata_da" uuid,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verifica_interna_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "verifica_interna_stato" CHECK ("verifica_interna"."stato" IN ('pianificata', 'completata', 'annullata'))
);
--> statement-breakpoint
ALTER TABLE "checklist_verifica" ADD CONSTRAINT "checklist_verifica_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_interna" ADD CONSTRAINT "verifica_interna_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_interna" ADD CONSTRAINT "verifica_interna_completata_da_utente_id_fk" FOREIGN KEY ("completata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_interna" ADD CONSTRAINT "verifica_interna_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_interna" ADD CONSTRAINT "verifica_interna_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifica_interna" ADD CONSTRAINT "verifica_interna_checklist_fk" FOREIGN KEY ("tenant_id","checklist_id") REFERENCES "public"."checklist_verifica"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verifica_interna_sede_idx" ON "verifica_interna" USING btree ("tenant_id","sede_id","pianificata_il");