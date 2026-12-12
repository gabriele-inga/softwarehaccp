CREATE TABLE "sottoscrizione_push" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"utente_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"dispositivo" text,
	"errori" integer DEFAULT 0 NOT NULL,
	"ultimo_invio_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sottoscrizione_push_utente_endpoint_key" UNIQUE("utente_id","endpoint")
);
--> statement-breakpoint
ALTER TABLE "notifica_invio" DROP CONSTRAINT "notifica_invio_canale";--> statement-breakpoint
ALTER TABLE "preferenza_notifica" DROP CONSTRAINT "preferenza_notifica_canale";--> statement-breakpoint
ALTER TABLE "sottoscrizione_push" ADD CONSTRAINT "sottoscrizione_push_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifica_invio" ADD CONSTRAINT "notifica_invio_canale" CHECK ("notifica_invio"."canale" IN ('email', 'push'));--> statement-breakpoint
ALTER TABLE "preferenza_notifica" ADD CONSTRAINT "preferenza_notifica_canale" CHECK ("preferenza_notifica"."canale" IN ('email', 'digest', 'push'));