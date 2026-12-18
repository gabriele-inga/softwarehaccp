import { COLONNE_CSV_FORNITORI, modelloCsv, type Fornitore } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { BadgeCheck, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryFornitori, urlCsvFornitori } from '../../api/fornitori.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { useImportaEsporta } from '../../componenti/csv/ImportaEsporta.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { BadgeStatoQualifica } from '../qualifica-fornitori/comune.js';
import { ModuloFornitore } from './ModuloFornitore.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/fornitori');

/**
 * F-038: anagrafica semplice dei fornitori con ricerca per nome. F-270: elenco con barra strumenti,
 * «Nuovo fornitore» e modifica nel pannello, la qualifica (F-232) tra le azioni della barra.
 */
export function PaginaFornitori() {
  const { t } = useTranslation('fornitori');
  const { t: tq } = useTranslation('qualificaFornitori');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca: q, casella: tutti } = filtri;
  const fornitori = useQuery({
    ...queryFornitori(tenantId, { q: q.trim(), tutti }),
    placeholderData: keepPreviousData,
  });
  const contesto = useQuery(queryContesto(tenantId));
  const livello = contesto.data?.permessi.anagrafica.livello;
  const scrive = livello === 'scrittura' || livello === 'gestione';
  const [aperto, setAperto] = useState<Fornitore | 'nuovo' | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  // F-280: «Importa» (solo chi può creare fornitori) ed «Esporta», affiancati nella barra.
  const csv = useImportaEsporta({
    tenantId,
    esporta:
      livello === undefined || livello === 'nessuno'
        ? null
        : {
            nome: t('nomeCsv'),
            url: urlCsvFornitori(tenantId),
            spiegazione: t('spiegazioneCsv'),
          },
    importa: scrive
      ? {
          percorso: '/fornitori/importa',
          titolo: t('importa.titolo'),
          colonne: t('importa.colonne'),
          modello: modelloCsv(COLONNE_CSV_FORNITORI),
          fileModello: t('importa.fileModello'),
        }
      : null,
  });
  const voci = fornitori.data?.fornitori;
  const apri = (f: Fornitore | 'nuovo') => {
    setEsito(null);
    setAperto(f);
  };
  const nomeDi = (f: Fornitore) =>
    f.attivo ? f.ragioneSociale : `${f.ragioneSociale} · ${t('disattivato')}`;
  const scheda = (f: Fornitore) => ({
    to: '/t/$tenantId/fornitori/$fornitoreId' as const,
    params: { tenantId, fornitoreId: f.id },
  });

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
          scrive ? (
            <Pulsante
              onClick={() => {
                apri('nuovo');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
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
          <FiltroCasella
            etichetta={t('ancheDisattivati')}
            attivo={tutti}
            onCambia={(casella) => {
              filtri.cambia({ casella });
            }}
          />
        }
        filtriAttivi={tutti ? 1 : 0}
        azioni={[
          csv.azioni,
          [
            {
              // F-232: impostazioni della qualifica (facoltativa).
              id: 'qualifica',
              Icona: BadgeCheck,
              etichetta: tq('vediImpostazioni'),
              spiegazione: t('spiegazioneQualifica'),
              collegamento: (
                <Link to="/t/$tenantId/impostazioni/qualifica-fornitori" params={{ tenantId }} />
              ),
            },
          ],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {csv.esito}
      {fornitori.error ? <AvvisoErrore errore={fornitori.error} /> : null}
      {fornitori.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessuno')} testo={q.trim() ? t('cambiaRicerca') : t('vuoto')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(f) => f.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonne.fornitore'),
              cella: (f) => (
                <>
                  <Link
                    {...scheda(f)}
                    aria-label={tq('apriScheda', { nome: f.ragioneSociale })}
                    className={classeApriInTabella}
                  >
                    {nomeDi(f)}
                  </Link>
                  {f.partitaIva ? (
                    <span className="block text-neutro-600 tabular-nums">
                      {t('pivaBreve', { piva: f.partitaIva })}
                    </span>
                  ) : null}
                </>
              ),
            },
            {
              id: 'categorie',
              titolo: t('colonne.categorie'),
              cella: (f) => (f.categorie.length > 0 ? f.categorie.join(', ') : <CellaVuota />),
            },
            {
              id: 'contatti',
              titolo: t('colonne.contatti'),
              cella: (f) => {
                const { referente, telefono, email } = f.contatti;
                if (!referente && !telefono && !email) return <CellaVuota />;
                return (
                  <>
                    {referente ? <span className="block">{referente}</span> : null}
                    <span className="block [overflow-wrap:anywhere] text-neutro-600">
                      {[telefono, email].filter(Boolean).join(' · ')}
                    </span>
                  </>
                );
              },
            },
            {
              id: 'note',
              titolo: t('colonne.note'),
              cella: (f) =>
                f.note ? <span className="line-clamp-2">{f.note}</span> : <CellaVuota />,
            },
            {
              id: 'qualifica',
              titolo: t('colonne.qualifica'),
              className: 'w-44',
              cella: (f) =>
                f.statoQualifica ? (
                  <BadgeStatoQualifica stato={f.statoQualifica} />
                ) : (
                  <CellaVuota />
                ),
            },
          ]}
          riga={(f) => (
            <ContenutoRiga
              nome={nomeDi(f)}
              stato={f.statoQualifica ? <BadgeStatoQualifica stato={f.statoQualifica} /> : null}
              dati={f.categorie}
            >
              {f.partitaIva ? (
                <span className="text-sm text-neutro-600">
                  {t('pivaBreve', { piva: f.partitaIva })}
                </span>
              ) : null}
              {[f.contatti.referente, f.contatti.telefono, f.contatti.email].some(Boolean) ? (
                <span className="text-sm [overflow-wrap:anywhere]">
                  {[f.contatti.referente, f.contatti.telefono, f.contatti.email]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              ) : null}
            </ContenutoRiga>
          )}
          apri={(f, proprieta) => (
            <Link
              {...scheda(f)}
              aria-label={tq('apriScheda', { nome: f.ragioneSociale })}
              {...proprieta}
            />
          )}
          onApri={(f) => {
            void navigate(scheda(f));
          }}
          azioni={
            scrive
              ? (f) => (
                  <AzioniRiga
                    nome={f.ragioneSociale}
                    principali={[
                      {
                        id: 'modifica',
                        Icona: Pencil,
                        etichetta: t('modificaBreve'),
                        nome: t('modifica', { nome: f.ragioneSociale }),
                        spiegazione: t('spiegazioneModifica'),
                        onScegli: () => {
                          apri(f);
                        },
                      },
                    ]}
                  />
                )
              : undefined
          }
        />
      ) : null}
      {aperto ? (
        <ModuloFornitore
          tenantId={tenantId}
          iniziale={aperto === 'nuovo' ? undefined : aperto}
          onChiudi={() => {
            setAperto(null);
          }}
          onSalvato={(f) => {
            setAperto(null);
            setEsito(t('salvato', { nome: f.ragioneSociale }));
          }}
        />
      ) : null}
      {csv.pannello}
    </ContenitorePagina>
  );
}
