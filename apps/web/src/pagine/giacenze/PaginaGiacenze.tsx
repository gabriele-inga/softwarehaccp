import type { EsitoGiacenza, Giacenza, StatoScadenza } from '@haccp/shared';
import { IndicatoreStato, Pulsante, type Stato } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  queryGiacenze,
  queryImpostazioniGiacenze,
  useEsitoGiacenza,
  useSalvaImpostazioniGiacenze,
} from '../../api/giacenze.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/giacenze');

/** `AAAA-MM-GG` → `GG/MM/AAAA` senza passare dal fuso del dispositivo. */
const dataBreve = (d: string) => d.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

const ASPETTO: Partial<Record<StatoScadenza, Stato>> = {
  scaduto: 'critico',
  in_scadenza: 'attenzione',
  valido: 'ok',
};

/** Stato della data (colore, simbolo e testo) di una giacenza aperta. */
export function StatoData({ g }: { g: Giacenza }) {
  const { t } = useTranslation('giacenze');
  const stato = ASPETTO[g.statoScadenza];
  const s = g.statoScadenza;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {stato && s !== 'nessuna' ? (
        <IndicatoreStato stato={stato}>{t(`stati.${s}`)}</IndicatoreStato>
      ) : null}
      <span className="text-neutro-700">
        {g.scadenza ? t('entro', { data: dataBreve(g.scadenza) }) : t('senzaData')}
      </span>
    </span>
  );
}

/**
 * F-146: alimenti etichettati in giacenza nella sede corrente, dalla data più vicina; con un
 * tocco si segnano consumati o eliminati. L'anticipo dell'avviso «in scadenza» lo sceglie
 * l'azienda (nessun valore predefinito).
 */
export function PaginaGiacenze() {
  const { t } = useTranslation('giacenze');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.registri.livello ?? 'nessuno');
  const configura = ['scrittura', 'gestione'].includes(
    permessi?.config_registri.livello ?? 'nessuno',
  );
  const [vista, setVista] = useState<'aperte' | 'chiuse'>('aperte');
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      <div className="flex gap-2" role="group" aria-label={t('titolo')}>
        {(['aperte', 'chiuse'] as const).map((v) => (
          <Pulsante
            key={v}
            type="button"
            variante={vista === v ? 'primario' : 'secondario'}
            aria-pressed={vista === v}
            onClick={() => {
              setVista(v);
            }}
          >
            {t(v)}
          </Pulsante>
        ))}
      </div>
      {sede ? (
        vista === 'aperte' ? (
          <Aperte key={sede.id} tenantId={tenantId} sedeId={sede.id} scrive={scrive} />
        ) : (
          <Chiuse key={sede.id} tenantId={tenantId} sedeId={sede.id} />
        )
      ) : null}
      {configura ? <Impostazioni tenantId={tenantId} /> : null}
    </div>
  );
}

