import {
  dataLocale,
  TIPI_EVENTO_CALENDARIO,
  type EventoCalendario,
  type TipoEventoCalendario,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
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
  previsto: 'text-neutro-700',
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
  const classe = 'flex min-h-tocco flex-col justify-center rounded-lg bg-white px-4 py-2';
  if (e.tipo === 'controllo' && e.puntoId && e.stato === 'atteso')
    return (
      <Link
        to="/t/$tenantId/compila/$puntoId"
        params={{ tenantId, puntoId: e.puntoId }}
        className={`${classe} underline`}
      >
        {testo}
      </Link>
    );
  if (e.tipo === 'manutenzione' && e.attrezzaturaId && e.sedeId)
    return (
      <Link
        to="/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId"
        params={{ tenantId, sedeId: e.sedeId, attrezzaturaId: e.attrezzaturaId }}
        className={`${classe} underline`}
      >
        {testo}
      </Link>
    );
  if (e.tipo === 'documento' && e.documentoId)
    return (
      <Link
        to="/t/$tenantId/documenti/$documentoId"
        params={{ tenantId, documentoId: e.documentoId }}
        className={`${classe} underline`}
      >
        {testo}
      </Link>
    );
  if (e.tipo === 'audit' && e.verificaId)
    return (
      <Link
        to="/t/$tenantId/verifiche/$verificaId"
        params={{ tenantId, verificaId: e.verificaId }}
        className={`${classe} underline`}
      >
        {testo}
      </Link>
    );
  if (e.tipo === 'formazione')
    return (
      <Link to="/t/$tenantId/formazione" params={{ tenantId }} className={`${classe} underline`}>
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
    <section className="flex flex-col gap-2" aria-labelledby={`giorno-${giorno}`}>
      <h2 id={`giorno-${giorno}`} className="font-semibold first-letter:uppercase">
        {etichettaGiorno(giorno)}
      </h2>
      {eventi.length === 0 ? <p className="text-sm text-neutro-700">{t('nessunEvento')}</p> : null}
      <ul className="flex flex-col gap-1">
        {eventi.map((e, i) => (
          <li key={`${e.tipo}-${e.id}-${e.puntoId ?? ''}-${String(i)}`}>
            <Evento tenantId={tenantId} e={e} />
          </li>
        ))}
      </ul>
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
            className="flex size-11 items-center justify-center rounded-lg hover:bg-neutro-100"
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
            className="flex size-11 items-center justify-center rounded-lg hover:bg-neutro-100"
            onClick={() => {
              sposta(1);
            }}
          >
            <ChevronRight aria-hidden="true" className="size-6" />
          </button>
        </div>
      </div>
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 font-medium">{t('filtri')}</legend>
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
      <h2 className="text-lg font-semibold first-letter:uppercase">{titoloPeriodo}</h2>
      {calendario.error ? <AvvisoErrore errore={calendario.error} /> : null}
      {vista === 'settimana' ? (
        <div className="flex flex-col gap-4">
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
                <span key={g} className="font-medium text-neutro-700">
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
                        ? 'border-primario bg-primario-tenue'
                        : 'border-neutro-200 bg-white'
                    } ${fuoriMese ? 'text-neutro-500' : ''} ${g === oggi ? 'font-bold' : ''}`}
                  >
                    <span>{Number(g.slice(8))}</span>
                    {n > 0 ? <span className="text-xs text-primario-scuro">{n}</span> : null}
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
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      {contesto.data && !incluso ? <p>{t('nonIncluso')}</p> : null}
      {incluso && sede ? <Calendario key={sede.id} tenantId={tenantId} sedeId={sede.id} /> : null}
    </div>
  );
}
