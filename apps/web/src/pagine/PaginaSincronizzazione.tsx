import { Avviso, ContenitorePagina, ElencoRighe, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { CloudUpload, Smartphone } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../api/query.js';
import { queryPacchettoOffline } from '../api/registrazioni.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { useInviaCoda } from '../componenti/BannerCoda.js';
import { SchedaElenco } from '../componenti/SchedaElenco.js';
import { coda, diUtente, type VoceCoda } from '../offline/coda.js';

const rotta = getRouteApi('/t/$tenantId/sincronizzazione');
const quando = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

function DatiSulDispositivo({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('coda');
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const registra = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  const pacchetto = useQuery({
    ...queryPacchettoOffline(tenantId, sede?.id ?? ''),
    enabled: registra && sede !== undefined,
  });
  if (!registra || !sede) return null;
  const p = pacchetto.data;
  return (
    <SchedaElenco titolo={t('datiDispositivo')} Icona={Smartphone} inAttesa={false}>
      <div className="flex flex-col gap-2 p-4 text-sm">
        {p ? (
          <p>
            {t('pacchetto', {
              count: p.compilazioni.length,
              sede: sede.nome,
              quando: quando(p.salvatoIl),
              versione: p.versione.slice(0, 8),
            })}
          </p>
        ) : pacchetto.error ? (
          <p>{t('pacchettoAssente')}</p>
        ) : (
          <p>{t('caricamento')}</p>
        )}
        {p?.daCopia ? <p className="text-neutro-600">{t('pacchettoCopia')}</p> : null}
        <Pulsante
          type="button"
          variante="secondario"
          className="self-start"
          disabled={pacchetto.isFetching}
          onClick={() => {
            void pacchetto.refetch();
          }}
        >
          {t('aggiornaDati')}
        </Pulsante>
      </div>
    </SchedaElenco>
  );
}

/**
 * Una registrazione ancora sul dispositivo. F-270: l'eliminazione si conferma qui, sotto la voce:
 * la pagina funziona senza rete e sta nel blocco iniziale, quindi niente pannello.
 */
function Voce({ v, onRiprova }: { v: VoceCoda; onRiprova: () => void }) {
  const { t } = useTranslation('coda');
  const id = useId();
  const [chiede, setChiede] = useState(false);
  return (
    <li className="flex flex-col gap-1.5 px-4 py-3">
      <span className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="font-semibold">{v.nome || t('senzaNome')}</span>
        <span className="text-sm text-neutro-600 tabular-nums">
          {t('registrataIl', { quando: quando(v.corpo.eseguitaIl) })}
        </span>
      </span>
      {v.errore ? (
        <>
          <span className="text-tono-critico">
            {v.errore.codice === 'NON_TROVATO'
              ? t('rifiutataNonTrovata')
              : v.errore.codice === 'PERMESSO_NEGATO'
                ? t('rifiutataPermesso')
                : t('rifiutata', { messaggio: v.errore.messaggio })}
          </span>
          <span className="flex flex-wrap gap-2">
            <Pulsante type="button" variante="secondario" onClick={onRiprova}>
              {t('riprova')}
            </Pulsante>
            <Pulsante
              type="button"
              variante="fantasma"
              aria-expanded={chiede}
              aria-controls={chiede ? id : undefined}
              onClick={() => {
                setChiede((c) => !c);
              }}
            >
              {t('elimina')}
            </Pulsante>
          </span>
          {chiede ? (
            <div id={id}>
              <Avviso tono="attenzione" role="alert">
                <p>{t('confermaElimina')}</p>
                <span className="mt-2 flex flex-wrap gap-2">
                  <Pulsante
                    type="button"
                    variante="critico"
                    onClick={() => {
                      void coda.elimina(v.id);
                    }}
                  >
                    {t('eliminaSi')}
                  </Pulsante>
                  <Pulsante
                    type="button"
                    variante="secondario"
                    onClick={() => {
                      setChiede(false);
                    }}
                  >
                    {t('eliminaNo')}
                  </Pulsante>
                </span>
              </Avviso>
            </div>
          ) : null}
        </>
      ) : (
        <span className="text-tono-attenzione">{t('inAttesaVoce')}</span>
      )}
    </li>
  );
}

/**
 * F-095: stato della sincronizzazione: dati salvati sul dispositivo per compilare senza rete e
 * registrazioni ancora da inviare, con l'errore per ciascuna, nuovo tentativo ed eliminazione.
 * F-270: le registrazioni a sinistra, i dati del dispositivo a destra.
 */
export function PaginaSincronizzazione() {
  const { t } = useTranslation('coda');
  const { tenantId } = rotta.useParams();
  const tutte = useSyncExternalStore(coda.iscrivi, coda.voci);
  const { utenteId, invio, invia } = useInviaCoda();
  const mie = utenteId ? tutte.filter((v) => diUtente(v, utenteId)) : [];
  const altrui = utenteId ? tutte.length - mie.length : 0;
  const inAttesa = mie.some((v) => v.errore === null);
  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <SchedaElenco
            titolo={t('registrazioni')}
            Icona={CloudUpload}
            conteggio={mie.length}
            inAttesa={false}
            collegamento={
              inAttesa ? (
                <Pulsante
                  type="button"
                  disabled={invio}
                  onClick={() => {
                    void invia();
                  }}
                >
                  {invio ? t('invio') : t('inviaOra')}
                </Pulsante>
              ) : null
            }
          >
            {mie.length === 0 ? (
              <p className="p-4 text-sm text-neutro-600">{t('nessuna')}</p>
            ) : (
              <ElencoRighe className="divide-primario/10">
                {mie.map((v) => (
                  <Voce
                    key={v.id}
                    v={v}
                    onRiprova={() => {
                      void coda.riprova(v.id).then(invia);
                    }}
                  />
                ))}
              </ElencoRighe>
            )}
          </SchedaElenco>
          {altrui > 0 ? (
            <Avviso tono="attenzione">
              <p>{t('altruiSpiegazione', { count: altrui })}</p>
            </Avviso>
          ) : null}
        </div>
        <DatiSulDispositivo tenantId={tenantId} />
      </div>
    </ContenitorePagina>
  );
}
