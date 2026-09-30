-- F-011: 2FA TOTP. Tabella globale (niente tenant) ma con RLS fail-closed: ogni utente vede e
-- modifica solo la propria riga, nel contesto `withUtente`. Il segreto è già cifrato
-- dall'applicazione; i codici di backup sono solo hash.
ALTER TABLE due_fattori ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE due_fattori FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY due_fattori_propria ON due_fattori
  USING (utente_id = app_user_id())
  WITH CHECK (utente_id = app_user_id());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON due_fattori TO app_user;
