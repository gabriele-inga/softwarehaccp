import { schemaElencoPunti } from '@haccp/shared';
import { AreaTesto, Selezione } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { chiaviQuery, queryLocali, queryTemplate } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/**
 * F-039: aggiunta guidata, un punto per riga dal template scelto, senza limiti né frequenza.
 * F-270: nel pannello laterale aperto da «Nuovo punto».
 */
export function NuoviPunti({
  tenantId,
  sede,
  onChiudi,
  onCreati,
}: {
  tenantId: string;
  sede: { id: string; nome: string };
  onChiudi: () => void;
  onCreati: (quanti: number) => void;
}) {
  const { t } = useTranslation('punti');
  const id = useId();
  const queryClient = useQueryClient();
  const template = useQuery(queryTemplate(tenantId));
  const locali = useQuery(queryLocali(tenantId, sede.id));
  const [righe, setRighe] = useState('');
  const [tentato, setTentato] = useState(false);
  const nomi = righe
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean);
  const crea = useMutation({
    mutationFn: (dati: {
      template: string;
      apparecchi: { nome: string; localeId: string | null }[];
    }) =>
      api.post(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sede.id)}/punti-controllo/guidata`,
        dati,
        schemaElencoPunti,
      ),
    onSuccess: async (creati) => {
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.punti(tenantId, sede.id) });
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.modelli(tenantId) });
      onCreati(creati.punti.length);
    },
  });

  function invia(modulo: HTMLFormElement) {
    setTentato(true);
    const dati = new FormData(modulo);
    const tipo = String(dati.get('template') ?? '');
    if (nomi.length === 0 || !tipo) return;
    const localeId = String(dati.get('localeId') ?? '') || null;
    crea.mutate({ template: tipo, apparecchi: nomi.map((nome) => ({ nome, localeId })) });
  }
  const senzaNomi = tentato && nomi.length === 0;

  return (
    <PannelloModulo
      titolo={t('nuovo')}
      descrizione={t('sede', { nome: sede.nome })}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('crea')}
      azioneInCorso={crea.isPending ? t('inCorso') : t('crea')}
      // Finché i template non sono caricati il tipo di registro sarebbe vuoto.
      inCorso={crea.isPending || !template.data}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-template`} className="font-medium md:text-sm">
          {t('template')}
        </label>
        <Selezione id={`${id}-template`} name="template" data-autofocus="">
          {template.data?.template.map((x) => (
            <option key={x.codice} value={x.codice}>
              {x.nome}
            </option>
          ))}
        </Selezione>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-apparecchi`} className="font-medium md:text-sm">
          {t('apparecchi')}
        </label>
        <AreaTesto
          id={`${id}-apparecchi`}
          rows={5}
          value={righe}
          errore={senzaNomi}
          onChange={(e) => {
            setRighe(e.currentTarget.value);
          }}
          aria-describedby={`${id}-aiuto${senzaNomi ? ` ${id}-errore` : ''}`}
        />
        <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
          {t('aiutoApparecchi')}
        </p>
        {senzaNomi ? (
          <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
            {t('erroreApparecchi')}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-locale`} className="font-medium md:text-sm">
          {t('locale')}
        </label>
        <Selezione id={`${id}-locale`} name="localeId">
          <option value="">{t('nessunLocale')}</option>
          {locali.data?.locali.map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </Selezione>
      </div>
    </PannelloModulo>
  );
}
