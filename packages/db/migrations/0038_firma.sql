CREATE TABLE "firma" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"utente_id" uuid NOT NULL,
	"entita_tipo" text NOT NULL,
	"entita_id" uuid NOT NULL,
	"azione" text NOT NULL,
	"hash_contenuto" text NOT NULL,
	"firmata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"metodo" text NOT NULL,
	"immagine_file_id" uuid,
	"ip" text,
	"user_agent" text,
	CONSTRAINT "firma_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "firma_azione" CHECK ("firma"."azione" IN ('approva', 'chiude', 'conferma')),
	CONSTRAINT "firma_metodo" CHECK ("firma"."metodo" IN ('conferma_autenticata', 'grafometrica'))
);
--> statement-breakpoint
ALTER TABLE "firma" ADD CONSTRAINT "firma_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "firma" ADD CONSTRAINT "firma_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "firma" ADD CONSTRAINT "firma_immagine_fk" FOREIGN KEY ("tenant_id","immagine_file_id") REFERENCES "public"."file"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "firma_entita_idx" ON "firma" USING btree ("tenant_id","entita_tipo","entita_id");