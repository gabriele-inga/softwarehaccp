CREATE TABLE "riferimento_collegamento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"riferimento_id" uuid NOT NULL,
	"entita_tipo" text NOT NULL,
	"entita_id" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "riferimento_collegamento_key" UNIQUE("riferimento_id","entita_tipo","entita_id"),
	CONSTRAINT "riferimento_collegamento_tipo" CHECK ("riferimento_collegamento"."entita_tipo" IN ('piano_sezione', 'fase_processo', 'punto_critico', 'modello_registro'))
);
--> statement-breakpoint
CREATE TABLE "riferimento_normativo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"titolo" text NOT NULL,
	"estremi" text,
	"articolo" text,
	"url" text,
	"note" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "riferimento_normativo_tenant_id_id_key" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "riferimento_collegamento" ADD CONSTRAINT "riferimento_collegamento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riferimento_collegamento" ADD CONSTRAINT "riferimento_collegamento_riferimento_fk" FOREIGN KEY ("tenant_id","riferimento_id") REFERENCES "public"."riferimento_normativo"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riferimento_normativo" ADD CONSTRAINT "riferimento_normativo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "riferimento_collegamento_entita_idx" ON "riferimento_collegamento" USING btree ("tenant_id","entita_tipo","entita_id");