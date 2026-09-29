-- F-004: la risoluzione di /t/:tenantId (withUtente, senza tenant nel contesto) deve leggere
-- anche le sedi consentite della propria membership. Sola lettura e solo per le righe delle
-- membership dell'utente del contesto (la sottoquery passa dalla RLS di membership).
CREATE POLICY membership_sede_propria ON membership_sede FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM membership m
      WHERE m.id = membership_sede.membership_id AND m.utente_id = app_user_id()
    )
  );
