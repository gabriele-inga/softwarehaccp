/**
 * F-228: riesame periodico documentato del piano HACCP e del manuale della sede. Scadenza
 * configurabile senza valori predefiniti, registro dei riesami (bozza ⇒ firma), proposte di
 * aggiornamento (F-152) da valutare. Diciture neutre: mai "conforme".
 */
import {
  ESITI_RIESAME,
  STATI_VERSIONE_PIANO,
  UNITA_FREQUENZA_MANUTENZIONE,
  type EsitoRiesame,
  type RegistroRiesame,
  type Riesame,
  type StatoScadenzaRiesame,
  dataLocale,
} from '@haccp/shared';
import {
  AreaTesto,
  Avviso,
  Badge,
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  type Tono,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CalendarClock, ClipboardCheck, GitPullRequestArrow, Plus, RefreshCw } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryRiesame, useRiesame } from '../../api/riesame.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AttesaDettaglio,
  CollegamentoDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
  RigaDettaglio,
  VuotoDettaglio,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { useNumeri } from '../../componenti/numeri.js';
import { Firma } from '../../componenti/Firma.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { dataIt } from '../documenti/comune.js';

const rotta = getRouteApi('/t/$tenantId/piano/$pianoId/riesame');
const classeCampo = classiControllo();
// F-334: il giorno di oggi in Italia, non in UTC (tra mezzanotte e l'una/le due cambia).
const oggi = () => dataLocale(new Date());
type Unita = (typeof UNITA_FREQUENZA_MANUTENZIONE)[number];
type StatoVersionePiano = (typeof STATI_VERSIONE_PIANO)[number];

const TONO: Record<StatoScadenzaRiesame, Tono> = {
  scaduto: 'critico',
  in_scadenza: 'attenzione',
  in_corso: 'successo',
  non_programmato: 'neutro',
};

export function BadgeStatoRiesame({ stato }: { stato: StatoScadenzaRiesame }) {
  const { t } = useTranslation('riesame');
  return (
    <Badge tono={TONO[stato]} className="self-start">
      {t(`stati.${stato}`)}
    </Badge>
  );
}

/** Riquadro nella pagina del piano: stato della scadenza, ultimo riesame, link al registro. */
export function RiquadroRiesame({ tenantId, pianoId }: { tenantId: string; pianoId: string }) {
  const { t } = useTranslation('riesame');
  const r = useQuery(queryRiesame(tenantId, pianoId));
  if (!r.data) return null;
  const ultimo = r.data.riesami.find((x) => x.stato === 'firmato');
  return (
    <section
      aria-labelledby="titolo-riquadro-riesame"
      className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titolo-riquadro-riesame" className="text-titolo-scheda">
          {t('riquadro')}
        </h2>
        <BadgeStatoRiesame stato={r.data.stato} />
      </div>
      <p className="text-sm">
        {ultimo
          ? t('ultimo', { data: dataIt(ultimo.eseguitoIl), esito: t(`esiti.${ultimo.esito}`) })
          : t('mai')}
        {r.data.configurazione.prossimoIl
          ? ` · ${t('prossimo', { data: dataIt(r.data.configurazione.prossimoIl) })}`
          : ''}
      </p>
      <CollegamentoDettaglio
        Icona={RefreshCw}
        collegamento={
          <Link to="/t/$tenantId/piano/$pianoId/riesame" params={{ tenantId, pianoId }} />
        }
      >
        {t('apri')}
      </CollegamentoDettaglio>
    </section>
  );
}

