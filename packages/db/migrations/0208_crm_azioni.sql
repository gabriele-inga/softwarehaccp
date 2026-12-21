-- F-352: cambio di stato, piano e funzioni incluse di un'azienda dal CRM interno (docs/12-crm.md
-- §5, S-50…S-55). Le funzioni nascono di `app_owner` senza EXECUTE per nessuno: dopo le migrazioni
-- `assegnaFunzioniCrm` le passa a `crm_scrittore` e le rende eseguibili solo da `crm_app`.

-- ── Permessi di crm_scrittore: tutto ciò che può fare ────────────────────────────────────
GRANT USAGE ON SCHEMA crm, crm_azioni TO crm_scrittore;
--> statement-breakpoint
GRANT SELECT (id, stato, piano, feature_flags) ON public.tenant TO crm_scrittore;
--> statement-breakpoint
GRANT UPDATE (stato, piano, feature_flags, aggiornato_il) ON public.tenant TO crm_scrittore;
--> statement-breakpoint
-- La regola `tenant_membro` di `tenant` (0010) vale per ogni ruolo e consulta `membership`: senza
-- questo permesso ogni lettura di `tenant` fallisce. Le funzioni non leggono mai `membership`.
GRANT SELECT (tenant_id, utente_id, stato, valido_dal, valido_al)
  ON public.membership TO crm_scrittore;
--> statement-breakpoint
GRANT INSERT (tenant_id, attore, azione, entita_tipo, entita_id, prima, dopo, motivo, request_id,
              progressivo, hash) ON public.audit_log TO crm_scrittore;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE public.audit_log_id_seq TO crm_scrittore;
--> statement-breakpoint
GRANT SELECT (id, totp_attivato_il, disattivato_il) ON crm.operatore TO crm_scrittore;
--> statement-breakpoint
GRANT SELECT (id, operatore_id, scade_il, chiusa_il, ultima_attivita_il)
  ON crm.sessione TO crm_scrittore;
--> statement-breakpoint
GRANT INSERT (attore, operatore_id, azione, azienda_id, dettagli, ip, user_agent, request_id)
  ON crm.registro TO crm_scrittore;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE crm.registro_id_seq TO crm_scrittore;
--> statement-breakpoint

