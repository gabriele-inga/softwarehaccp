import { schemaNomeUtente } from '@haccp/shared';
import { Avviso, Pulsante } from '@haccp/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { querySessione } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { erroriLocali, erroriServer, valoriModulo, type ErroriCampi } from '../accesso/comune.js';

/** F-264: nome e cognome dell'account, uguali in tutte le aziende. */
export function CambioNome({ nome, cognome }: { nome: string; cognome: string | null }) {
  const { t } = useTranslation('profilo');
  const cache = useQueryClient();
  const [campi, setCampi] = useState<ErroriCampi>({});
  const salva = useMutation({
    mutationFn: (dati: { nome: string; cognome: string }) => api.patch('/me', dati),
    onSuccess: () => cache.invalidateQueries({ queryKey: querySessione.queryKey }),
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = valoriModulo(e.currentTarget);
    const dati = { nome: v['nome'] ?? '', cognome: v['cognome'] ?? '' };
    const valido = schemaNomeUtente.safeParse(dati).success;
    setCampi(valido ? {} : (erroriLocali(schemaNomeUtente, dati) as ErroriCampi));
    if (valido) salva.mutate(dati);
  }

  const errori = { ...erroriServer(salva.error), ...campi };
  return (
    <section className="flex flex-col gap-4" aria-labelledby="titolo-nome">
      <div className="flex flex-col gap-2">
        <h2 id="titolo-nome" className="text-titolo-sezione">
          {t('nomeCognome.titolo')}
        </h2>
        <p className="text-sm text-neutro-600">{t('nomeCognome.spiegazione')}</p>
      </div>
      <form
        noValidate
        onSubmit={invia}
        onChange={() => {
          if (salva.isSuccess) salva.reset();
        }}
        className="flex max-w-md flex-col gap-4"
      >
        <Campo
          etichetta={t('nomeCognome.nome')}
          name="nome"
          autoComplete="given-name"
          defaultValue={nome}
          maxLength={100}
          required
          errori={errori['nome']}
        />
        <Campo
          etichetta={t('nomeCognome.cognome')}
          name="cognome"
          autoComplete="family-name"
          defaultValue={cognome ?? ''}
          maxLength={100}
          errori={errori['cognome']}
        />
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        {salva.isSuccess ? (
          <Avviso tono="successo" role="status">
            <p>{t('nomeCognome.salvato')}</p>
          </Avviso>
        ) : null}
        <Pulsante type="submit" className="self-start" disabled={salva.isPending}>
          {salva.isPending ? t('nomeCognome.inCorso') : t('nomeCognome.salva')}
        </Pulsante>
      </form>
    </section>
  );
}
