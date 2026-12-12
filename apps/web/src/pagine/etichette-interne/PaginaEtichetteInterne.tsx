import { ALLERGENI_UE, type EtichettaInterna, type PropostaEtichettaInterna } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryPropostaEtichetta,
  queryRegistroEtichette,
  useStampaEtichette,
} from '../../api/etichette-interne.js';
import { queryPreparazioni } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/etichette-interne');
const classeSelect = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-3';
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
          />
          <Registro tenantId={tenantId} sedeId={sede.id} />
        </>
      ) : null}
    </div>
  );
}

function Stampa(props: { tenantId: string; sedeId: string; iniziale: string; scrive: boolean }) {
  const { t } = useTranslation('etichetteInterne');
  const id = useId();
  const preparazioni = useQuery(queryPreparazioni(props.tenantId, props.sedeId));
  const [scelta, setScelta] = useState(props.iniziale);
  if (preparazioni.error) return <AvvisoErrore errore={preparazioni.error} />;
  const elenco = preparazioni.data?.preparazioni ?? [];
  if (preparazioni.data && elenco.length === 0) return <p>{t('nessunaPreparazione')}</p>;
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-white p-4">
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
}: {
  tenantId: string;
  sedeId: string;
  preparazioneId: string;
  scrive: boolean;
  p: PropostaEtichettaInterna;
}) {
  const { t } = useTranslation('etichetteInterne');
  const stampa = useStampaEtichette(tenantId, sedeId, preparazioneId);
  const [copie, setCopie] = useState('1');
  const [scadenza, setScadenza] = useState(p.scadenza ?? '');
  const [conservazione, setConservazione] = useState(p.conservazione ?? '');
  const numero = Number(copie);
  const copieValide = Number.isInteger(numero) && numero >= 1 && numero <= 100;
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!copieValide) return;
    stampa.mutate({
      copie: numero,
      scadenza: scadenza || null,
      conservazione: conservazione.trim() || null,
    });
  }
  const anteprima: Omit<EtichettaInterna, 'id' | 'sedeId' | 'copie' | 'operatore' | 'stampataIl'> =
    {
      ...p,
      scadenza: scadenza || null,
      conservazione: conservazione.trim() || null,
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
      {stampa.data ? <Foglio key={stampa.data.id} e={stampa.data} /> : null}
    </>
  );
}

/** Foglio da stampare: tutte le copie; a schermo solo l'avviso e il pulsante per ristampare. */
function Foglio({ e }: { e: EtichettaInterna }) {
  const { t } = useTranslation('etichetteInterne');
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
    <>
      <AvvisoOk>{t('registrate', { n: e.copie })}</AvvisoOk>
      <Pulsante
        type="button"
        className="self-start"
        onClick={() => {
          window.print();
        }}
      >
        {t('ristampa')}
      </Pulsante>
      <div
        data-foglio-etichette
        className="hidden print:visible print:absolute print:inset-x-0 print:top-0 print:grid print:grid-cols-2 print:gap-2 print:bg-white print:p-2"
      >
        {Array.from({ length: e.copie }, (_, i) => (
          <Etichetta key={i} e={e} />
        ))}
      </div>
    </>
  );
}

function Etichetta({
  e,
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
  >;
}) {
  const { t } = useTranslation('etichetteInterne');
  const vuoto = t('etichetta.vuoto');
  const nomi = (c: readonly string[]) => c.map((a) => nomiAllergeni.get(a) ?? a).join(', ');
  return (
    <div className="flex break-inside-avoid flex-col gap-0.5 rounded-md border border-neutro-900 bg-white p-2 text-sm text-neutro-900">
      <p className="text-base font-bold">{e.nome}</p>
      <p>{t('etichetta.lotto', { lotto: e.lottoInterno })}</p>
      <p>{t('etichetta.preparata', { data: giorno(e.preparataIl) })}</p>
      <p className="font-semibold">
        {t('etichetta.scadenza', { data: e.scadenza ? dataBreve(e.scadenza) : vuoto })}
      </p>
      <p>{t('etichetta.conservazione', { testo: e.conservazione ?? vuoto })}</p>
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
    </div>
  );
}

function Registro({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('etichetteInterne');
  const q = useQuery(queryRegistroEtichette(tenantId, sedeId));
  return (
    <section className="flex flex-col gap-2" aria-labelledby="registro-etichette">
      <h2 id="registro-etichette" className="text-lg font-semibold">
        {t('registro')}
      </h2>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {q.data && q.data.etichette.length === 0 ? <p>{t('nessunaStampa')}</p> : null}
      <ul className="flex flex-col gap-1 text-sm">
        {q.data?.etichette.map((e) => (
          <li key={e.id} className="rounded-md bg-white p-2">
            {t('voceRegistro', {
              quando: dataOra(e.stampataIl),
              lotto: e.lottoInterno,
              nome: e.nome,
              copie: e.copie,
              scadenza: e.scadenza ? dataBreve(e.scadenza) : t('aMano'),
              operatore: e.operatore,
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}
