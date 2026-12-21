import { Badge, classi } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { CalendarClock, CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { RigaAzienda } from '../../api/schemi.js';
import { EtichettaAzienda } from '../../componenti/EtichettaAzienda.js';
import { IndicatoreUtilizzo, StatoAzienda } from '../../componenti/StatoAzienda.js';
import type { Colonna } from '../../componenti/TabellaElenco.js';
import { it } from '../../i18n/it.js';
import { ordineDopoClic, type Ordinamento, type Ordine } from './ricerca.js';
import {
  doveEPartitaIva,
  fineProva,
  giorniTra,
  giorno,
  motivoIndicatore,
  prossimoPromemoria,
  ultimoAccesso,
} from './testi-riga.js';

const t = it.clienti;

const ETICHETTE_IN_VISTA = 3;

const Sotto = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={classi('mt-1 block text-xs text-neutro-600 tabular-nums', className)}>
    {children}
  </span>
);

function Etichette({ etichette }: { etichette: RigaAzienda['etichette'] }) {
  if (etichette.length === 0) return null;
  const altre = etichette.slice(ETICHETTE_IN_VISTA);
  return (
    <ul aria-label={t.etichette} className="mt-1.5 flex flex-wrap gap-1">
      {etichette.slice(0, ETICHETTE_IN_VISTA).map((e) => (
        <li key={e.id} className="flex max-w-full">
          <EtichettaAzienda etichetta={e} />
        </li>
      ))}
      {altre.length > 0 ? (
        <li className="flex">
          <Badge>
            <span aria-hidden="true">{t.altreEtichette(altre.length)}</span>
            <span className="sr-only">{altre.map((e) => e.nome).join(', ')}</span>
          </Badge>
        </li>
      ) : null}
    </ul>
  );
}

/** Icona e parole: il rosso non è mai il solo segno che è scaduto. */
function ProssimoPromemoria({ scadenza, oggi }: { scadenza: string | null; oggi: string }) {
  const promemoria = prossimoPromemoria(scadenza, oggi);
  if (promemoria === null) return null;
  const Icona = promemoria.scaduto ? CircleAlert : CalendarClock;
  return (
    <span
      className={classi(
        'mt-1.5 flex items-start gap-1.5 text-xs tabular-nums',
        promemoria.scaduto ? 'font-semibold text-tono-critico' : 'text-neutro-600',
      )}
    >
      <Icona aria-hidden="true" className="size-4 shrink-0" />
      {promemoria.testo}
    </span>
  );
}

/** Il nome è il solo collegamento della riga. Sul telefono prende il tocco di tutta la scheda. */
function Nome({
  azienda,
  oggi,
  aScheda = false,
}: {
  azienda: RigaAzienda;
  oggi: string;
  aScheda?: boolean;
}) {
  const dove = doveEPartitaIva(azienda);
  return (
    <>
      <Link
        to="/aziende/$id"
        params={{ id: azienda.id }}
        className={classi(
          'font-semibold [overflow-wrap:anywhere] hover:underline',
          aScheda
            ? 'flex min-h-tocco items-center after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accento md:min-h-0'
            : 'inline-block rounded-sm',
        )}
      >
        {azienda.ragioneSociale}
      </Link>
      {dove ? <Sotto className="[overflow-wrap:anywhere]">{dove}</Sotto> : null}
      <Etichette etichette={azienda.etichette} />
      <ProssimoPromemoria scadenza={azienda.prossimoPromemoria} oggi={oggi} />
    </>
  );
}

/** Fine della prova e rapporto con noi, sotto lo stato. «Nuovo» è il valore di partenza: non si dice. */
function SottoStato({ azienda, oggi }: { azienda: RigaAzienda; oggi: string }) {
  const prova = fineProva(azienda, oggi);
  return (
    <>
      {prova ? (
        <Sotto className={prova.urgente ? 'font-semibold text-neutro-900' : ''}>
          {prova.testo}
        </Sotto>
      ) : null}
      {azienda.statoCommerciale === 'nuovo' ? null : (
        <Sotto>{t.rapporto(it.azienda.statiCommerciali[azienda.statoCommerciale])}</Sotto>
      )}
    </>
  );
}

