import {
  AZZERAMENTI_PROGRESSIVO,
  componiCodiceLotto,
  dataLocale,
  erroriFormatoCodiceLotto,
  RE_CODICE_PRODOTTO,
  type AzzeramentoProgressivo,
  type CodiceProdottoLotto,
  type FormatoCodiceLotto,
} from '@haccp/shared';
import {
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryConfigCodiceLotto, useConfigCodiceLotto } from '../../api/lotti-produzione.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { ErroreLottoProduzione } from './ErroreLottoProduzione.js';

const rotta = getRouteApi('/t/$tenantId/codici-lotto');
const SEGNAPOSTO_MOSTRATI = ['AAAA', 'AA', 'MM', 'GG', 'GGG', 'PROD', 'N'] as const;

function ModuloFormato({
  tenantId,
  modifica,
  salvato,
}: {
  tenantId: string;
  modifica: boolean;
  salvato: FormatoCodiceLotto | null;
}) {
  const { t } = useTranslation('codiciLotto');
  const { formato: salva } = useConfigCodiceLotto(tenantId);
  const [formato, setFormato] = useState(salvato?.formato ?? '');
  const [azzeramento, setAzzeramento] = useState<AzzeramentoProgressivo>(
    salvato?.azzeramento ?? 'giorno',
  );
  const [perProdotto, setPerProdotto] = useState(salvato?.perProdotto ?? false);
  const [toccato, setToccato] = useState(false);
  const idAzzeramento = useId();

  const errori = erroriFormatoCodiceLotto({ formato, azzeramento, perProdotto });
  const anteprima =
    errori.length === 0
      ? componiCodiceLotto(formato, {
          data: dataLocale(new Date()),
          progressivo: 1,
          codiceProdotto: t('esempioProdotto'),
        })
      : null;
  function invia(e: FormEvent) {
    e.preventDefault();
    setToccato(true);
    if (errori.length > 0) return;
    salva.mutate({ formato, azzeramento, perProdotto });
  }
  return (
    <Scheda>
      <form noValidate onSubmit={invia} className="flex flex-col gap-3">
        <IntestazioneScheda titolo={t('formato')} />
        {salvato ? null : <p className="text-sm">{t('nessunFormato')}</p>}
        {salva.isSuccess ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
        <Campo
          etichetta={t('formato')}
          aiuto={t('aiutoFormato')}
          value={formato}
          readOnly={!modifica}
          autoCapitalize="characters"
          spellCheck={false}
          errori={toccato && errori[0] ? [t(`errori.${errori[0]}`)] : undefined}
          onChange={(e) => {
            setFormato(e.target.value);
          }}
        />
        <div className="flex flex-col gap-1">
          <p className="font-medium md:text-sm">{t('segnaposto')}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {SEGNAPOSTO_MOSTRATI.map((s) => (
              <li key={s} className="flex flex-wrap items-center gap-2">
                {modifica ? (
                  <button
                    type="button"
                    className="min-h-tocco rounded-md bg-superficie-tenue px-3 font-mono font-medium text-accento"
                    aria-label={t('inserisci', { segnaposto: `{${s}}` })}
                    onClick={() => {
                      setFormato((f) => `${f}{${s}}`);
                    }}
                  >
                    {`{${s}}`}
                  </button>
                ) : (
                  <code className="font-mono">{`{${s}}`}</code>
                )}
                <span>{t(`segnapostoVoci.${s}`)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={idAzzeramento} className="font-medium md:text-sm">
            {t('azzeramento')}
          </label>
          <Selezione
            id={idAzzeramento}
            value={azzeramento}
            disabled={!modifica}
            onChange={(e) => {
              setAzzeramento(e.target.value as AzzeramentoProgressivo);
            }}
          >
            {AZZERAMENTI_PROGRESSIVO.map((a) => (
              <option key={a} value={a}>
                {t(`azzeramenti.${a}`)}
              </option>
            ))}
          </Selezione>
        </div>
        <label className="flex min-h-tocco items-center gap-2">
          <input
            type="checkbox"
            className="size-5"
            checked={perProdotto}
            disabled={!modifica}
            onChange={(e) => {
              setPerProdotto(e.target.checked);
            }}
          />
          <span>{t('perProdotto')}</span>
        </label>
        {anteprima ? (
          <div role="status" className="rounded-md bg-superficie-tenue p-3">
            <p className="font-medium">
              {t('anteprima', { codice: anteprima, interpolation: { escapeValue: false } })}
            </p>
            <p className="text-sm text-neutro-600">
              {t('anteprimaNota', { prodotto: t('esempioProdotto') })}
            </p>
          </div>
        ) : null}
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        {modifica ? (
          <InviaModulo
            inCorso={salva.isPending}
            testo={t('salva')}
            testoInCorso={t('salvataggio')}
          />
        ) : null}
      </form>
    </Scheda>
  );
}

function RigaProdotto({
  tenantId,
  prodotto,
  modifica,
}: {
  tenantId: string;
  prodotto: CodiceProdottoLotto;
  modifica: boolean;
}) {
  const { t } = useTranslation('codiciLotto');
  const { codiceProdotto: salva } = useConfigCodiceLotto(tenantId);
  const [codice, setCodice] = useState(prodotto.codice ?? '');
  const valido = codice.trim() === '' || RE_CODICE_PRODOTTO.test(codice.trim());
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!valido) return;
    salva.mutate({ ricettaId: prodotto.ricettaId, codice: codice.trim() || null });
  }
  return (
    <li className="px-4 py-3">
      <form noValidate onSubmit={invia} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Campo
          className="flex-1"
          etichetta={t('codiceDi', {
            nome:
              prodotto.tipo === 'semilavorato'
                ? `${prodotto.nome} (${t('tipoSemilavorato')})`
                : prodotto.nome,
          })}
          value={codice}
          readOnly={!modifica}
          spellCheck={false}
          errori={valido ? undefined : [t('spiegazioneProdotti')]}
          onChange={(e) => {
            setCodice(e.target.value);
          }}
        />
        {modifica ? (
          <Pulsante type="submit" variante="secondario" disabled={salva.isPending}>
            {t('salvaCodice')}
          </Pulsante>
        ) : null}
      </form>
      {salva.isSuccess ? <p className="mt-1 text-sm">{t('codiceSalvato')}</p> : null}
      {salva.error ? <ErroreLottoProduzione errore={salva.error} /> : null}
    </li>
  );
}

/** F-204: formato del codice dei lotti di produzione e codici dei prodotti. */
export function PaginaCodiciLotto() {
  const { t } = useTranslation('codiciLotto');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const config = useQuery(queryConfigCodiceLotto(tenantId));
  const modifica = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {config.error ? <AvvisoErrore errore={config.error} /> : null}
      {config.data ? (
        <ModuloFormato tenantId={tenantId} modifica={modifica} salvato={config.data.formato} />
      ) : null}
      <Scheda spaziatura="nessuno" className="overflow-hidden">
        <div className="p-4">
          <IntestazioneScheda titolo={t('prodotti')} />
          <p className="text-sm text-neutro-600">{t('spiegazioneProdotti')}</p>
        </div>
        {config.data?.prodotti.length === 0 ? (
          <p className="px-4 pb-4">{t('nessunaRicetta')}</p>
        ) : null}
        <ElencoRighe>
          {config.data?.prodotti.map((p) => (
            <RigaProdotto
              key={`${p.ricettaId}:${p.codice ?? ''}`}
              tenantId={tenantId}
              prodotto={p}
              modifica={modifica}
            />
          ))}
        </ElencoRighe>
      </Scheda>
    </ContenitorePagina>
  );
}
