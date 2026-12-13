import {
  ALLERGENI_UE,
  CAMPI_ETICHETTA_INTERNA,
  FONTE_BONIFICA,
  TRATTAMENTI_PARASSITI,
  type AbbattimentoEtichetta,
  type CampoEtichettaInterna,
  type EtichettaInterna,
  type PropostaEtichettaInterna,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryImpostazioniEtichette,
  queryPropostaEtichetta,
  queryRegistroEtichette,
  useRistampaEtichette,
  useSalvaImpostazioniEtichette,
  useStampaEtichette,
} from '../../api/etichette-interne.js';
import { queryPreparazioni } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import {
  FoglioStampa,
  GestioneFormati,
  SceltaFormato,
  useFormatiAttivi,
  useFormatoScelto,
} from './formati.js';

const rotta = getRouteApi('/t/$tenantId/etichette-interne');
const classeSelect =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';
const nomiAllergeni = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));
/** In stampa si vede solo il foglio delle etichette (classe aggiunta al body). */
const CLASSE_BODY_STAMPA = 'print:invisible';

const giorno = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });
/** `AAAA-MM-GG` → `GG/MM/AAAA` senza passare dal fuso del dispositivo. */
const dataBreve = (d: string) => d.split('-').reverse().join('/');
/** Data e ora locali dei registri (`AAAA-MM-GGTHH:mm`) → `GG/MM/AAAA HH:mm`. */
const dataOraLocale = (d: string) => `${dataBreve(d.slice(0, 10))} ${d.slice(11, 16)}`.trim();
const gradi = (n: number) => n.toLocaleString('it-IT');

/**
 * F-103: etichette interne delle preparazioni della sede corrente, stampate dal browser e
 * registrate (docs/ricerche/F-103-etichette-interne.md). Durata e conservazione vengono dalla
 * ricetta; senza, l'etichetta ha lo spazio da compilare a mano.
 */
export function PaginaEtichetteInterne() {
  const { t } = useTranslation('etichetteInterne');
  const { tenantId } = rotta.useParams();
  const { preparazione } = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  const configura = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  // F-145: un solo foglio da stampare alla volta (stampa nuova o ristampa dal registro).
  const [foglio, setFoglio] = useState<Stampata | null>(null);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {sede ? (
        <>
          <Stampa
            key={sede.id}
            tenantId={tenantId}
            sedeId={sede.id}
            iniziale={preparazione ?? ''}
            scrive={scrive}
            onStampata={setFoglio}
          />
          {foglio && foglio.e.sedeId === sede.id ? (
            <Foglio
              key={foglio.e.id}
              tenantId={tenantId}
              {...foglio}
              scrive={scrive}
              onStampata={setFoglio}
            />
          ) : null}
          <Registro tenantId={tenantId} sedeId={sede.id} scrive={scrive} onStampata={setFoglio} />
        </>
      ) : null}
      {configura ? <CampiEtichetta tenantId={tenantId} /> : null}
      {configura ? <GestioneFormati tenantId={tenantId} /> : null}
    </div>
  );
}

/** Stampa registrata da mandare alla stampante, con i posti da saltare sul primo foglio. */
interface Stampata {
  e: EtichettaInterna;
  salta: number;
}

