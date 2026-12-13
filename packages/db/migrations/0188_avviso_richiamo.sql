CREATE TABLE "avviso_richiamo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"richiamo_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"campi" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"foto_1_file_id" uuid,
	"foto_2_file_id" uuid,
	"canali" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"promemoria" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"aggiornato_da" uuid NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"stampe" integer DEFAULT 0 NOT NULL,
	"ultima_stampa_il" timestamp with time zone,
	CONSTRAINT "avviso_richiamo_tipo_key" UNIQUE("tenant_id","richiamo_id","tipo"),
	CONSTRAINT "avviso_richiamo_tipo" CHECK ("avviso_richiamo"."tipo" IN ('richiamo', 'revoca')),
	CONSTRAINT "avviso_richiamo_stampe" CHECK (("avviso_richiamo"."stampe" = 0) = ("avviso_richiamo"."ultima_stampa_il" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "avviso_richiamo" ADD CONSTRAINT "avviso_richiamo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avviso_richiamo" ADD CONSTRAINT "avviso_richiamo_richiamo_id_richiamo_id_fk" FOREIGN KEY ("richiamo_id") REFERENCES "public"."richiamo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avviso_richiamo" ADD CONSTRAINT "avviso_richiamo_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avviso_richiamo" ADD CONSTRAINT "avviso_richiamo_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avviso_richiamo" ADD CONSTRAINT "avviso_richiamo_foto_1_fk" FOREIGN KEY ("tenant_id","foto_1_file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avviso_richiamo" ADD CONSTRAINT "avviso_richiamo_foto_2_fk" FOREIGN KEY ("tenant_id","foto_2_file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;