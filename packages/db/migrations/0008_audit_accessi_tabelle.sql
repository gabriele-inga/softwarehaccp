CREATE TABLE "audit_accessi" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"progressivo" bigint NOT NULL,
	"il" timestamp with time zone DEFAULT now() NOT NULL,
	"utente_id" uuid,
	"azione" text NOT NULL,
	"email" "citext",
	"ip" text,
	"user_agent" text,
	"request_id" text,
	"hash_prec" text,
	"hash" text NOT NULL,
	CONSTRAINT "audit_accessi_progressivo_unique" UNIQUE("progressivo"),
	CONSTRAINT "audit_accessi_azione" CHECK ("audit_accessi"."azione" IN ('registrazione', 'login', 'login_fallito', 'logout')),
	CONSTRAINT "audit_accessi_email" CHECK ("audit_accessi"."email" IS NULL OR "audit_accessi"."azione" = 'login_fallito')
);
--> statement-breakpoint
CREATE TABLE "audit_accessi_testa" (
	"unica" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"progressivo" bigint NOT NULL,
	"hash" text NOT NULL,
	CONSTRAINT "audit_accessi_testa_unica" CHECK ("audit_accessi_testa"."unica")
);
--> statement-breakpoint
ALTER TABLE "audit_accessi" ADD CONSTRAINT "audit_accessi_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_accessi_il_idx" ON "audit_accessi" USING btree ("il" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_accessi_utente_id_idx" ON "audit_accessi" USING btree ("utente_id");