import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../api/query.js';
import { queryPacchettoOffline } from '../api/registrazioni.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { useInviaCoda } from '../componenti/BannerCoda.js';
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
    <section
      className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4"
      aria-labelledby="dispositivo"
    >
      <h2 id="dispositivo" className="text-titolo-sezione">
        {t('datiDispositivo')}
      </h2>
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
      {p?.daCopia ? <p className="text-sm text-neutro-600">{t('pacchettoCopia')}</p> : null}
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
    </section>
  );
}

function Voce({ v, onRiprova }: { v: VoceCoda; onRiprova: () => void }) {
  const { t } = useTranslation('coda');
  return (
    <li className="flex flex-col gap-1 rounded-lg bg-superficie shadow-scheda p-4">
      <span className="font-medium">{v.nome || t('senzaNome')}</span>
      <span className="text-sm text-neutro-600">
        {t('registrataIl', { quando: quando(v.corpo.eseguitaIl) })}
      </span>
      {v.errore ? (
        <>
          <span className="text-tono-critico">
            {t('rifiutata', { messaggio: v.errore.messaggio })}
          </span>
          <span className="flex flex-wrap gap-3">
            <Pulsante type="button" variante="secondario" onClick={onRiprova}>
              {t('riprova')}
            </Pulsante>
            <Pulsante
              type="button"
              variante="secondario"
              onClick={() => {
                if (window.confirm(t('confermaElimina'))) void coda.elimina(v.id);
              }}
            >
              {t('elimina')}
            </Pulsante>
          </span>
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      <DatiSulDispositivo tenantId={tenantId} />
      <section className="flex flex-col gap-2" aria-labelledby="in-coda">
        <h2 id="in-coda" className="text-titolo-sezione">
          {t('registrazioni')}
        </h2>
        {mie.length === 0 ? <p>{t('nessuna')}</p> : null}
        {inAttesa ? (
          <Pulsante
            type="button"
            className="self-start"
            disabled={invio}
            onClick={() => {
              void invia();
            }}
          >
            {invio ? t('invio') : t('inviaOra')}
          </Pulsante>
        ) : null}
        <ul className="flex flex-col gap-2">
          {mie.map((v) => (
            <Voce
              key={v.id}
              v={v}
              onRiprova={() => {
                void coda.riprova(v.id).then(invia);
              }}
            />
          ))}
        </ul>
        {altrui > 0 ? (
          <Avviso tono="attenzione">
            <p>{t('altruiSpiegazione', { count: altrui })}</p>
          </Avviso>
        ) : null}
      </section>
    </ContenitorePagina>
  );
}
