CREATE TABLE "account_auth" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"utente_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider" text NOT NULL,
	"password_hash" text,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_scade_il" timestamp with time zone,
	"refresh_token_scade_il" timestamp with time zone,
	"scope" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_auth_provider_account_id_key" UNIQUE("provider","account_id")
);
--> statement-breakpoint
CREATE TABLE "sessione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"utente_id" uuid NOT NULL,
	"token" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"ip" text,
	"user_agent" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessione_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "verifica_auth" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identificatore" text NOT NULL,
	"valore" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "utente" ADD COLUMN "immagine" text;--> statement-breakpoint
ALTER TABLE "account_auth" ADD CONSTRAINT "account_auth_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessione" ADD CONSTRAINT "sessione_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_auth_utente_id_idx" ON "account_auth" USING btree ("utente_id");--> statement-breakpoint
CREATE INDEX "sessione_utente_id_idx" ON "sessione" USING btree ("utente_id");--> statement-breakpoint
CREATE INDEX "verifica_auth_identificatore_idx" ON "verifica_auth" USING btree ("identificatore");