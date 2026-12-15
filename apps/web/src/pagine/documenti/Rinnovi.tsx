import type { Scadenza } from '@haccp/shared';
import { ElencoRighe } from '@haccp/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { CalendarClock, ChevronDown, ChevronUp } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IllustrazioneCalendario } from '../../componenti/illustrazioni/index.js';
import { RigaScadenza } from '../../componenti/RigaScadenza.js';
import { SchedaElenco, VuotoElenco } from '../../componenti/SchedaElenco.js';

/**
 * Righe mostrate subito quando l'elenco è lungo: le altre si aprono con «Mostra tutte». Fino a
 * una riga in più si vedono tutte, perché un pulsante per scoprirne una sola non serve.
 */
export const RIGHE_RINNOVI = 5;

/**
 * F-057, ridisegnato in F-263 come «In scadenza» del cruscotto: le scadenze unificate della sede
 * (documenti, manutenzioni, attestati, strumenti, riesame, analisi), dalla più vicina, ognuna con
 * l'icona del tipo, la data in etichetta di stato e il collegamento alla sua pagina. Qui l'elenco
 * è completo: oltre le prime righe si apre sul posto.
 */
export function Rinnovi({
  tenantId,
  scadenze,
  className,
}: {
  tenantId: string;
  scadenze: UseQueryResult<{ scadenze: Scadenza[] }>;
  className?: string;
}) {
  const { t } = useTranslation('documenti');
  const idElenco = useId();
  const [aperto, setAperto] = useState(false);
  const tutte = scadenze.data?.scadenze ?? [];
  const lungo = tutte.length > RIGHE_RINNOVI + 1;
  const visibili = aperto || !lungo ? tutte : tutte.slice(0, RIGHE_RINNOVI);

  return (
    <SchedaElenco
      titolo={t('daRinnovare')}
      Icona={CalendarClock}
      conteggio={tutte.length}
      inAttesa={scadenze.isPending}
      errore={scadenze.error}
      className={className}
    >
      {scadenze.data && tutte.length === 0 ? (
        <VuotoElenco illustrazione={<IllustrazioneCalendario className="w-20" />}>
          {t('rinnovi.nessuna')}
        </VuotoElenco>
      ) : null}
      {tutte.length > 0 ? (
        <ElencoRighe id={idElenco} className="divide-primario/10">
          {visibili.map((s) => (
            <li key={`${s.tipo}-${s.id}`}>
              <RigaScadenza tenantId={tenantId} scadenza={s} titoloIntero />
            </li>
          ))}
        </ElencoRighe>
      ) : null}
      {lungo ? (
        <button
          type="button"
          aria-expanded={aperto}
          aria-controls={idElenco}
          onClick={() => {
            setAperto((a) => !a);
          }}
          className="flex min-h-tocco w-full items-center justify-center gap-1.5 border-t border-primario/10 px-4 text-sm font-semibold text-accento transition-colors duration-150 ease-uscita hover:bg-superficie-tenue/70 hover:text-accento-scuro focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento md:min-h-10"
        >
          {aperto ? t('rinnovi.mostraMeno') : t('rinnovi.mostraTutte', { count: tutte.length })}
          {aperto ? (
            <ChevronUp aria-hidden="true" className="size-4" />
          ) : (
            <ChevronDown aria-hidden="true" className="size-4" />
          )}
        </button>
      ) : null}
    </SchedaElenco>
  );
}
