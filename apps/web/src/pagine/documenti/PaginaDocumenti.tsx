import type { Documento } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Upload } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, queryDocumenti, queryScadenze } from '../../api/documenti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { IllustrazioneDocumenti } from '../../componenti/illustrazioni/index.js';
import { puoScrivere } from '../../menu.js';
import { CardTipi } from './CardTipi.js';
import { ElencoDocumenti } from './ElencoDocumenti.js';
import { ElencoTipo } from './ElencoTipo.js';
import { NuovoDocumento } from './NuovoDocumento.js';
import { Rinnovi } from './Rinnovi.js';
import { Strumenti } from './Strumenti.js';
import { senzaNuovo, TIPO_TUTTI } from './ricerca.js';
import { contaPerTipo, schedeTipi, ultimiCaricati } from './tipi.js';

const rotta = getRouteApi('/t/$tenantId/documenti');

/** Documenti mostrati in «Ultimi caricati». */
const RECENTI = 5;

/** Archivio senza documenti: che cosa ci va e, a chi può scrivere, da dove cominciare. */
function ArchivioVuoto({ tenantId, scrive }: { tenantId: string; scrive: boolean }) {
  const { t } = useTranslation('documenti');
  const idTitolo = useId();
  return (
    <section
      aria-labelledby={idTitolo}
      className="flex min-w-0 flex-col items-start gap-3 rounded-lg bg-superficie p-4 shadow-scheda sm:flex-row sm:items-center sm:gap-5 md:p-6"
    >
      <IllustrazioneDocumenti className="w-28 md:w-36" />
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 id={idTitolo} className="text-titolo-sezione">
          {t('vuoto.titolo')}
        </h2>
        <p className="max-w-prose text-sm text-neutro-600">
          {scrive ? t('vuoto.testo') : t('vuoto.testoLettura')}
        </p>
        {scrive ? (
          <div className="mt-2 flex flex-wrap gap-2">
            <Pulsante asChild>
              <Link to="/t/$tenantId/documenti/nuovo" params={{ tenantId }}>
                {t('vuoto.carica')}
              </Link>
            </Pulsante>
            <Pulsante asChild variante="secondario">
              <Link to="/t/$tenantId/documenti/manuale" params={{ tenantId }}>
                {t('vuoto.manuale')}
              </Link>
            </Pulsante>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * «Ultimi caricati»: l'elenco dell'API porta la data di caricamento della versione in vigore (non
 * una data di modifica), quindi qui ci sono i documenti con la versione in vigore più recente.
 */
function UltimiCaricati({
  tenantId,
  documenti,
  nomeSede,
}: {
  tenantId: string;
  documenti: readonly Documento[];
  nomeSede: (sedeId: string) => string | undefined;
}) {
  const { t } = useTranslation('documenti');
  const idTitolo = useId();
  const recenti = ultimiCaricati(documenti, RECENTI);
  if (recenti.length === 0) return null;
  return (
    <section aria-labelledby={idTitolo} className="flex min-w-0 flex-col gap-2 md:gap-3">
      <div className="flex flex-col gap-0.5 px-0.5">
        <h2 id={idTitolo} className="text-titolo-sezione">
          {t('recenti.titolo')}
        </h2>
        <p className="text-sm text-neutro-600">{t('recenti.descrizione')}</p>
      </div>
      <ElencoDocumenti
        tenantId={tenantId}
        documenti={recenti}
        conTipo
        quarta="caricato"
        nomeSede={nomeSede}
      />
    </section>
  );
}

/**
 * F-055, ridisegnata in F-263: archivio dei documenti dell'azienda e della sede corrente, diviso
 * per tipo. In apertura una card per categoria (numero di documenti, scaduti e in scadenza), le
 * scadenze da rinnovare, gli strumenti (manuale, modelli, moduli, documento scritto) e gli ultimi
 * caricati; da una card si apre l'elenco di quel tipo, con ricerca e filtri. Tipo e filtri stanno
 * nell'URL (`ricerca.ts`). Usa solo i dati che l'API già fornisce: i conti si fanno sull'elenco
 * dei documenti; le azioni di scrittura compaiono a chi può scrivere e i permessi li verifica il
 * server.
 */
export function PaginaDocumenti() {
  const { t } = useTranslation('documenti');
  const { tenantId } = rotta.useParams();
  const ricerca = rotta.useSearch();
  const navigate = rotta.useNavigate();
  const { sede, sedi, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const categorie = useQuery(queryCategorie(tenantId));
  // Si aspetta la sede corrente: senza, la prima risposta conterebbe i documenti di tutte le sedi.
  const elenco = useQuery({ ...queryDocumenti(tenantId, { sede: sede?.id }), enabled: caricate });
  const aperto = ricerca.tipo !== undefined;
  const scadenze = useQuery({
    ...queryScadenze(tenantId, sede?.id),
    enabled: caricate && !aperto,
  });
  const scrive = puoScrivere('documenti', contesto.data);
  const gestisce = contesto.data?.permessi.documenti.livello === 'gestione';
  const esporta = puoScrivere('export', contesto.data);

  // Tra le card e l'elenco di un tipo la rotta è la stessa (cambia solo la ricerca): la pagina
  // riparte dall'alto e il focus va al contenuto, come a ogni cambio di pagina (F-088).
  const vistaPrima = useRef(aperto);
  useEffect(() => {
    if (vistaPrima.current === aperto) return;
    vistaPrima.current = aperto;
    window.scrollTo({ top: 0 });
    document.getElementById('contenuto')?.focus({ preventScroll: true });
  }, [aperto]);

  const documenti = elenco.data?.documenti;
  const inAttesa = elenco.isPending || categorie.isPending;
  const schede = schedeTipi(categorie.data?.categorie ?? [], documenti ?? []);
  const nomeSede = (sedeId: string) => sedi.find((s) => s.id === sedeId)?.nome;

  // F-270: «Nuovo documento» sopra la pagina in cui si è; chiudendo si resta lì.
  const nuovo =
    ricerca.nuovo && scrive ? (
      <NuovoDocumento
        tenantId={tenantId}
        categoriaIniziale={ricerca.tipo && ricerca.tipo !== TIPO_TUTTI ? ricerca.tipo : ''}
        onChiudi={() => {
          void navigate({ search: senzaNuovo, replace: true });
        }}
      />
    ) : null;

  if (aperto)
    return (
      <>
        <ElencoTipo
          tenantId={tenantId}
          ricerca={ricerca}
          documenti={documenti}
          schede={schede}
          inAttesa={inAttesa}
          errore={elenco.error ?? categorie.error}
          scrive={scrive}
          nomeSede={nomeSede}
        />
        {nuovo}
      </>
    );

  const { tutti } = contaPerTipo(documenti ?? []);
  const daRinnovare = tutti.scaduti + tutti.inScadenza;
  const riga = [
    sede?.nome,
    documenti
      ? tutti.totale === 0
        ? t('nessunDocumento')
        : t('conteggio', { count: tutti.totale })
      : null,
    documenti && daRinnovare > 0 ? t('daRinnovareConteggio', { count: daRinnovare }) : null,
  ].filter(Boolean);

  return (
    <ContenitorePagina className="max-w-[82.5rem] md:gap-5">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={riga.length > 0 ? riga.join(' · ') : undefined}
        azioni={
          scrive ? (
            <Pulsante asChild>
              <Link to="/t/$tenantId/documenti/nuovo" params={{ tenantId }}>
                <Upload aria-hidden="true" className="size-4" />
                {t('nuovo')}
              </Link>
            </Pulsante>
          ) : undefined
        }
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {categorie.error ? <AvvisoErrore errore={categorie.error} /> : null}

      <div className="grid gap-4 md:gap-5 xl:grid-cols-[minmax(0,1fr)_21rem] xl:items-start">
        {documenti?.length === 0 ? (
          <ArchivioVuoto tenantId={tenantId} scrive={scrive} />
        ) : inAttesa || documenti ? (
          <CardTipi
            tenantId={tenantId}
            schede={schede}
            tutti={tutti}
            inAttesa={inAttesa}
            scrive={scrive}
            gestisce={gestisce}
          />
        ) : null}
        <Rinnovi tenantId={tenantId} scadenze={scadenze} />
      </div>

      <Strumenti tenantId={tenantId} scrive={scrive} esporta={esporta} />
      {documenti ? (
        <UltimiCaricati tenantId={tenantId} documenti={documenti} nomeSede={nomeSede} />
      ) : null}
      {nuovo}
    </ContenitorePagina>
  );
}
