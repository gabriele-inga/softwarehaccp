CREATE TABLE "voce_piano_pulizie" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"locale_id" uuid,
	"superficie" text NOT NULL,
	"prodotto" text,
	"metodo" text,
	"punto_controllo_id" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "voce_piano_pulizie_punto_controllo_id_unique" UNIQUE("punto_controllo_id"),
	CONSTRAINT "voce_piano_pulizie_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "voce_piano_pulizie" ADD CONSTRAINT "voce_piano_pulizie_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voce_piano_pulizie" ADD CONSTRAINT "voce_piano_pulizie_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voce_piano_pulizie" ADD CONSTRAINT "voce_piano_pulizie_locale_fk" FOREIGN KEY ("tenant_id","locale_id") REFERENCES "public"."locale"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voce_piano_pulizie" ADD CONSTRAINT "voce_piano_pulizie_punto_fk" FOREIGN KEY ("tenant_id","punto_controllo_id") REFERENCES "public"."punto_controllo"("tenant_id","id") ON DELETE no action ON UPDATE no action;