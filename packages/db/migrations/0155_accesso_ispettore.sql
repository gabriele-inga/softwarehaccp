CREATE TABLE "accesso_ispettore" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"sezioni" text[] NOT NULL,
	"dal" date NOT NULL,
	"al" date NOT NULL,
	"export_id" uuid,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"revocato_il" timestamp with time zone,
	"revocato_da" uuid,
	CONSTRAINT "accesso_ispettore_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "accesso_ispettore_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "accesso_ispettore_periodo" CHECK ("accesso_ispettore"."dal" <= "accesso_ispettore"."al")
);
--> statement-breakpoint
ALTER TABLE "accesso_ispettore" ADD CONSTRAINT "accesso_ispettore_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accesso_ispettore" ADD CONSTRAINT "accesso_ispettore_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accesso_ispettore" ADD CONSTRAINT "accesso_ispettore_revocato_da_utente_id_fk" FOREIGN KEY ("revocato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accesso_ispettore" ADD CONSTRAINT "accesso_ispettore_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accesso_ispettore" ADD CONSTRAINT "accesso_ispettore_export_fk" FOREIGN KEY ("tenant_id","export_id") REFERENCES "public"."export_job"("tenant_id","id") ON DELETE no action ON UPDATE no action;