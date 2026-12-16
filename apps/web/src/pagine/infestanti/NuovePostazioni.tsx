import { schemaElencoPunti } from '@haccp/shared';
import { AreaTesto, Selezione } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { chiaviQuery, queryLocali } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';

/** F-042: nuove postazioni, una per riga; F-270: nel pannello laterale. */
export function NuovePostazioni({
  tenantId,
  sedeId,
  onChiudi,
  onCreate,
}: {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
  onCreate: (quante: number) => void;
}) {
  const { t } = useTranslation('infestanti');
  const id = useId();
  const queryClient = useQueryClient();
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const [righe, setRighe] = useState('');
  const [localeId, setLocaleId] = useState('');
  const [tentato, setTentato] = useState(false);
  const crea = useMutation({
    mutationFn: (nomi: string[]) =>
      api.post(
        `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/punti-controllo/guidata`,
        {
          template: 'infestanti',
          apparecchi: nomi.map((nome) => ({ nome, localeId: localeId || null })),
        },
        schemaElencoPunti,
      ),
    onSuccess: async (create) => {
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.punti(tenantId, sedeId) });
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.modelli(tenantId) });
      onCreate(create.punti.length);
    },
  });

  const nomi = righe
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean);
  const senzaNomi = tentato && nomi.length === 0;

  return (
    <PannelloModulo
      titolo={t('nuove')}
      onChiudi={onChiudi}
      onInvia={() => {
        setTentato(true);
        if (nomi.length > 0) crea.mutate(nomi);
      }}
      azione={t('crea')}
      azioneInCorso={t('inCorso')}
      inCorso={crea.isPending}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-nomi`} className="font-medium md:text-sm">
          {t('nomi')}
        </label>
        <AreaTesto
          data-autofocus=""
          errore={senzaNomi}
          id={`${id}-nomi`}
          rows={5}
          value={righe}
          onChange={(e) => {
            setRighe(e.currentTarget.value);
          }}
          aria-describedby={`${id}-aiuto${senzaNomi ? ` ${id}-errore` : ''}`}
        />
        <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
          {t('aiutoNomi')}
        </p>
        {senzaNomi ? (
          <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
            {t('erroreNomi')}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-locale`} className="font-medium md:text-sm">
          {t('locale')}
        </label>
        <Selezione
          id={`${id}-locale`}
          value={localeId}
          onChange={(e) => {
            setLocaleId(e.target.value);
          }}
        >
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
