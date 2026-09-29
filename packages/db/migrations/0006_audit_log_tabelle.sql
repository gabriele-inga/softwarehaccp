CREATE TABLE "audit_catena" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"progressivo" bigint NOT NULL,
	"hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"progressivo" bigint NOT NULL,
	"sede_id" uuid,
	"il" timestamp with time zone DEFAULT now() NOT NULL,
	"utente_id" uuid,
	"dispositivo_id" uuid,
	"azione" text NOT NULL,
	"entita_tipo" text NOT NULL,
	"entita_id" uuid,
	"prima" jsonb,
	"dopo" jsonb,
	"motivo" text,
	"ip" text,
	"user_agent" text,
	"request_id" text,
	"hash_prec" text,
	"hash" text NOT NULL,
	CONSTRAINT "audit_log_tenant_id_progressivo_key" UNIQUE("tenant_id","progressivo")
);
--> statement-breakpoint
ALTER TABLE "audit_catena" ADD CONSTRAINT "audit_catena_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_tenant_il_idx" ON "audit_log" USING btree ("tenant_id","il" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_log_tenant_entita_idx" ON "audit_log" USING btree ("tenant_id","entita_tipo","entita_id");--> statement-breakpoint
CREATE INDEX "audit_log_utente_id_idx" ON "audit_log" USING btree ("utente_id");