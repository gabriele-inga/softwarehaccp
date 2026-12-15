import type { ModelloDocumento } from '@haccp/shared';
import {
  Badge,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Copy, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryModelliDocumento, useModelliDocumento } from '../../api/modelli-documento.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { AttesaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/documenti/modelli');

/** Un gruppo di modelli (dell'azienda o di esempio) in una scheda con il suo titolo. */
function Gruppo({
  id,
  tenantId,
  titolo,
  descrizione,
  modelli,
  vuoto,
  azione,
}: {
  id: string;
  tenantId: string;
  titolo: string;
  descrizione?: string;
  modelli: readonly ModelloDocumento[];
  vuoto: string;
  azione?: (m: ModelloDocumento) => ReactNode;
}) {
  const { t } = useTranslation('modelliDocumento');
  return (
    <section aria-labelledby={id} className="min-w-0">
      <Scheda spaziatura="nessuno" className="overflow-hidden">
        <IntestazioneScheda
          titolo={<span id={id}>{titolo}</span>}
          descrizione={descrizione}
          className="px-4 pt-4"
        />
        {modelli.length === 0 ? <p className="px-4 pb-4 text-neutro-600">{vuoto}</p> : null}
        {modelli.length > 0 ? (
          <ElencoRighe aria-labelledby={id}>
            {modelli.map((m) => (
              <li key={m.id} className="flex items-center gap-3 pr-4 hover:bg-superficie-tenue/70">
                <Link
                  to="/t/$tenantId/documenti/modelli/$modelloId"
                  params={{ tenantId, modelloId: m.id }}
                  aria-label={t('apriDi', { titolo: m.titolo })}
                  className="flex min-h-tocco min-w-0 flex-1 flex-col justify-center gap-0.5 py-2.5 pl-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento"
                >
                  <span className="flex flex-wrap items-center gap-2 font-semibold text-accento">
                    {m.titolo}
                    {m.attivo ? null : <Badge>{t('disattivato')}</Badge>}
                  </span>
                  {m.descrizione ? (
                    <span className="text-sm text-neutro-600">{m.descrizione}</span>
                  ) : null}
                </Link>
                {azione?.(m)}
              </li>
            ))}
          </ElencoRighe>
        ) : null}
      </Scheda>
    </section>
  );
}

/**
 * F-164: modelli di documento della piattaforma (esempi) e dell'azienda. F-270: i due gruppi
 * affiancati su desktop, ricerca e filtro nella barra; «Nuovo modello» apre il pannello laterale.
 */
export function PaginaModelliDocumento() {
  const { t } = useTranslation('modelliDocumento');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const contesto = useQuery(queryContesto(tenantId));
  const [tutti, setTutti] = useState(false);
  const modelli = useQuery(queryModelliDocumento(tenantId, tutti));
  const op = useModelliDocumento(tenantId);
  const [nuovo, setNuovo] = useState(false);
  const [titolo, setTitolo] = useState('');
  const [tentato, setTentato] = useState(false);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.documenti.livello ?? 'nessuno',
  );
  const apri = (m: ModelloDocumento) =>
    void navigate({
      to: '/t/$tenantId/documenti/modelli/$modelloId',
      params: { tenantId, modelloId: m.id },
    });
  function crea() {
    setTentato(true);
    if (!titolo.trim()) return;
    op.crea.mutate(
      { titolo: titolo.trim(), sezioni: [{ titolo: t('sezioneNuova'), campi: [] }] },
      { onSuccess: apri },
    );
  }
  const trovati = (modelli.data?.modelli ?? []).filter((m) =>
    contiene(filtri.cerca, [m.titolo, m.descrizione]),
  );
  const piattaforma = trovati.filter((m) => m.origine === 'piattaforma');
  const azienda = trovati.filter((m) => m.origine === 'azienda');
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {modelli.data ? t('conteggio', { count: trovati.length }) : null}
          </span>
        }
        azioni={
          scrive ? (
            <Pulsante
              onClick={() => {
                setTitolo('');
                setTentato(false);
                setNuovo(true);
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
          <FiltroCasella etichetta={t('mostraDisattivati')} attivo={tutti} onCambia={setTutti} />
        }
        filtriAttivi={tutti ? 1 : 0}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {modelli.error ? <AvvisoErrore errore={modelli.error} /> : null}
      {op.copia.error ? <AvvisoErrore errore={op.copia.error} /> : null}
      {modelli.isPending ? <AttesaElenco /> : null}
      {modelli.data ? (
        <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
          <Gruppo
            id="modelli-azienda"
            tenantId={tenantId}
            titolo={t('azienda')}
            modelli={azienda}
            vuoto={filtri.cerca ? t('nessunoConRicerca') : t('nessuno')}
          />
          <Gruppo
            id="modelli-piattaforma"
            tenantId={tenantId}
            titolo={t('piattaforma')}
            descrizione={t('avvisoEsempi')}
            modelli={piattaforma}
            vuoto={t('nessunoConRicerca')}
            azione={(m) =>
              scrive ? (
                <Pulsante
                  variante="secondario"
                  className="shrink-0"
                  disabled={op.copia.isPending}
                  aria-label={t('usaComeBaseDi', { titolo: m.titolo })}
                  onClick={() => {
                    op.copia.mutate(m.id, { onSuccess: apri });
                  }}
                >
                  <Copy aria-hidden="true" className="size-4 max-sm:hidden" />
                  {t('usaComeBase')}
                </Pulsante>
              ) : null
            }
          />
        </div>
      ) : null}
      {nuovo ? (
        <PannelloModulo
          titolo={t('nuovo')}
          onChiudi={() => {
            setNuovo(false);
          }}
          onInvia={crea}
          azione={t('crea')}
          azioneInCorso={t('salvataggio')}
          inCorso={op.crea.isPending}
          avviso={op.crea.error ? <AvvisoErrore errore={op.crea.error} /> : null}
        >
          <Campo
            etichetta={t('nuovoTitolo')}
            value={titolo}
            maxLength={200}
            errori={tentato && !titolo.trim() ? [t('titoloObbligatorio')] : undefined}
            onChange={(e) => {
              setTitolo(e.target.value);
            }}
          />
          <p className="text-sm text-neutro-600">{t('dopoCreazione')}</p>
        </PannelloModulo>
      ) : null}
    </ContenitorePagina>
  );
}
