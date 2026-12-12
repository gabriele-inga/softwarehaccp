import {
  dataLocale,
  TIPI_EVENTO_CALENDARIO,
  type EventoCalendario,
  type TipoEventoCalendario,
} from '@haccp/shared';
import { ContenitorePagina, ElencoRighe, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCalendario } from '../../api/calendario.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

const rotta = getRouteApi('/t/$tenantId/calendario');

/** Giorno `YYYY-MM-DD` spostato di `n` giorni (aritmetica sul calendario, senza fuso). */
export function spostaGiorno(giorno: string, n: number): string {
  const d = new Date(`${giorno}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Lunedì della settimana del giorno. */
export function lunedi(giorno: string): string {
  const dow = new Date(`${giorno}T12:00:00Z`).getUTCDay();
  return spostaGiorno(giorno, -((dow + 6) % 7));
}
/** Intervallo mostrato: la settimana, oppure le settimane intere che coprono il mese. */
export function intervallo(vista: 'settimana' | 'mese', riferimento: string) {
  if (vista === 'settimana') {
    const dal = lunedi(riferimento);
    return { dal, al: spostaGiorno(dal, 6) };
  }
  const primo = `${riferimento.slice(0, 8)}01`;
  const prossimo = spostaGiorno(primo, 32).slice(0, 8);
  const ultimo = spostaGiorno(`${prossimo}01`, -1);
  return { dal: lunedi(primo), al: spostaGiorno(lunedi(ultimo), 6) };
}
const giorniTra = (dal: string, al: string) => {
  const r: string[] = [];
  for (let g = dal; g <= al; g = spostaGiorno(g, 1)) r.push(g);
  return r;
};
const etichettaGiorno = (giorno: string) =>
  new Date(`${giorno}T12:00:00Z`).toLocaleDateString('it-IT', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

const COLORE: Record<EventoCalendario['stato'], string> = {
  atteso: 'text-neutro-900',
  previsto: 'text-neutro-600',
  eseguito: 'text-stato-ok',
  mancato: 'text-stato-critico',
  valido: 'text-neutro-900',
  in_scadenza: 'text-stato-attenzione',
  scaduto: 'text-stato-critico',
};

function Evento({ tenantId, e }: { tenantId: string; e: EventoCalendario }) {
  const { t } = useTranslation('calendario');
  const testo = (
    <>
      <span>{t('voce', { ora: e.ora ?? '', titolo: e.titolo }).trim()}</span>
      <span className={`text-sm ${COLORE[e.stato]}`}>
        {t(`tipi.${e.tipo}`)} · {t(`stati.${e.stato}`)}
      </span>
    </>
  );
  const classe = 'flex min-h-tocco flex-col justify-center px-4 py-2.5';
  const classeLink =
    'font-medium text-accento hover:bg-superficie-tenue focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento';
  if (e.tipo === 'controllo' && e.puntoId && e.stato === 'atteso')
    return (
      <Link
        to="/t/$tenantId/compila/$puntoId"
        params={{ tenantId, puntoId: e.puntoId }}
        className={`${classe} ${classeLink}`}
      >
        {testo}
      </Link>
    );
  if (e.tipo === 'manutenzione' && e.attrezzaturaId && e.sedeId)
    return (
      <Link
        to="/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId"
        params={{ tenantId, sedeId: e.sedeId, attrezzaturaId: e.attrezzaturaId }}
        className={`${classe} ${classeLink}`}
      >
        {testo}
      </Link>
    );
  if (e.tipo === 'documento' && e.documentoId)
    return (
      <Link
        to="/t/$tenantId/documenti/$documentoId"
        params={{ tenantId, documentoId: e.documentoId }}
        className={`${classe} ${classeLink}`}
      >
        {testo}
      </Link>
    );
  if (e.tipo === 'audit' && e.verificaId)
    return (
      <Link
        to="/t/$tenantId/verifiche/$verificaId"
        params={{ tenantId, verificaId: e.verificaId }}
        className={`${classe} ${classeLink}`}
      >
        {testo}
      </Link>
    );
  if (e.tipo === 'formazione')
    return (
      <Link
        to="/t/$tenantId/formazione"
        params={{ tenantId }}
        className={`${classe} ${classeLink}`}
      >
        {testo}
      </Link>
    );
  return <span className={classe}>{testo}</span>;
}

function ElencoGiorno({
  tenantId,
  giorno,
  eventi,
}: {
  tenantId: string;
  giorno: string;
  eventi: readonly EventoCalendario[];
}) {
  const { t } = useTranslation('calendario');
  return (
    <section
      className="flex flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
      aria-labelledby={`giorno-${giorno}`}
    >
      <h2
        id={`giorno-${giorno}`}
        className="border-b border-bordo bg-superficie-tenue px-4 py-2 text-sm font-semibold first-letter:uppercase"
      >
        {etichettaGiorno(giorno)}
      </h2>
      {eventi.length === 0 ? (
        <p className="px-4 py-3 text-sm text-neutro-600">{t('nessunEvento')}</p>
      ) : null}
      <ElencoRighe className="empty:hidden">
        {eventi.map((e, i) => (
          <li key={`${e.tipo}-${e.id}-${e.puntoId ?? ''}-${String(i)}`}>
            <Evento tenantId={tenantId} e={e} />
          </li>
        ))}
      </ElencoRighe>
    </section>
  );
}

function Calendario({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('calendario');
  const oggi = dataLocale(new Date());
  const [vista, setVista] = useState<'settimana' | 'mese'>('settimana');
  const [riferimento, setRiferimento] = useState(oggi);
  const [tipi, setTipi] = useState<TipoEventoCalendario[]>([]);
  const [scelto, setScelto] = useState(oggi);
  const { dal, al } = intervallo(vista, riferimento);
  const calendario = useQuery(queryCalendario(tenantId, sedeId, dal, al, tipi));
  const perGiorno = new Map<string, EventoCalendario[]>();
  for (const e of calendario.data?.eventi ?? [])
    perGiorno.set(e.giorno, [...(perGiorno.get(e.giorno) ?? []), e]);
  const sposta = (verso: 1 | -1) => {
    const nuovo =
      vista === 'settimana'
        ? spostaGiorno(riferimento, 7 * verso)
        : spostaGiorno(`${riferimento.slice(0, 8)}15`, 30 * verso);
    setRiferimento(nuovo);
    setScelto(vista === 'settimana' ? lunedi(nuovo) : `${nuovo.slice(0, 8)}01`);
  };
  const titoloPeriodo =
    vista === 'mese'
      ? new Date(`${riferimento.slice(0, 8)}15T12:00:00Z`).toLocaleDateString('it-IT', {
          timeZone: 'UTC',
          month: 'long',
          year: 'numeric',
        })
      : `${dal.split('-').reverse().join('/')} – ${al.split('-').reverse().join('/')}`;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label={t('vista')} className="flex gap-2">
          {(['settimana', 'mese'] as const).map((v) => (
            <Pulsante
              key={v}
              type="button"
              role="radio"
              aria-checked={vista === v}
              variante={vista === v ? 'primario' : 'secondario'}
              onClick={() => {
                setVista(v);
              }}
            >
              {t(v)}
            </Pulsante>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t('precedente')}
            className="flex size-12 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
            onClick={() => {
              sposta(-1);
            }}
          >
            <ChevronLeft aria-hidden="true" className="size-6" />
          </button>
          <Pulsante
            type="button"
            variante="secondario"
            onClick={() => {
              setRiferimento(oggi);
              setScelto(oggi);
            }}
          >
            {t('oggi')}
          </Pulsante>
          <button
            type="button"
            aria-label={t('successivo')}
            className="flex size-12 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
            onClick={() => {
              sposta(1);
            }}
          >
            <ChevronRight aria-hidden="true" className="size-6" />
          </button>
        </div>
      </div>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-superficie px-4 pt-3 pb-2 shadow-scheda">
        <legend className="float-left mb-1 w-full text-sm font-semibold text-neutro-600">
          {t('filtri')}
        </legend>
        {TIPI_EVENTO_CALENDARIO.map((x) => (
          <label key={x} className="flex min-h-tocco items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={tipi.length === 0 || tipi.includes(x)}
              onChange={(e) => {
                const attivi = tipi.length === 0 ? [...TIPI_EVENTO_CALENDARIO] : tipi;
                const nuovi = e.target.checked ? [...attivi, x] : attivi.filter((y) => y !== x);
                setTipi(nuovi.length === TIPI_EVENTO_CALENDARIO.length ? [] : nuovi);
              }}
            />
            <span>{t(`tipi.${x}`)}</span>
          </label>
        ))}
      </fieldset>
      <h2 className="px-1 text-titolo-sezione first-letter:uppercase">{titoloPeriodo}</h2>
      {calendario.error ? <AvvisoErrore errore={calendario.error} /> : null}
      {vista === 'settimana' ? (
        <div className="flex flex-col gap-3">
          {giorniTra(dal, al).map((g) => (
            <ElencoGiorno key={g} tenantId={tenantId} giorno={g} eventi={perGiorno.get(g) ?? []} />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-1 text-center text-sm" aria-hidden="true">
            {t('giorniSettimana')
              .split(',')
              .map((g) => (
                <span key={g} className="font-medium text-neutro-600">
                  {g}
                </span>
              ))}
          </div>
          <ul className="grid grid-cols-7 gap-1">
            {giorniTra(dal, al).map((g) => {
              const n = perGiorno.get(g)?.length ?? 0;
              const fuoriMese = g.slice(0, 7) !== riferimento.slice(0, 7);
              return (
                <li key={g}>
                  <button
                    type="button"
                    aria-pressed={scelto === g}
                    aria-label={`${etichettaGiorno(g)}: ${t('eventi', { count: n })}`}
                    onClick={() => {
                      setScelto(g);
                    }}
                    className={`flex min-h-tocco w-full flex-col items-center justify-center rounded-md border ${
                      scelto === g
                        ? 'border-accento bg-accento-tenue'
                        : 'border-bordo bg-superficie hover:bg-superficie-tenue'
                    } ${fuoriMese ? 'text-neutro-500' : ''} ${g === oggi ? 'font-bold' : ''}`}
                  >
                    <span>{Number(g.slice(8))}</span>
                    {n > 0 ? (
                      <span className="text-xs font-semibold text-accento-scuro">{n}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
          <ElencoGiorno tenantId={tenantId} giorno={scelto} eventi={perGiorno.get(scelto) ?? []} />
        </>
      )}
    </>
  );
}

/** F-097: calendario delle attività della sede corrente (funzione Pro). */
export function PaginaCalendario() {
  const { t } = useTranslation('calendario');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const incluso = contesto.data?.funzioni.includes('calendario_attivita');
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : undefined} />
      {contesto.data && !incluso ? <p className="text-neutro-600">{t('nonIncluso')}</p> : null}
      {incluso && sede ? <Calendario key={sede.id} tenantId={tenantId} sedeId={sede.id} /> : null}
    </ContenitorePagina>
  );
}
