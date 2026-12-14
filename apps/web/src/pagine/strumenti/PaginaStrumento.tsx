import {
  strumentoDaVerificare,
  TIPI_VERIFICA_STRUMENTO,
  valutaVerifica,
  type EsitoVerificaStrumento,
  type SchedaStrumento,
  type TipoVerificaStrumento,
  dataLocale,
} from '@haccp/shared';
import {
  Avviso,
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import {
  querySchedaStrumento,
  useModificaStrumento,
  useNcStrumento,
  useNuovaVerificaStrumento,
} from '../../api/strumenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { dataIt } from '../documenti/comune.js';
import { BadgeStatoStrumento, numeroDa, numeroIt } from './comune.js';
import { ModuloStrumento } from './ModuloStrumento.js';

const rotta = getRouteApi('/t/$tenantId/strumenti/$sedeId/$strumentoId');
const classeCampo = classiControllo();
// F-334: il giorno di oggi in Italia, non in UTC (tra mezzanotte e l'una/le due cambia).
const oggi = () => dataLocale(new Date());

function NuovaVerifica({
  tenantId,
  scheda,
  puoAprireNc,
}: {
  tenantId: string;
  scheda: SchedaStrumento;
  puoAprireNc: boolean;
}) {
  const { t } = useTranslation('strumenti');
  const id = useId();
  const registra = useNuovaVerificaStrumento(tenantId, scheda.sedeId, scheda.id);
  const [tipo, setTipo] = useState<TipoVerificaStrumento>('verifica');
  const [eseguitaIl, setEseguitaIl] = useState(oggi);
  const [esecutore, setEsecutore] = useState('');
  const [riferimento, setRiferimento] = useState('');
  const [letto, setLetto] = useState('');
  const [esito, setEsito] = useState<EsitoVerificaStrumento | ''>('');
  const [note, setNote] = useState('');
  const [certificati, setCertificati] = useState<string[]>([]);
  const [apriNc, setApriNc] = useState(true);
  const [tentato, setTentato] = useState(false);

  const rif = numeroDa(riferimento);
  const let_ = numeroDa(letto);
  const numeriValidi =
    (rif === null || Number.isFinite(rif)) &&
    (let_ === null || Number.isFinite(let_)) &&
    (rif === null) === (let_ === null);
  const calcolo = numeriValidi
    ? valutaVerifica(rif, let_, scheda.tolleranza)
    : { scostamento: null, esito: null };
  const esitoFinale = calcolo.esito ?? (esito || null);
  const valido = esecutore.trim() !== '' && eseguitaIl !== '' && numeriValidi && esitoFinale;

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!valido) return;
    registra.mutate(
      {
        tipo,
        eseguitaIl,
        eseguitaDaTesto: esecutore.trim(),
        valoreRiferimento: rif,
        valoreLetto: let_,
        ...(calcolo.esito || !esitoFinale ? {} : { esito: esitoFinale }),
        note,
        certificati,
        apriNc: esitoFinale === 'fuori_tolleranza' && puoAprireNc && apriNc,
      },
      {
        onSuccess: () => {
          setEsecutore('');
          setRiferimento('');
          setLetto('');
          setEsito('');
          setNote('');
          setCertificati([]);
          setTentato(false);
        },
      },
    );
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('nuovaVerifica')}
      className="flex flex-col gap-3 border-t border-bordo pt-3"
    >
      <h3 className="font-medium">{t('nuovaVerifica')}</h3>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-tipo`} className="font-medium">
          {t('tipoVerifica')}
        </label>
        <select
          id={`${id}-tipo`}
          className={classeCampo}
          value={tipo}
          onChange={(e) => {
            setTipo(e.target.value as TipoVerificaStrumento);
          }}
        >
          {TIPI_VERIFICA_STRUMENTO.map((v) => (
            <option key={v} value={v}>
              {t(`tipiVerifica.${v}`)}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('eseguitaIl')}
        type="date"
        max={oggi()}
        value={eseguitaIl}
        onChange={(e) => {
          setEseguitaIl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('esecutore')}
        value={esecutore}
        maxLength={200}
        errori={tentato && !esecutore.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setEsecutore(e.target.value);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Campo
          etichetta={t('valoreRiferimento')}
          inputMode="decimal"
          value={riferimento}
          maxLength={20}
          onChange={(e) => {
            setRiferimento(e.target.value.replace(/[^\d.,-]/g, ''));
          }}
        />
        <Campo
          etichetta={t('valoreLetto')}
          inputMode="decimal"
          value={letto}
          maxLength={20}
          onChange={(e) => {
            setLetto(e.target.value.replace(/[^\d.,-]/g, ''));
          }}
        />
      </div>
      {tentato && !numeriValidi ? (
        <p className="text-sm font-medium text-tono-critico">{t('valoriCoppia')}</p>
      ) : null}
      {calcolo.esito && calcolo.scostamento !== null ? (
        <Avviso tono={calcolo.esito === 'entro_tolleranza' ? 'successo' : 'critico'} role="status">
          <p>
            {t('esitoCalcolato', {
              scostamento: numeroIt(calcolo.scostamento),
              unita: scheda.unitaMisura ?? '',
              esito: t(`esiti.${calcolo.esito}`),
            })}
          </p>
        </Avviso>
      ) : (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-medium">{t('esito')}</legend>
          {(['entro_tolleranza', 'fuori_tolleranza'] as const).map((v) => (
            <label key={v} className="flex min-h-tocco items-center gap-3">
              <input
                type="radio"
                name={`${id}-esito`}
                className="size-5"
                checked={esito === v}
                onChange={() => {
                  setEsito(v);
                }}
              />
              <span>{t(`esiti.${v}`)}</span>
            </label>
          ))}
          {tentato && !esitoFinale ? (
            <p className="text-sm font-medium text-tono-critico">{t('obbligatorio')}</p>
          ) : null}
        </fieldset>
      )}
      {esitoFinale === 'fuori_tolleranza' && puoAprireNc ? (
        <label className="flex min-h-tocco items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={apriNc}
            onChange={(e) => {
              setApriNc(e.target.checked);
            }}
          />
          <span>{t('apriNc')}</span>
        </label>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-note`} className="font-medium">
          {t('note')}
        </label>
        <textarea
          id={`${id}-note`}
          rows={2}
          maxLength={2000}
          className={classeCampo}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
        />
      </div>
      <CampoAllegato
        tenantId={tenantId}
        sedeId={scheda.sedeId}
        etichetta={t('certificati')}
        valore={certificati}
        onValore={setCertificati}
        funzionalita="manutenzioni"
      />
      {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
      {registra.error ? <AvvisoErrore errore={registra.error} /> : null}
      <InviaModulo
        inCorso={registra.isPending}
        testo={t('registra')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/** Avviso e NC per lo strumento scaduto o fuori tolleranza. */
function AvvisoStrumento({
  tenantId,
  scheda,
  puoAprireNc,
}: {
  tenantId: string;
  scheda: SchedaStrumento;
  puoAprireNc: boolean;
}) {
  const { t } = useTranslation('strumenti');
  const nc = useNcStrumento(tenantId, scheda.sedeId, scheda.id);
  if (!scheda.attivo || !strumentoDaVerificare(scheda.stato)) return null;
  return (
    <Avviso tono="critico" role="status">
      <div className="flex flex-col gap-2">
        <p>{scheda.stato === 'scaduto' ? t('avvisoScaduto') : t('avvisoFuori')}</p>
        {nc.data ? (
          <Link
            to="/t/$tenantId/nc/$ncId"
            params={{ tenantId, ncId: nc.data.ncId }}
            className="min-h-tocco content-center font-medium underline"
          >
            {t('vediNc')}
          </Link>
        ) : puoAprireNc ? (
          <Pulsante
            variante="secondario"
            className="self-start"
            disabled={nc.isPending}
            onClick={() => {
              nc.mutate();
            }}
          >
            {t('apriNcScheda')}
          </Pulsante>
        ) : null}
        {nc.error ? <AvvisoErrore errore={nc.error} /> : null}
      </div>
    </Avviso>
  );
}

/** F-221: scheda dello strumento di misura con tarature, verifiche e certificati. */
export function PaginaStrumento() {
  const { t } = useTranslation('strumenti');
  const { tenantId, sedeId, strumentoId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const scheda = useQuery(querySchedaStrumento(tenantId, sedeId, strumentoId));
  const modifica = useModificaStrumento(tenantId, sedeId, strumentoId);
  const [inModifica, setInModifica] = useState(false);
  const permessi = contesto.data?.permessi;
  const gestione =
    permessi?.config_registri.livello === 'gestione' ||
    permessi?.manutenzioni.livello === 'gestione';
  const scrittura = ['scrittura', 'gestione'].includes(permessi?.manutenzioni.livello ?? '');
  const puoAprireNc = ['scrittura', 'gestione'].includes(permessi?.nc.livello ?? '');
  const s = scheda.data;
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={s?.nome ?? '…'} sottotitolo={t('titolo')} />
      {scheda.error ? <AvvisoErrore errore={scheda.error} /> : null}
      {s ? (
        <>
          <AvvisoStrumento tenantId={tenantId} scheda={s} puoAprireNc={puoAprireNc} />
          {inModifica ? (
            <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
              <ModuloStrumento
                tenantId={tenantId}
                sedeId={sedeId}
                iniziale={s}
                inCorso={modifica.isPending}
                errore={modifica.error}
                testo={t('salva')}
                etichetta={t('modifica')}
                onSalva={(dati) => {
                  modifica.mutate(dati, {
                    onSuccess: () => {
                      setInModifica(false);
                    },
                  });
                }}
              />
              <Pulsante
                variante="fantasma"
                className="self-start"
                onClick={() => {
                  setInModifica(false);
                }}
              >
                {t('annulla')}
              </Pulsante>
            </section>
          ) : (
            <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
              <BadgeStatoStrumento stato={s.stato} />
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-neutro-600">{t('dati.tipo')}:</dt>
                <dd>{t(`tipi.${s.tipo}`)}</dd>
                <dt className="text-neutro-600">{t('dati.attrezzatura')}:</dt>
                <dd>
                  {s.attrezzaturaId && s.attrezzatura ? (
                    <Link
                      to="/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId"
                      params={{ tenantId, sedeId, attrezzaturaId: s.attrezzaturaId }}
                      className="font-medium text-accento hover:underline"
                    >
                      {s.attrezzatura}
                    </Link>
                  ) : (
                    '—'
                  )}
                </dd>
                <dt className="text-neutro-600">{t('dati.codice')}:</dt>
                <dd>{s.codice ?? '—'}</dd>
                <dt className="text-neutro-600">{t('dati.marcaModello')}:</dt>
                <dd>{s.marcaModello ?? '—'}</dd>
                <dt className="text-neutro-600">{t('dati.tolleranza')}:</dt>
                <dd>
                  {s.tolleranza === null
                    ? t('nessunaTolleranza')
                    : t('tolleranzaValore', {
                        valore: numeroIt(s.tolleranza),
                        unita: s.unitaMisura ?? '',
                      })}
                </dd>
                <dt className="text-neutro-600">{t('dati.intervallo')}:</dt>
                <dd>
                  {s.intervallo
                    ? t('intervalloValore', {
                        ogni: s.intervallo.ogni,
                        unita: t(`unitaValori.${s.intervallo.unita}`),
                      })
                    : t('nessunIntervallo')}
                </dd>
                <dt className="text-neutro-600">{t('dati.prossima')}:</dt>
                <dd>{s.prossimaVerificaIl ? dataIt(s.prossimaVerificaIl) : '—'}</dd>
                <dt className="text-neutro-600">{t('dati.ultima')}:</dt>
                <dd>
                  {s.ultimaVerificaIl
                    ? `${dataIt(s.ultimaVerificaIl)}${s.ultimoEsito ? ` · ${t(`esiti.${s.ultimoEsito}`)}` : ''}`
                    : '—'}
                </dd>
                <dt className="text-neutro-600">{t('dati.stato')}:</dt>
                <dd>{s.attivo ? t(`stati.${s.stato}`) : t('disattivato')}</dd>
              </dl>
              {gestione ? (
                <div className="flex flex-wrap gap-2">
                  <Pulsante
                    variante="secondario"
                    onClick={() => {
                      setInModifica(true);
                    }}
                  >
                    {t('modifica')}
                  </Pulsante>
                  <Pulsante
                    variante="secondario"
                    onClick={() => {
                      modifica.mutate({ attivo: !s.attivo });
                    }}
                  >
                    {s.attivo ? t('disattiva') : t('riattiva')}
                  </Pulsante>
                </div>
              ) : null}
              {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
            </section>
          )}
          <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
            <h2 className="text-titolo-sezione">{t('verifiche')}</h2>
            {s.verifiche.length === 0 ? (
              <p className="text-neutro-600">{t('nessunaVerifica')}</p>
            ) : null}
            <ElencoRighe className="-mx-4 border-y border-bordo empty:hidden">
              {s.verifiche.map((v) => (
                <li key={v.id} className="flex flex-col gap-1 px-4 py-3">
                  <span className="font-medium">
                    {dataIt(v.eseguitaIl)} · {t(`tipiVerifica.${v.tipo}`)}
                  </span>
                  <span
                    className={`text-sm font-medium ${v.esito === 'fuori_tolleranza' ? 'text-tono-critico' : ''}`}
                  >
                    {t(`esiti.${v.esito}`)}
                    {v.scostamento === null
                      ? ''
                      : ` · ${t('scostamento', {
                          valore: numeroIt(v.scostamento),
                          unita: s.unitaMisura ?? '',
                        })}`}
                  </span>
                  <span className="text-sm">
                    {v.eseguitaDaTesto}
                    {v.valoreLetto !== null && v.valoreRiferimento !== null
                      ? ` · ${t('letturaRiferimento', {
                          letto: numeroIt(v.valoreLetto),
                          riferimento: numeroIt(v.valoreRiferimento),
                        })}`
                      : ''}
                  </span>
                  {v.note ? <span className="text-sm text-neutro-600">{v.note}</span> : null}
                  {v.certificati.map((f, n) => (
                    <LinkAllegato
                      key={f}
                      tenantId={tenantId}
                      fileId={f}
                      testo={t('certificatoN', { n: n + 1 })}
                    />
                  ))}
                  {v.ncId ? (
                    <Link
                      to="/t/$tenantId/nc/$ncId"
                      params={{ tenantId, ncId: v.ncId }}
                      className="min-h-tocco content-center font-medium text-accento hover:underline"
                    >
                      {t('vediNc')}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ElencoRighe>
            {scrittura && s.attivo ? (
              <NuovaVerifica tenantId={tenantId} scheda={s} puoAprireNc={puoAprireNc} />
            ) : null}
          </section>
        </>
      ) : null}
    </ContenitorePagina>
  );
}
