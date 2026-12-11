CREATE TABLE "menu_allergeni" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"note" text,
	"attivo" boolean DEFAULT true NOT NULL,
	"versione" integer DEFAULT 0 NOT NULL,
	"impronta_stampata" text,
	"stampato_il" timestamp with time zone,
	"aggiornato_da" uuid,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "menu_allergeni_tenant_id_id_key" UNIQUE("tenant_id","id"),
	CONSTRAINT "menu_allergeni_nome_key" UNIQUE("tenant_id","nome"),
	CONSTRAINT "menu_allergeni_versione" CHECK ("menu_allergeni"."versione" >= 0)
);
--> statement-breakpoint
CREATE TABLE "menu_allergeni_voce" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"menu_id" uuid NOT NULL,
	"ricetta_id" uuid NOT NULL,
	"posizione" integer NOT NULL,
	"sostituzioni" text,
	CONSTRAINT "menu_allergeni_voce_posizione_key" UNIQUE("menu_id","posizione"),
	CONSTRAINT "menu_allergeni_voce_ricetta_key" UNIQUE("menu_id","ricetta_id")
);
--> statement-breakpoint
ALTER TABLE "menu_allergeni" ADD CONSTRAINT "menu_allergeni_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "menu_allergeni" ADD CONSTRAINT "menu_allergeni_aggiornato_da_utente_id_fk" FOREIGN KEY ("aggiornato_da") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "menu_allergeni_voce" ADD CONSTRAINT "menu_allergeni_voce_tenant_id_tenant_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "menu_allergeni_voce" ADD CONSTRAINT "menu_allergeni_voce_menu_fk" FOREIGN KEY ("tenant_id","menu_id") REFERENCES "public"."menu_allergeni"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "menu_allergeni_voce" ADD CONSTRAINT "menu_allergeni_voce_ricetta_fk" FOREIGN KEY ("tenant_id","ricetta_id") REFERENCES "public"."ricetta"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "menu_allergeni_voce_menu_idx" ON "menu_allergeni_voce" USING btree ("tenant_id","menu_id");