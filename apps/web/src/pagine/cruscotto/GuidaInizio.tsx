import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Circle, CircleCheck } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { queryManuale } from '../../api/manuali.js';
import { queryPersone } from '../../api/persone.js';
import { queryContesto } from '../../api/query.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { puoLeggere } from '../../menu.js';
import { PulsanteChiudi } from './CardSuggerimenti.js';

/** Firma della guida tra i suggerimenti chiusi: cambia solo se cambiano i passi. */
export const FIRMA_GUIDA = 'passi-1';

type IdPasso = 'punti' | 'persone' | 'manuale';
type PercorsoAzienda = '/t/$tenantId/oggi';

/**
 * F-262 (difetto M-10): la sede non ha ancora punti di controllo, quindi il cruscotto non ha
 * nulla da misurare. Al posto di numeri a zero, una guida ai prossimi passi: creare i punti di
 * controllo, invitare le persone, caricare il manuale. Ogni passo compare solo a chi può farlo e
 * risulta «Fatto» dai dati veri (persone o inviti oltre a chi guarda, manuale della sede).
 */
export function GuidaInizio({
  tenantId,
  sedeId,
  onChiudi,
}: {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('dashboard');
  const idTitolo = useId();
  const contesto = useQuery(queryContesto(tenantId));
  const conPersone = puoLeggere('utenti', contesto.data);
  const conManuale = puoLeggere('documenti', contesto.data);
  const persone = useQuery({ ...queryPersone(tenantId), enabled: conPersone });
  const manuale = useQuery({ ...queryManuale(tenantId, sedeId), enabled: conManuale });

  const passi: { id: IdPasso; to: PercorsoAzienda; fatto: boolean }[] = [
    // La guida compare proprio perché i punti mancano.
    {
      id: 'punti',
      to: '/t/$tenantId/impostazioni/punti-controllo' as PercorsoAzienda,
      fatto: false,
    },
    ...(conPersone
      ? [
          {
            id: 'persone' as const,
            to: '/t/$tenantId/impostazioni/persone' as PercorsoAzienda,
            fatto: (persone.data?.membri.length ?? 0) + (persone.data?.inviti.length ?? 0) > 1,
          },
        ]
      : []),
    ...(conManuale
      ? [
          {
            id: 'manuale' as const,
            to: '/t/$tenantId/documenti/manuale' as PercorsoAzienda,
            fatto: manuale.data?.dettaglio != null,
          },
        ]
      : []),
  ];
  const fatti = passi.filter((p) => p.fatto).length;
  const prossimo = passi.find((p) => !p.fatto)?.id;

  return (
    <section
      aria-labelledby={idTitolo}
      data-testid="guida-inizio"
      className="relative grid overflow-hidden rounded-lg bg-superficie shadow-scheda lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]"
    >
      <div className="flex items-center gap-4 p-4 pr-12 md:p-5 lg:flex-col lg:items-start lg:gap-3 lg:pr-5">
        <IllustrazioneControlli className="w-24 md:w-32 lg:w-40" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={idTitolo} className="text-titolo-sezione">
            {t('guida.titolo')}
          </h2>
          <p className="max-w-prose text-sm text-neutro-600">{t('guida.testo')}</p>
          <div className="mt-1.5 flex max-w-64 flex-col gap-1.5">
            <p className="text-xs font-semibold text-neutro-700 tabular-nums">
              {t('guida.completati', { fatti, totale: passi.length })}
            </p>
            <span
              aria-hidden="true"
              className="block h-1.5 overflow-hidden rounded-full bg-primario/15"
            >
              <span
                className="block h-full rounded-full bg-linear-to-r from-dato-alto to-dato-basso"
                style={{ width: `${String((fatti * 100) / passi.length)}%` }}
              />
            </span>
          </div>
        </div>
      </div>
      {/* Su desktop la X sta sopra la prima riga: i pulsanti dei passi le lasciano il posto. */}
      <ol className="flex flex-col divide-y divide-primario/10 border-t border-primario/10 lg:border-t-0 lg:border-l lg:pr-8">
        {passi.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 md:px-5">
            {p.fatto ? (
              <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-stato-ok" />
            ) : (
              <Circle aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
            )}
            <div className="flex min-w-0 flex-1 basis-48 flex-col">
              <h3 className="text-sm font-semibold">
                {t(`guida.passi.${p.id}.titolo`)}
                <span className="sr-only">
                  {' · '}
                  {p.fatto ? t('guida.fatto') : t('guida.daFare')}
                </span>
              </h3>
              <p className="text-sm text-neutro-600">{t(`guida.passi.${p.id}.testo`)}</p>
            </div>
            {p.fatto ? (
              <span aria-hidden="true" className="text-sm font-semibold text-stato-ok">
                {t('guida.fatto')}
              </span>
            ) : (
              <Pulsante asChild variante={p.id === prossimo ? 'primario' : 'secondario'}>
                <Link to={p.to} params={{ tenantId }}>
                  {t(`guida.passi.${p.id}.azione`)}
                </Link>
              </Pulsante>
            )}
          </li>
        ))}
      </ol>
      <PulsanteChiudi nome={t('guida.chiudi')} onChiudi={onChiudi} />
    </section>
  );
}
