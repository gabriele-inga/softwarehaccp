import type { Gravita } from '@haccp/shared';
import { classiControllo } from '@haccp/ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

const classeCampo = classiControllo();

export function AreaTesto({
  etichetta,
  valore,
  onValore,
  disabilitato = false,
}: {
  etichetta: string;
  valore: string;
  onValore: (v: string) => void;
  disabilitato?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={2000}
        disabled={disabilitato}
        className={`${classeCampo} py-2`}
        value={valore}
        onChange={(e) => {
          onValore(e.target.value);
        }}
      />
    </div>
  );
}

export function SceltaGravita({
  gravita,
  valore,
  onValore,
  disabilitato = false,
}: {
  gravita: readonly Gravita[];
  valore: string;
  onValore: (v: string) => void;
  disabilitato?: boolean;
}) {
  const { t } = useTranslation('nc');
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {t('campi.gravita')}
      </label>
      <select
        id={id}
        className={classeCampo}
        value={valore}
        disabled={disabilitato}
        onChange={(e) => {
          onValore(e.target.value);
        }}
      >
        <option value="">{t('gravitaNessuna')}</option>
        {gravita.map((g) => (
          <option key={g.id} value={g.id}>
            {g.nome}
          </option>
        ))}
      </select>
    </div>
  );
}
