CREATE TABLE "preparazione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"ricetta_id" uuid,
	"nome" text NOT NULL,
	"lotto_interno" text NOT NULL,
	"preparata_il" timestamp with time zone NOT NULL,
	"quantita" numeric(12, 3),
	"unita" text,
	"note" text,
	"creato_da" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "preparazione_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "preparazione_lotto_key" UNIQUE("tenant_id","sede_id","lotto_interno"),
	CONSTRAINT "preparazione_quantita" CHECK ("preparazione"."quantita" IS NULL OR "preparazione"."quantita" > 0)
);
--> statement-breakpoint
CREATE TABLE "preparazione_ingrediente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"preparazione_id" uuid NOT NULL,
	"lotto_id" uuid,
	"da_preparazione_id" uuid,
	CONSTRAINT "preparazione_ingrediente_uno" CHECK (("preparazione_ingrediente"."lotto_id" IS NULL) <> ("preparazione_ingrediente"."da_preparazione_id" IS NULL)),
	CONSTRAINT "preparazione_ingrediente_non_se_stessa" CHECK ("preparazione_ingrediente"."da_preparazione_id" IS NULL OR "preparazione_ingrediente"."da_preparazione_id" <> "preparazione_ingrediente"."preparazione_id")
);
--> statement-breakpoint
CREATE TABLE "ricetta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"ingredienti" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"note" text,
	"attiva" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ricetta_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "ricetta_nome_key" UNIQUE("tenant_id","nome")
);
--> statement-breakpoint
ALTER TABLE "preparazione" ADD CONSTRAINT "preparazione_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparazione" ADD CONSTRAINT "preparazione_creato_da_utente_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparazione" ADD CONSTRAINT "preparazione_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparazione" ADD CONSTRAINT "preparazione_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparazione_ingrediente" ADD CONSTRAINT "preparazione_ingrediente_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparazione_ingrediente" ADD CONSTRAINT "preparazione_ingrediente_preparazione_fk" FOREIGN KEY ("tenant_id","preparazione_id") REFERENCES "public"."preparazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparazione_ingrediente" ADD CONSTRAINT "preparazione_ingrediente_lotto_fk" FOREIGN KEY ("tenant_id","lotto_id") REFERENCES "public"."lotto"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preparazione_ingrediente" ADD CONSTRAINT "preparazione_ingrediente_da_preparazione_fk" FOREIGN KEY ("tenant_id","da_preparazione_id") REFERENCES "public"."preparazione"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ricetta" ADD CONSTRAINT "ricetta_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "preparazione_sede_idx" ON "preparazione" USING btree ("tenant_id","sede_id","preparata_il");--> statement-breakpoint
CREATE INDEX "preparazione_ingrediente_preparazione_idx" ON "preparazione_ingrediente" USING btree ("preparazione_id");--> statement-breakpoint
CREATE INDEX "preparazione_ingrediente_lotto_idx" ON "preparazione_ingrediente" USING btree ("lotto_id");--> statement-breakpoint
CREATE INDEX "preparazione_ingrediente_da_idx" ON "preparazione_ingrediente" USING btree ("da_preparazione_id");