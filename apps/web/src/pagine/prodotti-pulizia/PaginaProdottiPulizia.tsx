import type { ProdottoPulizia } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CircleCheck, CircleOff, FileText, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProdottiPulizia, useProdottiPulizia } from '../../api/prodotti-pulizia.js';
import { queryContesto } from '../../api/query.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { testoProdotto } from './DettaglioProdotto.js';
import { ModuloProdotto } from './ModuloProdotto.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/prodotti-pulizia');

/**
 * F-225: anagrafica dei detergenti e sanificanti dell'azienda. F-270: elenco con barra strumenti,
 * «Nuovo prodotto» e modifica nel pannello. Si apre dal piano pulizie.
 */
export function PaginaProdottiPulizia() {
  const { t } = useTranslation('prodottiPulizia');
  const { tenantId } = rotta.useParams();
  const prodotti = useQuery(queryProdottiPulizia(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const { modifica } = useProdottiPulizia(tenantId);
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const [aperto, setAperto] = useState<ProdottoPulizia | 'nuovo' | null>(null);
  const [salvato, setSalvato] = useState(false);
  const elenco = prodotti.data?.prodotti;
  const voci = elenco?.filter((p) =>
    contiene(cerca, [p.nome, t(`tipi.${p.tipo}`), p.dosaggio, p.note]),
  );
  const apri = (p: ProdottoPulizia | 'nuovo') => {
    setSalvato(false);
    setAperto(p);
  };
  const azioni = (p: ProdottoPulizia, forma: 'tabella' | 'righe'): Azione[] => [
    ...(gestione && forma === 'tabella'
      ? [
          {
            id: 'modifica',
            Icona: Pencil,
            etichetta: t('modificaBreve'),
            nome: t('modifica', { nome: p.nome }),
            onScegli: () => {
              apri(p);
            },
          },
        ]
      : []),
    ...(p.schedaFileId
      ? [
          {
            id: 'scheda',
            Icona: FileText,
            etichetta: t('apriScheda'),
            spiegazione: t('scheda'),
            file: sorgenteFile(tenantId, p.schedaFileId, t('apriScheda')),
          },
        ]
      : []),
    ...(gestione
      ? [
          {
            id: 'attivo',
            Icona: p.attivo ? CircleOff : CircleCheck,
            etichetta: p.attivo ? t('disattiva') : t('riattiva'),
            nome: t(p.attivo ? 'disattivaNome' : 'riattivaNome', { nome: p.nome }),
            spiegazione: t(p.attivo ? 'spiegazioneDisattiva' : 'spiegazioneRiattiva'),
            disattivata: modifica.isPending,
            onScegli: () => {
              setSalvato(false);
              modifica.mutate({ id: p.id, attivo: !p.attivo });
            },
          },
        ]
      : []),
  ];

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={
              <Link to="/t/$tenantId/impostazioni/piano-pulizie" params={{ tenantId }} />
            }
          />
        }
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci ? t('conteggio', { count: voci.length }) : null}
          </span>
        }
        azioni={
          gestione ? (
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
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {salvato ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {prodotti.error ? <AvvisoErrore errore={prodotti.error} /> : null}
      {modifica.error && !aperto ? <AvvisoErrore errore={modifica.error} /> : null}
      {prodotti.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        <ElencoVuoto
          titolo={elenco?.length === 0 ? t('nessuno') : t('nessunoConRicerca')}
          testo={elenco?.length === 0 ? t('vuoto') : t('cambiaRicerca')}
        />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(p) => p.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonne.prodotto'),
              cella: (p) => (
                <CellaNome
                  nome={p.attivo ? p.nome : `${p.nome} · ${t('disattivato')}`}
                  sotto={p.note}
                />
              ),
            },
            {
              id: 'tipo',
              titolo: t('tipo'),
              className: 'w-52',
              cella: (p) => <Badge tono="neutro">{t(`tipi.${p.tipo}`)}</Badge>,
            },
            {
              id: 'uso',
              titolo: t('colonne.uso'),
              cella: (p) => testoProdotto(t, p) || <CellaVuota />,
            },
          ]}
          riga={(p) => (
            <ContenutoRiga
              nome={p.attivo ? p.nome : `${p.nome} · ${t('disattivato')}`}
              dati={[t(`tipi.${p.tipo}`)]}
            >
              {testoProdotto(t, p) ? <span className="text-sm">{testoProdotto(t, p)}</span> : null}
              {p.note ? <span className="text-sm text-neutro-600">{p.note}</span> : null}
            </ContenutoRiga>
          )}
          apribile={() => gestione}
          apri={(p, proprieta) => (
            <button
              type="button"
              aria-label={t('modifica', { nome: p.nome })}
              onClick={() => {
                apri(p);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          azioni={(p, forma) =>
            azioni(p, forma).length > 0 ? (
              <AzioniRiga nome={p.nome} principali={azioni(p, forma)} />
            ) : null
          }
        />
      ) : null}
      {aperto ? (
        <ModuloProdotto
          tenantId={tenantId}
          prodotto={aperto === 'nuovo' ? undefined : aperto}
          onChiudi={() => {
            setAperto(null);
          }}
          onSalvato={() => {
            setAperto(null);
            setSalvato(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
