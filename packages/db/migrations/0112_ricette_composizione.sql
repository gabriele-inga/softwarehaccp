CREATE TABLE "ricetta_ingrediente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"posizione" integer NOT NULL,
	"materia_prima_id" uuid,
	"sotto_ricetta_id" uuid,
	"quantita" numeric(12, 3) NOT NULL,
	"unita" text NOT NULL,
	CONSTRAINT "ricetta_ingrediente_posizione_key" UNIQUE("ricetta_id","posizione"),
	CONSTRAINT "ricetta_ingrediente_uno" CHECK (("ricetta_ingrediente"."materia_prima_id" IS NULL) <> ("ricetta_ingrediente"."sotto_ricetta_id" IS NULL)),
	CONSTRAINT "ricetta_ingrediente_non_se_stessa" CHECK ("ricetta_ingrediente"."sotto_ricetta_id" IS NULL OR "ricetta_ingrediente"."sotto_ricetta_id" <> "ricetta_ingrediente"."ricetta_id"),
	CONSTRAINT "ricetta_ingrediente_quantita" CHECK ("ricetta_ingrediente"."quantita" > 0),
	CONSTRAINT "ricetta_ingrediente_unita" CHECK ("ricetta_ingrediente"."unita" IN ('g', 'kg', 'ml', 'l', 'pz')),
	CONSTRAINT "ricetta_ingrediente_posizione" CHECK ("ricetta_ingrediente"."posizione" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ricetta" ADD COLUMN "tipo" text DEFAULT 'prodotto' NOT NULL;--> statement-breakpoint
ALTER TABLE "ricetta" ADD COLUMN "resa_percentuale" numeric(6, 2);--> statement-breakpoint
ALTER TABLE "ricetta" ADD COLUMN "peso_porzione_g" numeric(10, 3);--> statement-breakpoint
ALTER TABLE "ricetta" ADD COLUMN "porzioni_per_ricetta" integer;--> statement-breakpoint
ALTER TABLE "ricetta" ADD COLUMN "aggiornato_da" uuid;--> statement-breakpoint
ALTER TABLE "ricetta_ingrediente" ADD CONSTRAINT "ricetta_ingrediente_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ricetta_ingrediente" ADD CONSTRAINT "ricetta_ingrediente_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ricetta_ingrediente" ADD CONSTRAINT "ricetta_ingrediente_materia_prima_fk" FOREIGN KEY ("tenant_id","materia_prima_id") REFERENCES "public"."materia_prima"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ricetta_ingrediente" ADD CONSTRAINT "ricetta_ingrediente_sotto_ricetta_fk" FOREIGN KEY ("tenant_id","sotto_ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ricetta_ingrediente_ricetta_idx" ON "ricetta_ingrediente" USING btree ("tenant_id","ricetta_id");--> statement-breakpoint
CREATE INDEX "ricetta_ingrediente_sotto_idx" ON "ricetta_ingrediente" USING btree ("tenant_id","sotto_ricetta_id");--> statement-breakpoint
ALTER TABLE "ricetta" ADD CONSTRAINT "ricetta_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ricetta" ADD CONSTRAINT "ricetta_tipo" CHECK ("ricetta"."tipo" IN ('prodotto', 'semilavorato'));--> statement-breakpoint
ALTER TABLE "ricetta" ADD CONSTRAINT "ricetta_resa" CHECK ("ricetta"."resa_percentuale" IS NULL OR ("ricetta"."resa_percentuale" > 0 AND "ricetta"."resa_percentuale" <= 1000));--> statement-breakpoint
ALTER TABLE "ricetta" ADD CONSTRAINT "ricetta_porzione" CHECK ("ricetta"."peso_porzione_g" IS NULL OR "ricetta"."peso_porzione_g" > 0);--> statement-breakpoint
ALTER TABLE "ricetta" ADD CONSTRAINT "ricetta_porzioni" CHECK ("ricetta"."porzioni_per_ricetta" IS NULL OR "ricetta"."porzioni_per_ricetta" > 0);