import {
  ALLERGENI_UE,
  LIMITI_CONTAMINAZIONE_SVIZZERA,
  PAESI_PRODUZIONE,
  QUOTE_ORIGINE_SVIZZERA,
  type CodiceAllergene,
} from '@haccp/shared';
import { AreaTesto, Selezione } from '@haccp/ui';
import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { nomePaese } from './paesi.js';

/** Valori del modulo; `contaminazioni` resta `null` finché non sono state valutate. */
export interface ValoriVendita {
  importatoreUk: string;
  paeseProduzione: string;
  origineIngredienti: string;
  contaminazioni: CodiceAllergene[] | null;
}

const PAESI = [...PAESI_PRODUZIONE]
  .map((codice) => ({ codice, nome: nomePaese(codice) }))
  .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));

/**
 * F-337: indicazioni in più per il Regno Unito e la Svizzera, chiuse finché non servono. I limiti
 * svizzeri sono un'informazione: la valutazione è dell'operatore.
 * Fonte: docs/ricerche/F-335-modelli-etichetta.md
 */
export function CampiVendita({
  valori: v,
  daAprire,
  onCambia,
}: {
  valori: ValoriVendita;
  /** Aperto da solo quando si prepara l'etichetta per uno dei due paesi. */
  daAprire: boolean;
  onCambia: (nuovi: Partial<ValoriVendita>) => void;
}) {
  const { t } = useTranslation('etichette');
  const id = useId();
  const compilati =
    v.importatoreUk !== '' ||
    v.paeseProduzione !== '' ||
    v.origineIngredienti !== '' ||
    v.contaminazioni !== null;
  const [scelta, setScelta] = useState<boolean | null>(null);
  const L = LIMITI_CONTAMINAZIONE_SVIZZERA;
  const area = (k: 'importatoreUk' | 'origineIngredienti', aiuto: string) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-${k}`} className="font-medium md:text-sm">
        {t(`vendita.${k}`)}
      </label>
      <p id={`${id}-${k}-aiuto`} className="text-sm text-neutro-600">
        {aiuto}
      </p>
      <AreaTesto
        id={`${id}-${k}`}
        aria-describedby={`${id}-${k}-aiuto`}
        rows={2}
        maxLength={500}
        value={v[k]}
        onChange={(e) => {
          onCambia({ [k]: e.target.value });
        }}
      />
    </div>
  );
  const gruppo = (paese: 'uk' | 'ch', campi: ReactNode) => (
    <fieldset className="border-t border-primario/10 pt-3">
      <legend className="float-left mb-2 w-full text-titolo-scheda">
        {t(`vendita.mercati.${paese}`)}
      </legend>
      <div
        className={`clear-both grid grid-cols-1 items-start gap-4 ${paese === 'ch' ? 'xl:grid-cols-2' : ''}`}
      >
        {campi}
      </div>
    </fieldset>
  );
  const aperta = scelta ?? (daAprire || compilati);
  return (
    <details className="group rounded-lg border border-bordo px-4 py-2 xl:col-span-2" open={aperta}>
      <summary
        className="flex min-h-tocco cursor-pointer list-none items-center justify-between gap-2 font-medium md:min-h-controllo md:text-sm"
        onClick={(e) => {
          // Lo stato lo tiene React: il cambio di paese può aprire la sezione da solo.
          e.preventDefault();
          setScelta(!aperta);
        }}
      >
        {t('vendita.titolo')}
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="flex flex-col gap-5 pt-2 pb-3">
        {gruppo('uk', area('importatoreUk', t('vendita.importatoreAiuto')))}
        {gruppo(
          'ch',
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-paese`} className="font-medium md:text-sm">
                {t('vendita.paeseProduzione')}
              </label>
              <p id={`${id}-paese-aiuto`} className="text-sm text-neutro-600">
                {t('vendita.paeseAiuto')}
              </p>
              <Selezione
                id={`${id}-paese`}
                aria-describedby={`${id}-paese-aiuto`}
                value={v.paeseProduzione}
                onChange={(e) => {
                  onCambia({ paeseProduzione: e.target.value });
                }}
              >
                <option value="">{t('nessuna')}</option>
                {PAESI.map((p) => (
                  <option key={p.codice} value={p.codice}>
                    {p.nome}
                  </option>
                ))}
              </Selezione>
            </div>
            {area(
              'origineIngredienti',
              t('vendita.origineAiuto', {
                generale: QUOTE_ORIGINE_SVIZZERA.generale,
                animale: QUOTE_ORIGINE_SVIZZERA.origineAnimale,
              }),
            )}
            <div
              role="group"
              aria-labelledby={`${id}-contaminazioni`}
              className="flex flex-col gap-1 xl:col-span-2"
            >
              <p id={`${id}-contaminazioni`} className="font-medium md:text-sm">
                {t('vendita.contaminazioni')}
              </p>
              <p className="text-sm text-neutro-600">
                {t('vendita.contaminazioniAiuto', {
                  solfiti: L.solfitiMg,
                  glutine: L.glutineMg,
                  olio: L.olioArachidiG,
                  altri: L.altriG,
                })}
              </p>
              <label className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm">
                <input
                  type="checkbox"
                  checked={v.contaminazioni !== null}
                  onChange={(e) => {
                    onCambia({ contaminazioni: e.target.checked ? [] : null });
                  }}
                />
                {t('vendita.valutate')}
              </label>
              {v.contaminazioni ? (
                <div role="group" aria-label={t('vendita.sopraLimite')}>
                  <p className="text-sm text-neutro-600">{t('vendita.nessunaSopra')}</p>
                  <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 xl:grid-cols-3">
                    {ALLERGENI_UE.map((a) => (
                      <label
                        key={a.codice}
                        className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={v.contaminazioni?.includes(a.codice) ?? false}
                          onChange={(e) => {
                            const altre = (v.contaminazioni ?? []).filter((x) => x !== a.codice);
                            onCambia({
                              contaminazioni: e.target.checked ? [...altre, a.codice] : altre,
                            });
                          }}
                        />
                        {a.nome}
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </>,
        )}
      </div>
    </details>
  );
}
