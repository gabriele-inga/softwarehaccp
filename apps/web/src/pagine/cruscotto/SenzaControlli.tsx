import type { Oggi } from '@haccp/shared';
import { classi, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryContesto, queryPunti } from '../../api/query.js';
import { puoLeggere, puoScrivere } from '../../menu.js';

/** Nessun controllo di nessun tipo oggi: né da fare, né mancato, né fatto, né a evento. */
export const senzaControlli = (d: Oggi | undefined): boolean =>
  d !== undefined && d.daFare.length + d.mancati.length + d.fatti.length + d.aEvento.length === 0;

/**
 * F-404 (collaudo B-11): la sede non ha controlli. Un'azienda appena creata non ha punti di
 * controllo, e senza una spiegazione sembra che sia tutto a posto. A chi può configurarli si
 * dice che cosa fare con un pulsante: «Crea il primo punto di controllo» se non ce n'è nessuno,
 * «Completa i punti di controllo» se ci sono ma manca la frequenza. Agli altri, a chi chiedere.
 */
export function SenzaControlli({
  tenantId,
  sedeId,
  compatto = false,
}: {
  tenantId: string;
  sedeId: string;
  /** Dentro una scheda del cruscotto: testo piccolo. */
  compatto?: boolean;
}) {
  const { t } = useTranslation('oggi');
  const contesto = useQuery(queryContesto(tenantId));
  const configura = puoScrivere('config_registri', contesto.data);
  const punti = useQuery({
    ...queryPunti(tenantId, sedeId),
    enabled: puoLeggere('config_registri', contesto.data),
  });
  const nessunPunto = punti.data?.punti.length === 0;

  return (
    <div className="flex flex-col items-start gap-3" data-testid="senza-controlli">
      <p className={classi('font-medium text-neutro-900', compatto && 'text-sm')}>
        {nessunPunto ? t('senzaPunti.titolo') : t('nessunaConfigurazione')}
      </p>
      <p className={classi('text-neutro-600', compatto ? 'text-sm' : 'max-w-prose')}>
        {configura
          ? nessunPunto
            ? t('senzaPunti.spiegazione')
            : t('senzaPunti.completa')
          : t('senzaPunti.chiedi')}
      </p>
      {configura && punti.data ? (
        <Pulsante asChild variante="primario">
          <Link to="/t/$tenantId/impostazioni/punti-controllo" params={{ tenantId }} search={{}}>
            {nessunPunto ? <Plus aria-hidden="true" className="size-5" /> : null}
            {nessunPunto ? t('senzaPunti.crea') : t('senzaPunti.apri')}
          </Link>
        </Pulsante>
      ) : null}
    </div>
  );
}
