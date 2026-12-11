CREATE TABLE "planimetria_locale" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"locale_id" uuid NOT NULL,
	"file_id" uuid,
	"proporzione" numeric(6, 4) NOT NULL,
	"marcatori" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"flussi" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"note" text,
	"aggiornato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "planimetria_locale_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "planimetria_locale_locale_key" UNIQUE("tenant_id","locale_id"),
	CONSTRAINT "planimetria_locale_proporzione" CHECK ("planimetria_locale"."proporzione" >= 0.1 AND "planimetria_locale"."proporzione" <= 10)
);
--> statement-breakpoint
ALTER TABLE "planimetria_locale" ADD CONSTRAINT "planimetria_locale_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planimetria_locale" ADD CONSTRAINT "planimetria_locale_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planimetria_locale" ADD CONSTRAINT "planimetria_locale_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planimetria_locale" ADD CONSTRAINT "planimetria_locale_locale_fk" FOREIGN KEY ("tenant_id","locale_id") REFERENCES "public"."locale"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planimetria_locale" ADD CONSTRAINT "planimetria_locale_file_fk" FOREIGN KEY ("tenant_id","file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planimetria_locale_sede_idx" ON "planimetria_locale" USING btree ("tenant_id","sede_id");