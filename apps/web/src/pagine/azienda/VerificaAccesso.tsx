import { RUOLI, schemaRispostaVerificaAccesso, type Ruolo } from '@haccp/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const chiave = (tenantId: string) => ['tenant', tenantId, 'verifica-accesso'] as const;
const percorso = (tenantId: string) =>
  `/t/${encodeURIComponent(tenantId)}/azienda/verifica-accesso`;

/**
 * F-236: l'Amministratore sceglie per quali ruoli l'accesso richiede anche il codice via email.
 * Chi legge le persone (`utenti: lettura`) vede la scelta; solo con `utenti: gestione` la cambia
 * (verificato anche dall'api).
 */
export function VerificaAccesso({
  tenantId,
  modificabile,
}: {
  tenantId: string;
  modificabile: boolean;
}) {
  const { t } = useTranslation('verificaAccesso');
  const id = useId();
  const queryClient = useQueryClient();
  const attuale = useQuery({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(percorso(tenantId), schemaRispostaVerificaAccesso, signal),
  });
  // Scelta in corso di modifica (null = quella salvata).
  const [scelti, setScelti] = useState<Ruolo[] | null>(null);
  const salva = useMutation({
    mutationFn: (ruoli: Ruolo[]) =>
      api.put(percorso(tenantId), { ruoli }, schemaRispostaVerificaAccesso),
    onSuccess: (dopo) => {
      queryClient.setQueryData(chiave(tenantId), dopo);
      setScelti(null);
    },
  });

  const ruoli = scelti ?? attuale.data?.ruoli ?? [];
  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    salva.mutate(ruoli);
  }

  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby={`${id}-titolo`}
    >
      <h2 id={`${id}-titolo`} className="text-titolo-sezione">
        {t('titolo')}
      </h2>
      <p className="text-sm text-neutro-600">{t('spiegazione')}</p>
      {attuale.error ? <AvvisoErrore errore={attuale.error} /> : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess && scelti === null ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      {attuale.isPending ? <p role="status">{t('caricamento')}</p> : null}
      {attuale.data ? (
        <form noValidate onSubmit={invia} className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-medium md:text-sm">{t('legenda')}</legend>
            {RUOLI.map((r) => (
              <label key={r} className="flex min-h-tocco items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5"
                  name="ruoli"
                  value={r}
                  checked={ruoli.includes(r)}
                  disabled={!modificabile}
                  onChange={(e) => {
                    const { checked } = e.currentTarget;
                    salva.reset();
                    setScelti(RUOLI.filter((x) => (x === r ? checked : ruoli.includes(x))));
                  }}
                />
                <span>{t(`ruoli.${r}`)}</span>
              </label>
            ))}
          </fieldset>
          {ruoli.length === 0 ? <p className="text-sm">{t('nessuno')}</p> : null}
          {modificabile ? (
            <InviaModulo
              inCorso={salva.isPending}
              testo={t('salva')}
              testoInCorso={t('salvataggio')}
            />
          ) : (
            <p className="text-sm text-neutro-600">{t('soloAmministratore')}</p>
          )}
        </form>
      ) : null}
    </section>
  );
}
