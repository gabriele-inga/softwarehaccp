-- F-221: strumenti di misura della sede e loro tarature/verifiche.
-- strumento_misura: si aggiorna (dati, configurazione, riepilogo dell'ultima verifica) e si
-- disattiva, mai cancellato da app_user. verifica_strumento: registro in sola aggiunta.
ALTER TABLE strumento_misura ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE strumento_misura FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON strumento_misura
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON strumento_misura AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON strumento_misura TO app_user;
--> statement-breakpoint
ALTER TABLE verifica_strumento ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE verifica_strumento FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON verifica_strumento
  USING (tenant_id = app_tenant_id())
  WITH CHECK (tenant_id = app_tenant_id());
--> statement-breakpoint
CREATE POLICY sede_scope ON verifica_strumento AS RESTRICTIVE
  USING (app_sede_consentita(sede_id))
  WITH CHECK (app_sede_consentita(sede_id));
--> statement-breakpoint
GRANT SELECT, INSERT ON verifica_strumento TO app_user;
--> statement-breakpoint
-- Lo strumento usato in una registrazione è dello stesso tenant.
ALTER TABLE registrazione ADD CONSTRAINT registrazione_strumento_fk
  FOREIGN KEY (tenant_id, strumento_id) REFERENCES strumento_misura (tenant_id, id);
--> statement-breakpoint
-- Contenuto canonico dell'hash: lo strumento entra solo se indicato, così gli hash delle
-- registrazioni già salvate (senza strumento) restano identici.
CREATE OR REPLACE FUNCTION registrazione_contenuto(r registrazione) RETURNS text
  LANGUAGE sql IMMUTABLE
  AS $$
    SELECT (jsonb_build_object(
      'id', r.id, 'tenant_id', r.tenant_id, 'sede_id', r.sede_id,
      'punto_controllo_id', r.punto_controllo_id, 'modello_id', r.modello_id,
      'modello_versione', r.modello_versione, 'controllo_atteso_id', r.controllo_atteso_id,
      'eseguita_il', to_char(r.eseguita_il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'ricevuta_il', to_char(r.ricevuta_il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'eseguita_da', r.eseguita_da, 'dispositivo_id', r.dispositivo_id, 'valori', r.valori,
      'esito', r.esito, 'campi_fuori_limite', to_jsonb(r.campi_fuori_limite),
      'azione_correttiva', r.azione_correttiva, 'note', r.note, 'tardiva', r.tardiva,
      'motivo_ritardo', r.motivo_ritardo, 'offline', r.offline, 'versione', r.versione,
      'sostituisce_id', r.sostituisce_id, 'motivo_correzione', r.motivo_correzione,
      'firma_id', r.firma_id
    ) || CASE WHEN r.strumento_id IS NULL THEN '{}'::jsonb
              ELSE jsonb_build_object('strumento_id', r.strumento_id) END)::text
  $$;