-- ── Passaggi ammessi e testi per il cliente: l'unico punto da cambiare ───────────────────
-- `testo` è ciò che il cliente legge nel suo registro: neutro, mai il perché. `correzione` vale
-- per ogni passaggio ammesso. `da` e `a` vuoti: ogni valore (piano ed eccezioni).
CREATE FUNCTION crm_azioni.passaggi()
  RETURNS TABLE (azione text, da text, a text, causale text, testo text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  AS $$
    WITH passaggio (azione, da, a, causale) AS (VALUES
      ('cambia_stato', 'prova', 'attivo', 'attivazione_dopo_prova'),
      ('cambia_stato', 'prova', 'sospeso', 'sospensione'),
      ('cambia_stato', 'attivo', 'sospeso', 'sospensione'),
      ('cambia_stato', 'sospeso', 'attivo', 'riattivazione'),
      ('cambia_stato', 'prova', 'disdetto', 'disdetta'),
      ('cambia_stato', 'attivo', 'disdetto', 'disdetta'),
      ('cambia_stato', 'sospeso', 'disdetto', 'disdetta'),
      ('cambia_stato', 'disdetto', 'sospeso', 'ripristino'),
      ('cambia_piano', NULL, NULL, 'cambio_piano'),
      ('cambia_eccezioni', NULL, NULL, 'cambio_funzioni')
    ), testo (causale, testo) AS (VALUES
      ('attivazione_dopo_prova', 'Attivazione al termine della prova'),
      ('sospensione', 'Sospensione dell''account'),
      ('riattivazione', 'Riattivazione dell''account'),
      ('disdetta', 'Disdetta del servizio'),
      ('ripristino', 'Ripristino dopo una disdetta'),
      ('cambio_piano', 'Cambio di piano'),
      ('cambio_funzioni', 'Modifica delle funzioni incluse'),
      ('correzione', 'Correzione di un errore')
    )
    SELECT p.azione, p.da, p.a, t.causale, t.testo
    FROM passaggio p JOIN testo t ON t.causale IN (p.causale, 'correzione')
  $$;
--> statement-breakpoint

-- Operatore attivo e sessione sua, aperta, non scaduta e usata negli ultimi 30 minuti.
CREATE FUNCTION crm_azioni.sessione_valida(p_operatore uuid, p_sessione uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  AS $$
    SELECT EXISTS (
      SELECT 1 FROM crm.sessione s JOIN crm.operatore o ON o.id = s.operatore_id
      WHERE s.id = p_sessione AND o.id = p_operatore
        AND o.totp_attivato_il IS NOT NULL AND o.disattivato_il IS NULL
        AND s.chiusa_il IS NULL AND s.scade_il > now()
        AND s.ultima_attivita_il > now() - interval '30 minutes')
  $$;
--> statement-breakpoint

-- ── I tre cambi ──────────────────────────────────────────────────────────────────────────
-- Stessa forma: controlli, riga dell'azienda bloccata, cambio, riga nel registro dell'azienda
-- (causale) e riga nel registro del CRM (operatore e motivo). O tutto o niente.
-- Il contesto (`app.tenant_id`, `app.user_id`) è un attributo: parte vuoto, qualunque cosa abbia
-- impostato chi chiama, e PostgreSQL lo rimette com'era all'uscita, anche dopo un errore.
-- `FOR NO KEY UPDATE` e non `FOR UPDATE`: chi intanto salva dati dell'azienda tiene un blocco
-- condiviso sulla sua riga e il turno del registro; con `FOR UPDATE` i due si aspetterebbero.
CREATE FUNCTION crm_azioni.cambia_stato(
    p_azienda uuid, p_atteso text, p_nuovo text, p_causale text, p_motivo text,
    p_operatore uuid, p_sessione uuid, p_ip text, p_user_agent text, p_request_id text)
  RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  SET app.tenant_id = ''
  SET app.user_id = ''
  AS $$
  DECLARE
    v_attuale text;
    v_testo text;
  BEGIN
    IF NOT crm_azioni.sessione_valida(p_operatore, p_sessione) THEN
      RAISE EXCEPTION 'crm_azioni: sessione non valida' USING ERRCODE = 'CRM01';
    END IF;
    SELECT p.testo INTO v_testo FROM crm_azioni.passaggi() p
      WHERE p.azione = 'cambia_stato' AND p.causale = p_causale
        AND p.da = p_atteso AND p.a = p_nuovo;
    IF v_testo IS NULL THEN
      RAISE EXCEPTION 'crm_azioni: passaggio o causale non ammessi' USING ERRCODE = 'CRM02';
    END IF;
    IF coalesce(length(btrim(p_motivo)), 0) NOT BETWEEN 10 AND 500 THEN
      RAISE EXCEPTION 'crm_azioni: motivo non valido' USING ERRCODE = 'CRM03';
    END IF;

    PERFORM set_config('app.tenant_id', p_azienda::text, true);
    SELECT t.stato::text INTO v_attuale FROM public.tenant t WHERE t.id = p_azienda
      FOR NO KEY UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'crm_azioni: azienda inesistente' USING ERRCODE = 'CRM04';
    END IF;
    IF v_attuale IS DISTINCT FROM p_atteso THEN
      RAISE EXCEPTION 'crm_azioni: valore cambiato nel frattempo' USING ERRCODE = 'CRM05';
    END IF;

    UPDATE public.tenant SET stato = p_nuovo::public.stato_tenant, aggiornato_il = now()
      WHERE id = p_azienda;
    INSERT INTO public.audit_log (tenant_id, attore, azione, entita_tipo, entita_id, prima, dopo,
        motivo, request_id, progressivo, hash)
      VALUES (p_azienda, 'piattaforma', 'cambia_stato', 'azienda', p_azienda,
        jsonb_build_object('stato', v_attuale), jsonb_build_object('stato', p_nuovo),
        v_testo, p_request_id, 0, '');
    INSERT INTO crm.registro (attore, operatore_id, azione, azienda_id, dettagli, ip, user_agent,
        request_id)
      VALUES ('operatore', p_operatore, 'azienda.stato_cambiato', p_azienda,
        jsonb_build_object('prima', jsonb_build_object('stato', v_attuale),
          'dopo', jsonb_build_object('stato', p_nuovo),
          'causale', p_causale, 'motivo', btrim(p_motivo), 'sessione', p_sessione),
        p_ip, left(p_user_agent, 200), p_request_id);
    -- Di nuovo, per ultima: la sessione può essere stata chiusa mentre si aspettava la riga
    -- dell'azienda o il turno dei registri. Se non vale più si annulla tutto.
    IF NOT crm_azioni.sessione_valida(p_operatore, p_sessione) THEN
      RAISE EXCEPTION 'crm_azioni: sessione non valida' USING ERRCODE = 'CRM01';
    END IF;
  END
  $$;
--> statement-breakpoint

CREATE FUNCTION crm_azioni.cambia_piano(
    p_azienda uuid, p_atteso text, p_nuovo text, p_causale text, p_motivo text,
    p_operatore uuid, p_sessione uuid, p_ip text, p_user_agent text, p_request_id text)
  RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  SET app.tenant_id = ''
  SET app.user_id = ''
  AS $$
  DECLARE
    v_attuale text;
    v_testo text;
  BEGIN
    IF NOT crm_azioni.sessione_valida(p_operatore, p_sessione) THEN
      RAISE EXCEPTION 'crm_azioni: sessione non valida' USING ERRCODE = 'CRM01';
    END IF;
    IF p_nuovo IS NULL OR p_nuovo NOT IN ('base', 'pro', 'enterprise')
       OR p_nuovo IS NOT DISTINCT FROM p_atteso THEN
      RAISE EXCEPTION 'crm_azioni: piano non ammesso' USING ERRCODE = 'CRM02';
    END IF;
    SELECT p.testo INTO v_testo FROM crm_azioni.passaggi() p
      WHERE p.azione = 'cambia_piano' AND p.causale = p_causale;
    IF v_testo IS NULL THEN
      RAISE EXCEPTION 'crm_azioni: passaggio o causale non ammessi' USING ERRCODE = 'CRM02';
    END IF;
    IF coalesce(length(btrim(p_motivo)), 0) NOT BETWEEN 10 AND 500 THEN
      RAISE EXCEPTION 'crm_azioni: motivo non valido' USING ERRCODE = 'CRM03';
    END IF;

    PERFORM set_config('app.tenant_id', p_azienda::text, true);
    SELECT t.piano INTO v_attuale FROM public.tenant t WHERE t.id = p_azienda
      FOR NO KEY UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'crm_azioni: azienda inesistente' USING ERRCODE = 'CRM04';
    END IF;
    IF v_attuale IS DISTINCT FROM p_atteso THEN
      RAISE EXCEPTION 'crm_azioni: valore cambiato nel frattempo' USING ERRCODE = 'CRM05';
    END IF;

    UPDATE public.tenant SET piano = p_nuovo, aggiornato_il = now()
      WHERE id = p_azienda;
    INSERT INTO public.audit_log (tenant_id, attore, azione, entita_tipo, entita_id, prima, dopo,
        motivo, request_id, progressivo, hash)
      VALUES (p_azienda, 'piattaforma', 'cambia_piano', 'azienda', p_azienda,
        jsonb_build_object('piano', v_attuale), jsonb_build_object('piano', p_nuovo),
        v_testo, p_request_id, 0, '');
    INSERT INTO crm.registro (attore, operatore_id, azione, azienda_id, dettagli, ip, user_agent,
        request_id)
      VALUES ('operatore', p_operatore, 'azienda.piano_cambiato', p_azienda,
        jsonb_build_object('prima', jsonb_build_object('piano', v_attuale),
          'dopo', jsonb_build_object('piano', p_nuovo),
          'causale', p_causale, 'motivo', btrim(p_motivo), 'sessione', p_sessione),
        p_ip, left(p_user_agent, 200), p_request_id);
    -- Di nuovo, per ultima: la sessione può essere stata chiusa mentre si aspettava la riga
    -- dell'azienda o il turno dei registri. Se non vale più si annulla tutto.
    IF NOT crm_azioni.sessione_valida(p_operatore, p_sessione) THEN
      RAISE EXCEPTION 'crm_azioni: sessione non valida' USING ERRCODE = 'CRM01';
    END IF;
  END
  $$;
--> statement-breakpoint

-- `p_modifiche` ha solo le chiavi da cambiare: `true`, `false` o `null` (torna a ciò che prevede il
-- piano). Le altre, anche quelle che il CRM non conosce, restano come sono e non si mostrano.
CREATE FUNCTION crm_azioni.cambia_eccezioni(
    p_azienda uuid, p_atteso jsonb, p_modifiche jsonb, p_causale text, p_motivo text,
    p_operatore uuid, p_sessione uuid, p_ip text, p_user_agent text, p_request_id text)
  RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  SET app.tenant_id = ''
  SET app.user_id = ''
  AS $$
  DECLARE
    v_attuale jsonb;
    v_testo text;
    v_prima jsonb;
    v_dopo jsonb;
  BEGIN
    IF NOT crm_azioni.sessione_valida(p_operatore, p_sessione) THEN
      RAISE EXCEPTION 'crm_azioni: sessione non valida' USING ERRCODE = 'CRM01';
    END IF;
    IF p_modifiche IS NULL OR jsonb_typeof(p_modifiche) <> 'object' THEN
      RAISE EXCEPTION 'crm_azioni: eccezioni non valide' USING ERRCODE = 'CRM02';
    END IF;
    IF (SELECT count(*) FROM jsonb_each(p_modifiche)) NOT BETWEEN 1 AND 50
       OR EXISTS (SELECT 1 FROM jsonb_each(p_modifiche) m
                  WHERE m.key !~ '^[a-z][a-z0-9_]{0,63}$'
                    OR jsonb_typeof(m.value) NOT IN ('boolean', 'null')) THEN
      RAISE EXCEPTION 'crm_azioni: eccezioni non valide' USING ERRCODE = 'CRM02';
    END IF;
    SELECT p.testo INTO v_testo FROM crm_azioni.passaggi() p
      WHERE p.azione = 'cambia_eccezioni' AND p.causale = p_causale;
    IF v_testo IS NULL THEN
      RAISE EXCEPTION 'crm_azioni: passaggio o causale non ammessi' USING ERRCODE = 'CRM02';
    END IF;
    IF coalesce(length(btrim(p_motivo)), 0) NOT BETWEEN 10 AND 500 THEN
      RAISE EXCEPTION 'crm_azioni: motivo non valido' USING ERRCODE = 'CRM03';
    END IF;

    PERFORM set_config('app.tenant_id', p_azienda::text, true);
    SELECT t.feature_flags INTO v_attuale FROM public.tenant t WHERE t.id = p_azienda
      FOR NO KEY UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'crm_azioni: azienda inesistente' USING ERRCODE = 'CRM04';
    END IF;
    IF v_attuale IS DISTINCT FROM p_atteso THEN
      RAISE EXCEPTION 'crm_azioni: valore cambiato nel frattempo' USING ERRCODE = 'CRM05';
    END IF;
    -- Un valore che non è vero/falso non è un'eccezione del cliente: non si tocca e non si mostra.
    IF EXISTS (SELECT 1 FROM jsonb_each(p_modifiche) m
               WHERE jsonb_typeof(v_attuale -> m.key) NOT IN ('boolean', 'null')) THEN
      RAISE EXCEPTION 'crm_azioni: eccezioni non valide' USING ERRCODE = 'CRM02';
    END IF;
    SELECT jsonb_object_agg(m.key, coalesce(v_attuale -> m.key, 'null'::jsonb)),
           jsonb_object_agg(m.key, m.value)
      INTO v_prima, v_dopo
      FROM jsonb_each(p_modifiche) m
      WHERE coalesce(v_attuale -> m.key, 'null'::jsonb) <> m.value;
    IF v_dopo IS NULL OR jsonb_typeof(v_attuale) <> 'object' THEN
      RAISE EXCEPTION 'crm_azioni: nessuna eccezione da cambiare' USING ERRCODE = 'CRM02';
    END IF;

    UPDATE public.tenant SET feature_flags =
        (v_attuale - ARRAY(SELECT m.key FROM jsonb_each(v_dopo) m))
        || coalesce((SELECT jsonb_object_agg(m.key, m.value) FROM jsonb_each(v_dopo) m
                     WHERE m.value <> 'null'::jsonb), '{}'::jsonb), aggiornato_il = now()
      WHERE id = p_azienda;
    INSERT INTO public.audit_log (tenant_id, attore, azione, entita_tipo, entita_id, prima, dopo,
        motivo, request_id, progressivo, hash)
      VALUES (p_azienda, 'piattaforma', 'cambia_eccezioni', 'azienda', p_azienda,
        v_prima, v_dopo,
        v_testo, p_request_id, 0, '');
    INSERT INTO crm.registro (attore, operatore_id, azione, azienda_id, dettagli, ip, user_agent,
        request_id)
      VALUES ('operatore', p_operatore, 'azienda.eccezioni_cambiate', p_azienda,
        jsonb_build_object('prima', v_prima,
          'dopo', v_dopo,
          'causale', p_causale, 'motivo', btrim(p_motivo), 'sessione', p_sessione),
        p_ip, left(p_user_agent, 200), p_request_id);
    -- Di nuovo, per ultima: la sessione può essere stata chiusa mentre si aspettava la riga
    -- dell'azienda o il turno dei registri. Se non vale più si annulla tutto.
    IF NOT crm_azioni.sessione_valida(p_operatore, p_sessione) THEN
      RAISE EXCEPTION 'crm_azioni: sessione non valida' USING ERRCODE = 'CRM01';
    END IF;
  END
  $$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION crm_azioni.passaggi(), crm_azioni.sessione_valida(uuid, uuid),
  crm_azioni.cambia_stato(uuid, text, text, text, text, uuid, uuid, text, text, text),
  crm_azioni.cambia_piano(uuid, text, text, text, text, uuid, uuid, text, text, text),
  crm_azioni.cambia_eccezioni(uuid, jsonb, jsonb, text, text, uuid, uuid, text, text, text)
  FROM PUBLIC;
