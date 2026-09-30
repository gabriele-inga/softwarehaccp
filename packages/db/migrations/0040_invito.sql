CREATE TABLE "invito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"email" "citext" NOT NULL,
	"ruolo" "ruolo_membership" NOT NULL,
	"tutte_le_sedi" boolean DEFAULT false NOT NULL,
	"sedi" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"token_hash" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"invitato_da" uuid NOT NULL,
	"accettato_il" timestamp with time zone,
	"accettato_da" uuid,
	"revocato_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invito_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invito_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "invito" ADD CONSTRAINT "invito_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invito" ADD CONSTRAINT "invito_invitato_da_utente_id_fk" FOREIGN KEY ("invitato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invito" ADD CONSTRAINT "invito_accettato_da_utente_id_fk" FOREIGN KEY ("accettato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invito_tenant_email_idx" ON "invito" USING btree ("tenant_id","email");