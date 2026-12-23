import { dataLocale, type Export } from '@haccp/shared';
import {
  Badge,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  type Tono,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { FileArchive, FileText, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryExport, urlEsportazione, useRichiediExport } from '../../api/export.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneStampa } from '../../componenti/illustrazioni/index.js';

const rotta = getRouteApi('/t/$tenantId/esportazioni');
const TIPI = ['registri', 'nc', 'pacchetto_ispezione'] as const;
type TipoConPeriodo = (typeof TIPI)[number];

const TONO: Record<Export['stato'], Tono> = {
  in_coda: 'info',
  in_corso: 'info',
  completato: 'successo',
  errore: 'critico',
  scaduto: 'neutro',
};

const data = (iso: string) => iso.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

interface ProprietaModulo {
  tenantId: string;
  /** Anche dopo la richiesta: il file compare in cima all'elenco. */
  onChiudi: () => void;
}

/** F-079: registri, non conformità o pacchetto per l'ispezione della sede corrente. */
function NuovaEsportazione({
  tenantId,
  sede,
  onChiudi,
}: ProprietaModulo & { sede: { id: string; nome: string } }) {
  const { t } = useTranslation('esportazioni');
  const richiedi = useRichiediExport(tenantId);
  const oggi = dataLocale(new Date());
  const [nuovo, setNuovo] = useState<{ tipo: TipoConPeriodo; dal: string; al: string }>({
    tipo: 'registri',
    dal: `${oggi.slice(0, 8)}01`,
    al: oggi,
  });
  return (
    <PannelloModulo
      titolo={t('nuovaBreve')}
      descrizione={sede.nome}
      onChiudi={onChiudi}
      onInvia={() => {
        richiedi.mutate(
          { tipo: nuovo.tipo, sedeId: sede.id, dal: nuovo.dal, al: nuovo.al },
          { onSuccess: onChiudi },
        );
      }}
      azione={t('prepara')}
      azioneInCorso={t('richiesta')}
      inCorso={richiedi.isPending}
      avviso={richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
    >
      <label className="flex flex-col gap-1">
        <span className="font-medium md:text-sm">{t('cosa')}</span>
        <select
          data-autofocus=""
          className={classiControllo()}
          value={nuovo.tipo}
          onChange={(e) => {
            setNuovo((n) => ({ ...n, tipo: e.target.value as TipoConPeriodo }));
          }}
        >
          {TIPI.map((x) => (
            <option key={x} value={x}>
              {t(`tipi.${x}`)}
            </option>
          ))}
        </select>
      </label>
      {nuovo.tipo === 'pacchetto_ispezione' ? (
        <p className="text-sm text-neutro-600">{t('spiegazionePacchetto')}</p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etichetta={t('dal')}
          type="date"
          value={nuovo.dal}
          onChange={(e) => {
            setNuovo((n) => ({ ...n, dal: e.target.value }));
          }}
        />
        <Campo
          etichetta={t('al')}
          type="date"
          value={nuovo.al}
          onChange={(e) => {
            setNuovo((n) => ({ ...n, al: e.target.value }));
          }}
        />
      </div>
    </PannelloModulo>
  );
}

/** F-080: tutti i dati dell'azienda, con la spiegazione di che cosa contiene il file. */
function EsportazioneCompleta({ tenantId, onChiudi }: ProprietaModulo) {
  const { t } = useTranslation('esportazioni');
  const completo = useRichiediExport(tenantId);
  return (
    <PannelloModulo
      titolo={t('completo.titolo')}
      onChiudi={onChiudi}
      onInvia={() => {
        completo.mutate({ tipo: 'completo' }, { onSuccess: onChiudi });
      }}
      azione={t('completo.prepara')}
      azioneInCorso={t('richiesta')}
      inCorso={completo.isPending}
      avviso={completo.error ? <AvvisoErrore errore={completo.error} /> : null}
    >
      <p>{t('completo.spiegazione')}</p>
    </PannelloModulo>
  );
}

/**
 * F-076: le proprie esportazioni, con lo stato della preparazione e il collegamento per
 * scaricarle finché non scadono. F-079: nuova esportazione della sede corrente (registri, non
 * conformità, pacchetto per l'ispezione); il piano si esporta dalla sua pagina. F-270: prima
 * l'elenco, le due richieste nel pannello laterale.
 */
export function PaginaEsportazioni() {
  const { t } = useTranslation('esportazioni');
  const { t: tAnteprima } = useTranslation('anteprima');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery(queryExport(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const [modulo, setModulo] = useState<'periodo' | 'completo' | null>(null);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  const completo = scrive && contesto.data?.capacita.includes('export_completo') === true;
  const voci = elenco.data?.export;
  const periodo = (e: Export) =>
    e.dal && e.al ? t('periodo', { dal: data(e.dal), al: data(e.al) }) : null;
  /** F-298: prodotto, menu, modello o sede, con lotto e versione: distingue due file dello stesso tipo. */
  const riferimento = (e: Export) =>
    [
      e.riferimento ?? (e.tipo === 'scheda_prodotto' ? t('tuttiProdotti') : null),
      e.lotto ? t('lotto', { lotto: e.lotto }) : null,
      e.versione !== null ? t('versione', { n: e.versione }) : null,
    ]
      .filter(Boolean)
      .join(' · ') || null;
  const stato = (e: Export) => (
    <span role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <Badge tono={TONO[e.stato]}>{t(`stati.${e.stato}`)}</Badge>
      {e.stato === 'completato' && e.scadeIl ? (
        <span className="text-neutro-600">{t('scade', { data: dataOra(e.scadeIl) })}</span>
      ) : null}
    </span>
  );
  const chiudi = () => {
    setModulo(null);
  };
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        accessori={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
        azioni={
          <>
            {completo ? (
              <Pulsante
                variante="secondario"
                onClick={() => {
                  setModulo('completo');
                }}
              >
                <FileArchive aria-hidden="true" className="size-4" />
                {t('completo.titolo')}
              </Pulsante>
            ) : null}
            {scrive && sede ? (
              <Pulsante
                onClick={() => {
                  setModulo('periodo');
                }}
              >
                <Plus aria-hidden="true" className="size-4" />
                {t('nuovaBreve')}
              </Pulsante>
            ) : null}
          </>
        }
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneStampa className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuna')}
          testo={t('spiegazione')}
        />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(e) => e.id}
          colonne={[
            {
              id: 'tipo',
              titolo: t('colonne.cosa'),
              cella: (e) => <CellaNome nome={t(`tipi.${e.tipo}`)} sotto={riferimento(e)} />,
            },
            {
              id: 'periodo',
              titolo: t('colonne.periodo'),
              className: 'w-56 whitespace-nowrap tabular-nums',
              cella: (e) => periodo(e) ?? <CellaVuota />,
            },
            {
              id: 'richiesta',
              titolo: t('colonne.richiesta'),
              className: 'w-40 whitespace-nowrap tabular-nums',
              cella: (e) => dataOra(e.creatoIl),
            },
            { id: 'stato', titolo: t('colonne.stato'), className: 'w-96', cella: stato },
          ]}
          riga={(e) => (
            <ContenutoRiga
              nome={t(`tipi.${e.tipo}`)}
              stato={stato(e)}
              dati={[riferimento(e), periodo(e), t('richiestaIl', { data: dataOra(e.creatoIl) })]}
            />
          )}
          azioni={(e) =>
            e.url ? (
              <AzioniRiga
                nome={t(`tipi.${e.tipo}`)}
                principali={[
                  {
                    id: 'apri',
                    Icona: FileText,
                    etichetta: tAnteprima('apriFile'),
                    nome: tAnteprima('apri', { nome: t(`tipi.${e.tipo}`) }),
                    spiegazione: t('spiegazioneApri'),
                    file: sorgenteUrl(t(`tipi.${e.tipo}`), () => urlEsportazione(tenantId, e.id)),
                  },
                ]}
              />
            ) : null
          }
        />
      ) : null}
      {modulo === 'periodo' && sede ? (
        <NuovaEsportazione tenantId={tenantId} sede={sede} onChiudi={chiudi} />
      ) : null}
      {modulo === 'completo' ? (
        <EsportazioneCompleta tenantId={tenantId} onChiudi={chiudi} />
      ) : null}
    </ContenitorePagina>
  );
}
