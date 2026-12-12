-- F-094: iscrizioni Web Push dell'utente (globali, come preferenze e digest): ognuno vede e
-- gestisce solo le proprie; il worker (utente di sistema) le legge per l'invio, aggiorna gli
-- errori e cancella quelle che il servizio push dichiara scadute (404/410).
ALTER TABLE sottoscrizione_push ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE sottoscrizione_push FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY sottoscrizione_propria ON sottoscrizione_push
  USING (
    utente_id = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  )
  WITH CHECK (
    utente_id = app_user_id()
    OR app_user_id() = '00000000-0000-0000-0000-000000000000'::uuid
  );
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON sottoscrizione_push TO app_user;
