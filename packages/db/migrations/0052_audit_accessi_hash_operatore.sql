-- F-130: l'operatore del reset assistito della 2FA entra nell'hash della riga solo quando è
-- presente, così le righe esistenti (operatore nullo) mantengono lo stesso hash.
CREATE OR REPLACE FUNCTION audit_accessi_hash(r audit_accessi) RETURNS text
  LANGUAGE sql STABLE
  AS $$
    SELECT encode(sha256(convert_to(
      coalesce(r.hash_prec, '') || (
        jsonb_build_object(
          'progressivo', r.progressivo,
          'il', to_char(r.il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
          'utente_id', r.utente_id,
          'azione', r.azione,
          'email', r.email,
          'ip', r.ip,
          'user_agent', r.user_agent,
          'request_id', r.request_id
        ) || CASE
          WHEN r.operatore IS NULL THEN '{}'::jsonb
          ELSE jsonb_build_object('operatore', r.operatore)
        END
      )::text, 'UTF8')), 'hex')
  $$;