/** Ogni quanto riesaminare il piano, nel pannello laterale (F-270). */
function ModuloScadenza({
  tenantId,
  registro,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  registro: RegistroRiesame;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('riesame');
  const id = useId();
  const op = useRiesame(tenantId, registro.piano.id);
  const c = registro.configurazione;
  const [ogni, setOgni] = useState(c.intervallo ? String(c.intervallo.ogni) : '');
  const [unita, setUnita] = useState<Unita>(c.intervallo?.unita ?? 'mesi');
  const [prossimo, setProssimo] = useState(c.prossimoIl ?? '');
  const [preavviso, setPreavviso] = useState(
    c.preavvisoGiorni == null ? '' : String(c.preavvisoGiorni),
  );
  const [tentato, setTentato] = useState(false);
  const numeri = useNumeri();
  const ogniLetto = numeri.leggi(ogni, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 366,
  });
  const preavvisoLetto = numeri.leggi(preavviso, {
    decimali: 0,
    negativi: false,
    zero: false,
    massimo: 365,
  });
  const n = ogniLetto.valore;
  const p = preavvisoLetto.valore;
  const validi = !ogniLetto.errore && !preavvisoLetto.errore;

  function invia() {
    setTentato(true);
    if (!validi) return;
    op.configura.mutate(
      {
        intervallo: n === null ? null : { ogni: n, unita },
        prossimoIl: prossimo || null,
        preavvisoGiorni: p,
      },
      { onSuccess: onSalvata },
    );
  }

  return (
    <PannelloModulo
      titolo={t('configurazione')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={op.configura.isPending}
      avviso={
        <>
          {tentato && !validi ? (
            <Avviso tono="critico">
              <p>{t('valoriNonValidi')}</p>
            </Avviso>
          ) : null}
          {op.configura.error ? <AvvisoErrore errore={op.configura.error} /> : null}
        </>
      }
    >
      <p className="text-sm text-neutro-600">{t('configurazioneNota')}</p>
      <div className="grid grid-cols-2 gap-3">
        <Campo
          etichetta={t('intervallo')}
          inputMode="numeric"
          value={ogni}
          maxLength={6}
          errori={ogniLetto.errore ? [ogniLetto.errore] : undefined}
          onChange={(e) => {
            setOgni(e.target.value);
          }}
        />
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-unita`} className="font-medium md:text-sm">
            {t('unita')}
          </label>
          <select
            id={`${id}-unita`}
            className={classeCampo}
            value={unita}
            onChange={(e) => {
              setUnita(e.target.value as Unita);
            }}
          >
            {UNITA_FREQUENZA_MANUTENZIONE.map((u) => (
              <option key={u} value={u}>
                {t(`unitaValori.${u}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Campo
        etichetta={t('prossimoIl')}
        type="date"
        value={prossimo}
        onChange={(e) => {
          setProssimo(e.target.value);
        }}
      />
      <Campo
        etichetta={t('preavviso')}
        inputMode="numeric"
        value={preavviso}
        maxLength={6}
        errori={preavvisoLetto.errore ? [preavvisoLetto.errore] : undefined}
        onChange={(e) => {
          setPreavviso(e.target.value);
        }}
      />
    </PannelloModulo>
  );
}

/** Scadenza del riesame nel riepilogo: quando tocca, ogni quanto e quando arriva l'avviso. */
function Scadenza({
  registro,
  onConfigura,
}: {
  registro: RegistroRiesame;
  onConfigura: () => void;
}) {
  const { t } = useTranslation('riesame');
  const c = registro.configurazione;
  return (
    <Riepilogo
      stato={<BadgeStatoRiesame stato={registro.stato} />}
      azioni={
        registro.puoConfigurare ? (
          <Pulsante variante="secondario" className="w-full" onClick={onConfigura}>
            <CalendarClock aria-hidden="true" className="size-4" />
            {t('configura')}
          </Pulsante>
        ) : null
      }
    >
      <Dato etichetta={t('scadenza')} largo>
        {c.prossimoIl ? t('prossimo', { data: dataIt(c.prossimoIl) }) : t('nessunaScadenza')}
        {c.intervallo || c.preavvisoGiorni ? (
          <span className="block font-normal text-neutro-600">
            {[
              c.intervallo
                ? t('intervalloValore', {
                    ogni: c.intervallo.ogni,
                    unita: t(`unitaValori.${c.intervallo.unita}`),
                  })
                : null,
              c.preavvisoGiorni ? t('preavvisoValore', { count: c.preavvisoGiorni }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        ) : null}
      </Dato>
    </Riepilogo>
  );
}

/**
 * Modulo del riesame nel pannello laterale (F-270): nuovo (in bozza) o modifica della bozza
 * esistente. A sinistra data, esito e modifiche decise; a destra che cosa si è riletto.
 */
function ModuloRiesame({
  tenantId,
  registro,
  bozza,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  registro: RegistroRiesame;
  bozza: Riesame | null;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('riesame');
  const id = useId();
  const op = useRiesame(tenantId, registro.piano.id);
  const inVigore = registro.versioniPiano.find((v) => v.stato === 'approvata');
  const manualeInVigore = registro.manuali.find((m) => m.inVigore);
  const [eseguitoIl, setEseguitoIl] = useState(bozza?.eseguitoIl ?? oggi());
  const [esito, setEsito] = useState<EsitoRiesame | ''>(bozza?.esito ?? '');
  const [partecipanti, setPartecipanti] = useState(bozza?.eseguitoDaTesto ?? '');
  const [modifiche, setModifiche] = useState(bozza?.modifiche ?? '');
  const [note, setNote] = useState(bozza?.note ?? '');
  const [versione, setVersione] = useState(
    bozza ? (bozza.pianoVersione?.id ?? '') : (inVigore?.id ?? ''),
  );
  const [manuale, setManuale] = useState(
    bozza ? (bozza.manualeVersione?.id ?? '') : (manualeInVigore?.versioneId ?? ''),
  );
  const [proposte, setProposte] = useState<string[]>(
    bozza
      ? bozza.proposte.filter((p) => p.stato === 'aperta').map((p) => p.id)
      : registro.proposteAperte.map((p) => p.id),
  );
  const [allegati, setAllegati] = useState<string[]>(bozza?.allegati ?? []);
  const [tentato, setTentato] = useState(false);
  const valido =
    eseguitoIl !== '' &&
    partecipanti.trim() !== '' &&
    esito !== '' &&
    (esito !== 'modifiche_necessarie' || modifiche.trim() !== '');
  const mutazione = bozza ? op.modifica : op.crea;

  function invia() {
    setTentato(true);
    if (!valido) return;
    const dati = {
      eseguitoIl,
      esito,
      eseguitoDaTesto: partecipanti.trim(),
      modifiche,
      note,
      pianoVersioneId: versione || null,
      manualeVersioneId: manuale || null,
      proposte,
      allegati,
    };
    const fatto = { onSuccess: onSalvato };
    if (bozza) op.modifica.mutate({ id: bozza.id, dati }, fatto);
    else op.crea.mutate(dati, fatto);
  }

  return (
    <PannelloModulo
      titolo={bozza ? t('modificaBozza') : t('nuovo')}
      descrizione={registro.piano.titolo}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salvaBozza')}
      azioneInCorso={t('salvataggio')}
      inCorso={mutazione.isPending}
      avviso={
        <>
          {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
          {mutazione.error ? <AvvisoErrore errore={mutazione.error} /> : null}
        </>
      }
    >
      <div className="grid gap-x-6 gap-y-5 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Campo
            etichetta={t('eseguitoIl')}
            type="date"
            max={oggi()}
            value={eseguitoIl}
            aria-invalid={(tentato && eseguitoIl === '') || undefined}
            onChange={(e) => {
              setEseguitoIl(e.target.value);
            }}
          />
          <Campo
            etichetta={t('eseguitoDa')}
            aiuto={t('eseguitoDaAiuto')}
            value={partecipanti}
            maxLength={300}
            aria-invalid={(tentato && !partecipanti.trim()) || undefined}
            onChange={(e) => {
              setPartecipanti(e.target.value);
            }}
          />
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-medium md:text-sm">{t('esito')}</legend>
            {ESITI_RIESAME.map((x) => (
              <label key={x} className="flex min-h-tocco items-center gap-3 md:min-h-9">
                <input
                  type="radio"
                  name={`${id}-esito`}
                  className="size-5"
                  checked={esito === x}
                  onChange={() => {
                    setEsito(x);
                  }}
                />
                <span>{t(`esiti.${x}`)}</span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-modifiche`} className="font-medium md:text-sm">
              {t('modifiche')}
            </label>
            <AreaTesto
              id={`${id}-modifiche`}
              rows={4}
              maxLength={4000}
              value={modifiche}
              errore={tentato && esito === 'modifiche_necessarie' && !modifiche.trim()}
              aria-describedby={`${id}-modifiche-aiuto`}
              onChange={(e) => {
                setModifiche(e.target.value);
              }}
              className="py-2"
            />
            <p id={`${id}-modifiche-aiuto`} className="text-sm text-neutro-600">
              {t('modificheAiuto')}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-note`} className="font-medium md:text-sm">
              {t('note')}
            </label>
            <AreaTesto
              id={`${id}-note`}
              rows={3}
              maxLength={4000}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
              }}
              className="py-2"
            />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-versione`} className="font-medium md:text-sm">
              {t('versionePiano')}
            </label>
            <select
              id={`${id}-versione`}
              className={classeCampo}
              value={versione}
              onChange={(e) => {
                setVersione(e.target.value);
              }}
            >
              <option value="">{t('nessunaVersione')}</option>
              {registro.versioniPiano.map((v) => (
                <option key={v.id} value={v.id}>
                  {t('versione', {
                    numero: v.numero,
                    stato: t(`statiVersione.${v.stato as StatoVersionePiano}`),
                  })}
                </option>
              ))}
            </select>
          </div>
          {registro.manuali.length > 0 ? (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-manuale`} className="font-medium md:text-sm">
                {t('manuale')}
              </label>
              <select
                id={`${id}-manuale`}
                className={classeCampo}
                value={manuale}
                onChange={(e) => {
                  setManuale(e.target.value);
                }}
              >
                <option value="">{t('nessunManuale')}</option>
                {registro.manuali.map((m) => (
                  <option key={m.versioneId} value={m.versioneId}>
                    {t('versioneManuale', {
                      titolo: m.titolo,
                      numero: m.numero,
                      vigore: m.inVigore ? t('inVigore') : '',
                    })}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {registro.proposteAperte.length > 0 ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 font-medium md:text-sm">{t('proposteCollegate')}</legend>
              {registro.proposteAperte.map((p) => (
                <label key={p.id} className="flex min-h-tocco items-center gap-3 md:min-h-9">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0"
                    checked={proposte.includes(p.id)}
                    onChange={(e) => {
                      setProposte((s) =>
                        e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id),
                      );
                    }}
                  />
                  <span>{p.descrizione}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          <CampoAllegato
            tenantId={tenantId}
            sedeId={registro.piano.sedeId}
            etichetta={t('allegati')}
            valore={allegati}
            onValore={setAllegati}
            funzionalita="piano"
          />
        </div>
      </div>
    </PannelloModulo>
  );
}

/** Un riesame del registro; quello in bozza si modifica o si conferma con la firma. */
function VoceRiesame({
  tenantId,
  registro,
  riesame: r,
  onModifica,
}: {
  tenantId: string;
  registro: RegistroRiesame;
  riesame: Riesame;
  onModifica: () => void;
}) {
  const { t } = useTranslation('riesame');
  const op = useRiesame(tenantId, registro.piano.id);
  const [firmare, setFirmare] = useState(false);
  return (
    <RigaDettaglio
      titolo={t('voce', { data: dataIt(r.eseguitoIl) })}
      stato={
        <Badge tono={r.esito === 'modifiche_necessarie' ? 'attenzione' : 'info'}>
          {t(`esiti.${r.esito}`)}
        </Badge>
      }
    >
      <p className="text-sm font-medium">
        {r.firma
          ? t('firmato', {
              nome: r.firma.utente,
              data: new Date(r.firma.firmataIl).toLocaleDateString('it-IT'),
            })
          : t('bozza')}
      </p>
      <p className="text-sm text-neutro-600">{t('partecipanti', { testo: r.eseguitoDaTesto })}</p>
      {r.modifiche ? (
        <p className="max-w-prose text-sm whitespace-pre-line">{r.modifiche}</p>
      ) : null}
      {r.note ? (
        <p className="max-w-prose text-sm whitespace-pre-line text-neutro-600">{r.note}</p>
      ) : null}
      <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-neutro-600">
        {r.pianoVersione ? (
          <li>{t('pianoRiesaminato', { numero: r.pianoVersione.numero })}</li>
        ) : null}
        {r.manualeVersione ? (
          <li>
            {t('manualeRiesaminato', {
              titolo: r.manualeVersione.titolo,
              numero: r.manualeVersione.numero,
            })}
          </li>
        ) : null}
        <li>{t('registratoDa', { nome: r.registratoDa })}</li>
      </ul>
      {r.proposte.length > 0 ? (
        <div className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{t('proposteValutate')}</span>
          <ul className="list-disc pl-6">
            {r.proposte.map((p) => (
              <li key={p.id}>
                {p.descrizione} ({t(`statiProposta.${p.stato}`, { defaultValue: p.stato })})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {r.allegati.length > 0 ? (
        <span className="flex flex-wrap gap-x-5 text-sm">
          {r.allegati.map((f, i) => (
            <LinkAllegato
              key={f}
              tenantId={tenantId}
              fileId={f}
              testo={t('allegato', { n: i + 1 })}
            />
          ))}
        </span>
      ) : null}
      {r.stato === 'bozza' ? (
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex flex-wrap gap-2">
            {registro.puoFirmare && !firmare ? (
              <Pulsante
                onClick={() => {
                  setFirmare(true);
                }}
              >
                {t('firma')}
              </Pulsante>
            ) : null}
            {registro.puoScrivere ? (
              <Pulsante variante="secondario" onClick={onModifica}>
                {t('modificaRiesame')}
              </Pulsante>
            ) : null}
          </div>
          {!registro.puoFirmare ? (
            <p className="text-sm text-neutro-600">{t('firmaSoloA')}</p>
          ) : null}
          {firmare ? (
            <div className="max-w-xl">
              <Firma
                tenantId={tenantId}
                sedeId={registro.piano.sedeId}
                entitaTipo="riesame_piano"
                entitaId={r.id}
                azione="conferma"
                riepilogo={t('riepilogoFirma', {
                  data: dataIt(r.eseguitoIl),
                  esito: t(`esiti.${r.esito}`),
                  partecipanti: r.eseguitoDaTesto,
                })}
                occupato={op.conferma.isPending}
                onFirmata={(f) => {
                  op.conferma.mutate(
                    { id: r.id, firmaId: f.id },
                    {
                      onSuccess: () => {
                        setFirmare(false);
                      },
                    },
                  );
                }}
              />
            </div>
          ) : null}
          {op.conferma.error ? <AvvisoErrore errore={op.conferma.error} /> : null}
        </div>
      ) : null}
    </RigaDettaglio>
  );
}

/**
 * F-228: registro dei riesami del piano. F-270: il registro a sinistra, a destra la scadenza e le
 * proposte ancora aperte; «Registra un riesame» e la scadenza si compilano nel pannello laterale.
 */
export function PaginaRiesame() {
  const { t } = useTranslation('riesame');
  const { tenantId, pianoId } = rotta.useParams();
  const registro = useQuery(queryRiesame(tenantId, pianoId));
  const [pannello, setPannello] = useState<'riesame' | 'scadenza' | null>(null);
  const [salvato, setSalvato] = useState<'riesame' | 'scadenza' | null>(null);
  const d = registro.data;
  const bozza = d?.riesami.find((r) => r.stato === 'bozza') ?? null;
  const apri = (quale: 'riesame' | 'scadenza') => () => {
    setSalvato(null);
    setPannello(quale);
  };
  const chiudi = () => {
    setPannello(null);
  };
  const fatto = (quale: 'riesame' | 'scadenza') => () => {
    setPannello(null);
    setSalvato(quale);
  };
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={d ? t('sottotitolo', { piano: d.piano.titolo }) : undefined}
        indietro={
          <Indietro
            nome={t('indietro')}
            collegamento={<Link to="/t/$tenantId/piano/$pianoId" params={{ tenantId, pianoId }} />}
          />
        }
        azioni={
          <AzioniPagina
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('spiegazione')}</p>
              </Aiuto>
            }
          >
            {d?.puoScrivere && !bozza ? (
              <Pulsante onClick={apri('riesame')}>
                <Plus aria-hidden="true" className="size-4" />
                {t('nuovo')}
              </Pulsante>
            ) : null}
          </AzioniPagina>
        }
      />
      {salvato ? <AvvisoOk>{t(`salvato.${salvato}`)}</AvvisoOk> : null}
      {registro.error ? <AvvisoErrore errore={registro.error} /> : null}
      {registro.isPending ? <AttesaDettaglio /> : null}
      {d ? (
        <DueColonne
          lato={
            <>
              <Scadenza registro={d} onConfigura={apri('scadenza')} />
              <SchedaElenco
                titolo={t('proposte')}
                Icona={GitPullRequestArrow}
                conteggio={d.proposteAperte.length}
                inAttesa={false}
              >
                {d.proposteAperte.length === 0 ? (
                  <VuotoDettaglio>{t('nessunaProposta')}</VuotoDettaglio>
                ) : (
                  <>
                    <ElencoRighe className="divide-primario/10">
                      {d.proposteAperte.map((p) => (
                        <li key={p.id} className="px-4 py-2.5 text-sm [overflow-wrap:anywhere]">
                          {p.descrizione}
                        </li>
                      ))}
                    </ElencoRighe>
                    <p className="border-t border-primario/10 px-4 py-3 text-sm text-neutro-600">
                      {t('proposteNota')}
                    </p>
                  </>
                )}
              </SchedaElenco>
            </>
          }
        >
          <SchedaElenco
            titolo={t('registro')}
            Icona={ClipboardCheck}
            conteggio={d.riesami.length}
            inAttesa={false}
          >
            {d.riesami.length === 0 ? <VuotoDettaglio>{t('nessuno')}</VuotoDettaglio> : null}
            <ol className="flex flex-col divide-y divide-primario/10 empty:hidden">
              {d.riesami.map((r) => (
                <VoceRiesame
                  key={r.id}
                  tenantId={tenantId}
                  registro={d}
                  riesame={r}
                  onModifica={apri('riesame')}
                />
              ))}
            </ol>
          </SchedaElenco>
        </DueColonne>
      ) : null}
      {d && pannello === 'scadenza' ? (
        <ModuloScadenza
          tenantId={tenantId}
          registro={d}
          onChiudi={chiudi}
          onSalvata={fatto('scadenza')}
        />
      ) : null}
      {d && pannello === 'riesame' ? (
        <ModuloRiesame
          tenantId={tenantId}
          registro={d}
          bozza={bozza}
          onChiudi={chiudi}
          onSalvato={fatto('riesame')}
        />
      ) : null}
    </ContenitorePagina>
  );
}
