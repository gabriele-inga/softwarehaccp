import type { CampoModello } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante, Scheda, Scheletro } from '@haccp/ui';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ClipboardCheck, FileDown } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryStorico } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { paginaConsentita } from '../../menu.js';
import { ElencoRegistri } from './ElencoRegistri.js';
import { EsportaRegistri } from './EsportaRegistri.js';
import { FiltriRegistri } from './FiltriRegistri.js';
import { conFiltri, filtriStorico, type RicercaRegistri } from './ricerca.js';

// Usati anche da altre pagine (ispezione, notifiche, storico delle pulizie).
export { dataOra, StatoEsito } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/registri');

/**
 * F-049: storico delle registrazioni della sede corrente (versioni correnti) con filtri e «Carica
 * altre» con la paginazione a cursore. F-266: a tutta larghezza, con i filtri su una riga da
 * 1024 px, la tabella da 1280 px e le righe sotto; i filtri stanno anche nell'URL.
 */
export function PaginaRegistri() {
  const { t } = useTranslation('registri');
  const { t: tComune } = useTranslation('comune');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const ricerca = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  // I filtri partono dall'URL e lo riscrivono a ogni cambio, senza aggiungere passi alla
  // cronologia: lo stato locale tiene i campi reattivi mentre il router aggiorna l'indirizzo.
  const [filtri, setFiltri] = useState<RicercaRegistri>(ricerca);
  const cambiaFiltri = (nuovi: RicercaRegistri) => {
    setFiltri(nuovi);
    void navigate({ search: nuovi, replace: true });
  };
  const [esportando, setEsportando] = useState(false);
  const idEsporta = useId();
  const storico = useInfiniteQuery({
    ...queryStorico(tenantId, sede?.id ?? '', filtriStorico(filtri)),
    enabled: sede !== undefined,
  });
  const pagine = storico.data?.pages ?? [];
  const voci = pagine.flatMap((p) => p.voci);
  const campi: Record<string, CampoModello[]> = Object.assign({}, ...pagine.map((p) => p.campi));
  const filtrato = conFiltri(filtri);
  const puoEsportare =
    sede !== undefined &&
    ['scrittura', 'gestione'].includes(contesto.data?.permessi.export.livello ?? '');
  const puoRegistrare = paginaConsentita('/t/$tenantId/oggi', contesto.data);
  const conteggio = storico.isSuccess
    ? t(storico.hasNextPage ? 'conteggioParziale' : 'conteggio', { count: voci.length })
    : null;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {conteggio ? <span aria-hidden="true"> · </span> : null}
              {/* Sempre presente: i lettori di schermo annunciano il numero quando cambia. */}
              <span role="status" className="tabular-nums">
                {conteggio}
              </span>
            </>
          ) : undefined
        }
        azioni={
          puoEsportare ? (
            <Pulsante
              variante="secondario"
              aria-expanded={esportando}
              aria-controls={idEsporta}
              onClick={() => {
                setEsportando((aperto) => !aperto);
              }}
            >
              <FileDown aria-hidden="true" className="size-4" />
              {t('esporta.titolo')}
            </Pulsante>
          ) : null
        }
      />
      {sede && puoEsportare && esportando ? (
        <EsportaRegistri
          key={`${filtri.dal ?? ''}|${filtri.al ?? ''}`}
          id={idEsporta}
          tenantId={tenantId}
          sedeId={sede.id}
          dal={filtri.dal}
          al={filtri.al}
        />
      ) : null}
      {sede ? (
        <FiltriRegistri
          tenantId={tenantId}
          sedeId={sede.id}
          filtri={filtri}
          onFiltri={cambiaFiltri}
        />
      ) : null}
      {storico.error ? <AvvisoErrore errore={storico.error} /> : null}
      {sede && storico.isPending ? (
        <Scheda aria-busy="true" className="gap-4">
          <span className="sr-only">{tComune('caricamento')}</span>
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="flex items-center gap-4">
              <Scheletro className="h-4 w-28 shrink-0 max-xl:hidden" />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Scheletro className="h-4 w-2/5" />
                <Scheletro className="h-3.5 w-3/5" />
              </span>
              <Scheletro className="h-6 w-24 shrink-0 rounded-lg" />
            </span>
          ))}
        </Scheda>
      ) : null}
      {storico.isSuccess && voci.length === 0 ? (
        filtrato ? (
          <Scheda className="gap-1">
            <p className="font-medium text-neutro-900">{t('nessuna')}</p>
            <p className="text-sm text-neutro-600">{t('senzaRisultati')}</p>
          </Scheda>
        ) : (
          <Scheda className="flex-row items-center gap-4">
            <IllustrazioneControlli className="w-20 shrink-0 md:w-24" />
            <div className="flex min-w-0 flex-col items-start gap-2">
              <p className="font-medium text-neutro-900">{t('vuoto.testo')}</p>
              <p className="text-sm text-neutro-600">{t('vuoto.spiegazione')}</p>
              {puoRegistrare ? (
                <Pulsante asChild>
                  <Link to="/t/$tenantId/oggi" params={{ tenantId }}>
                    <ClipboardCheck aria-hidden="true" className="size-4" />
                    {t('vuoto.azione')}
                  </Link>
                </Pulsante>
              ) : null}
            </div>
          </Scheda>
        )
      ) : null}

      {voci.length > 0 ? <ElencoRegistri tenantId={tenantId} voci={voci} campi={campi} /> : null}
      {storico.hasNextPage ? (
        <Pulsante
          variante="secondario"
          className="self-center"
          disabled={storico.isFetchingNextPage}
          aria-busy={storico.isFetchingNextPage}
          onClick={() => {
            void storico.fetchNextPage();
          }}
        >
          {t('caricaAltre')}
        </Pulsante>
      ) : null}
    </ContenitorePagina>
  );
}
