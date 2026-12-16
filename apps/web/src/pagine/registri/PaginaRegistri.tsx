import type { CampoModello } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ClipboardCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryStorico } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { paginaConsentita } from '../../menu.js';
import { ElencoRegistri } from './ElencoRegistri.js';
import { EsportaRegistri } from './EsportaRegistri.js';
import { FiltriRegistri } from './FiltriRegistri.js';
import { conFiltri, filtriPuliti, filtriStorico, type RicercaRegistri } from './ricerca.js';

// Usati anche da altre pagine (ispezione, notifiche, storico delle pulizie).
export { dataOra, StatoEsito } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/registri');

/**
 * F-049: storico delle registrazioni della sede corrente (versioni correnti) con filtri e «Carica
 * altre» con la paginazione a cursore. F-266: a tutta larghezza, con la tabella da 1280 px e le
 * righe sotto; i filtri stanno anche nell'URL. F-270: filtri ed esportazione nella barra strumenti.
 */
export function PaginaRegistri() {
  const { t } = useTranslation('registri');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const ricerca = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  // I filtri partono dall'URL e lo riscrivono a ogni cambio, senza aggiungere passi alla
  // cronologia: lo stato locale tiene i campi reattivi mentre il router aggiorna l'indirizzo.
  // Solo i filtri conosciuti: un parametro estraneo nell'indirizzo non conta come filtro.
  const [filtri, setFiltri] = useState<RicercaRegistri>(() => filtriPuliti(ricerca));
  const cambiaFiltri = (nuovi: RicercaRegistri) => {
    setFiltri(nuovi);
    void navigate({ search: nuovi, replace: true });
  };
  const [esportando, setEsportando] = useState(false);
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
      />
      {sede ? (
        <FiltriRegistri
          tenantId={tenantId}
          sedeId={sede.id}
          filtri={filtri}
          onFiltri={cambiaFiltri}
          onEsporta={
            puoEsportare
              ? () => {
                  setEsportando(true);
                }
              : undefined
          }
        />
      ) : null}
      {sede && puoEsportare && esportando ? (
        <EsportaRegistri
          tenantId={tenantId}
          sedeId={sede.id}
          dal={filtri.dal}
          al={filtri.al}
          onChiudi={() => {
            setEsportando(false);
          }}
        />
      ) : null}
      {storico.error ? <AvvisoErrore errore={storico.error} /> : null}
      {sede && storico.isPending ? <AttesaElenco /> : null}
      {storico.isSuccess && voci.length === 0 ? (
        filtrato ? (
          <ElencoVuoto titolo={t('nessuna')} testo={t('senzaRisultati')} />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazioneControlli className="w-20 shrink-0 md:w-24" />}
            titolo={t('vuoto.testo')}
            testo={t('vuoto.spiegazione')}
            azione={
              puoRegistrare ? (
                <Pulsante asChild>
                  <Link to="/t/$tenantId/oggi" params={{ tenantId }}>
                    <ClipboardCheck aria-hidden="true" className="size-4" />
                    {t('vuoto.azione')}
                  </Link>
                </Pulsante>
              ) : null
            }
          />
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
