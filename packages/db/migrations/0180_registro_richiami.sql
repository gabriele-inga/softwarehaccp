CREATE TABLE "richiamo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"lotto_id" uuid,
	"lotto_produzione_id" uuid,
	"origine_codice" text NOT NULL,
	"motivo" text NOT NULL,
	"albero" jsonb NOT NULL,
	"lotti_bloccati" integer DEFAULT 0 NOT NULL,
	"aperto_da" uuid NOT NULL,
	"aperto_il" timestamp with time zone DEFAULT now() NOT NULL,
	"chiuso_da" uuid,
	"chiuso_il" timestamp with time zone,
	"esito" text,
	CONSTRAINT "richiamo_tipo" CHECK ("richiamo"."tipo" IN ('simulazione', 'ritiro', 'richiamo')),
	CONSTRAINT "richiamo_origine" CHECK (("richiamo"."lotto_id" IS NULL) <> ("richiamo"."lotto_produzione_id" IS NULL)),
	CONSTRAINT "richiamo_motivo" CHECK (char_length("richiamo"."motivo") BETWEEN 1 AND 500),
	CONSTRAINT "richiamo_esito" CHECK ("richiamo"."esito" IS NULL OR char_length("richiamo"."esito") <= 2000),
	CONSTRAINT "richiamo_chiusura" CHECK (("richiamo"."chiuso_il" IS NULL) = ("richiamo"."chiuso_da" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "richiamo" ADD CONSTRAINT "richiamo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richiamo" ADD CONSTRAINT "richiamo_aperto_da_utente_id_fk" FOREIGN KEY ("aperto_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richiamo" ADD CONSTRAINT "richiamo_chiuso_da_utente_id_fk" FOREIGN KEY ("chiuso_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richiamo" ADD CONSTRAINT "richiamo_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richiamo" ADD CONSTRAINT "richiamo_lotto_fk" FOREIGN KEY ("tenant_id","lotto_id") REFERENCES "public"."lotto"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richiamo" ADD CONSTRAINT "richiamo_lotto_produzione_fk" FOREIGN KEY ("tenant_id","lotto_produzione_id") REFERENCES "public"."lotto_produzione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "richiamo_sede_idx" ON "richiamo" USING btree ("tenant_id","sede_id","aperto_il");