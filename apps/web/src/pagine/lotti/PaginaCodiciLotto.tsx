import {
  AZZERAMENTI_PROGRESSIVO,
  componiCodiceLotto,
  dataLocale,
  erroriFormatoCodiceLotto,
  RE_CODICE_PRODOTTO,
  type AzzeramentoProgressivo,
  type CodiceMateriaLotto,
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
import {
  queryConfigCodiceLotto,
  queryConfigCodiceLottoMaterie,
  useConfigCodiceLotto,
  useConfigCodiceLottoMaterie,
} from '../../api/lotti-produzione.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { AvvisoOk } from '../accesso/comune.js';
import { ErroreLottoProduzione } from './ErroreLottoProduzione.js';

const rotta = getRouteApi('/t/$tenantId/codici-lotto');
const SEGNAPOSTO_MOSTRATI = ['AAAA', 'AA', 'MM', 'GG', 'GGG', 'PROD', 'N'] as const;

type TipoCodici = 'produzione' | 'materia_prima';

function ModuloFormato({
  tenantId,
  tipo,
  modifica,
  salvato,
}: {
  tenantId: string;
  tipo: TipoCodici;
  modifica: boolean;
  salvato: FormatoCodiceLotto | null;
}) {
  const { t } = useTranslation('codiciLotto');
  const produzione = useConfigCodiceLotto(tenantId);
  const materie = useConfigCodiceLottoMaterie(tenantId);
  const salva = tipo === 'produzione' ? produzione.formato : materie.formato;
  const diMateria = tipo === 'materia_prima';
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
      <form
        noValidate
        onSubmit={invia}
        className="flex flex-col gap-3"
        aria-label={t(diMateria ? 'sezioneMaterie' : 'sezioneProduzione')}
      >
        <IntestazioneScheda
          titolo={t(diMateria ? 'sezioneMaterie' : 'sezioneProduzione')}
          descrizione={diMateria ? t('spiegazioneMaterie') : undefined}
        />
        {salvato ? null : (
          <p className="text-sm">{t(diMateria ? 'nessunFormatoMaterie' : 'nessunFormato')}</p>
        )}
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
          <ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            {SEGNAPOSTO_MOSTRATI.map((s) => (
              <li key={s} className="flex items-center gap-2 sm:last:col-span-2">
                {modifica ? (
                  <button
                    type="button"
                    className="min-h-tocco min-w-tocco shrink-0 rounded-md bg-superficie-tenue px-3 font-mono font-medium text-accento hover:bg-primario-tenue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-8"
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
                <span>
                  {diMateria && s === 'PROD' ? t('prodMateria') : t(`segnapostoVoci.${s}`)}
                </span>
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
          <span>{t(diMateria ? 'perMateria' : 'perProdotto')}</span>
        </label>
        {anteprima ? (
          <div role="status" className="rounded-md bg-superficie-tenue p-3">
            <p className="font-medium">
              {t('anteprima', { codice: anteprima, interpolation: { escapeValue: false } })}
            </p>
            <p className="text-sm text-neutro-600">
              {t(diMateria ? 'anteprimaNotaMateria' : 'anteprimaNota', {
                prodotto: t('esempioProdotto'),
              })}
            </p>
          </div>
        ) : null}
        {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
        {modifica ? (
          <Pulsante
            type="submit"
            className="md:self-start"
            disabled={salva.isPending}
            aria-busy={salva.isPending}
          >
            {salva.isPending ? t('salvataggio') : t('salva')}
          </Pulsante>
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

function RigaMateria({
  tenantId,
  materia,
  modifica,
}: {
  tenantId: string;
  materia: CodiceMateriaLotto;
  modifica: boolean;
}) {
  const { t } = useTranslation('codiciLotto');
  const { codiceMateria: salva } = useConfigCodiceLottoMaterie(tenantId);
  const [codice, setCodice] = useState(materia.codice ?? '');
  const valido = codice.trim() === '' || RE_CODICE_PRODOTTO.test(codice.trim());
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!valido) return;
    salva.mutate({ materiaPrimaId: materia.materiaPrimaId, codice: codice.trim() || null });
  }
  return (
    <li className="px-4 py-3">
      <form noValidate onSubmit={invia} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Campo
          className="flex-1"
          etichetta={t('codiceDi', { nome: materia.nome })}
          value={codice}
          readOnly={!modifica}
          spellCheck={false}
          errori={valido ? undefined : [t('spiegazioneMaterieCodici')]}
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

/** F-240: codice lotto interno dei lotti ricevuti e codici delle materie prime. */
function CodiciMaterie({ tenantId, modifica }: { tenantId: string; modifica: boolean }) {
  const { t } = useTranslation('codiciLotto');
  const config = useQuery(queryConfigCodiceLottoMaterie(tenantId));
  return (
    <>
      {config.error ? <AvvisoErrore errore={config.error} /> : null}
      {config.data ? (
        <ModuloFormato
          tenantId={tenantId}
          tipo="materia_prima"
          modifica={modifica}
          salvato={config.data.formato}
        />
      ) : null}
      <Scheda spaziatura="nessuno" className="overflow-hidden">
        <div className="p-4">
          <IntestazioneScheda titolo={t('materie')} />
          <p className="text-sm text-neutro-600">{t('spiegazioneMaterieCodici')}</p>
        </div>
        {config.data?.materie.length === 0 ? (
          <p className="px-4 pb-4">{t('nessunaMateria')}</p>
        ) : null}
        <ElencoRighe>
          {config.data?.materie.map((m) => (
            <RigaMateria
              key={`${m.materiaPrimaId}:${m.codice ?? ''}`}
              tenantId={tenantId}
              materia={m}
              modifica={modifica}
            />
          ))}
        </ElencoRighe>
      </Scheda>
    </>
  );
}

/** F-204: formato del codice dei lotti di produzione e codici dei prodotti (F-240: e ricevuti). */
export function PaginaCodiciLotto() {
  const { t } = useTranslation('codiciLotto');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const config = useQuery(queryConfigCodiceLotto(tenantId));
  const modifica = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        azioni={
          <AzioniPagina
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('spiegazione')}</p>
              </Aiuto>
            }
          />
        }
      />
      {config.error ? <AvvisoErrore errore={config.error} /> : null}
      {/* F-270: lotti prodotti e lotti ricevuti affiancati, ognuno con il formato e i suoi codici. */}
      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {config.data ? (
            <ModuloFormato
              tenantId={tenantId}
              tipo="produzione"
              modifica={modifica}
              salvato={config.data.formato}
            />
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
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <CodiciMaterie tenantId={tenantId} modifica={modifica} />
        </div>
      </div>
    </ContenitorePagina>
  );
}
