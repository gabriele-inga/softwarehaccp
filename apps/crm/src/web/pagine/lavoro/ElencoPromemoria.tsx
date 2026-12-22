import {
  Avviso,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Segmenti,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { queryPromemoria } from '../../api/lavoro.js';
import { queryOperatori } from '../../api/query.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { CampoScelta } from '../../componenti/Modulo.js';
import { lavoro } from '../../i18n/lavoro.js';
import { perGruppo, type FiltriPagina } from './filtri-promemoria.js';
import {
  AttesaPromemoria,
  ModuloDelPromemoria,
  RigaPromemoria,
  type PromemoriaAperto,
} from './Promemoria.js';

const t = lavoro.promemoria;

/** I promemoria di tutte le aziende: da fare, divisi per urgenza, oppure fatti da poco. */
export function ElencoPromemoria({
  filtri: { vista, chi },
  onFiltri,
}: {
  filtri: FiltriPagina;
  onFiltri: (filtri: FiltriPagina) => void;
}) {
  const elenco = useQuery(queryPromemoria({ vista, assegnatarioId: chi }));
  const operatori = useQuery(queryOperatori).data?.operatori;
  const [aperto, setAperto] = useState<PromemoriaAperto | null>(null);
  const dati = elenco.data;
  const vuoto = dati?.promemoria.length === 0;
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t.titolo} sottotitolo={t.sottotitolo} />
      <Scheda className="gap-3 md:flex-row md:items-end md:justify-between">
        <Segmenti<'aperti' | 'fatti'>
          etichetta={t.vista}
          opzioni={[
            { valore: 'aperti', etichetta: t.viste.aperti },
            { valore: 'fatti', etichetta: t.viste.fatti },
          ]}
          valore={vista ?? 'aperti'}
          onCambia={(v) => {
            onFiltri({ ...(chi ? { chi } : {}), ...(v === 'fatti' ? { vista: v } : {}) });
          }}
        />
        {/* Senza l'elenco degli operatori il filtro non c'è: il resto funziona. */}
        {operatori ? (
          <CampoScelta
            etichetta={t.diChi}
            className="md:w-56"
            value={operatori.some((o) => o.id === chi) ? chi : ''}
            onChange={(e) => {
              const scelto = e.target.value;
              onFiltri({ ...(vista ? { vista } : {}), ...(scelto ? { chi: scelto } : {}) });
            }}
          >
            <option value="">{t.tutti}</option>
            {operatori.map((o) => (
              <option key={o.id} value={o.id}>
                {o.attivo ? o.nome : lavoro.comune.nonAttivo(o.nome)}
              </option>
            ))}
          </CampoScelta>
        ) : null}
      </Scheda>
      {elenco.error ? (
        <ErroreConRiprova
          errore={elenco.error}
          inCorso={elenco.isFetching}
          onRiprova={() => {
            void elenco.refetch();
          }}
        />
      ) : null}
      {dati?.altri ? (
        <Avviso tono="info">
          <p>{t.tagliato}</p>
        </Avviso>
      ) : null}
      <div className="flex flex-col gap-4">
        {dati === undefined ? (
          elenco.error ? null : (
            <Scheda>
              <AttesaPromemoria />
            </Scheda>
          )
        ) : vuoto ? (
          <Scheda className="items-start gap-3">
            {vista === 'fatti' ? (
              <p className="text-sm text-neutro-600">{t.vuotoFatti}</p>
            ) : (
              <>
                <h2 className="text-titolo-sezione">{t.vuoto.titolo}</h2>
                <p className="text-sm text-neutro-600">{t.vuoto.testo}</p>
                <Pulsante asChild variante="secondario">
                  <Link to="/">{t.vuoto.vai}</Link>
                </Pulsante>
              </>
            )}
          </Scheda>
        ) : (
          (vista === 'fatti'
            ? [{ titolo: t.fattiElenco, voci: dati.promemoria }]
            : perGruppo(dati.promemoria, dati.oggi).map(({ gruppo, voci }) => ({
                titolo: t.gruppi[gruppo],
                voci,
              }))
          ).map(({ titolo, voci }) => (
            <Scheda key={titolo} className="gap-3">
              <h2 className="text-titolo-sezione">{titolo}</h2>
              <ElencoRighe aria-label={titolo} className="border-t border-bordo">
                {voci.map((p) => (
                  <RigaPromemoria
                    key={p.id}
                    promemoria={p}
                    oggi={dati.oggi}
                    conAzienda
                    onApri={setAperto}
                  />
                ))}
              </ElencoRighe>
            </Scheda>
          ))
        )}
      </div>
      {aperto ? (
        <ModuloDelPromemoria
          aperto={aperto}
          elenco={dati?.promemoria}
          onChiudi={() => {
            setAperto(null);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
