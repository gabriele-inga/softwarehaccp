import { Avviso, classi } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useRouter, useRouterState } from '@tanstack/react-router';
import { Bell, Building2, LogOut, ScrollText, Settings, UserRound } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { vaiAllAccesso } from '../accesso.js';
import { chiamate } from '../api/chiamate.js';
import { queryEntratoConRecupero, querySessione } from '../api/query.js';
import { it } from '../i18n/it.js';
import { AvvisoScadenza } from '../sessione/AvvisoScadenza.js';
import { AvvisoErrore } from './AvvisoErrore.js';
import { Marchio } from './Marchio.js';

const ID_CONTENUTO = 'contenuto';

const VOCI = [
  { to: '/', etichetta: it.guscio.clienti, Icona: Building2, esatta: true },
  { to: '/promemoria', etichetta: it.guscio.promemoria, Icona: Bell, esatta: false },
  { to: '/impostazioni', etichetta: it.guscio.impostazioni, Icona: Settings, esatta: false },
] as const;

// Le stesse classi della barra laterale del programma (apps/web Shell.tsx).
const classeVoceLaterale =
  'flex min-h-9 w-full items-center gap-3 rounded-md px-2.5 text-left text-sm font-medium text-barra-testo hover:bg-barra-testo/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-barra-testo';
const classeVoceLateraleAttiva =
  'bg-barra-testo/15 font-semibold shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]';
const classeIcona = 'size-5 shrink-0 text-barra-testo-tenue';
const classePulsanteBarra =
  'inline-flex min-h-tocco min-w-tocco items-center justify-center gap-2 rounded-md px-2 text-sm font-semibold hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current md:min-h-controllo md:min-w-controllo';

function BarraLaterale({ onEsci }: { onEsci: () => void }) {
  return (
    <nav
      aria-label={it.guscio.navigazionePrincipale}
      data-testid="barra-laterale"
      className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col md:py-3 md:pl-3"
    >
      <div className="vetro-menu flex min-h-0 flex-1 flex-col rounded-xl text-barra-testo shadow-[inset_0_1px_0_rgb(255_255_255/0.28),inset_0_0_0_1px_rgb(255_255_255/0.13),0_22px_44px_-20px_var(--ombra-scheda)]">
        <div className="flex items-center px-4 pt-5 pb-4">
          <Marchio versione="bianco" className="h-7" />
        </div>
        {/* Al posto dell'azienda attiva del programma: qui si è nel pannello interno. */}
        <div className="mx-3 mb-1 flex flex-col rounded-lg bg-barra-testo/10 px-2.5 py-2 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]">
          <p className="text-xs text-barra-testo-tenue">{it.guscio.pannelloInterno}</p>
          <p className="text-sm font-semibold">{it.guscio.crmDeiClienti}</p>
        </div>
        <div className="scorrimento-fine flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 pt-1 pb-2 [--filo-colore:var(--color-barra-testo)]">
          {VOCI.slice(0, 2).map(({ to, etichetta, Icona, esatta }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: esatta, includeSearch: false }}
              className={classeVoceLaterale}
              activeProps={{ className: classeVoceLateraleAttiva }}
            >
              <Icona aria-hidden="true" className={classeIcona} />
              {etichetta}
            </Link>
          ))}
          {/* Titoletto, non intestazione: le intestazioni sono delle pagine. */}
          <p className="px-2.5 pt-4 pb-1 text-xs font-bold tracking-widest text-barra-testo-tenue uppercase">
            {it.guscio.ilMioAccesso}
          </p>
          <Link
            to="/impostazioni"
            activeOptions={{ exact: true, includeSearch: false }}
            className={classeVoceLaterale}
            activeProps={{ className: classeVoceLateraleAttiva }}
          >
            <Settings aria-hidden="true" className={classeIcona} />
            {it.guscio.impostazioni}
          </Link>
          <Link to="/impostazioni" search={{ parte: 'registro' }} className={classeVoceLaterale}>
            <ScrollText aria-hidden="true" className={classeIcona} />
            {it.guscio.registro}
          </Link>
        </div>
        <div className="border-t border-barra-testo/15 p-2.5">
          <button type="button" onClick={onEsci} className={classeVoceLaterale}>
            <LogOut aria-hidden="true" className={classeIcona} />
            {it.guscio.esci}
          </button>
        </div>
      </div>
    </nav>
  );
}

