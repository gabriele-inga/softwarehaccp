CREATE TABLE "emergenza" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"tipo_id" uuid NOT NULL,
	"nome_tipo" text NOT NULL,
	"passi" jsonb NOT NULL,
	"contatti" text,
	"tracciabilita" boolean NOT NULL,
	"motivo" text NOT NULL,
	"nc_id" uuid,
	"attivata_da" uuid NOT NULL,
	"attivata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"chiusa_da" uuid,
	"chiusa_il" timestamp with time zone,
	"esito" text,
	CONSTRAINT "emergenza_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "emergenza_motivo" CHECK (char_length("emergenza"."motivo") BETWEEN 1 AND 500),
	CONSTRAINT "emergenza_esito" CHECK ("emergenza"."esito" IS NULL OR char_length("emergenza"."esito") <= 2000),
	CONSTRAINT "emergenza_chiusura" CHECK (("emergenza"."chiusa_il" IS NULL) = ("emergenza"."chiusa_da" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "emergenza_evento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"sede_id" uuid NOT NULL,
	"emergenza_id" uuid NOT NULL,
	"il" timestamp with time zone DEFAULT now() NOT NULL,
	"utente_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"passo" integer,
	"testo" text,
	"file_id" uuid,
	CONSTRAINT "emergenza_evento_tipo" CHECK ("emergenza_evento"."tipo" IN ('attivazione', 'passo', 'nota', 'foto', 'chiusura')),
	CONSTRAINT "emergenza_evento_testo" CHECK ("emergenza_evento"."testo" IS NULL OR char_length("emergenza_evento"."testo") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "emergenza_tipo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"descrizione" text,
	"passi" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"contatti" text,
	"gravita_id" uuid,
	"ruoli_avviso" text[] DEFAULT '{}' NOT NULL,
	"tracciabilita" boolean DEFAULT false NOT NULL,
	"attivo" boolean DEFAULT true NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "emergenza_tipo_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "emergenza_tipo_nome" CHECK (char_length("emergenza_tipo"."nome") BETWEEN 1 AND 100)
);
--> statement-breakpoint
ALTER TABLE "emergenza" ADD CONSTRAINT "emergenza_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza" ADD CONSTRAINT "emergenza_attivata_da_utente_id_fk" FOREIGN KEY ("attivata_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza" ADD CONSTRAINT "emergenza_chiusa_da_utente_id_fk" FOREIGN KEY ("chiusa_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza" ADD CONSTRAINT "emergenza_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza" ADD CONSTRAINT "emergenza_tipo_fk" FOREIGN KEY ("tenant_id","tipo_id") REFERENCES "public"."emergenza_tipo"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza" ADD CONSTRAINT "emergenza_nc_fk" FOREIGN KEY ("tenant_id","nc_id") REFERENCES "public"."non_conformita"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza_evento" ADD CONSTRAINT "emergenza_evento_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza_evento" ADD CONSTRAINT "emergenza_evento_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza_evento" ADD CONSTRAINT "emergenza_evento_sede_fk" FOREIGN KEY ("tenant_id","sede_id") REFERENCES "public"."sede"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza_evento" ADD CONSTRAINT "emergenza_evento_emergenza_fk" FOREIGN KEY ("tenant_id","emergenza_id") REFERENCES "public"."emergenza"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza_evento" ADD CONSTRAINT "emergenza_evento_file_fk" FOREIGN KEY ("tenant_id","file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza_tipo" ADD CONSTRAINT "emergenza_tipo_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergenza_tipo" ADD CONSTRAINT "emergenza_tipo_gravita_fk" FOREIGN KEY ("tenant_id","gravita_id") REFERENCES "public"."gravita_nc"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "emergenza_sede_idx" ON "emergenza" USING btree ("tenant_id","sede_id","attivata_il");--> statement-breakpoint
CREATE INDEX "emergenza_evento_idx" ON "emergenza_evento" USING btree ("tenant_id","emergenza_id","il");