function Aperte({
  tenantId,
  sedeId,
  scrive,
}: {
  tenantId: string;
  sedeId: string;
  scrive: boolean;
}) {
  const { t } = useTranslation('giacenze');
  const elenco = useQuery(queryGiacenze(tenantId, sedeId, 'aperte'));
  const esito = useEsitoGiacenza(tenantId, sedeId);
  const d = elenco.data;
  function segna(g: Giacenza, e: EsitoGiacenza) {
    esito.mutate({ giacenzaId: g.id, esito: e });
  }
  const fatto = esito.data;
  return (
    <section className="flex flex-col gap-3" aria-label={t('aperte')}>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {esito.error ? <AvvisoErrore errore={esito.error} /> : null}
      {fatto && fatto.stato !== 'in_giacenza' ? (
        <AvvisoOk>{t(`segnata_${fatto.stato}`, { nome: fatto.nome })}</AvvisoOk>
      ) : null}
      {d ? (
        <p className="text-sm text-neutro-700">
          {d.preavvisoGiorni === null
            ? t('senzaPreavviso')
            : d.preavvisoGiorni === 0
              ? t('preavvisoZero')
              : t('preavviso', { count: d.preavvisoGiorni })}
        </p>
      ) : null}
      {d && d.giacenze.length === 0 ? <p>{t('nessunaAperta')}</p> : null}
      <ul className="flex flex-col gap-2">
        {d?.giacenze.map((g) => (
          <li
            key={g.id}
            className="flex flex-col gap-2 rounded-lg border border-neutro-200 bg-superficie p-3"
          >
            <div className="flex flex-col gap-1">
              <span className="font-semibold">{g.nome}</span>
              <span className="text-sm text-neutro-700">
                {t('lotto', { lotto: g.lottoInterno })}
                {g.conservazione ? ` · ${g.conservazione}` : ''}
              </span>
              <StatoData g={g} />
            </div>
            {scrive ? (
              <div className="flex flex-wrap gap-2">
                {(['consumata', 'eliminata'] as const).map((e) => (
                  <Pulsante
                    key={e}
                    type="button"
                    variante="secondario"
                    disabled={esito.isPending}
                    aria-label={t(e === 'consumata' ? 'segnaConsumata' : 'segnaEliminata', {
                      nome: g.nome,
                    })}
                    onClick={() => {
                      segna(g, e);
                    }}
                  >
                    {t(e)}
                  </Pulsante>
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Chiuse({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('giacenze');
  const elenco = useQuery(queryGiacenze(tenantId, sedeId, 'chiuse'));
  const d = elenco.data;
  return (
    <section className="flex flex-col gap-3" aria-label={t('chiuse')}>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {d && d.giacenze.length === 0 ? <p>{t('nessunaChiusa')}</p> : null}
      <ul className="flex flex-col gap-2">
        {d?.giacenze.map((g) => (
          <li key={g.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-3">
            <span className="font-semibold">{g.nome}</span>
            <span className="text-sm text-neutro-700">
              {t('lotto', { lotto: g.lottoInterno })}
              {g.scadenza ? ` · ${t('entro', { data: dataBreve(g.scadenza) })}` : ''}
            </span>
            {g.chiusaIl && g.stato !== 'in_giacenza' ? (
              <span>
                {t('chiusaIl', {
                  esito: t(g.stato),
                  quando: dataOra(g.chiusaIl),
                  chi: g.chiusaDa ?? '',
                })}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Impostazioni({ tenantId }: { tenantId: string }) {
  const imp = useQuery(queryImpostazioniGiacenze(tenantId));
  return imp.data ? (
    <ModuloAnticipo tenantId={tenantId} iniziale={imp.data.preavvisoGiorni} />
  ) : null;
}

function ModuloAnticipo({ tenantId, iniziale }: { tenantId: string; iniziale: number | null }) {
  const { t } = useTranslation('giacenze');
  const salva = useSalvaImpostazioniGiacenze(tenantId);
  const [giorni, setGiorni] = useState(iniziale === null ? '' : String(iniziale));
  function invia(e: FormEvent) {
    e.preventDefault();
    salva.mutate({ preavvisoGiorni: giorni.trim() === '' ? null : Number(giorni) });
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-2 rounded-lg bg-superficie p-4">
      <h2 className="text-lg font-semibold">{t('impostazioni.titolo')}</h2>
      <p className="text-sm text-neutro-700">{t('impostazioni.spiegazione')}</p>
      <Campo
        etichetta={t('impostazioni.giorni')}
        type="number"
        inputMode="numeric"
        min={0}
        max={365}
        value={giorni}
        onChange={(e) => {
          setGiorni(e.target.value);
        }}
      />
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess ? <AvvisoOk>{t('impostazioni.salvato')}</AvvisoOk> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={t('impostazioni.salva')}
        testoInCorso={t('impostazioni.salvataggio')}
      />
    </form>
  );
}

/**
 * F-146: in «Oggi», gli alimenti etichettati scaduti o in scadenza della sede (nulla se non ce
 * ne sono o se l'utente non vede i registri).
 */
export function GiacenzeDaControllare({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('giacenze');
  const elenco = useQuery({ ...queryGiacenze(tenantId, sedeId, 'aperte'), retry: false });
  const daControllare =
    elenco.data?.giacenze.filter(
      (g) => g.statoScadenza === 'scaduto' || g.statoScadenza === 'in_scadenza',
    ) ?? [];
  if (daControllare.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-label={t('oggi.titolo')}>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-neutro-700">
        {t('oggi.titolo')} ({daControllare.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {daControllare.map((g) => (
          <li key={g.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-3">
            <span className="font-medium">
              {g.nome} · {t('lotto', { lotto: g.lottoInterno })}
            </span>
            <StatoData g={g} />
          </li>
        ))}
      </ul>
      <Link
        to="/t/$tenantId/giacenze"
        params={{ tenantId }}
        className="flex min-h-tocco items-center justify-between gap-3 rounded-lg border border-bordo-controllo bg-superficie px-4 font-medium"
      >
        <span>{t('oggi.apri')}</span>
        <ChevronRight aria-hidden="true" className="size-5" />
      </Link>
    </section>
  );
}
