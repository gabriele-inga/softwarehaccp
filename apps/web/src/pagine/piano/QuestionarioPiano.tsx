/**
 * F-153: questionario sull'attività che prepara la struttura della bozza del piano (fasi e
 * sezioni vuote). Logica e testi generati in `@haccp/shared` (`bozzaDaQuestionario`).
 */
import {
  ATTREZZATURE_QUESTIONARIO,
  FASI_QUESTIONARIO,
  fasiPerTipologia,
  TIPOLOGIE_ATTIVITA,
  titoloSezionePartenza,
  type CodiceAttrezzaturaQuestionario,
  type CodiceFaseQuestionario,
  type TipologiaAttivita,
} from '@haccp/shared';
import { AreaTesto, classiControllo, Pulsante, Scheda } from '@haccp/ui';
import { ClipboardList } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuestionarioPiano } from '../../api/questionario-piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { AvvisoOk } from '../accesso/comune.js';

const classeCampo = classiControllo();

function Spunte<C extends string>({
  legenda,
  aiuto,
  voci,
  scelte,
  onCambia,
}: {
  legenda: string;
  aiuto?: string;
  voci: readonly { codice: C; nome: string }[];
  scelte: readonly C[];
  onCambia: (v: C[]) => void;
}) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-1" aria-describedby={aiuto ? id : undefined}>
      <legend className="mb-1 font-medium md:text-sm">{legenda}</legend>
      {aiuto ? (
        <p id={id} className="mb-1 text-sm text-neutro-600">
          {aiuto}
        </p>
      ) : null}
      {voci.map((v) => (
        <label key={v.codice} className="flex min-h-tocco items-center gap-3 md:min-h-9">
          <input
            type="checkbox"
            className="size-5"
            checked={scelte.includes(v.codice)}
            onChange={(e) => {
              onCambia(
                e.target.checked ? [...scelte, v.codice] : scelte.filter((c) => c !== v.codice),
              );
            }}
          />
          <span>{v.nome}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Invito al questionario nella bozza senza fasi; le domande si aprono nel pannello laterale
 * (F-270) e l'esito resta in pagina.
 */
export function QuestionarioPiano({
  tenantId,
  versioneId,
  fasiPresenti,
}: {
  tenantId: string;
  versioneId: string;
  /** La bozza ha già fasi: il questionario non si propone (resta visibile solo l'esito). */
  fasiPresenti: boolean;
}) {
  const { t } = useTranslation('questionarioPiano');
  const { t: tP } = useTranslation('procedure');
  const prepara = useQuestionarioPiano(tenantId, versioneId);
  const [tipologia, setTipologia] = useState<TipologiaAttivita>('ristorante');
  const [fasi, setFasi] = useState<CodiceFaseQuestionario[]>(() => fasiPerTipologia('ristorante'));
  const [attrezzature, setAttrezzature] = useState<CodiceAttrezzaturaQuestionario[]>([]);
  const [prodotti, setProdotti] = useState('');
  const [aperto, setAperto] = useState(false);
  const idTipologia = useId();
  const idProdotti = useId();
  const esito = prepara.data;

  function invia() {
    prepara.mutate({
      tipologia,
      fasi,
      attrezzature,
      ...(prodotti.trim() ? { prodotti: prodotti.trim() } : {}),
    });
  }

  const titoli = (chiavi: readonly string[]) => chiavi.map(titoloSezionePartenza).join(', ');

  if (esito) {
    return (
      <AvvisoOk>
        {[
          t('esito', { count: esito.fasi }),
          esito.sezioniCompilate.length > 0
            ? t('compilate', { sezioni: titoli(esito.sezioniCompilate) })
            : '',
          esito.sezioniSaltate.length > 0
            ? t('saltate', { sezioni: titoli(esito.sezioniSaltate) })
            : '',
        ]
          .filter(Boolean)
          .join(' ')}
      </AvvisoOk>
    );
  }
  if (fasiPresenti) return null;

  return (
    <>
      <Scheda className="sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <p className="min-w-0 text-sm text-neutro-700">{t('invito')}</p>
        <Pulsante
          variante="secondario"
          className="shrink-0"
          onClick={() => {
            setAperto(true);
          }}
        >
          <ClipboardList aria-hidden="true" className="size-4" />
          {t('titolo')}
        </Pulsante>
      </Scheda>
      {aperto ? (
        <PannelloModulo
          titolo={t('titolo')}
          larghezza="larga"
          onChiudi={() => {
            setAperto(false);
          }}
          onInvia={invia}
          azione={t('prepara')}
          azioneInCorso={t('preparazione')}
          inCorso={prepara.isPending}
          avviso={prepara.error ? <AvvisoErrore errore={prepara.error} /> : null}
        >
          <p className="text-sm text-neutro-700">{t('spiegazione')}</p>
          <div className="flex flex-col gap-1 sm:max-w-xs">
            <label htmlFor={idTipologia} className="font-medium md:text-sm">
              {t('tipologia')}
            </label>
            <select
              id={idTipologia}
              className={classeCampo}
              value={tipologia}
              onChange={(e) => {
                const v = e.target.value as TipologiaAttivita;
                setTipologia(v);
                setFasi(fasiPerTipologia(v));
              }}
            >
              {TIPOLOGIE_ATTIVITA.map((x) => (
                <option key={x} value={x}>
                  {tP(`tipologie.${x}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-x-6 gap-y-5 lg:grid-cols-2 lg:items-start">
            <Spunte
              legenda={t('fasi')}
              aiuto={t('aiutoFasi')}
              voci={FASI_QUESTIONARIO}
              scelte={fasi}
              onCambia={setFasi}
            />
            <div className="flex min-w-0 flex-col gap-5">
              <Spunte
                legenda={t('attrezzature')}
                voci={ATTREZZATURE_QUESTIONARIO}
                scelte={attrezzature}
                onCambia={setAttrezzature}
              />
              <div className="flex flex-col gap-1">
                <label htmlFor={idProdotti} className="font-medium md:text-sm">
                  {t('prodotti')}
                </label>
                <AreaTesto
                  id={idProdotti}
                  rows={3}
                  maxLength={2000}
                  value={prodotti}
                  aria-describedby={`${idProdotti}-aiuto`}
                  onChange={(e) => {
                    setProdotti(e.target.value);
                  }}
                  className="py-2"
                />
                <p id={`${idProdotti}-aiuto`} className="text-sm text-neutro-600">
                  {t('aiutoProdotti')}
                </p>
              </div>
            </div>
          </div>
        </PannelloModulo>
      ) : null}
    </>
  );
}
