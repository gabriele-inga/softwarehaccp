import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { scegliSede, useSedeCorrente } from '../api/sede-corrente.js';

/** F-018: sede corrente accanto all'azienda (docs/07); menu solo con più sedi nell'ambito. */
export function SelettoreSede({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('comune');
  const id = useId();
  const { sede, sedi } = useSedeCorrente(tenantId);
  if (!sede) return null;
  if (sedi.length === 1)
    return <p className="truncate text-sm text-barra-testo-tenue md:text-base">{sede.nome}</p>;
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
        className="min-h-tocco w-full min-w-0 truncate rounded-md border border-barra-bordo bg-barra-tenue px-2 text-barra-testo md:min-h-controllo md:text-sm"
      >
        {sedi.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nome}
          </option>
        ))}
      </select>
    </div>
  );
}
