import { Pulsante } from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { vaiAllAccesso } from '../accesso.js';
import { accendiAggiornamento } from '../api/aggiornamento.js';
import type { InSospeso } from '../api/novita.js';
import { chiaviQuery, queryAnnuncio, queryInSospeso } from '../api/query.js';
import { it } from '../i18n/it.js';
import { senzaSalti, staPremendo } from './senzaSalti.js';

const t = it.aggiornamento;

function frase(sospese: InSospeso): string {
  const tutte = (nome: string) => sospese.every(({ chiave }) => chiave[0] === nome);
  if (tutte(chiaviQuery.aziende[0])) return t.elenco;
  return tutte(chiaviQuery.registro[0]) ? t.registro : t.novita;
}

/**
 * Tiene acceso l'aggiornamento automatico finché si è dentro (F-358), dice ai lettori di schermo che
 * cosa è cambiato e, per ciò che non può cambiare da solo, offre «Aggiorna».
 */
export function Aggiornamento() {
  const client = useQueryClient();
  const router = useRouter();
  const annuncio = useQuery(queryAnnuncio).data;
  const sospese = useQuery(queryInSospeso).data ?? [];

  useEffect(
    () =>
      accendiAggiornamento({
        client,
        suSessioneFinita: () => {
          vaiAllAccesso(router, client);
        },
        senzaSalti,
        occupato: staPremendo,
      }),
    [client, router],
  );

  return (
    <>
      {/* Sempre presente: i lettori di schermo annunciano ciò che vi compare. */}
      <div role="status" className="sr-only">
        {annuncio ? (
          <p key={annuncio.giro}>{t.fatto(annuncio.parti.map((p) => t.parti[p]))}</p>
        ) : null}
      </div>
      {/* Fisso in basso: comparendo non sposta la pagina. Con `shadow-scheda` sarebbe trasparente. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-10 flex justify-center px-4 md:bottom-6"
      >
        {sospese.length === 0 ? null : (
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-bordo bg-superficie py-2 pr-2 pl-4 text-sm font-semibold text-neutro-900 shadow-pannello">
            <p>{frase(sospese)}</p>
            <Pulsante
              variante="secondario"
              onClick={() => {
                client.setQueryData(queryInSospeso.queryKey, []);
                for (const { chiave } of sospese) {
                  const queste = { queryKey: chiave, exact: true, type: 'active' } as const;
                  // Il registro riparte dalle righe più recenti, con una richiesta sola.
                  if (chiave[0] === chiaviQuery.registro[0]) void client.resetQueries(queste);
                  else void client.refetchQueries(queste);
                }
              }}
            >
              <RefreshCw aria-hidden="true" className="size-5 md:size-4" />
              {t.aggiorna}
            </Pulsante>
          </div>
        )}
      </div>
    </>
  );
}
