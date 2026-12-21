-- F-342: CRM interno, lettura dei dati del programma (docs/12-crm.md §1, §2, §3.3).
-- Eseguita come app_owner. Il servizio del CRM non legge mai una tabella del programma: chiama
-- queste funzioni, che dopo le migrazioni passano al ruolo senza accesso `crm_lettore`
-- (`assegnaFunzioniCrm`) e diventano eseguibili solo da `crm_app`.
--
-- `crm_lettore` legge solo le colonne concesse qui sotto: il resto lo rifiuta PostgreSQL.
-- La RLS forzata si supera con una policy di sola lettura riservata a `crm_lettore`; le policy
-- restrittive sulle sedi con l'attributo `SET app.sedi = '*'`, che vale solo dentro la funzione.
-- Nessuna policy esistente è modificata. Nessuna funzione legge `app.user_id` o `app.tenant_id`,
-- nessuna restituisce identificativi di persone: escono giorni e numeri per azienda.
-- Una migrazione futura che cambia una di queste funzioni la elimina e la ricrea (dopo il
-- passaggio di proprietà `app_owner` non può più fare CREATE OR REPLACE).

-- ── Colonne leggibili (elenco COLONNE_LETTE_CRM) ─────────────────────────────────────────
GRANT SELECT (id, ragione_sociale, piva, tipologia_attivita, piano, feature_flags, stato, creato_il)
  ON public.tenant TO crm_lettore;
--> statement-breakpoint
GRANT SELECT (id, tenant_id, nome, comune, provincia, archiviata_il, creato_il)
  ON public.sede TO crm_lettore;
--> statement-breakpoint
GRANT SELECT (tenant_id, utente_id, ruolo, stato, valido_dal, valido_al)
  ON public.membership TO crm_lettore;
--> statement-breakpoint
GRANT SELECT (id, stato, giro_iniziale_il) ON public.utente TO crm_lettore;
--> statement-breakpoint
GRANT SELECT (tenant_id, accettato_il) ON public.invito TO crm_lettore;
--> statement-breakpoint
GRANT SELECT (il, utente_id, azione) ON public.audit_accessi TO crm_lettore;
--> statement-breakpoint
GRANT SELECT (tenant_id, il, attore, utente_id, azione, entita_tipo)
  ON public.audit_log TO crm_lettore;
--> statement-breakpoint
GRANT SELECT (tenant_id, dimensione) ON public.file TO crm_lettore;
--> statement-breakpoint

-- ── Policy di sola lettura, solo per crm_lettore ─────────────────────────────────────────
-- Sulle sei tabelle con RLS. `utente` e `audit_accessi` non hanno RLS.
CREATE POLICY crm_lettura ON public.tenant FOR SELECT TO crm_lettore USING (true);
--> statement-breakpoint
CREATE POLICY crm_lettura ON public.sede FOR SELECT TO crm_lettore USING (true);
--> statement-breakpoint
CREATE POLICY crm_lettura ON public.membership FOR SELECT TO crm_lettore USING (true);
--> statement-breakpoint
CREATE POLICY crm_lettura ON public.invito FOR SELECT TO crm_lettore USING (true);
--> statement-breakpoint
CREATE POLICY crm_lettura ON public.audit_log FOR SELECT TO crm_lettore USING (true);
--> statement-breakpoint
CREATE POLICY crm_lettura ON public.file FOR SELECT TO crm_lettore USING (true);
--> statement-breakpoint

-- ── Anagrafica ───────────────────────────────────────────────────────────────────────────
-- Tutte le aziende, oppure una sola. `iscritta_il` è il giorno (fuso di Roma).
CREATE FUNCTION crm_lettura.aziende(p_azienda uuid DEFAULT NULL)
  RETURNS TABLE (
    azienda_id uuid, ragione_sociale text, piva text, tipologia_attivita text, piano text,
    feature_flags jsonb, stato text, iscritta_il date, sedi_attive integer, comuni text[])
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  SET app.sedi = '*'
  AS $$
    SELECT t.id, t.ragione_sociale, t.piva, t.tipologia_attivita, t.piano, t.feature_flags,
           t.stato::text, (t.creato_il AT TIME ZONE 'Europe/Rome')::date,
           (SELECT count(*)::integer FROM public.sede s
              WHERE s.tenant_id = t.id AND s.archiviata_il IS NULL),
           coalesce((SELECT array_agg(DISTINCT btrim(s.comune) ORDER BY btrim(s.comune))
                       FROM public.sede s
                      WHERE s.tenant_id = t.id AND s.archiviata_il IS NULL
                        AND btrim(coalesce(s.comune, '')) <> ''), '{}'::text[])
    FROM public.tenant t
    WHERE p_azienda IS NULL OR t.id = p_azienda
  $$;
