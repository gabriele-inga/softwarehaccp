import { classi, SceltaInRiga } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { querySessione } from '../api/query.js';
import { SceltaAziendaConRicerca, SOGLIA_RICERCA_AZIENDE } from './SceltaAziendaConRicerca.js';

/** Forme societarie, articoli e preposizioni: non entrano nella sigla. */
const PAROLE_ESCLUSE = new Set([
  'srl',
  'srls',
  'spa',
  'snc',
  'sas',
  'sapa',
  'scarl',
  'scrl',
  'coop',
  'di',
  'da',
  'del',
  'della',
  'dei',
  'degli',
  'delle',
  'e',
  'ed',
  'il',
  'lo',
  'la',
  'i',
  'gli',
  'le',
  'al',
  'alla',
  'in',
]);

/**
 * F-269: sigla dell'azienda per il riquadro del selettore, dalle iniziali delle prime due parole
 * significative della ragione sociale («Trattoria da Esempio S.r.l.» → «TE»). Le parti tra
 * parentesi e le forme societarie, anche puntate, non contano.
 */
export function siglaAzienda(ragioneSociale: string): string {
  const parole = ragioneSociale
    .replace(/\([^)]*\)/g, ' ')
    // «S.r.l.» → «Srl»: i punti tra lettere singole uniscono la forma societaria.
    .replace(/\b(\p{L})\.(?=\p{L}\b)/gu, '$1')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p.length > 0 && !PAROLE_ESCLUSE.has(p.toLowerCase()));
  const sigla = parole
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join('');
  return (sigla || ragioneSociale.trim().charAt(0) || '?').toLocaleUpperCase('it');
}

function Sigla({ testo, className }: { testo: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={classi(
        // Solo se c'è posto (da 11rem): sul telefono stretto il nome conta di più della sigla.
        'hidden size-8 shrink-0 items-center justify-center rounded-sm bg-barra-testo text-xs font-bold tracking-wide text-barra shadow-pulsante @min-[11rem]:flex',
        className,
      )}
    >
      {testo}
    </span>
  );
}

/**
 * F-125: azienda corrente, sempre visibile in alto (docs/07). Con più aziende è un menu a
 * tendina che porta alla stessa sezione iniziale dell'azienda scelta.
 * F-269: aspetto «di negozio»: sigla in un riquadro e ragione sociale; nell'elenco ogni azienda ha
 * la sua sigla e il ruolo (`elenco-con-sigla` in `@haccp/ui/controlli.css`). Resta un `<select>`:
 * il testo di ogni voce è solo la ragione sociale.
 * F-432: oltre `SOGLIA_RICERCA_AZIENDE` aziende diventa un elenco con ricerca per nome.
 */
export function SelettoreAzienda({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation(['comune', 'menu']);
  const id = useId();
  const navigate = useNavigate();
  const { data } = useQuery(querySessione);
  const aziende = data?.membership ?? [];
  const corrente = aziende.find((m) => m.tenantId === tenantId);
  const nome = corrente?.ragioneSociale ?? t('comune:nomeApp');

  if (aziende.length <= 1) {
    return (
      <div className="@container flex min-h-10 min-w-0 items-center gap-2 @min-[11rem]:pl-1">
        {corrente ? <Sigla testo={siglaAzienda(nome)} /> : null}
        <p className="truncate text-sm font-semibold md:text-base">{nome}</p>
      </div>
    );
  }
  const scegli = (id: string) => {
    void navigate({ to: '/t/$tenantId', params: { tenantId: id } });
  };
  if (aziende.length > SOGLIA_RICERCA_AZIENDE) {
    return (
      <div className="@container flex min-w-0 items-center">
        <SceltaAziendaConRicerca
          aziende={aziende.map((m) => ({
            id: m.tenantId,
            nome: m.ragioneSociale,
            sigla: siglaAzienda(m.ragioneSociale),
            dettaglio: t(`menu:ruoli.${m.ruolo}`),
          }))}
          corrente={tenantId}
          onScegli={scegli}
          icona={<Sigla testo={siglaAzienda(nome)} />}
          className="min-h-tocco w-full min-w-0 rounded-md bg-barra-testo/10 px-2 font-semibold text-barra-testo inset-ring inset-ring-barra-testo/15 hover:bg-barra-testo/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-barra-testo @min-[11rem]:pl-1 md:min-h-10 md:bg-transparent md:text-sm md:inset-ring-0 md:hover:bg-barra-testo/10"
        />
      </div>
    );
  }
  return (
    <div className="@container relative flex min-w-0 items-center">
      <label htmlFor={id} className="sr-only">
        {t('comune:azienda')}
      </label>
      {/* Sopra il menu, ma i clic passano: si apre toccando anche la sigla. */}
      <Sigla testo={siglaAzienda(nome)} className="pointer-events-none absolute left-1 z-10" />
      <select
        id={id}
        value={tenantId}
        onChange={(e) => {
          scegli(e.currentTarget.value);
        }}
        className="elenco-con-sigla min-h-tocco w-full min-w-0 truncate rounded-md border border-transparent bg-barra-testo/10 pr-2 pl-3 font-semibold text-barra-testo inset-ring inset-ring-barra-testo/15 hover:bg-barra-testo/15 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-barra-testo @min-[11rem]:pl-11 md:min-h-10 md:bg-transparent md:text-sm md:inset-ring-0 md:hover:bg-barra-testo/10"
      >
        <SceltaInRiga />
        {aziende.map((m) => (
          <option
            key={m.tenantId}
            value={m.tenantId}
            data-sigla={siglaAzienda(m.ragioneSociale)}
            data-dettaglio={t(`menu:ruoli.${m.ruolo}`)}
          >
            {m.ragioneSociale}
          </option>
        ))}
      </select>
    </div>
  );
}
