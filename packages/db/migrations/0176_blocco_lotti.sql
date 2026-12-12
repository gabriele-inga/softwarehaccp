CREATE TABLE "lotto_blocco" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"lotto_id" uuid NOT NULL,
	"motivo" text NOT NULL,
	"bloccato_da" uuid NOT NULL,
	"bloccato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lotto_blocco_lotto_key" UNIQUE("tenant_id","lotto_id"),
	CONSTRAINT "lotto_blocco_motivo" CHECK (char_length("lotto_blocco"."motivo") BETWEEN 1 AND 500)
);
--> statement-breakpoint
ALTER TABLE "lotto_blocco" ADD CONSTRAINT "lotto_blocco_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_blocco" ADD CONSTRAINT "lotto_blocco_bloccato_da_utente_id_fk" FOREIGN KEY ("bloccato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_blocco" ADD CONSTRAINT "lotto_blocco_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lotto_blocco" ADD CONSTRAINT "lotto_blocco_lotto_fk" FOREIGN KEY ("tenant_id","lotto_id") REFERENCES "public"."lotto"("tenant_id","id") ON DELETE no action ON UPDATE no action;