function BarraInferiore() {
  return (
    <nav
      aria-label={it.guscio.navigazioneRapida}
      data-testid="barra-inferiore"
      className="vetro-forte fixed inset-x-0 bottom-0 z-10 pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_var(--vetro-bordo),0_-8px_20px_-14px_var(--ombra-scheda)] md:hidden"
    >
      <ul className="flex">
        {VOCI.map(({ to, etichetta, Icona, esatta }) => (
          <li key={to} className="min-w-0 flex-1">
            <Link
              to={to}
              activeOptions={{ exact: esatta, includeSearch: false }}
              className="group flex min-h-16 flex-col items-center justify-center gap-0.5 px-0.5 text-xs font-medium text-neutro-600"
              activeProps={{ className: 'font-semibold text-neutro-900' }}
            >
              <span className="flex h-7 w-12 items-center justify-center rounded-full group-aria-[current=page]:bg-accento-tenue group-aria-[current=page]:text-accento-scuro">
                <Icona aria-hidden="true" className="size-5" />
              </span>
              <span className="max-w-full text-center leading-tight text-balance">{etichetta}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Guscio delle pagine dentro il CRM, con la stessa forma del programma: su computer barra
 * laterale in vetro blu e barra in alto in vetro chiaro; sul telefono barra blu in alto e barra
 * inferiore. Tiene anche l'avviso di scadenza della sessione e l'uscita.
 */
export function Guscio() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const sessione = useQuery(querySessione);
  const percorso = useRouterState({ select: (s) => s.location.pathname });

  const uscita = useMutation({
    mutationFn: chiamate.uscita,
    onSuccess: () => {
      vaiAllAccesso(router, queryClient, 'uscita');
    },
  });
  const esci = () => {
    uscita.mutate();
  };

  // A ogni cambio di pagina (non al primo caricamento) il focus va al contenuto, così tastiera e
  // lettori di schermo ripartono dall'inizio della pagina nuova.
  const primoPercorso = useRef(percorso);
  useEffect(() => {
    if (percorso === primoPercorso.current) return;
    primoPercorso.current = '';
    const attivo = document.activeElement;
    if (attivo === null || attivo === document.body || !document.contains(attivo)) {
      document.getElementById(ID_CONTENUTO)?.focus({ preventScroll: true });
    }
  }, [percorso]);

  const nome = sessione.data?.operatore.nome;
  const entratoConRecupero = useQuery(queryEntratoConRecupero).data === true;
  const codiciRimasti = entratoConRecupero ? sessione.data?.codiciRecuperoRimasti : undefined;

  return (
    <div className="sfondo-pagina flex min-h-dvh flex-col bg-sfondo font-sans text-base text-neutro-900">
      <a
        href={`#${ID_CONTENUTO}`}
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-superficie focus:p-3"
      >
        {it.comune.vaiAlContenuto}
      </a>

      <div className="flex min-w-0 flex-1">
        <BarraLaterale onEsci={esci} />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="vetro-barra sticky top-0 z-20 flex min-h-barra items-center gap-1 px-3 text-barra-testo md:vetro-forte md:top-3 md:mx-4 md:mt-3 md:gap-2 md:rounded-xl md:text-neutro-900 md:shadow-scheda lg:mx-8">
            <Marchio versione="bianco" className="h-6 md:hidden" />
            <span className="text-sm font-semibold md:hidden">{it.crmInterno}</span>
            <span className="flex-1" />
            <Link to="/impostazioni" className={classePulsanteBarra}>
              <UserRound aria-hidden="true" className="size-5" />
              <span className={classi(nome ? 'hidden md:inline' : 'sr-only')}>
                {nome ?? it.guscio.ilMioAccount}
              </span>
              {nome ? <span className="sr-only md:hidden">{it.guscio.ilMioAccount}</span> : null}
            </Link>
            <button type="button" onClick={esci} className={classePulsanteBarra}>
              <LogOut aria-hidden="true" className="size-5" />
              <span className="sr-only md:not-sr-only">{it.guscio.esci}</span>
            </button>
          </header>

          {/* pb: spazio per la barra inferiore fissa sul telefono */}
          <main id={ID_CONTENUTO} tabIndex={-1} className="flex-1 p-4 pb-24 outline-none md:p-8">
            {uscita.error || sessione.data?.avvisoAccessoFallito || codiciRimasti !== undefined ? (
              <div className="mx-auto mb-4 flex w-full max-w-[82.5rem] flex-col gap-2">
                {uscita.error ? <AvvisoErrore errore={uscita.error} /> : null}
                {sessione.data?.avvisoAccessoFallito ? (
                  <Avviso tono="attenzione" role="status">
                    <p>{it.guscio.avvisoAccessoFallito}</p>
                  </Avviso>
                ) : null}
                {codiciRimasti !== undefined ? (
                  <Avviso tono="attenzione" role="status">
                    <p className="tabular-nums">{it.guscio.entratoConRecupero(codiciRimasti)}</p>
                    <p>
                      <Link
                        to="/impostazioni"
                        search={{ parte: 'sicurezza' }}
                        className="inline-flex min-h-tocco items-center font-semibold underline underline-offset-2 md:min-h-8"
                      >
                        {it.guscio.vaiAlSecondoFattore}
                      </Link>
                    </p>
                  </Avviso>
                ) : null}
              </div>
            ) : null}
            <Outlet />
          </main>
        </div>
      </div>

      <BarraInferiore />
      <AvvisoScadenza onEsci={esci} />
    </div>
  );
}
