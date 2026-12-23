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
  Badge,
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ClipboardCheck, Pencil, Plus } from 'lucide-react';
import { useId, useState } from 'react';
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
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
  RigaDettaglio,
  VuotoDettaglio,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CellaVuota } from '../../componenti/elenco/TabellaElenco.js';
import { useNumeri } from '../../componenti/numeri.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { dataIt } from '../documenti/comune.js';
import { BadgeStatoStrumento, numeroIt } from './comune.js';
import { ModuloStrumento } from './ModuloStrumento.js';

const rotta = getRouteApi('/t/$tenantId/strumenti/$sedeId/$strumentoId');
const classeCampo = classiControllo();
// F-334: il giorno di oggi in Italia, non in UTC (tra mezzanotte e l'una/le due cambia).
const oggi = () => dataLocale(new Date());

/** Taratura o verifica eseguita, nel pannello laterale (F-270). */
function NuovaVerifica({
  tenantId,
  scheda,
  puoAprireNc,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  scheda: SchedaStrumento;
  puoAprireNc: boolean;
  onChiudi: () => void;
  onSalvata: () => void;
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

  const numeri = useNumeri();
  const riferimentoLetto = numeri.leggi(riferimento);
  const lettoLetto = numeri.leggi(letto);
  const rif = riferimentoLetto.valore;
  const let_ = lettoLetto.valore;
  const numeriValidi =
    !riferimentoLetto.errore && !lettoLetto.errore && (rif === null) === (let_ === null);
  const calcolo = numeriValidi
    ? valutaVerifica(rif, let_, scheda.tolleranza)
    : { scostamento: null, esito: null };
  const esitoFinale = calcolo.esito ?? (esito || null);
  const valido = esecutore.trim() !== '' && eseguitaIl !== '' && numeriValidi && esitoFinale;

  function invia() {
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
      { onSuccess: onSalvata },
    );
  }

  return (
    <PannelloModulo
      titolo={t('nuovaVerifica')}
      descrizione={scheda.nome}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('registra')}
      azioneInCorso={t('salvataggio')}
      inCorso={registra.isPending}
      avviso={
        <>
          {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
          {registra.error ? <AvvisoErrore errore={registra.error} /> : null}
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-tipo`} className="font-medium md:text-sm">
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
        errori={tentato && eseguitaIl === '' ? [t('obbligatorio')] : undefined}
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
      <div className="grid grid-cols-2 gap-3">
        <Campo
          etichetta={t('valoreRiferimento')}
          inputMode="decimal"
          value={riferimento}
          maxLength={20}
          errori={riferimentoLetto.errore ? [riferimentoLetto.errore] : undefined}
          onChange={(e) => {
            setRiferimento(e.target.value);
          }}
        />
        <Campo
          etichetta={t('valoreLetto')}
          inputMode="decimal"
          value={letto}
          maxLength={20}
          errori={lettoLetto.errore ? [lettoLetto.errore] : undefined}
          onChange={(e) => {
            setLetto(e.target.value);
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
          <legend className="mb-1 font-medium md:text-sm">{t('esito')}</legend>
          {(['entro_tolleranza', 'fuori_tolleranza'] as const).map((v) => (
            <label key={v} className="flex min-h-tocco items-center gap-3 md:min-h-9">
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
        <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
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
        <label htmlFor={`${id}-note`} className="font-medium md:text-sm">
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
    </PannelloModulo>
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

/** Dati e configurazione dello strumento, nel pannello laterale (F-270). */
function ModificaStrumento({
  tenantId,
  scheda,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  scheda: SchedaStrumento;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('strumenti');
  const modifica = useModificaStrumento(tenantId, scheda.sedeId, scheda.id);
  return (
    <ModuloStrumento
      tenantId={tenantId}
      sedeId={scheda.sedeId}
      iniziale={scheda}
      inCorso={modifica.isPending}
      errore={modifica.error}
      testo={t('salva')}
      etichetta={t('modifica')}
      onChiudi={onChiudi}
      onSalva={(dati) => {
        modifica.mutate(dati, { onSuccess: onSalvato });
      }}
    />
  );
}

/** Tarature e verifiche eseguite, dalla più recente. */
function StoricoVerifiche({ tenantId, scheda: s }: { tenantId: string; scheda: SchedaStrumento }) {
  const { t } = useTranslation('strumenti');
  return (
    <SchedaElenco
      titolo={t('verifiche')}
      Icona={ClipboardCheck}
      conteggio={s.verifiche.length}
      inAttesa={false}
    >
      {s.verifiche.length === 0 ? <VuotoDettaglio>{t('nessunaVerifica')}</VuotoDettaglio> : null}
      <ElencoRighe className="divide-primario/10 empty:hidden">
        {s.verifiche.map((v) => (
          <RigaDettaglio
            key={v.id}
            titolo={`${dataIt(v.eseguitaIl)} · ${t(`tipiVerifica.${v.tipo}`)}`}
            stato={
              <IndicatoreStato
                stato={v.esito === 'fuori_tolleranza' ? 'critico' : 'ok'}
                className="px-2 text-xs whitespace-normal"
              >
                {[
                  t(`esiti.${v.esito}`),
                  v.scostamento === null
                    ? null
                    : t('scostamento', {
                        valore: numeroIt(v.scostamento),
                        unita: s.unitaMisura ?? '',
                      }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </IndicatoreStato>
            }
          >
            <span className="text-sm text-neutro-600">
              {v.eseguitaDaTesto}
              {v.valoreLetto !== null && v.valoreRiferimento !== null
                ? ` · ${t('letturaRiferimento', {
                    letto: numeroIt(v.valoreLetto),
                    riferimento: numeroIt(v.valoreRiferimento),
                  })}`
                : ''}
            </span>
            {v.note ? <span className="text-sm">{v.note}</span> : null}
            {v.certificati.length > 0 || v.ncId ? (
              <span className="flex flex-wrap gap-x-5 text-sm">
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
              </span>
            ) : null}
          </RigaDettaglio>
        ))}
      </ElencoRighe>
    </SchedaElenco>
  );
}

/**
 * F-221: scheda dello strumento di misura con tarature, verifiche e certificati. F-270: lo storico
 * per primo, il riepilogo con le scadenze e le azioni a destra, i moduli nel pannello laterale.
 */
export function PaginaStrumento() {
  const { t } = useTranslation('strumenti');
  const { tenantId, sedeId, strumentoId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const scheda = useQuery(querySchedaStrumento(tenantId, sedeId, strumentoId));
  const modifica = useModificaStrumento(tenantId, sedeId, strumentoId);
  const [pannello, setPannello] = useState<'dati' | 'verifica' | null>(null);
  const [esito, setEsito] = useState<'dati' | 'verifica' | null>(null);
  const permessi = contesto.data?.permessi;
  const gestione =
    permessi?.config_registri.livello === 'gestione' ||
    permessi?.manutenzioni.livello === 'gestione';
  const scrittura = ['scrittura', 'gestione'].includes(permessi?.manutenzioni.livello ?? '');
  const puoAprireNc = ['scrittura', 'gestione'].includes(permessi?.nc.livello ?? '');
  const s = scheda.data;

  const apri = (quale: 'dati' | 'verifica') => () => {
    setEsito(null);
    setPannello(quale);
  };
  const chiudi = () => {
    setPannello(null);
  };
  const salvato = (quale: 'dati' | 'verifica') => () => {
    setPannello(null);
    setEsito(quale);
  };

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={s?.nome ?? '…'}
        sottotitolo={s ? t(`tipi.${s.tipo}`) : t('titolo')}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/impostazioni/strumenti" params={{ tenantId }} />}
          />
        }
        azioni={
          s?.attivo && scrittura ? (
            <Pulsante onClick={apri('verifica')}>
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovaVerificaBreve')}
            </Pulsante>
          ) : null
        }
      />
      {esito ? <AvvisoOk>{t(`fatto.${esito}`)}</AvvisoOk> : null}
      {scheda.error ? <AvvisoErrore errore={scheda.error} /> : null}
      {scheda.isPending ? <AttesaDettaglio /> : null}
      {s ? (
        <>
          <AvvisoStrumento tenantId={tenantId} scheda={s} puoAprireNc={puoAprireNc} />
          <DueColonne
            lato={
              <Riepilogo
                stato={
                  s.attivo ? (
                    <BadgeStatoStrumento stato={s.stato} />
                  ) : (
                    <Badge>{t('disattivato')}</Badge>
                  )
                }
                azioni={
                  gestione ? (
                    <>
                      <Pulsante variante="secondario" className="w-full" onClick={apri('dati')}>
                        <Pencil aria-hidden="true" className="size-4" />
                        {t('modifica')}
                      </Pulsante>
                      <Pulsante
                        variante="fantasma"
                        className="w-full"
                        disabled={modifica.isPending}
                        onClick={() => {
                          modifica.mutate({ attivo: !s.attivo });
                        }}
                      >
                        {s.attivo ? t('disattiva') : t('riattiva')}
                      </Pulsante>
                      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
                    </>
                  ) : null
                }
              >
                <Dato etichetta={t('dati.prossima')}>
                  {s.prossimaVerificaIl ? dataIt(s.prossimaVerificaIl) : <CellaVuota />}
                </Dato>
                <Dato etichetta={t('dati.intervallo')}>
                  {s.intervallo
                    ? t('intervalloValore', {
                        ogni: s.intervallo.ogni,
                        unita: t(`unitaValori.${s.intervallo.unita}`),
                      })
                    : t('nessunIntervallo')}
                </Dato>
                <Dato etichetta={t('dati.ultima')} largo>
                  {s.ultimaVerificaIl ? (
                    `${dataIt(s.ultimaVerificaIl)}${s.ultimoEsito ? ` · ${t(`esiti.${s.ultimoEsito}`)}` : ''}`
                  ) : (
                    <CellaVuota />
                  )}
                </Dato>
                <Dato etichetta={t('dati.tolleranza')}>
                  {s.tolleranza === null
                    ? t('nessunaTolleranza')
                    : t('tolleranzaValore', {
                        valore: numeroIt(s.tolleranza),
                        unita: s.unitaMisura ?? '',
                      })}
                </Dato>
                <Dato etichetta={t('dati.codice')}>{s.codice ?? <CellaVuota />}</Dato>
                <Dato etichetta={t('dati.marcaModello')} largo>
                  {s.marcaModello ?? <CellaVuota />}
                </Dato>
                <Dato etichetta={t('dati.attrezzatura')} largo>
                  {s.attrezzaturaId && s.attrezzatura ? (
                    <Link
                      to="/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId"
                      params={{ tenantId, sedeId, attrezzaturaId: s.attrezzaturaId }}
                      className="inline-flex min-h-tocco items-center text-accento hover:underline md:min-h-6"
                    >
                      {s.attrezzatura}
                    </Link>
                  ) : (
                    <CellaVuota />
                  )}
                </Dato>
              </Riepilogo>
            }
          >
            <StoricoVerifiche tenantId={tenantId} scheda={s} />
          </DueColonne>
        </>
      ) : null}
      {s && pannello === 'dati' ? (
        <ModificaStrumento
          tenantId={tenantId}
          scheda={s}
          onChiudi={chiudi}
          onSalvato={salvato('dati')}
        />
      ) : null}
      {s && pannello === 'verifica' ? (
        <NuovaVerifica
          tenantId={tenantId}
          scheda={s}
          puoAprireNc={puoAprireNc}
          onChiudi={chiudi}
          onSalvata={salvato('verifica')}
        />
      ) : null}
    </ContenitorePagina>
  );
}
