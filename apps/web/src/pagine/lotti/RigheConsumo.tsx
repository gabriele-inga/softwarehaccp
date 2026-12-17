import { dataLocale, lottoScaduto, type LottiUtilizzabili } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Campo } from '../../componenti/Campo.js';
import { PulsanteAzione } from '../../componenti/elenco/azioni.js';
import { CampoSelezione, num } from './comune-produzione.js';
import { numero, rigaVuota, type RigaConsumo } from './consumi.js';

function OpzioniLotti({
  disponibili,
  riga,
  giorno,
}: {
  disponibili: LottiUtilizzabili | undefined;
  riga: RigaConsumo;
  giorno: string;
}) {
  const { t } = useTranslation('lottiProduzione');
  const residuo = (r: number | null, u: string | null) =>
    r === null ? t('residuoNonIndicato') : `${num(r)} ${u ?? ''}`.trim();
  // Collaudo M-04: l'api non propone più i lotti scaduti; il filtro resta anche qui per i dati
  // già in memoria quando cambia il giorno.
  const mp = (disponibili?.materiePrime ?? []).filter(
    (l) =>
      !riga.sottoRicettaId &&
      (!riga.materiaPrimaId || l.materiaPrimaId === riga.materiaPrimaId) &&
      !lottoScaduto(l.scadenza, giorno),
  );
  const prod = (disponibili?.produzioni ?? []).filter(
    (l) =>
      !riga.materiaPrimaId &&
      (!riga.sottoRicettaId || l.ricettaId === riga.sottoRicettaId) &&
      !lottoScaduto(l.scadenza, giorno),
  );
  return (
    <>
      <option value="">{t('scegliLotto')}</option>
      {mp.length > 0 ? (
        <optgroup label={t('lottiRicevuti')}>
          {mp.map((l) => (
            <option key={l.id} value={`l:${l.id}`}>
              {t('opzioneLottoMp', {
                materia: l.materia,
                codice: l.codice,
                residuo: residuo(l.residuo, l.unita),
              })}
            </option>
          ))}
        </optgroup>
      ) : null}
      {prod.length > 0 ? (
        <optgroup label={t('lottiProdotti')}>
          {prod.map((l) => (
            <option key={l.id} value={`p:${l.id}`}>
              {t('opzioneLottoProdotto', {
                prodotto: l.prodotto,
                codice: l.codice,
                residuo: residuo(l.residuo, l.unita),
              })}
            </option>
          ))}
        </optgroup>
      ) : null}
    </>
  );
}

/**
 * Righe dei lotti consumati: lotto e quantità prelevata. Le usano il lotto nuovo (F-204) e quello
 * completato dopo (F-273). `giorno`: i lotti già scaduti quel giorno non si propongono.
 */
export function RigheConsumo({
  righe,
  onRighe,
  disponibili,
  giorno = dataLocale(new Date()),
  tentato,
}: {
  righe: RigaConsumo[];
  onRighe: (cambia: (righe: RigaConsumo[]) => RigaConsumo[]) => void;
  disponibili: LottiUtilizzabili | undefined;
  giorno?: string;
  /** Dopo il primo invio le righe a metà mostrano l'errore (collaudo M-08). */
  tentato: boolean;
}) {
  const { t } = useTranslation('lottiProduzione');
  const erroreRiga = (r: RigaConsumo) =>
    !tentato
      ? {}
      : !r.scelta && numero(r.quantita)
        ? { lotto: t('erroreLottoMancante') }
        : r.scelta && !numero(r.quantita)
          ? { quantita: t('erroreQuantitaMancante') }
          : {};
  const cambiaRiga = (i: number, v: Partial<RigaConsumo>) => {
    onRighe((r) => r.map((x, j) => (j === i ? { ...x, ...v } : x)));
  };
  return (
    <>
      <div className="flex flex-col divide-y divide-primario/10 border-y border-primario/10">
        {righe.map((r, i) => {
          const errori = erroreRiga(r);
          return (
            <div
              key={i}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_8.5rem_auto]"
              data-testid="riga-consumo"
            >
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <CampoSelezione
                  etichetta={r.nome ?? t('ingrediente', { n: i + 1 })}
                  value={r.scelta}
                  errore={errori.lotto}
                  onChange={(v) => {
                    cambiaRiga(i, { scelta: v });
                  }}
                >
                  <OpzioniLotti disponibili={disponibili} riga={r} giorno={giorno} />
                </CampoSelezione>
              </div>
              <Campo
                etichetta={t('quantitaPrelevata')}
                inputMode="decimal"
                errori={errori.quantita ? [errori.quantita] : undefined}
                value={r.quantita}
                onChange={(e) => {
                  cambiaRiga(i, { quantita: e.target.value.replace(/[^\d,.]/g, '') });
                }}
              />
              {righe.length > 1 ? (
                // All'altezza del campo, sotto la riga dell'etichetta.
                <span className="pt-7 md:pt-6">
                  <PulsanteAzione
                    azione={{
                      id: 'togli',
                      Icona: X,
                      etichetta: t('togli'),
                      onScegli: () => {
                        onRighe((x) => x.filter((_, j) => j !== i));
                      },
                    }}
                  />
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      <Pulsante
        variante="secondario"
        className="self-start"
        onClick={() => {
          onRighe((x) => [...x, rigaVuota()]);
        }}
      >
        <Plus aria-hidden="true" className="size-4" />
        {t('altroLotto')}
      </Pulsante>
    </>
  );
}
