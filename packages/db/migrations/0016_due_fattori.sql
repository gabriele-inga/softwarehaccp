CREATE TABLE "due_fattori" (
	"utente_id" uuid PRIMARY KEY NOT NULL,
	"segreto_cifrato" text NOT NULL,
	"codici_backup_hash" text[] DEFAULT '{}'::text[] NOT NULL,
	"ultimo_passo" bigint,
	"attivata_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_accessi" DROP CONSTRAINT "audit_accessi_azione";--> statement-breakpoint
ALTER TABLE "due_fattori" ADD CONSTRAINT "due_fattori_utente_id_utente_id_fk" FOREIGN KEY ("utente_id") REFERENCES "public"."utente"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_accessi" ADD CONSTRAINT "audit_accessi_azione" CHECK ("audit_accessi"."azione" IN ('registrazione', 'login', 'login_fallito', 'logout', 'reset_password', 'due_fattori_attivata', 'due_fattori_disattivata', 'due_fattori_fallito'));