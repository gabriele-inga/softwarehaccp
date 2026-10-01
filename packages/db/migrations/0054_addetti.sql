CREATE TABLE "addetto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"utente_id" uuid,
	"nome" text NOT NULL,
	"cognome" text NOT NULL,
	"mansione" text,
	"attivo" boolean DEFAULT true NOT NULL,
	"data_cessazione" date,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "addetto_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "addetto_utente_key" UNIQUE("tenant_id","utente_id")
);
--> statement-breakpoint
CREATE TABLE "addetto_sede" (
	"tenant_id" uuid NOT NULL,
	"addetto_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	CONSTRAINT "addetto_sede_addetto_id_sede_id_pk" PRIMARY KEY("addetto_id","sede_id")
);
--> statement-breakpoint
CREATE TABLE "responsabile_haccp" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid,
	"addetto_id" uuid NOT NULL,
	"dal" date NOT NULL,
	"al" date,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "responsabile_haccp_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "responsabile_haccp_periodo" CHECK ("responsabile_haccp"."al" IS NULL OR "responsabile_haccp"."al" >= "responsabile_haccp"."dal")
);
--> statement-breakpoint
ALTER TABLE "addetto" ADD CONSTRAINT "addetto_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "addetto" ADD CONSTRAINT "addetto_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "addetto_sede" ADD CONSTRAINT "addetto_sede_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "addetto_sede" ADD CONSTRAINT "addetto_sede_addetto_fk" FOREIGN KEY ("tenant_id","addetto_id") REFERENCES "public"."addetto"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "addetto_sede" ADD CONSTRAINT "addetto_sede_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "responsabile_haccp" ADD CONSTRAINT "responsabile_haccp_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "responsabile_haccp" ADD CONSTRAINT "responsabile_haccp_addetto_fk" FOREIGN KEY ("tenant_id","addetto_id") REFERENCES "public"."addetto"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "responsabile_haccp" ADD CONSTRAINT "responsabile_haccp_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "addetto_nome_idx" ON "addetto" USING btree ("tenant_id","cognome","nome");--> statement-breakpoint
CREATE INDEX "responsabile_haccp_ambito_idx" ON "responsabile_haccp" USING btree ("tenant_id","sede_id","dal");