import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { querySessione, queryContesto } from '../api/query.js';
import { queryPacchettoOffline } from '../api/registrazioni.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { coda, diUtente, sincronizza } from '../offline/coda.js';

/** Intervallo dei tentativi automatici mentre la coda non è vuota (parametro tecnico). */
const RIPROVA_MS = 30_000;

/** F-095: tiene sul dispositivo i dati per compilare i punti della sede corrente. */
function PreparaOffline({ tenantId }: { tenantId: string }) {
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const registra = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  useQuery({
    ...queryPacchettoOffline(tenantId, sede?.id ?? ''),
    enabled: registra && sede !== undefined,
  });
  return null;
}

/** Invio della coda dell'utente corrente; aggiorna le letture se qualcosa è stato salvato. */
export function useInviaCoda() {
  const queryClient = useQueryClient();
  const sessione = useQuery(querySessione);
  const utenteId = sessione.data?.utente.id ?? null;
  const [invio, setInvio] = useState(false);
  const invia = async () => {
    if (!utenteId) return;
    setInvio(true);
    try {
      const { inviate } = await sincronizza(utenteId);
      if (inviate > 0) await queryClient.invalidateQueries({ queryKey: ['t'] });
    } finally {
      setInvio(false);
    }
  };
  return { utenteId, invio, invia };
}

/**
 * F-037/F-095: banner con il numero delle registrazioni salvate sul dispositivo; invio automatico
 * al ritorno della rete, all'apertura e periodico, oppure con "Invia ora". Si inviano solo quelle
 * dell'utente della sessione: quelle di altri utenti restano finché non accedono di nuovo.
 */
export function BannerCoda({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('coda');
  const tutte = useSyncExternalStore(coda.iscrivi, coda.voci);
  const { utenteId, invio, invia } = useInviaCoda();
  const [online, setOnline] = useState(() => navigator.onLine);
  const mie = utenteId ? tutte.filter((v) => diUtente(v, utenteId)) : [];
  const inAttesa = mie.filter((v) => v.errore === null).length;
  const conErrore = mie.length - inAttesa;
  const altrui = utenteId ? tutte.length - mie.length : 0;

  useEffect(() => {
    if (!utenteId) return;
    const prova = () => {
      if (navigator.onLine && coda.voci().some((v) => v.errore === null && diUtente(v, utenteId)))
        void invia();
    };
    const suOnline = () => {
      setOnline(true);
      prova();
    };
    const suOffline = () => {
      setOnline(false);
    };
    window.addEventListener('online', suOnline);
    window.addEventListener('offline', suOffline);
    void coda.carica().then(prova);
    const timer = window.setInterval(prova, RIPROVA_MS);
    return () => {
      window.removeEventListener('online', suOnline);
      window.removeEventListener('offline', suOffline);
      window.clearInterval(timer);
    };
    // `invia` cambia a ogni render: conta solo l'utente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utenteId]);

  return (
    <>
      <PreparaOffline tenantId={tenantId} />
      {mie.length + altrui > 0 ? (
        <div
          role="status"
          className="mb-4 flex flex-col gap-2 rounded-md bg-stato-attenzione-sfondo px-3 py-3 text-stato-attenzione sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex flex-col">
            {inAttesa > 0 ? (
              <span className="font-medium">{t('inAttesa', { count: inAttesa })}</span>
            ) : null}
            {conErrore > 0 ? <span>{t('conErrore', { count: conErrore })}</span> : null}
            {altrui > 0 ? <span>{t('altrui', { count: altrui })}</span> : null}
            {!online ? <span className="text-sm">{t('senzaRete')}</span> : null}
          </span>
          <span className="flex flex-wrap gap-x-4">
            {inAttesa > 0 ? (
              <button
                type="button"
                className="min-h-tocco font-medium underline"
                disabled={invio || !online}
                onClick={() => {
                  void invia();
                }}
              >
                {invio ? t('invio') : t('inviaOra')}
              </button>
            ) : null}
            <Link
              to="/t/$tenantId/sincronizzazione"
              params={{ tenantId }}
              className="flex min-h-tocco items-center underline"
            >
              {t('dettagli')}
            </Link>
          </span>
        </div>
      ) : null}
    </>
  );
}
