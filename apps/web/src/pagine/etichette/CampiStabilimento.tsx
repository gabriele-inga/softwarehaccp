import { BASI_NUTRIZIONE, PAESI_MARCHIO } from '@haccp/shared';
import { AreaTesto, Pulsante, Selezione } from '@haccp/ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Campo } from '../../componenti/Campo.js';

/** Valori del modulo, come testo. */
export interface ValoriStabilimento {
  stabilimento: string;
  stabilimentoOmesso: boolean;
  marchioPaese: string;
  marchioNumero: string;
  nutrizionePer: string;
  densitaGMl: string;
}
interface Proprieta {
  valori: ValoriStabilimento;
  onCambia: (nuovi: Partial<ValoriStabilimento>) => void;
}

const nomiPaesi = new Intl.DisplayNames('it', { type: 'region' });

/**
 * F-335: sede dello stabilimento (D.Lgs. 145/2017) e marchio di identificazione (Reg. CE
 * 853/2004). Gli indirizzi e i numeri delle sedi si propongono, non si scrivono da soli: lo
 * stabilimento può essere di terzi. Fonte: docs/ricerche/F-335-modelli-etichetta.md
 */
export function CampiStabilimento({
  valori: v,
  proposte,
  onCambia,
}: Proprieta & { proposte: { stabilimenti: string[]; riconoscimenti: string[] } }) {
  const { t } = useTranslation('etichette');
  const id = useId();
  const proposta = (testo: string, usa: () => void) => (
    <Pulsante key={testo} type="button" variante="secondario" dimensione="compatto" onClick={usa}>
      {t('usaProposta', { testo })}
    </Pulsante>
  );
  return (
    <>
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-stabilimento`} className="font-medium md:text-sm">
          {t('stabilimento')}
        </label>
        <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
          {t('stabilimentoAiuto')}
        </p>
        <AreaTesto
          id={`${id}-stabilimento`}
          aria-describedby={`${id}-aiuto`}
          rows={2}
          maxLength={500}
          disabled={v.stabilimentoOmesso}
          value={v.stabilimento}
          onChange={(e) => {
            onCambia({ stabilimento: e.target.value });
          }}
        />
        {!v.stabilimento && !v.stabilimentoOmesso && proposte.stabilimenti.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {proposte.stabilimenti.map((s) =>
              proposta(s, () => {
                onCambia({ stabilimento: s });
              }),
            )}
          </div>
        ) : null}
        <label className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm">
          <input
            type="checkbox"
            checked={v.stabilimentoOmesso}
            onChange={(e) => {
              onCambia({ stabilimentoOmesso: e.target.checked });
            }}
          />
          {t('stabilimentoOmesso')}
        </label>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="font-medium md:text-sm">{t('marchio')}</legend>
        <p className="mt-2 text-sm text-neutro-600">{t('marchioAiuto')}</p>
        <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="font-medium md:text-sm">{t('marchioPaese')}</span>
            <Selezione
              value={v.marchioPaese}
              onChange={(e) => {
                onCambia({ marchioPaese: e.target.value });
              }}
            >
              <option value="">{t('nessuna')}</option>
              {PAESI_MARCHIO.map((p) => (
                <option key={p} value={p}>
                  {`${p} – ${nomiPaesi.of(p) ?? p}`}
                </option>
              ))}
            </Selezione>
          </label>
          <Campo
            etichetta={t('marchioNumero')}
            maxLength={30}
            value={v.marchioNumero}
            onChange={(e) => {
              onCambia({ marchioNumero: e.target.value });
            }}
          />
        </div>
        {!v.marchioNumero && proposte.riconoscimenti.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {proposte.riconoscimenti.map((n) =>
              proposta(n, () => {
                onCambia({ marchioNumero: n, marchioPaese: v.marchioPaese || 'IT' });
              }),
            )}
          </div>
        ) : null}
      </fieldset>
    </>
  );
}

/** F-335: valori nutrizionali per 100 g o, con la densità, per 100 ml. */
export function CampiBaseNutrizione({ valori: v, onCambia }: Proprieta) {
  const { t } = useTranslation('etichette');
  return (
    <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1">
        <span className="font-medium md:text-sm">{t('nutrizionePer')}</span>
        <Selezione
          value={v.nutrizionePer}
          onChange={(e) => {
            onCambia({ nutrizionePer: e.target.value });
          }}
        >
          {BASI_NUTRIZIONE.map((b) => (
            <option key={b} value={b}>
              {t(`basiNutrizione.${b}`)}
            </option>
          ))}
        </Selezione>
      </label>
      {v.nutrizionePer === '100ml' ? (
        <Campo
          etichetta={t('densita')}
          aiuto={t('densitaAiuto')}
          inputMode="decimal"
          value={v.densitaGMl}
          onChange={(e) => {
            onCambia({ densitaGMl: e.target.value });
          }}
        />
      ) : null}
    </div>
  );
}
