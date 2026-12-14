import {
  CampoTesto,
  classi,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { schemaSpazioFile } from '@haccp/shared';
import { api } from '../api/client.js';
import { queryContesto } from '../api/query.js';
import { gruppiVisibili, sezioniVisibili, type PaginaMenu } from '../menu.js';

const rotta = getRouteApi('/t/$tenantId/altro');

/** Le pagine del menu hanno solo `$tenantId` come parametro: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/altro';

/** Dimensione leggibile in italiano (KB, MB, GB). */
export function dimensione(byte: number): string {
  const unita = ['byte', 'KB', 'MB', 'GB'] as const;
  let v = byte;
  let i = 0;
  while (v >= 1024 && i < unita.length - 1) {
    v /= 1024;
    i++;
  }
  const testo = new Intl.NumberFormat('it-IT', { maximumFractionDigits: i === 0 ? 0 : 1 }).format(
    v,
  );
  return `${testo} ${unita[i] ?? 'GB'}`;
}

interface Riga {
  pagina: PaginaMenu;
  Icona: LucideIcon;
  /** Pagina che su desktop è già una voce della barra laterale: lì non si ripete. */
  inBarraLaterale: boolean;
}

/**
 * «Menu» (F-261, prima «Altro»): tutte le pagine dell'azienda consentite dal ruolo, nelle stesse
 * sezioni della barra laterale e con le impostazioni raggruppate per argomento. Su telefono è il
 * menu completo; su desktop mostra ciò che la barra laterale non elenca. Le cose personali
 * (profilo, uscita) sono nel menu del profilo, in alto a destra.
 */
export function PaginaAltro() {
  const { t } = useTranslation(['altro', 'menu']);
  const { tenantId } = rotta.useParams();
  const idCerca = useId();
  const [filtro, setFiltro] = useState('');
  const contesto = useQuery(queryContesto(tenantId));
  // F-132: spazio dei file dell'azienda rispetto al limite del piano.
  const spazio = useQuery({
    queryKey: ['t', tenantId, 'file', 'spazio'],
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/file/spazio`, schemaSpazioFile, signal),
  });

  const cercato = filtro.trim().toLocaleLowerCase('it');
  const corrisponde = (pagina: PaginaMenu) =>
    cercato === '' || t(pagina.etichetta).toLocaleLowerCase('it').includes(cercato);

  const blocchi = [
    ...sezioniVisibili(contesto.data).map(({ sezione, voci }) => ({
      id: sezione.id as string,
      titolo: t(`menu:sezioni.${sezione.id}`),
      righe: voci.flatMap(({ voce, pagine }) => {
        const nomeVoce = t(`menu:voci.${voce.id}`).toLocaleLowerCase('it');
        return pagine.map((pagina, i): Riga => ({
          pagina,
          Icona: voce.Icona,
          // Solo la pagina che la voce apre, e solo se porta lo stesso nome: «Lotti in giacenza»
          // sotto «Ricevimento e lotti» resta visibile, altrimenti non si saprebbe dove cercarla.
          inBarraLaterale:
            i === 0 && nomeVoce.includes(t(pagina.etichetta).toLocaleLowerCase('it')),
        }));
      }),
    })),
    ...gruppiVisibili(contesto.data).map(({ gruppo, pagine }) => ({
      id: `impostazioni-${gruppo.id}`,
      titolo: `${t('menu:impostazioni')} · ${t(`menu:gruppi.${gruppo.id}`)}`,
      righe: pagine.map((pagina): Riga => ({
        pagina,
        Icona: gruppo.Icona,
        inBarraLaterale: false,
      })),
    })),
  ]
    .map((b) => ({ ...b, righe: b.righe.filter((r) => corrisponde(r.pagina)) }))
    .filter((b) => b.righe.length > 0);

  return (
    <ContenitorePagina larghezza="normale">
      <IntestazionePagina titolo={t('altro:titolo')} />

      <div className="flex flex-col gap-1">
        <label htmlFor={idCerca} className="text-sm font-medium">
          {t('menu:cerca')}
        </label>
        <CampoTesto
          id={idCerca}
          type="search"
          value={filtro}
          onChange={(e) => {
            setFiltro(e.currentTarget.value);
          }}
        />
      </div>

      {contesto.data && blocchi.length === 0 ? (
        <p className="text-neutro-600">{t('menu:nessunaPagina')}</p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {blocchi.map((blocco) => (
          <section
            key={blocco.id}
            // Su desktop spariscono i blocchi fatti solo di voci della barra laterale.
            className={classi(
              'flex flex-col gap-2',
              blocco.righe.every((r) => r.inBarraLaterale) && 'md:hidden',
            )}
          >
            <h2 className="px-1 text-titolo-sezione">{blocco.titolo}</h2>
            <Scheda spaziatura="nessuno" className="overflow-hidden">
              <ElencoRighe>
                {blocco.righe.map(({ pagina, Icona, inBarraLaterale }) => (
                  <li key={pagina.to} className={classi(inBarraLaterale && 'md:hidden')}>
                    <Link
                      to={pagina.to as PercorsoAzienda}
                      params={{ tenantId }}
                      className={classiRigaElenco}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accento-tenue text-accento-scuro"
                        >
                          <Icona className="size-4.5" />
                        </span>
                        <span className="min-w-0">{t(pagina.etichetta)}</span>
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-5 shrink-0 text-neutro-500"
                      />
                    </Link>
                  </li>
                ))}
              </ElencoRighe>
            </Scheda>
          </section>
        ))}
      </div>

      {spazio.data ? (
        <p className="px-1 text-sm text-neutro-600">
          {spazio.data.limiteByte === null
            ? t('altro:spazioSenzaLimite', { usato: dimensione(spazio.data.usatoByte) })
            : t('altro:spazio', {
                usato: dimensione(spazio.data.usatoByte),
                limite: dimensione(spazio.data.limiteByte),
              })}
        </p>
      ) : null}
    </ContenitorePagina>
  );
}
