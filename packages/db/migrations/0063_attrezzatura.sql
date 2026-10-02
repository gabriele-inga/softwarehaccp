CREATE TABLE "attrezzatura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"locale_id" uuid,
	"nome" text NOT NULL,
	"tipo" text,
	"marca_modello" text,
	"matricola" text,
	"qr_token" text DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') NOT NULL,
	"attiva" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attrezzatura_qr_token_unique" UNIQUE("qr_token"),
	CONSTRAINT "attrezzatura_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "attrezzatura" ADD CONSTRAINT "attrezzatura_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attrezzatura" ADD CONSTRAINT "attrezzatura_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attrezzatura" ADD CONSTRAINT "attrezzatura_locale_fk" FOREIGN KEY ("tenant_id","locale_id") REFERENCES "public"."locale"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attrezzatura_sede_idx" ON "attrezzatura" USING btree ("tenant_id","sede_id");--> statement-breakpoint
ALTER TABLE "punto_controllo" ADD CONSTRAINT "punto_controllo_attrezzatura_fk" FOREIGN KEY ("tenant_id","attrezzatura_id") REFERENCES "public"."attrezzatura"("tenant_id","id") ON DELETE no action ON UPDATE no action;