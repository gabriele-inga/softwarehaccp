-- F-122: la risoluzione di /t/:tenantId (withUtente, senza tenant nel contesto) legge lo stato
-- del tenant nella stessa query della membership. Sola lettura, solo fuori da withTenant
-- (dentro resta visibile unicamente il tenant del contesto) e solo per i tenant in cui l'utente
-- ha una membership attiva ora (la sottoquery passa dalla RLS di membership).
CREATE POLICY tenant_membro ON tenant FOR SELECT
  USING (
    app_tenant_id() IS NULL
    AND EXISTS (
      SELECT 1 FROM membership m
      WHERE m.tenant_id = tenant.id
        AND m.utente_id = app_user_id()
        AND m.stato = 'attivo'
        AND m.valido_dal <= now()
        AND (m.valido_al IS NULL OR m.valido_al > now())
    )
  );
