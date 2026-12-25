import type { Ddt } from '@haccp/shared';
import { CampoTesto, classi, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryUrlFile } from '../../api/file.js';
import { queryDdt } from '../../api/lotti.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AnteprimaFile } from '../../componenti/anteprima/AnteprimaFile.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteFile, type SorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneDocumenti } from '../../componenti/illustrazioni/index.js';
import { useSchermoTabella } from '../../componenti/useDesktop.js';
import { SottotitoloElenco } from './comune-elenco.js';
import { dataIt } from './comune-produzione.js';
import { ricercaDdt, type RicercaDdt } from './ricerca.js';
import { AiutoSigla } from '../../componenti/AiutoSigla.js';

const rotta = getRouteApi('/t/$tenantId/ddt');

/** Foto di una pagina in piccolo (URL firmato a scadenza breve); senza `alt` è decorativa. */
function FotoPagina({
  tenantId,
  fileId,
  alt,
  className,
}: {
  tenantId: string;
  fileId: string;
  alt?: string;
  className?: string;
}) {
  const url = useQuery(queryUrlFile(tenantId, fileId));
  const classe = classi('block rounded-md border border-bordo bg-neutro-100', className);
  return url.data ? (
    <img src={url.data.url} alt={alt ?? ''} className={classi(classe, 'object-cover')} />
  ) : (
    <span {...(alt ? { role: 'img', 'aria-label': alt } : {})} className={classe} />
  );
}

/**
 * F-140: archivio dei DDT della sede corrente, con ricerca per numero e data. F-270: tabella con la
 * barra strumenti; la riga apre la prima pagina del documento, le miniature le altre.
 */
export function PaginaDdt() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const { sede } = useSedeCorrente(tenantId);
  const [filtri, setFiltri] = useState<RicercaDdt>(rotta.useSearch());
  const cambia = (nuovi: RicercaDdt) => {
    const puliti = ricercaDdt({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const elenco = useQuery({
    ...queryDdt(tenantId, sede?.id ?? '', {
      numero: filtri.cerca?.trim().slice(0, 40) || undefined,
      dal: filtri.dal,
      al: filtri.al,
    }),
    enabled: sede !== undefined,
    // Mentre si scrive resta l'elenco di prima, ma solo quello della stessa sede.
    placeholderData: (prima, query) => (query?.queryKey[3] === sede?.id ? prima : undefined),
  });
  const tabella = useSchermoTabella();
  const [inVista, setInVista] = useState<SorgenteFile | null>(null);

  const ddt = elenco.data?.ddt;
  const filtrato = Object.keys(filtri).length > 0;
  const voce = (d: Ddt) => ({ numero: d.numero, data: dataIt(d.data) });
  const pagina = (d: Ddt, n: number) =>
    sorgenteFile(tenantId, d.pagine[n] ?? '', t('ddt.pagina', { n: n + 1, numero: d.numero }));
  const apri = (d: Ddt) => {
    setInVista(pagina(d, 0));
  };
  /** Sul telefono, al posto delle miniature; una pagina sola la apre già la riga. */
  const altrePagine = (d: Ddt) =>
    d.pagine.length < 2 ? null : (
      <AzioniRiga
        nome={t('ddt.voce', voce(d))}
        principali={[]}
        altre={d.pagine.map((p, i) => ({
          id: p,
          Icona: FileText,
          etichetta: t('ddt.paginaBreve', { n: i + 1 }),
          nome: t('ddt.pagina', { n: i + 1, numero: d.numero }),
          file: pagina(d, i),
        }))}
      />
    );

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('ddt.titolo')}
        accessori={<AiutoSigla sigla="DDT" />}
        sottotitolo={
          sede ? (
            <SottotitoloElenco
              sede={sede.nome}
              conteggio={ddt ? t('ddt.conteggio', { count: ddt.length }) : null}
            />
          ) : undefined
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('ddt.cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (cerca) => {
            cambia({ cerca });
          },
        }}
        filtri={(['dal', 'al'] as const).map((k) => (
          <FiltroBarra key={k} etichetta={t(`ddt.${k}`)}>
            <CampoTesto
              type="date"
              className="md:w-36"
              value={filtri[k] ?? ''}
              onChange={(e) => {
                cambia({ [k]: e.target.value });
              }}
            />
          </FiltroBarra>
        ))}
        filtriAttivi={[filtri.dal, filtri.al].filter(Boolean).length}
        onTogliFiltri={() => {
          cambia({ dal: '', al: '' });
        }}
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {ddt?.length === 0 ? (
        filtrato ? (
          <ElencoVuoto titolo={t('ddt.nessuno')} testo={t('ddt.senzaRisultati')} />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazioneDocumenti className="w-20 shrink-0 md:w-24" />}
            titolo={t('ddt.archivioVuoto')}
            testo={t('ddt.vuoto')}
          />
        )
      ) : null}
      {ddt && ddt.length > 0 ? (
        <TabellaElenco
          etichetta={t('ddt.titolo')}
          idProva="ddt"
          voci={ddt}
          chiave={(d) => d.id}
          colonne={[
            {
              id: 'numero',
              titolo: t('ddt.colonne.numero'),
              className: 'w-[24%]',
              cella: (d) => (
                <>
                  <button
                    type="button"
                    className={classeApriInTabella}
                    aria-label={t('ddt.apriDi', voce(d))}
                    aria-haspopup="dialog"
                    onClick={() => {
                      apri(d);
                    }}
                  >
                    {d.numero}
                  </button>
                  {d.note ? <span className="block text-neutro-600">{d.note}</span> : null}
                </>
              ),
            },
            {
              id: 'data',
              titolo: t('ddt.colonne.data'),
              className: 'w-32 whitespace-nowrap tabular-nums',
              cella: (d) => dataIt(d.data),
            },
            {
              id: 'fornitore',
              titolo: t('ddt.colonne.fornitore'),
              cella: (d) => d.fornitore ?? <CellaVuota />,
            },
            {
              id: 'pagine',
              titolo: t('ddt.colonne.pagine'),
              className: 'w-[30%]',
              cella: (d) => (
                <ul className="flex flex-wrap gap-1.5">
                  {d.pagine.map((p, i) => (
                    <li key={p}>
                      <ApriFile
                        sorgente={pagina(d, i)}
                        className="block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento"
                      >
                        <FotoPagina
                          tenantId={tenantId}
                          fileId={p}
                          alt={t('ddt.pagina', { n: i + 1, numero: d.numero })}
                          className="size-10"
                        />
                      </ApriFile>
                    </li>
                  ))}
                </ul>
              ),
            },
          ]}
          riga={(d) => (
            <span className="flex items-center gap-3">
              <FotoPagina
                tenantId={tenantId}
                fileId={d.pagine[0] ?? ''}
                className="size-12 shrink-0"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <ContenutoRiga
                  nome={t('ddt.voce', voce(d))}
                  dati={[d.fornitore, t('ddt.numeroPagine', { count: d.pagine.length }), d.note]}
                />
              </span>
            </span>
          )}
          apri={(d, proprieta) => (
            <button
              type="button"
              aria-label={t('ddt.apriDi', voce(d))}
              aria-haspopup="dialog"
              onClick={() => {
                apri(d);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          {...(tabella ? {} : { azioni: altrePagine })}
        />
      ) : null}
      {inVista ? (
        <AnteprimaFile
          sorgente={inVista}
          onChiudi={() => {
            setInVista(null);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