--> statement-breakpoint

CREATE FUNCTION crm_lettura.sedi(p_azienda uuid)
  RETURNS TABLE (nome text, comune text, provincia text, archiviata boolean)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  SET app.sedi = '*'
  AS $$
    SELECT s.nome, s.comune, s.provincia, s.archiviata_il IS NOT NULL
    FROM public.sede s
    WHERE s.tenant_id = p_azienda
    ORDER BY s.archiviata_il IS NOT NULL, s.nome
  $$;
--> statement-breakpoint

-- ── Utilizzo, una riga per azienda ───────────────────────────────────────────────────────
-- Definizioni in docs/12-crm.md §2. In breve:
--  · utente che conta: appartenenza attiva e valida adesso, utente attivo;
--  · un accesso si attribuisce a un'azienda solo se l'utente conta in una sola azienda non
--    disdetta (chi lavora per più aziende conta dove fa un'operazione);
--  · finestre a giorni di calendario di Roma: da 00:00 di oggi − (N − 1) ad adesso;
--  · azienda disdetta: nessun accesso attribuito e utenti attivi 0.
-- Il collegamento persona → azienda resta qui dentro: escono giorni e numeri.
CREATE FUNCTION crm_lettura.utilizzo_aziende()
  RETURNS TABLE (
    azienda_id uuid, adesso timestamptz, ultimo_accesso date, ultima_operazione date,
    utenti_attivi_7 integer, utenti_attivi_30 integer, utenti_totali integer,
    primo_invito_accettato date, giro_finito date, prima_registrazione date,
    sedi_attive integer, prima_sede date, spazio_byte bigint)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  SET app.sedi = '*'
  AS $$
    WITH tempo AS (
      SELECT g.adesso,
             ((g.oggi - 6)::timestamp AT TIME ZONE 'Europe/Rome') AS da_7,
             ((g.oggi - 29)::timestamp AT TIME ZONE 'Europe/Rome') AS da_30
      FROM (SELECT now() AS adesso, (now() AT TIME ZONE 'Europe/Rome')::date AS oggi) g
    ),
    conta AS (
      SELECT m.tenant_id, m.utente_id, m.ruolo, u.giro_iniziale_il,
             t.stato = 'disdetto' AS disdetta,
             count(*) FILTER (WHERE t.stato <> 'disdetto')
               OVER (PARTITION BY m.utente_id) AS aziende_vive
      FROM public.membership m
      JOIN public.utente u ON u.id = m.utente_id AND u.stato = 'attivo'
      JOIN public.tenant t ON t.id = m.tenant_id
      WHERE m.stato = 'attivo' AND m.valido_dal <= now()
        AND (m.valido_al IS NULL OR m.valido_al > now())
    ),
    persona AS (
      SELECT c.tenant_id, c.ruolo, c.giro_iniziale_il, c.disdetta,
             CASE WHEN c.aziende_vive = 1 AND NOT c.disdetta THEN
               (SELECT max(a.il) FROM public.audit_accessi a
                 WHERE a.utente_id = c.utente_id
                   AND a.azione IN ('registrazione', 'login', 'login_pin'))
             END AS accesso,
             (SELECT max(l.il) FROM public.audit_log l, tempo
               WHERE l.tenant_id = c.tenant_id AND l.utente_id = c.utente_id
                 AND l.attore = 'utente' AND l.il >= tempo.da_30) AS operazione
      FROM conta c
    ),
    per_azienda AS (
      SELECT p.tenant_id,
             count(*)::integer AS utenti_totali,
             max(p.accesso) AS ultimo_accesso_attribuito,
             count(*) FILTER (WHERE NOT p.disdetta
               AND greatest(p.accesso, p.operazione) >= tempo.da_7)::integer AS attivi_7,
             count(*) FILTER (WHERE NOT p.disdetta
               AND greatest(p.accesso, p.operazione) >= tempo.da_30)::integer AS attivi_30,
             min(p.giro_iniziale_il) FILTER (WHERE p.ruolo = 'admin') AS giro_finito
      FROM persona p CROSS JOIN tempo
      GROUP BY p.tenant_id, tempo.da_7, tempo.da_30
    )
    SELECT t.id,
           tempo.adesso,
           (greatest(op.ultima, pa.ultimo_accesso_attribuito) AT TIME ZONE 'Europe/Rome')::date,
           (op.ultima AT TIME ZONE 'Europe/Rome')::date,
           coalesce(pa.attivi_7, 0),
           coalesce(pa.attivi_30, 0),
           coalesce(pa.utenti_totali, 0),
           ((SELECT min(i.accettato_il) FROM public.invito i
              WHERE i.tenant_id = t.id AND i.accettato_il IS NOT NULL)
             AT TIME ZONE 'Europe/Rome')::date,
           (pa.giro_finito AT TIME ZONE 'Europe/Rome')::date,
           ((SELECT min(l.il) FROM public.audit_log l
              WHERE l.tenant_id = t.id AND l.attore = 'utente'
                AND l.entita_tipo = 'registrazione' AND l.azione = 'crea')
             AT TIME ZONE 'Europe/Rome')::date,
           sd.attive,
           (sd.prima AT TIME ZONE 'Europe/Rome')::date,
           (SELECT coalesce(sum(f.dimensione), 0)::bigint FROM public.file f
             WHERE f.tenant_id = t.id)
    FROM public.tenant t
    CROSS JOIN tempo
    LEFT JOIN per_azienda pa ON pa.tenant_id = t.id
    CROSS JOIN LATERAL (
      SELECT (SELECT l.il FROM public.audit_log l
               WHERE l.tenant_id = t.id AND l.attore = 'utente'
               ORDER BY l.il DESC LIMIT 1) AS ultima) op
    CROSS JOIN LATERAL (
      SELECT count(*)::integer AS attive, min(s.creato_il) AS prima
      FROM public.sede s
      WHERE s.tenant_id = t.id AND s.archiviata_il IS NULL) sd
  $$;
--> statement-breakpoint

-- ── Operazioni per giorno, tipo e azione ─────────────────────────────────────────────────
-- Solo le operazioni degli utenti (non del sistema né della piattaforma). `entita_tipo` e
-- `azione` sono nomi scritti nel codice del programma, mai testo degli utenti.
CREATE FUNCTION crm_lettura.operazioni_giornaliere(p_dal date, p_al date, p_azienda uuid DEFAULT NULL)
  RETURNS TABLE (azienda_id uuid, giorno date, entita_tipo text, azione text, operazioni integer)
  LANGUAGE plpgsql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  SET app.sedi = '*'
  AS $$
  BEGIN
    IF p_dal IS NULL OR p_al IS NULL OR p_al < p_dal OR p_al - p_dal > 400 THEN
      RAISE EXCEPTION 'crm_lettura.operazioni_giornaliere: intervallo non valido (massimo 400 giorni)'
        USING ERRCODE = 'invalid_parameter_value';
    END IF;
    RETURN QUERY
      SELECT t.id, (l.il AT TIME ZONE 'Europe/Rome')::date, l.entita_tipo, l.azione,
             count(*)::integer
      FROM public.tenant t
      CROSS JOIN LATERAL (
        SELECT g.il, g.entita_tipo, g.azione FROM public.audit_log g
        WHERE g.tenant_id = t.id AND g.attore = 'utente'
          AND g.il >= (p_dal::timestamp AT TIME ZONE 'Europe/Rome')
          AND g.il < ((p_al + 1)::timestamp AT TIME ZONE 'Europe/Rome')) l
      WHERE p_azienda IS NULL OR t.id = p_azienda
      GROUP BY 1, 2, 3, 4;
  END
  $$;
--> statement-breakpoint

-- ── Utenti attivi per settimana (lunedì–domenica, fuso di Roma), per la scheda ───────────
-- Le ultime `p_settimane` settimane, compresa quella in corso; anche quelle a zero.
CREATE FUNCTION crm_lettura.utenti_attivi_settimanali(p_azienda uuid, p_settimane integer)
  RETURNS TABLE (settimana date, utenti_attivi integer)
  LANGUAGE plpgsql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  SET app.sedi = '*'
  AS $$
  DECLARE
    v_lunedi date := date_trunc('week', now() AT TIME ZONE 'Europe/Rome')::date;
    v_dal timestamptz;
  BEGIN
    IF p_settimane IS NULL OR p_settimane NOT BETWEEN 1 AND 53 THEN
      RAISE EXCEPTION 'crm_lettura.utenti_attivi_settimanali: da 1 a 53 settimane'
        USING ERRCODE = 'invalid_parameter_value';
    END IF;
    v_dal := (v_lunedi - 7 * (p_settimane - 1))::timestamp AT TIME ZONE 'Europe/Rome';
    RETURN QUERY
      WITH conta AS (
        SELECT m.tenant_id, m.utente_id, t.stato = 'disdetto' AS disdetta,
               count(*) FILTER (WHERE t.stato <> 'disdetto')
                 OVER (PARTITION BY m.utente_id) AS aziende_vive
        FROM public.membership m
        JOIN public.utente u ON u.id = m.utente_id AND u.stato = 'attivo'
        JOIN public.tenant t ON t.id = m.tenant_id
        WHERE m.stato = 'attivo' AND m.valido_dal <= now()
          AND (m.valido_al IS NULL OR m.valido_al > now())
          AND m.utente_id IN (SELECT m2.utente_id FROM public.membership m2
                               WHERE m2.tenant_id = p_azienda)
      ),
      segni AS (
        SELECT c.utente_id, a.il
        FROM conta c JOIN public.audit_accessi a ON a.utente_id = c.utente_id
        WHERE c.tenant_id = p_azienda AND NOT c.disdetta AND c.aziende_vive = 1
          AND a.azione IN ('registrazione', 'login', 'login_pin') AND a.il >= v_dal
        UNION ALL
        SELECT c.utente_id, l.il
        FROM conta c JOIN public.audit_log l
          ON l.tenant_id = c.tenant_id AND l.utente_id = c.utente_id
        WHERE c.tenant_id = p_azienda AND NOT c.disdetta
          AND l.attore = 'utente' AND l.il >= v_dal
      )
      -- Prima si raggruppa, poi si aggiungono le settimane a zero: contando dentro ogni settimana
      -- `segni` verrebbe riletto da capo ogni volta.
      SELECT s.giorno::date, coalesce(p.utenti, 0)
      FROM generate_series(v_lunedi - 7 * (p_settimane - 1), v_lunedi, interval '7 days') AS s(giorno)
      LEFT JOIN (
        SELECT date_trunc('week', g.il AT TIME ZONE 'Europe/Rome')::date AS lunedi,
               count(DISTINCT g.utente_id)::integer AS utenti
        FROM segni g GROUP BY 1) p ON p.lunedi = s.giorno::date
      ORDER BY 1;
  END
  $$;
--> statement-breakpoint

-- ── Permessi ─────────────────────────────────────────────────────────────────────────────
-- Nessun EXECUTE: lo dà a `crm_app` il passo successivo alle migrazioni, dopo aver passato la
-- proprietà a `crm_lettore`. Finché sono di app_owner queste funzioni non le chiama nessuno.
REVOKE ALL ON FUNCTION crm_lettura.aziende(uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION crm_lettura.sedi(uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION crm_lettura.utilizzo_aziende() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION crm_lettura.operazioni_giornaliere(date, date, uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION crm_lettura.utenti_attivi_settimanali(uuid, integer) FROM PUBLIC;
