import { TIPOLOGIE_ATTIVITA, type RiepilogoProcedura } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { LibraryBig, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProcedure } from '../../api/procedure.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import {
  BarraStrumenti,
  FiltroBarra,
  FiltroCasella,
} from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneDocumenti } from '../../componenti/illustrazioni/index.js';
import { contiene } from '../lotti/ricerca.js';
import { BadgeStatoProcedura, dataDi } from './comune.js';
import { CatalogoProcedure, ModuloProcedura } from './NuovaProcedura.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/procedure');

function Stato({ p }: { p: RiepilogoProcedura }) {
  const { t } = useTranslation('procedure');
  return p.archiviata ? (
    <Badge tono="neutro">{t('archiviata')}</Badge>
  ) : (
    <BadgeStatoProcedura stato={p.stato} inVigore={p.inVigore !== null} />
  );
}

/**
 * F-231: procedure operative dell'azienda e catalogo dei 26 modelli (§22 delle Linee guida),
 * strutturali e marcati "esempio". La tipologia di attività è un'etichetta, non un obbligo.
 * F-270: in pagina c'è l'elenco dell'azienda; catalogo e nuova procedura si aprono nel pannello.
 */
export function PaginaProcedure() {
  const { t } = useTranslation('procedure');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const { sedi } = useSedeCorrente(tenantId);
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca, casella: archiviate } = filtri;
  const tipologia = TIPOLOGIE_ATTIVITA.find((x) => x === filtri.stato) ?? '';
  /** Il catalogo, la nuova procedura (con l'eventuale modello scelto) o nessun pannello. */
  const [pannello, setPannello] = useState<'catalogo' | { modello: string | null } | null>(null);
  const elenco = useQuery(
    queryProcedure(tenantId, { tipologia: tipologia || undefined, archiviate }),
  );
  // Conteggi delle adozioni su tutte le procedure (senza filtri).
  const tutte = useQuery(queryProcedure(tenantId, { archiviate: true }));
  const adozioni = new Map<string, number>();
  for (const p of tutte.data?.procedure ?? []) {
    if (p.modelloCodice) adozioni.set(p.modelloCodice, (adozioni.get(p.modelloCodice) ?? 0) + 1);
  }
  const puoScrivere = elenco.data?.puoScrivere ?? false;
  const nomeSede = (id: string | null) =>
    id === null ? t('aziendale') : (sedi.find((s) => s.id === id)?.nome ?? '');
  const voci = elenco.data?.procedure.filter((p) =>
    contiene(cerca, [p.titolo, nomeSede(p.sedeId)]),
  );
  const versione = (p: RiepilogoProcedura) =>
    p.inVigore
      ? t('inVigore', { numero: p.inVigore.numero, data: dataDi(p.inVigore.approvataIl) })
      : t('nessunaVersione');
  const procedura = (p: RiepilogoProcedura) => ({
    to: '/t/$tenantId/procedure/$proceduraId' as const,
    params: { tenantId, proceduraId: p.id },
  });
  const apriCatalogo = () => {
    setPannello('catalogo');
  };
  const chiudi = () => {
    setPannello(null);
  };

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci ? t('conteggio', { count: voci.length }) : null}
          </span>
        }
        azioni={
          puoScrivere ? (
            <Pulsante
              onClick={() => {
                setPannello({ modello: null });
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuova')}
            </Pulsante>
          ) : null
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        filtri={
          <FiltroBarra etichetta={t('filtroTipologia')}>
            <Selezione
              className="md:w-36"
              value={tipologia}
              onChange={(e) => {
                filtri.cambia({ stato: e.target.value });
              }}
            >
              <option value="">{t('tutteTipologie')}</option>
              {TIPOLOGIE_ATTIVITA.map((x) => (
                <option key={x} value={x}>
                  {t(`tipologie.${x}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        altriFiltri={
          <FiltroCasella
            etichetta={t('mostraArchiviate')}
            attivo={archiviate}
            onCambia={(casella) => {
              filtri.cambia({ casella });
            }}
          />
        }
        filtriAttivi={(tipologia ? 1 : 0) + (archiviate ? 1 : 0)}
        onTogliFiltri={() => {
          filtri.cambia({ stato: '', casella: false });
        }}
        azioni={[
          [
            {
              id: 'catalogo',
              Icona: LibraryBig,
              etichetta: t('catalogo'),
              spiegazione: t('spiegazioneCatalogo'),
              onScegli: apriCatalogo,
            },
          ],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        tipologia !== '' || cerca.trim() !== '' ? (
          <ElencoVuoto titolo={t('nessunaFiltro')} testo={t('cambiaFiltri')} />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazioneDocumenti className="w-20 shrink-0 md:w-24" />}
            titolo={t('nessuna')}
            testo={t('comeIniziare')}
            azione={
              <Pulsante variante="secondario" onClick={apriCatalogo}>
                <LibraryBig aria-hidden="true" className="size-4" />
                {t('sfogliaCatalogo')}
              </Pulsante>
            }
          />
        )
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('dellAzienda')}
          voci={voci}
          chiave={(p) => p.id}
          colonne={[
            {
              id: 'titolo',
              titolo: t('colonne.procedura'),
              cella: (p) => (
                <Link {...procedura(p)} className={classeApriInTabella}>
                  {p.titolo}
                </Link>
              ),
            },
            {
              id: 'sede',
              titolo: t('colonne.sede'),
              className: 'w-48',
              cella: (p) => nomeSede(p.sedeId),
            },
            {
              id: 'versione',
              titolo: t('colonne.versione'),
              className: 'w-72 tabular-nums',
              cella: versione,
            },
            {
              id: 'stato',
              titolo: t('colonne.stato'),
              className: 'w-52',
              cella: (p) => <Stato p={p} />,
            },
          ]}
          riga={(p) => (
            <ContenutoRiga
              nome={p.titolo}
              stato={<Stato p={p} />}
              dati={[nomeSede(p.sedeId), versione(p)]}
            />
          )}
          apri={(p, proprieta) => <Link {...procedura(p)} {...proprieta} />}
          onApri={(p) => {
            void navigate(procedura(p));
          }}
        />
      ) : null}
      {pannello === 'catalogo' ? (
        <CatalogoProcedure
          adozioni={adozioni}
          onAdotta={
            puoScrivere
              ? (m) => {
                  setPannello({ modello: m.codice });
                }
              : undefined
          }
          onChiudi={chiudi}
        />
      ) : pannello ? (
        <ModuloProcedura tenantId={tenantId} modelloIniziale={pannello.modello} onChiudi={chiudi} />
      ) : null}
    </ContenitorePagina>
  );
}
