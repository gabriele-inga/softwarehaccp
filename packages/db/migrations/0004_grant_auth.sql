-- Tabelle di Better Auth (F-003): globali, senza RLS (docs/04 "Strategia multi-tenant").
-- Le usa solo il modulo auth dell'api, con query sempre filtrate per utente o token.
-- Sessioni e token di verifica si eliminano (logout, revoca, scadenza); le credenziali no:
-- un utente si disattiva o si pseudonimizza (docs/10), non si cancella.
GRANT SELECT, INSERT, UPDATE, DELETE ON sessione, verifica_auth TO app_user;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON account_auth TO app_user;
