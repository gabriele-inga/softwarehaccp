import type { SezionePiano } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { queryProposte, useProposte } from '../../api/piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

/**
 * F-152: proposte di aggiornamento nate dalle modifiche della configurazione. Il piano in vigore
 * non cambia: si accolgono in una revisione in bozza (poi approvata) o si ignorano.
 */
export function Proposte({
  tenantId,
  pianoId,
  sezioni,
  scrittura,
  onBozza,
}: {
  tenantId: string;
  pianoId: string;
  sezioni: readonly SezionePiano[];
  scrittura: boolean;
  onBozza: (versioneId: string) => void;
}) {
  const { t } = useTranslation('proposte');
  const proposte = useQuery(queryProposte(tenantId, pianoId));
  const op = useProposte(tenantId, pianoId);
  const elenco = proposte.data?.proposte ?? [];
  if (elenco.length === 0) return null;
  const titolo = (chiave: string) => sezioni.find((s) => s.chiave === chiave)?.titolo ?? chiave;
  return (
    <section
      className="flex flex-col gap-2 rounded-lg border-2 border-tono-attenzione bg-superficie p-4 shadow-scheda"
      aria-labelledby="titolo-proposte"
    >
      <h2 id="titolo-proposte" className="text-titolo-sezione">
        {t('titolo', { count: elenco.length })}
      </h2>
      <p className="text-sm text-neutro-600">{t('spiegazione')}</p>
      <ul className="flex flex-col divide-y divide-primario/10">
        {elenco.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2">
            <span className="flex min-w-0 flex-col">
              <span className="font-medium [overflow-wrap:anywhere]">{p.descrizione}</span>
              {p.sezioni.length > 0 ? (
                <span className="text-sm text-neutro-600">
                  {t('daRivedere', { sezioni: p.sezioni.map(titolo).join(', ') })}
                </span>
              ) : null}
            </span>
            {scrittura ? (
              <Pulsante
                variante="fantasma"
                className="shrink-0"
                aria-label={t('ignoraDi', { descrizione: p.descrizione })}
                onClick={() => {
                  op.ignora.mutate(p.id);
                }}
              >
                {t('ignora')}
              </Pulsante>
            ) : null}
          </li>
        ))}
      </ul>
      {[op.prepara.error, op.ignora.error].map((e, i) =>
        e ? <AvvisoErrore key={i} errore={e} /> : null,
      )}
      {scrittura ? (
        <Pulsante
          className="self-start"
          disabled={op.prepara.isPending}
          onClick={() => {
            op.prepara.mutate(
              elenco.map((p) => p.id),
              {
                onSuccess: (v) => {
                  onBozza(v.id);
                },
              },
            );
          }}
        >
          {t('prepara')}
        </Pulsante>
      ) : null}
    </section>
  );
}
