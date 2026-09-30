ALTER TABLE "firma" DROP CONSTRAINT "firma_azione";--> statement-breakpoint
ALTER TABLE "firma" ADD CONSTRAINT "firma_azione" CHECK ("firma"."azione" IN ('approva', 'rifiuta', 'chiude', 'conferma'));