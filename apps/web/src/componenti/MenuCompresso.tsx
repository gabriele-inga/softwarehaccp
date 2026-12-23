import { Suggerimento } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { querySessione } from '../api/query.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { salvaMenuCompresso } from '../menu-compresso.js';
import { apriSceltaAziendaAlRientro, SOGLIA_RICERCA_AZIENDE } from './SceltaAziendaConRicerca.js';
import { siglaAzienda } from './SelettoreAzienda.js';

const classePulsante =
  'flex size-9 shrink-0 items-center justify-center rounded-md text-barra-testo hover:bg-barra-testo/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-barra-testo';

/**
 * F-294: il pulsante che comprime il menu laterale e lo riapre. Sta in cima al menu, sempre nello
 * stesso punto dello schermo: chi lo ha premuto lo ritrova sotto il puntatore.
 */
export function PulsanteMenu({ compresso }: { compresso: boolean }) {
  const { t } = useTranslation('menu');
  const nome = compresso ? t('compresso.apri') : t('compresso.comprimi');
  const Icona = compresso ? PanelLeftOpen : PanelLeftClose;
  return (
    <Suggerimento titolo={nome} lato={compresso ? 'destra' : 'sotto'}>
      <button
        type="button"
        aria-label={nome}
        aria-expanded={!compresso}
        data-testid="pulsante-menu"
        onClick={() => {
          salvaMenuCompresso(!compresso);
        }}
        className={classePulsante}
      >
        <Icona aria-hidden="true" className="size-5" />
      </button>
    </Suggerimento>
  );
}

/**
 * F-294: nel menu compresso l'azienda attiva è la sua sigla; il nome (e la sede) si leggono al
 * passaggio del mouse. Per cambiarle si riapre il menu: lo fa questo stesso pulsante.
 * F-432: con molte aziende il menu si riapre con l'elenco di ricerca già aperto.
 */
export function AziendaCompressa({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation(['menu', 'comune']);
  const { data } = useQuery(querySessione);
  const { sede } = useSedeCorrente(tenantId);
  const nome =
    data?.membership.find((m) => m.tenantId === tenantId)?.ragioneSociale ?? t('comune:nomeApp');
  const conSede = sede ? `${nome} · ${sede.nome}` : nome;
  return (
    <Suggerimento titolo={conSede} testo={t('menu:compresso.cambiaAzienda')} lato="destra">
      <button
        type="button"
        aria-label={t('menu:compresso.azienda', { nome: conSede })}
        data-testid="azienda-attiva"
        onClick={() => {
          if ((data?.membership.length ?? 0) > SOGLIA_RICERCA_AZIENDE) apriSceltaAziendaAlRientro();
          salvaMenuCompresso(false);
        }}
        className={classePulsante}
      >
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-sm bg-barra-testo text-xs font-bold tracking-wide text-barra shadow-pulsante"
        >
          {siglaAzienda(nome)}
        </span>
      </button>
    </Suggerimento>
  );
}

/** F-294: nel menu compresso una voce è la sua icona; il nome compare al passaggio del mouse. */
export function ConNome({
  compresso,
  nome,
  children,
}: {
  compresso: boolean;
  nome: ReactNode;
  children: ReactElement;
}) {
  return compresso ? (
    <Suggerimento titolo={nome} lato="destra">
      {children}
    </Suggerimento>
  ) : (
    children
  );
}

/** F-294: nome di una voce: scritto nel menu aperto, solo per i lettori di schermo in quello compresso. */
export function NomeVoce({ compresso, children }: { compresso: boolean; children: ReactNode }) {
  return <span className={compresso ? 'sr-only' : 'min-w-0 truncate'}>{children}</span>;
}