function Utilizzo({ azienda }: { azienda: RigaAzienda }) {
  const motivo = motivoIndicatore(azienda);
  return (
    <>
      <IndicatoreUtilizzo livello={azienda.indicatore} />
      {motivo ? <Sotto>{motivo}</Sotto> : null}
    </>
  );
}

/** Le colonne della tabella (da 1280 px). */
export function colonneClienti(
  oggi: string,
  attuale: Ordine | undefined,
  onOrdina: (ordine: Ordine) => void,
): Colonna<RigaAzienda>[] {
  const ordine = (campo: Ordinamento) => ({
    verso: attuale?.campo === campo ? attuale.verso : undefined,
    onOrdina: () => {
      onOrdina(ordineDopoClic(campo, attuale));
    },
  });
  return [
    {
      id: 'azienda',
      titolo: t.colonne.azienda,
      className: 'w-[26%]',
      ordine: ordine('nome'),
      cella: (a) => <Nome azienda={a} oggi={oggi} />,
    },
    {
      id: 'stato',
      titolo: t.colonne.stato,
      className: 'w-[19%]',
      cella: (a) => (
        <>
          <StatoAzienda stato={a.stato} />
          <SottoStato azienda={a} oggi={oggi} />
        </>
      ),
    },
    { id: 'piano', titolo: t.colonne.piano, cella: (a) => it.azienda.piani[a.piano] },
    {
      id: 'iscrizione',
      titolo: t.colonne.iscrizione,
      className: 'tabular-nums',
      ordine: ordine('iscrizione'),
      cella: (a) => giorno(a.iscrittaIl),
    },
    {
      id: 'accesso',
      titolo: t.colonne.ultimoAccesso,
      className: 'tabular-nums',
      ordine: ordine('ultimo_accesso'),
      cella: (a) => ultimoAccesso(a.ultimoAccesso, oggi),
    },
    {
      id: 'utenti',
      titolo: t.colonne.utenti,
      className: 'whitespace-nowrap tabular-nums',
      cella: (a) => (
        <>
          {t.utenti7(a.utentiAttivi7)}
          <Sotto>{t.utenti30(a.utentiAttivi30)}</Sotto>
        </>
      ),
    },
    {
      id: 'utilizzo',
      titolo: t.colonne.utilizzo,
      className: 'w-[20%]',
      ordine: ordine('indicatore'),
      cella: (a) => <Utilizzo azienda={a} />,
    },
  ];
}

/** La stessa azienda sotto 1280 px: chi è, come sta, quando è entrata l'ultima volta. */
export function RigaCliente({ azienda, oggi }: { azienda: RigaAzienda; oggi: string }) {
  // Il motivo della regola 7 dice già l'ultimo accesso: si ripete solo se, dopo mezzanotte, i
  // numeri dell'ultimo calcolo sono rimasti indietro di un giorno.
  const accessoGiaDetto =
    azienda.indicatoreRegola === 7 &&
    azienda.ultimoAccesso !== null &&
    giorniTra(azienda.ultimoAccesso, oggi) === azienda.indicatoreNumeri.giorniAccesso;
  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-4 md:max-lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]">
      <div className="min-w-0 md:max-lg:row-span-2">
        <Nome azienda={azienda} oggi={oggi} aScheda />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2">
          <StatoAzienda stato={azienda.stato} />
          <span className="text-sm whitespace-nowrap text-neutro-600">
            {t.conPiano(it.azienda.piani[azienda.piano])}
          </span>
        </div>
        <SottoStato azienda={azienda} oggi={oggi} />
      </div>
      <div className="min-w-0">
        <Utilizzo azienda={azienda} />
        {accessoGiaDetto ? null : (
          <Sotto>{t.conAccesso(ultimoAccesso(azienda.ultimoAccesso, oggi))}</Sotto>
        )}
      </div>
    </div>
  );
}
