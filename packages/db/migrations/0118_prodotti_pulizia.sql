CREATE TABLE "prodotto_pulizia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tipo" text NOT NULL,
	"dosaggio" text,
	"tempo_contatto_minuti" integer,
	"risciacquo" boolean,
	"scheda_file_id" uuid,
	"note" text,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prodotto_pulizia_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "prodotto_pulizia_nome_key" UNIQUE("tenant_id","nome"),
	CONSTRAINT "prodotto_pulizia_tipo" CHECK ("prodotto_pulizia"."tipo" IN ('detergente', 'sanificante', 'detergente_sanificante')),
	CONSTRAINT "prodotto_pulizia_tempo_contatto" CHECK ("prodotto_pulizia"."tempo_contatto_minuti" IS NULL OR "prodotto_pulizia"."tempo_contatto_minuti" BETWEEN 0 AND 1440)
);
--> statement-breakpoint
ALTER TABLE "voce_piano_pulizie" ADD COLUMN "prodotto_id" uuid;--> statement-breakpoint
ALTER TABLE "voce_piano_pulizie" ADD COLUMN "verifica" text;--> statement-breakpoint
ALTER TABLE "prodotto_pulizia" ADD CONSTRAINT "prodotto_pulizia_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prodotto_pulizia" ADD CONSTRAINT "prodotto_pulizia_scheda_fk" FOREIGN KEY ("tenant_id","scheda_file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voce_piano_pulizie" ADD CONSTRAINT "voce_piano_pulizie_prodotto_fk" FOREIGN KEY ("tenant_id","prodotto_id") REFERENCES "public"."prodotto_pulizia"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "voce_piano_pulizie_prodotto_idx" ON "voce_piano_pulizie" USING btree ("tenant_id","prodotto_id");