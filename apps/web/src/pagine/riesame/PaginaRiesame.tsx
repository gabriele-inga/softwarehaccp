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
  Avviso,
  Badge,
  classi,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  type Tono,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryRiesame, useRiesame } from '../../api/riesame.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Firma } from '../../componenti/Firma.js';
import { InviaModulo } from '../accesso/comune.js';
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
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titolo-riquadro-riesame" className="text-titolo-sezione">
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
      <Link
        to="/t/$tenantId/piano/$pianoId/riesame"
        params={{ tenantId, pianoId }}
        className="min-h-tocco content-center self-start font-medium text-accento underline"
      >
        {t('apri')}
      </Link>
    </section>
  );
}

function Scadenza({ tenantId, registro }: { tenantId: string; registro: RegistroRiesame }) {
  const { t } = useTranslation('riesame');
  const id = useId();
  const op = useRiesame(tenantId, registro.piano.id);
  const c = registro.configurazione;
  const [aperto, setAperto] = useState(false);
  const [ogni, setOgni] = useState(c.intervallo ? String(c.intervallo.ogni) : '');
  const [unita, setUnita] = useState<Unita>(c.intervallo?.unita ?? 'mesi');
  const [prossimo, setProssimo] = useState(c.prossimoIl ?? '');
  const [preavviso, setPreavviso] = useState(
    c.preavvisoGiorni == null ? '' : String(c.preavvisoGiorni),
  );
  const [tentato, setTentato] = useState(false);
  const n = ogni === '' ? null : Number(ogni);
  const p = preavviso === '' ? null : Number(preavviso);
  const validi = (n === null || (n >= 1 && n <= 366)) && (p === null || (p >= 1 && p <= 365));

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!validi) return;
    op.configura.mutate(
      {
        intervallo: n === null ? null : { ogni: n, unita },
        prossimoIl: prossimo || null,
        preavvisoGiorni: p,
      },
      {
        onSuccess: () => {
          setAperto(false);
          setTentato(false);
        },
      },
    );
  }

  return (
    <section
      aria-labelledby={`${id}-titolo`}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-titolo`} className="text-titolo-sezione">
          {t('scadenza')}
        </h2>
        <BadgeStatoRiesame stato={registro.stato} />
      </div>
      {c.prossimoIl ? (
        <p className="font-medium">{t('prossimo', { data: dataIt(c.prossimoIl) })}</p>
      ) : (
        <p className="text-neutro-600">{t('nessunaScadenza')}</p>
      )}
      {c.intervallo || c.preavvisoGiorni ? (
        <p className="text-sm text-neutro-600">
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
        </p>
      ) : null}
      {registro.puoConfigurare && !aperto ? (
        <Pulsante
          variante="secondario"
          className="self-start"
          onClick={() => {
            setAperto(true);
          }}
        >
          {t('configura')}
        </Pulsante>
      ) : null}
      {aperto ? (
        <form
          noValidate
          onSubmit={invia}
          aria-label={t('configurazione')}
          className="flex flex-col gap-3 border-t border-bordo pt-3"
        >
          <p className="text-sm text-neutro-600">{t('configurazioneNota')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Campo
              etichetta={t('intervallo')}
              inputMode="numeric"
              value={ogni}
              onChange={(e) => {
                setOgni(e.target.value.replace(/\D/g, '').slice(0, 3));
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
            onChange={(e) => {
              setPreavviso(e.target.value.replace(/\D/g, '').slice(0, 3));
            }}
          />
          {tentato && !validi ? (
            <Avviso tono="critico">
              <p>{t('valoriNonValidi')}</p>
            </Avviso>
          ) : null}
          {op.configura.error ? <AvvisoErrore errore={op.configura.error} /> : null}
          <InviaModulo
            inCorso={op.configura.isPending}
            testo={t('salva')}
            testoInCorso={t('salvataggio')}
          />
          <button
            type="button"
            className="min-h-tocco font-medium text-accento underline"
            onClick={() => {
              setAperto(false);
            }}
          >
            {t('annulla')}
          </button>
        </form>
      ) : null}
    </section>
  );
}

/** Modulo del riesame: nuovo (in bozza) o modifica della bozza esistente. */
function ModuloRiesame({
  tenantId,
  registro,
  bozza,
  onFine,
}: {
  tenantId: string;
  registro: RegistroRiesame;
  bozza: Riesame | null;
  onFine: () => void;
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

  function invia(e: FormEvent) {
    e.preventDefault();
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
    const fatto = { onSuccess: onFine };
    if (bozza) op.modifica.mutate({ id: bozza.id, dati }, fatto);
    else op.crea.mutate(dati, fatto);
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={bozza ? t('modificaBozza') : t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
    >
      <h2 className="text-titolo-sezione">{bozza ? t('modificaBozza') : t('nuovo')}</h2>
      <Campo
        etichetta={t('eseguitoIl')}
        type="date"
        max={oggi()}
        value={eseguitoIl}
        onChange={(e) => {
          setEseguitoIl(e.target.value);
        }}
      />
      <Campo
        etichetta={t('eseguitoDa')}
        aiuto={t('eseguitoDaAiuto')}
        value={partecipanti}
        maxLength={300}
        onChange={(e) => {
          setPartecipanti(e.target.value);
        }}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 font-medium">{t('esito')}</legend>
        {ESITI_RIESAME.map((x) => (
          <label key={x} className="flex min-h-tocco items-center gap-3">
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
        <label htmlFor={`${id}-modifiche`} className="font-medium">
          {t('modifiche')}
        </label>
        <textarea
          id={`${id}-modifiche`}
          rows={4}
          maxLength={4000}
          value={modifiche}
          aria-describedby={`${id}-modifiche-aiuto`}
          onChange={(e) => {
            setModifiche(e.target.value);
          }}
          className={classi(classeCampo, 'py-2')}
        />
        <p id={`${id}-modifiche-aiuto`} className="text-sm text-neutro-600">
          {t('modificheAiuto')}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-note`} className="font-medium">
          {t('note')}
        </label>
        <textarea
          id={`${id}-note`}
          rows={3}
          maxLength={4000}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
          }}
          className={classi(classeCampo, 'py-2')}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-versione`} className="font-medium">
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
          <label htmlFor={`${id}-manuale`} className="font-medium">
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
          <legend className="mb-1 font-medium">{t('proposteCollegate')}</legend>
          {registro.proposteAperte.map((p) => (
            <label key={p.id} className="flex min-h-tocco items-center gap-3">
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
      {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
      {mutazione.error ? <AvvisoErrore errore={mutazione.error} /> : null}
      <InviaModulo
        inCorso={mutazione.isPending}
        testo={t('salvaBozza')}
        testoInCorso={t('salvataggio')}
      />
      {bozza ? (
        <button
          type="button"
          className="min-h-tocco font-medium text-accento underline"
          onClick={onFine}
        >
          {t('annulla')}
        </button>
      ) : null}
    </form>
  );
}

function VoceRiesame({
  tenantId,
  registro,
  riesame: r,
}: {
  tenantId: string;
  registro: RegistroRiesame;
  riesame: Riesame;
}) {
  const { t } = useTranslation('riesame');
  const op = useRiesame(tenantId, registro.piano.id);
  const [modifica, setModifica] = useState(false);
  const [firmare, setFirmare] = useState(false);
  if (modifica) {
    return (
      <ModuloRiesame
        tenantId={tenantId}
        registro={registro}
        bozza={r}
        onFine={() => {
          setModifica(false);
        }}
      />
    );
  }
  return (
    <li className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t('voce', { data: dataIt(r.eseguitoIl) })}</h3>
        <Badge tono={r.esito === 'modifiche_necessarie' ? 'attenzione' : 'info'}>
          {t(`esiti.${r.esito}`)}
        </Badge>
      </div>
      <p className="text-sm">
        {r.firma
          ? t('firmato', {
              nome: r.firma.utente,
              data: new Date(r.firma.firmataIl).toLocaleDateString('it-IT'),
            })
          : t('bozza')}
      </p>
      <p className="text-sm text-neutro-600">{t('partecipanti', { testo: r.eseguitoDaTesto })}</p>
      {r.modifiche ? <p className="whitespace-pre-line">{r.modifiche}</p> : null}
      {r.note ? <p className="whitespace-pre-line text-sm text-neutro-600">{r.note}</p> : null}
      <ul className="flex flex-col gap-1 text-sm">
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
        <li className="text-neutro-600">{t('registratoDa', { nome: r.registratoDa })}</li>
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
      {r.allegati.map((f, i) => (
        <LinkAllegato key={f} tenantId={tenantId} fileId={f} testo={t('allegato', { n: i + 1 })} />
      ))}
      {r.stato === 'bozza' ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {registro.puoScrivere ? (
              <Pulsante
                variante="secondario"
                onClick={() => {
                  setModifica(true);
                }}
              >
                {t('modificaRiesame')}
              </Pulsante>
            ) : null}
            {registro.puoFirmare && !firmare ? (
              <Pulsante
                onClick={() => {
                  setFirmare(true);
                }}
              >
                {t('firma')}
              </Pulsante>
            ) : null}
          </div>
          {!registro.puoFirmare ? (
            <p className="text-sm text-neutro-600">{t('firmaSoloA')}</p>
          ) : null}
          {firmare ? (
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
          ) : null}
          {op.conferma.error ? <AvvisoErrore errore={op.conferma.error} /> : null}
        </div>
      ) : null}
    </li>
  );
}

export function PaginaRiesame() {
  const { t } = useTranslation('riesame');
  const { tenantId, pianoId } = rotta.useParams();
  const registro = useQuery(queryRiesame(tenantId, pianoId));
  const d = registro.data;
  const bozza = d?.riesami.find((r) => r.stato === 'bozza') ?? null;
  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={d ? t('sottotitolo', { piano: d.piano.titolo }) : undefined}
        indietro={
          <Link
            to="/t/$tenantId/piano/$pianoId"
            params={{ tenantId, pianoId }}
            aria-label={t('indietro')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {registro.error ? <AvvisoErrore errore={registro.error} /> : null}
      {d ? (
        <Scadenza key={JSON.stringify(d.configurazione)} tenantId={tenantId} registro={d} />
      ) : null}
      {d ? (
        <section
          aria-labelledby="titolo-proposte-riesame"
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
        >
          <h2 id="titolo-proposte-riesame" className="text-titolo-sezione">
            {t('proposte')}
          </h2>
          {d.proposteAperte.length === 0 ? (
            <p className="text-neutro-600">{t('nessunaProposta')}</p>
          ) : (
            <>
              <p className="text-sm text-neutro-600">{t('proposteNota')}</p>
              <ul className="list-disc pl-6">
                {d.proposteAperte.map((p) => (
                  <li key={p.id}>{p.descrizione}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      ) : null}
      {d && d.puoScrivere && !bozza ? (
        <ModuloRiesame
          key={d.riesami.length}
          tenantId={tenantId}
          registro={d}
          bozza={null}
          onFine={() => undefined}
        />
      ) : null}
      {d ? (
        <section aria-labelledby="titolo-registro-riesami" className="flex flex-col gap-3">
          <h2 id="titolo-registro-riesami" className="text-titolo-sezione">
            {t('registro')}
          </h2>
          {d.riesami.length === 0 ? <p className="text-neutro-600">{t('nessuno')}</p> : null}
          <ol className="flex flex-col gap-3">
            {d.riesami.map((r) => (
              <VoceRiesame key={r.id} tenantId={tenantId} registro={d} riesame={r} />
            ))}
          </ol>
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