function Stampa(props: {
  tenantId: string;
  sedeId: string;
  iniziale: string;
  scrive: boolean;
  onStampata: (s: Stampata) => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const id = useId();
  const preparazioni = useQuery(queryPreparazioni(props.tenantId, props.sedeId));
  const [scelta, setScelta] = useState(props.iniziale);
  if (preparazioni.error) return <AvvisoErrore errore={preparazioni.error} />;
  const elenco = preparazioni.data?.preparazioni ?? [];
  if (preparazioni.data && elenco.length === 0) return <p>{t('nessunaPreparazione')}</p>;
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-p`} className="font-medium">
          {t('preparazione')}
        </label>
        <select
          id={`${id}-p`}
          className={classeSelect}
          value={scelta}
          onChange={(e) => {
            setScelta(e.target.value);
          }}
        >
          <option value="">{t('scegli')}</option>
          {elenco.map((p) => (
            <option key={p.id} value={p.id}>
              {t('voce', { lotto: p.lottoInterno, nome: p.nome })}
            </option>
          ))}
        </select>
      </div>
      {scelta ? <Proposta key={scelta} {...props} preparazioneId={scelta} /> : null}
    </section>
  );
}

function Proposta(props: {
  tenantId: string;
  sedeId: string;
  preparazioneId: string;
  scrive: boolean;
  onStampata: (s: Stampata) => void;
}) {
  const q = useQuery(queryPropostaEtichetta(props.tenantId, props.sedeId, props.preparazioneId));
  if (q.error) return <AvvisoErrore errore={q.error} />;
  if (!q.data) return null;
  return <ModuloStampa {...props} p={q.data} />;
}

function ModuloStampa({
  tenantId,
  sedeId,
  preparazioneId,
  scrive,
  p,
  onStampata,
}: {
  tenantId: string;
  sedeId: string;
  preparazioneId: string;
  scrive: boolean;
  p: PropostaEtichettaInterna;
  onStampata: (s: Stampata) => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const tf = useTranslation('formatiStampa').t;
  const stampa = useStampaEtichette(tenantId, sedeId, preparazioneId);
  const { formati, errore: erroreFormati } = useFormatiAttivi(tenantId);
  const [formatoId, setFormatoId] = useFormatoScelto(tenantId);
  const formato = formati.find((f) => f.id === formatoId) ?? null;
  const [salta, setSalta] = useState('0');
  const postiFoglio = formato?.tipo === 'foglio' ? formato.colonne * formato.righe : 0;
  const saltaNumero = Number(salta);
  const saltaValido =
    postiFoglio === 0 ||
    (Number.isInteger(saltaNumero) && saltaNumero >= 0 && saltaNumero < postiFoglio);
  const [copie, setCopie] = useState('1');
  const [scadenza, setScadenza] = useState(p.scadenza ?? '');
  const [conservazione, setConservazione] = useState(p.conservazione ?? '');
  const [registrazioneId, setRegistrazioneId] = useState('');
  const abbattimento = p.abbattimenti.find((a) => a.registrazioneId === registrazioneId) ?? null;
  const numero = Number(copie);
  const copieValide = Number.isInteger(numero) && numero >= 1 && numero <= 100;
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!copieValide || !saltaValido) return;
    stampa.mutate(
      {
        copie: numero,
        scadenza: scadenza || null,
        conservazione: conservazione.trim() || null,
        registrazioneId: registrazioneId || null,
        formatoId: formato?.id ?? null,
      },
      {
        onSuccess: (e) => {
          onStampata({ e, salta: postiFoglio > 0 ? saltaNumero : 0 });
        },
      },
    );
  }
  const anteprima: Omit<
    EtichettaInterna,
    'id' | 'sedeId' | 'copie' | 'operatore' | 'stampataIl' | 'formato' | 'ristampaDi'
  > = {
    ...p,
    scadenza: scadenza || null,
    conservazione: conservazione.trim() || null,
    abbattimento,
  };
  return (
    <>
      <form noValidate onSubmit={invia} className="flex flex-col gap-3">
        <Campo
          etichetta={t('copie')}
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          value={copie}
          onChange={(e) => {
            setCopie(e.target.value);
          }}
        />
        <Campo
          etichetta={t('scadenza')}
          type="date"
          value={scadenza}
          aiuto={p.giorni === null ? t('aiutoScadenzaVuota') : t('aiutoScadenza', { n: p.giorni })}
          onChange={(e) => {
            setScadenza(e.target.value);
          }}
        />
        <Campo
          etichetta={t('conservazione')}
          maxLength={120}
          value={conservazione}
          aiuto={t('aiutoConservazione')}
          onChange={(e) => {
            setConservazione(e.target.value);
          }}
        />
        {p.campi.includes('abbattimento') ? (
          <SceltaAbbattimento
            abbattimenti={p.abbattimenti}
            valore={registrazioneId}
            onCambia={setRegistrazioneId}
          />
        ) : null}
        {erroreFormati ? <AvvisoErrore errore={erroreFormati} /> : null}
        <SceltaFormato formati={formati} valore={formatoId} onCambia={setFormatoId} />
        {postiFoglio > 0 ? (
          <Campo
            etichetta={tf('saltaPosti')}
            type="number"
            inputMode="numeric"
            min={0}
            max={postiFoglio - 1}
            value={salta}
            aiuto={tf('aiutoSaltaPosti')}
            onChange={(e) => {
              setSalta(e.target.value);
            }}
          />
        ) : null}
        <section aria-label={t('anteprima')} className="max-w-sm">
          <Etichetta e={anteprima} />
        </section>
        {stampa.error ? <AvvisoErrore errore={stampa.error} /> : null}
        {scrive ? (
          <InviaModulo
            inCorso={stampa.isPending}
            testo={t('stampa')}
            testoInCorso={t('stampaInCorso')}
          />
        ) : null}
      </form>
    </>
  );
}

/**
 * Foglio da stampare: tutte le copie nel formato scelto; a schermo l'avviso e il pulsante per
 * stampare di nuovo, che registra una ristampa (F-145: ogni stampa lascia traccia).
 */
function Foglio({
  tenantId,
  e,
  salta,
  scrive,
  onStampata,
}: Stampata & {
  tenantId: string;
  scrive: boolean;
  onStampata: (s: Stampata) => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const tf = useTranslation('formatiStampa').t;
  const ristampa = useRistampaEtichette(tenantId, e.sedeId);
  // Una sola finestra di stampa anche con il doppio montaggio di StrictMode in sviluppo.
  const stampato = useRef(false);
  useEffect(() => {
    document.body.classList.add(CLASSE_BODY_STAMPA);
    if (!stampato.current) {
      stampato.current = true;
      window.print();
    }
    return () => {
      document.body.classList.remove(CLASSE_BODY_STAMPA);
    };
  }, []);
  return (
    <section className="flex flex-col gap-2">
      <AvvisoOk>
        {e.ristampaDi ? tf('ristampa.fatta', { n: e.copie }) : t('registrate', { n: e.copie })}
      </AvvisoOk>
      {ristampa.error ? <AvvisoErrore errore={ristampa.error} /> : null}
      {scrive ? (
        <Pulsante
          type="button"
          className="self-start"
          disabled={ristampa.isPending}
          onClick={() => {
            ristampa.mutate(
              { etichettaId: e.id, copie: e.copie, formatoId: e.formato?.id ?? null },
              {
                onSuccess: (nuova) => {
                  onStampata({ e: nuova, salta });
                },
              },
            );
          }}
        >
          {t('ristampa')}
        </Pulsante>
      ) : null}
      <FoglioStampa
        formato={e.formato}
        copie={e.copie}
        salta={salta}
        etichetta={(compatta) => <Etichetta e={e} compatta={compatta} />}
      />
    </section>
  );
}

function Etichetta({
  e,
  compatta = false,
}: {
  e: Pick<
    EtichettaInterna,
    | 'nome'
    | 'lottoInterno'
    | 'preparataIl'
    | 'scadenza'
    | 'conservazione'
    | 'contiene'
    | 'tracce'
    | 'completo'
    | 'preparataDa'
    | 'lottiOrigine'
    | 'abbattimento'
    | 'campi'
  >;
  /** F-145: nel formato scelto il testo segue il corpo del formato e non c'è il bordo. */
  compatta?: boolean;
}) {
  const { t } = useTranslation('etichetteInterne');
  const vuoto = t('etichetta.vuoto');
  const c = new Set<CampoEtichettaInterna>(e.campi);
  const a = e.abbattimento;
  const nomi = (c: readonly string[]) => c.map((a) => nomiAllergeni.get(a) ?? a).join(', ');
  return (
    <div
      className={
        compatta
          ? 'flex h-full flex-col bg-superficie p-[1.5mm] leading-tight text-neutro-900 tema-chiaro'
          : 'flex break-inside-avoid flex-col gap-0.5 rounded-md border border-neutro-900 bg-superficie p-2 text-sm text-neutro-900 tema-chiaro'
      }
    >
      <p className={compatta ? 'text-[1.15em] font-bold' : 'text-base font-bold'}>{e.nome}</p>
      <p>{t('etichetta.lotto', { lotto: e.lottoInterno })}</p>
      <p>{t('etichetta.preparata', { data: giorno(e.preparataIl) })}</p>
      <p className="font-semibold">
        {t('etichetta.scadenza', { data: e.scadenza ? dataBreve(e.scadenza) : vuoto })}
      </p>
      {c.has('conservazione') ? (
        <p>{t('etichetta.conservazione', { testo: e.conservazione ?? vuoto })}</p>
      ) : null}
      {c.has('allergeni') ? (
        <>
          <p>
            {t('allergeni')}{' '}
            <strong>
              {e.contiene.length > 0
                ? nomi(e.contiene)
                : e.completo
                  ? t('nessunAllergene')
                  : t('allergeniIncompleti')}
            </strong>
          </p>
          {e.tracce.length > 0 ? <p>{t('tracce', { elenco: nomi(e.tracce) })}</p> : null}
        </>
      ) : null}
      {c.has('operatore') && e.preparataDa ? (
        <p>{t('etichetta.operatore', { nome: e.preparataDa })}</p>
      ) : null}
      {c.has('lottiOrigine') && e.lottiOrigine.length > 0 ? (
        <p>{t('etichetta.lottiOrigine', { elenco: e.lottiOrigine.join(', ') })}</p>
      ) : null}
      {c.has('abbattimento') && a ? <p>{testoAbbattimento(t, a)}</p> : null}
    </div>
  );
}

function Registro({
  tenantId,
  sedeId,
  scrive,
  onStampata,
}: {
  tenantId: string;
  sedeId: string;
  scrive: boolean;
  onStampata: (s: Stampata) => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const tf = useTranslation('formatiStampa').t;
  const q = useQuery(queryRegistroEtichette(tenantId, sedeId));
  const [aperta, setAperta] = useState<string | null>(null);
  return (
    <section className="flex flex-col gap-2" aria-labelledby="registro-etichette">
      <h2 id="registro-etichette" className="text-lg font-semibold">
        {t('registro')}
      </h2>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {q.data && q.data.etichette.length === 0 ? <p>{t('nessunaStampa')}</p> : null}
      <ul className="flex flex-col gap-1 text-sm">
        {q.data?.etichette.map((e) => (
          <li key={e.id} className="flex flex-col gap-2 rounded-md bg-superficie p-2">
            <span>
              {t('voceRegistro', {
                quando: dataOra(e.stampataIl),
                lotto: e.lottoInterno,
                nome: e.nome,
                copie: e.copie,
                scadenza: e.scadenza ? dataBreve(e.scadenza) : t('aMano'),
                operatore: e.operatore,
              })}
              {e.ristampaDi ? ` ${tf('ristampa.voce')}` : null}
            </span>
            {scrive && aperta !== e.id ? (
              <Pulsante
                type="button"
                variante="secondario"
                className="self-start"
                aria-label={tf('ristampa.apriDi', { nome: e.nome, quando: dataOra(e.stampataIl) })}
                onClick={() => {
                  setAperta(e.id);
                }}
              >
                {tf('ristampa.apri')}
              </Pulsante>
            ) : null}
            {scrive && aperta === e.id ? (
              <ModuloRistampa
                tenantId={tenantId}
                sedeId={sedeId}
                etichettaId={e.id}
                copieIniziali={e.copie}
                formatoIniziale={e.formatoId}
                onChiudi={() => {
                  setAperta(null);
                }}
                onStampata={(s) => {
                  setAperta(null);
                  onStampata(s);
                }}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** F-145: ristampa dal registro con copie e formato; ogni ristampa è registrata (audit). */
function ModuloRistampa(props: {
  tenantId: string;
  sedeId: string;
  etichettaId: string;
  copieIniziali: number;
  formatoIniziale: string | null;
  onChiudi: () => void;
  onStampata: (s: Stampata) => void;
}) {
  const tf = useTranslation('formatiStampa').t;
  const ristampa = useRistampaEtichette(props.tenantId, props.sedeId);
  const { formati, errore } = useFormatiAttivi(props.tenantId);
  const [copie, setCopie] = useState(String(props.copieIniziali));
  // Proposto il formato della stampa originale finché è attivo (i formati arrivano dopo).
  const [scelto, setFormatoId] = useState<string | null>(null);
  const formatoId =
    scelto ??
    (formati.some((f) => f.id === props.formatoIniziale) ? (props.formatoIniziale ?? '') : '');
  const numero = Number(copie);
  const valide = Number.isInteger(numero) && numero >= 1 && numero <= 100;
  function invia(ev: FormEvent) {
    ev.preventDefault();
    if (!valide) return;
    ristampa.mutate(
      { etichettaId: props.etichettaId, copie: numero, formatoId: formatoId || null },
      {
        onSuccess: (e) => {
          props.onStampata({ e, salta: 0 });
        },
      },
    );
  }
  return (
    <form className="flex flex-col gap-2" onSubmit={invia} noValidate>
      {errore ? <AvvisoErrore errore={errore} /> : null}
      <Campo
        etichetta={tf('ristampa.copie')}
        type="number"
        inputMode="numeric"
        min={1}
        max={100}
        value={copie}
        onChange={(e) => {
          setCopie(e.target.value);
        }}
      />
      <SceltaFormato formati={formati} valore={formatoId} onCambia={setFormatoId} />
      {ristampa.error ? <AvvisoErrore errore={ristampa.error} /> : null}
      <div className="flex flex-wrap gap-2">
        <Pulsante type="submit" disabled={ristampa.isPending || !valide}>
          {ristampa.isPending ? tf('ristampa.inCorso') : tf('ristampa.conferma')}
        </Pulsante>
        <Pulsante type="button" variante="secondario" onClick={props.onChiudi}>
          {tf('ristampa.annulla')}
        </Pulsante>
      </div>
    </form>
  );
}

type Traduci = ReturnType<typeof useTranslation<'etichetteInterne'>>['t'];

/** Riga dell'etichetta con i dati della registrazione F-147 (solo quelli compilati). */
function testoAbbattimento(t: Traduci, a: AbbattimentoEtichetta): string {
  const parti = [
    a.fine ? t('etichetta.abbattimentoFine', { data: dataOraLocale(a.fine) }) : null,
    a.temperaturaFinale !== null
      ? t('etichetta.abbattimentoCuore', { gradi: gradi(a.temperaturaFinale) })
      : null,
    a.esito,
  ].filter((x): x is string => x !== null);
  return t('etichetta.abbattimento', { dettagli: parti.join(' · ') });
}

function SceltaAbbattimento({
  abbattimenti,
  valore,
  onCambia,
}: {
  abbattimenti: readonly AbbattimentoEtichetta[];
  valore: string;
  onCambia: (v: string) => void;
}) {
  const { t } = useTranslation('etichetteInterne');
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {t('abbattimento')}
      </label>
      <select
        id={id}
        className={classeSelect}
        value={valore}
        aria-describedby={`${id}-aiuto`}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      >
        <option value="">{t('nessunAbbattimento')}</option>
        {abbattimenti.map((a) => (
          <option key={a.registrazioneId} value={a.registrazioneId}>
            {[a.prodotto, a.lotto, a.fine ? dataOraLocale(a.fine) : null, a.esito]
              .filter(Boolean)
              .join(' · ')}
          </option>
        ))}
      </select>
      <p id={`${id}-aiuto`} className="text-sm text-neutro-700">
        {abbattimenti.length === 0 ? t('aiutoNessunAbbattimento') : t('aiutoAbbattimento')}{' '}
        {t('riferimentoBonifica', {
          fonte: FONTE_BONIFICA,
          elenco: TRATTAMENTI_PARASSITI.map((x) =>
            t(`trattamenti.${x.codice}`, {
              gradi: gradi(x.temperaturaC),
              ore: x.durataMinuti / 60,
              minuti: x.durataMinuti,
            }),
          ).join('; '),
        })}
      </p>
    </div>
  );
}

/** F-144: campi facoltativi delle etichette interne dell'azienda (`config_registri`). */
function CampiEtichetta({ tenantId }: { tenantId: string }) {
  const q = useQuery(queryImpostazioniEtichette(tenantId));
  if (q.error) return <AvvisoErrore errore={q.error} />;
  if (!q.data) return null;
  return <ModuloCampi tenantId={tenantId} iniziali={q.data.campi} />;
}

function ModuloCampi({
  tenantId,
  iniziali,
}: {
  tenantId: string;
  iniziali: readonly CampoEtichettaInterna[];
}) {
  const { t } = useTranslation('etichetteInterne');
  const salva = useSalvaImpostazioniEtichette(tenantId);
  const [scelti, setScelti] = useState<CampoEtichettaInterna[]>([...iniziali]);
  function invia(e: FormEvent) {
    e.preventDefault();
    salva.mutate({ campi: scelti });
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-2 rounded-lg bg-superficie p-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-lg font-semibold">{t('campi.titolo')}</legend>
        <p className="text-sm text-neutro-700">{t('campi.spiegazione')}</p>
        {CAMPI_ETICHETTA_INTERNA.map((c) => (
          <label key={c} className="flex min-h-tocco items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={scelti.includes(c)}
              onChange={(e) => {
                const attivo = e.target.checked;
                setScelti((v) => (attivo ? [...v, c] : v.filter((x) => x !== c)));
              }}
            />
            {t(`campi.voci.${c}`)}
          </label>
        ))}
      </fieldset>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess ? <AvvisoOk>{t('campi.salvati')}</AvvisoOk> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={t('campi.salva')}
        testoInCorso={t('campi.salvataggio')}
      />
    </form>
  );
}
