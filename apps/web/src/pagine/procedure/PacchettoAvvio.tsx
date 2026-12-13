/**
 * F-104: pacchetto di partenza per tipologia di attività nell'avvio guidato (passo 4).
 * La tipologia preseleziona registri e procedure (`pacchettoTipologia` di `@haccp/shared`);
 * ogni voce resta modificabile e nessun valore HACCP entra qui.
 */
import {
  CATALOGO_PROCEDURE,
  pacchettoTipologia,
  TIPOLOGIE_ATTIVITA,
  type PacchettoTipologia,
  type TipologiaAttivita,
} from '@haccp/shared';
import { classiControllo } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProcedure } from '../../api/procedure.js';

const classeCampo = classiControllo();

/** Scelta della tipologia: `null` = nessuna proposta (si sceglie tutto a mano). */
export function SelettoreTipologia({
  valore,
  onCambia,
}: {
  valore: TipologiaAttivita | null;
  onCambia: (pacchetto: PacchettoTipologia | null) => void;
}) {
  const { t } = useTranslation('pacchetti');
  const { t: tP } = useTranslation('procedure');
  const aiuto = useId();
  return (
    <div className="flex flex-col gap-1">
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('tipologia')}</span>
        <select
          className={classeCampo}
          aria-describedby={aiuto}
          value={valore ?? ''}
          onChange={(e) => {
            const v = e.target.value as TipologiaAttivita | '';
            onCambia(v ? pacchettoTipologia(v) : null);
          }}
        >
          <option value="">{t('nessuna')}</option>
          {TIPOLOGIE_ATTIVITA.map((x) => (
            <option key={x} value={x}>
              {tP(`tipologie.${x}`)}
            </option>
          ))}
        </select>
      </label>
      <p id={aiuto} className="text-sm text-neutro-600">
        {t('aiutoTipologia')}
      </p>
    </div>
  );
}

/** Modelli di procedura già adottati dall'azienda (per non adottarli due volte). */
export function useProcedureAdottate(tenantId: string) {
  const elenco = useQuery({ ...queryProcedure(tenantId), retry: false });
  return {
    puoScrivere: elenco.data?.puoScrivere ?? false,
    adottate: new Set(elenco.data?.procedure.map((p) => p.modelloCodice) ?? []),
  };
}

/** Procedure del catalogo da adottare in bozza; nascosto a chi non può scrivere il piano. */
export function ProcedureDaAdottare({
  tenantId,
  scelte,
  onCambia,
}: {
  tenantId: string;
  scelte: readonly string[];
  onCambia: (scelte: string[]) => void;
}) {
  const { t } = useTranslation('pacchetti');
  const { puoScrivere, adottate } = useProcedureAdottate(tenantId);
  const aiuto = useId();
  if (!puoScrivere) return null;
  return (
    <fieldset className="flex flex-col gap-1" aria-describedby={aiuto}>
      <legend className="mb-1 font-medium">{t('procedureDaAdottare')}</legend>
      <p id={aiuto} className="mb-1 text-sm text-neutro-600">
        {t('aiutoProcedure')}
      </p>
      {CATALOGO_PROCEDURE.map((m) => (
        <label key={m.codice} className="flex min-h-tocco items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            disabled={adottate.has(m.codice)}
            checked={adottate.has(m.codice) || scelte.includes(m.codice)}
            onChange={(e) => {
              onCambia(
                e.target.checked ? [...scelte, m.codice] : scelte.filter((c) => c !== m.codice),
              );
            }}
          />
          <span>
            {m.titolo}
            {adottate.has(m.codice) ? ` · ${t('giaAdottata')}` : ''}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
