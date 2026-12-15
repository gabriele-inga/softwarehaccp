import { classi, SceltaInRiga } from '@haccp/ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { scegliSede, useSedeCorrente } from '../api/sede-corrente.js';

/**
 * F-018: sede corrente accanto all'azienda (docs/07); menu solo con più sedi nell'ambito.
 * F-269: stesso aspetto del selettore dell'azienda. Con `rientro` sta sotto la ragione sociale,
 * allineata al nome e non alla sigla (che c'è da 11rem: il riquadro intorno è un `@container`).
 */
export function SelettoreSede({
  tenantId,
  rientro = false,
}: {
  tenantId: string;
  rientro?: boolean;
}) {
  const { t } = useTranslation('comune');
  const id = useId();
  const { sede, sedi } = useSedeCorrente(tenantId);
  if (!sede) return null;
  if (sedi.length === 1)
    return (
      <p
        className={classi(
          'truncate text-sm text-barra-testo-tenue md:text-base',
          rientro && '@min-[11rem]:pl-11 md:text-sm',
        )}
      >
        {sede.nome}
      </p>
    );
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="sr-only">
        {t('sede')}
      </label>
      <select
        id={id}
        value={sede.id}
        onChange={(e) => {
          scegliSede(tenantId, e.currentTarget.value);
        }}
        className={classi(
          'min-h-tocco w-full min-w-0 truncate rounded-md border border-transparent bg-barra-testo/10 pr-2 pl-3 text-barra-testo inset-ring inset-ring-barra-testo/15 hover:bg-barra-testo/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-barra-testo md:min-h-9 md:bg-transparent md:text-sm md:text-barra-testo-tenue md:inset-ring-0 md:hover:bg-barra-testo/10',
          rientro && '@min-[11rem]:pl-11',
        )}
      >
        <SceltaInRiga />
        {sedi.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome}
          </option>
        ))}
      </select>
    </div>
  );
}
