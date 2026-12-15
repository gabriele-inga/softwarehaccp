import type { Giacenza, StatoScadenza } from '@haccp/shared';
import { IndicatoreStato, type Stato } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryGiacenze } from '../../api/giacenze.js';

/** `AAAA-MM-GG` → `GG/MM/AAAA` senza passare dal fuso del dispositivo. */
export const dataBreve = (d: string) => d.split('-').reverse().join('/');

const ASPETTO: Partial<Record<StatoScadenza, Stato>> = {
  scaduto: 'critico',
  in_scadenza: 'attenzione',
  valido: 'ok',
};

/** Stato della data (colore, simbolo e testo) di una giacenza aperta. */
export function StatoData({ g }: { g: Giacenza }) {
  const { t } = useTranslation('giacenze');
  const stato = ASPETTO[g.statoScadenza];
  const s = g.statoScadenza;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {stato && s !== 'nessuna' ? (
        <IndicatoreStato stato={stato}>{t(`stati.${s}`)}</IndicatoreStato>
      ) : null}
      <span className="text-neutro-700">
        {g.scadenza ? t('entro', { data: dataBreve(g.scadenza) }) : t('senzaData')}
      </span>
    </span>
  );
}

/**
 * F-146: in «Oggi», gli alimenti etichettati scaduti o in scadenza della sede (nulla se non ce
 * ne sono o se l'utente non vede i registri). F-270: in un file suo, così la pagina iniziale non
 * si porta dietro tutta la pagina delle giacenze (F-267).
 */
export function GiacenzeDaControllare({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('giacenze');
  const elenco = useQuery({ ...queryGiacenze(tenantId, sedeId, 'aperte'), retry: false });
  const daControllare =
    elenco.data?.giacenze.filter(
      (g) => g.statoScadenza === 'scaduto' || g.statoScadenza === 'in_scadenza',
    ) ?? [];
  if (daControllare.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-label={t('oggi.titolo')}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-neutro-700">
        {t('oggi.titolo')} ({daControllare.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {daControllare.map((g) => (
          <li key={g.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-3">
            <span className="font-medium">
              {g.nome} · {t('lotto', { lotto: g.lottoInterno })}
            </span>
            <StatoData g={g} />
          </li>
        ))}
      </ul>
      <Link
        to="/t/$tenantId/giacenze"
        params={{ tenantId }}
        className="flex min-h-tocco items-center justify-between gap-3 rounded-lg border border-bordo-controllo bg-superficie px-4 font-medium"
      >
        <span>{t('oggi.apri')}</span>
        <ChevronRight aria-hidden="true" className="size-5" />
      </Link>
    </section>
  );
}
