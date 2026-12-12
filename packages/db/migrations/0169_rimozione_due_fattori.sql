-- F-236: la verifica in due passaggi con l'app di autenticazione (TOTP, F-011) è sostituita dal
-- codice via email. La tabella dei segreti TOTP e dei codici di backup non serve più: con lei se ne
-- vanno policy RLS e GRANT. Gli eventi due_fattori_* già scritti in audit_accessi restano.
DROP TABLE "due_fattori" CASCADE;