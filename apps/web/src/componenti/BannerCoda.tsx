import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { coda, sincronizza } from '../offline/coda.js';

/** Intervallo dei tentativi automatici mentre la coda non è vuota (parametro tecnico). */
const RIPROVA_MS = 30_000;

/**
 * F-037: banner con il numero delle registrazioni salvate sul dispositivo; invio automatico al
 * ritorno della rete, all'apertura e periodico, oppure con "Invia ora".
 */
export function BannerCoda() {
  const { t } = useTranslation('coda');
  const queryClient = useQueryClient();
  const voci = useSyncExternalStore(coda.iscrivi, coda.voci);
  const [invio, setInvio] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const inAttesa = voci.filter((v) => v.errore === null).length;
  const conErrore = voci.length - inAttesa;

  useEffect(() => {
    const invia = async () => {
      setInvio(true);
      try {
        const { inviate } = await sincronizza();
        if (inviate > 0) await queryClient.invalidateQueries({ queryKey: ['t'] });
      } finally {
        setInvio(false);
      }
    };
    const suOnline = () => {
      setOnline(true);
      void invia();
    };
    const suOffline = () => {
      setOnline(false);
    };
    window.addEventListener('online', suOnline);
    window.addEventListener('offline', suOffline);
    void coda.carica().then(() => {
      if (coda.voci().length > 0 && navigator.onLine) void invia();
    });
    const timer = window.setInterval(() => {
      if (coda.voci().some((v) => v.errore === null) && navigator.onLine) void invia();
    }, RIPROVA_MS);
    return () => {
      window.removeEventListener('online', suOnline);
      window.removeEventListener('offline', suOffline);
      window.clearInterval(timer);
    };
  }, [queryClient]);

  if (voci.length === 0) return null;
  return (
    <div
      role="status"
      className="mb-4 flex flex-col gap-2 rounded-md bg-stato-attenzione-sfondo px-3 py-3 text-stato-attenzione sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="flex flex-col">
        {inAttesa > 0 ? (
          <span className="font-medium">{t('inAttesa', { count: inAttesa })}</span>
        ) : null}
        {conErrore > 0 ? <span>{t('conErrore', { count: conErrore })}</span> : null}
        {!online ? <span className="text-sm">{t('senzaRete')}</span> : null}
      </span>
      {inAttesa > 0 ? (
        <button
          type="button"
          className="min-h-tocco self-start font-medium underline"
          disabled={invio || !online}
          onClick={() => {
            setInvio(true);
            void sincronizza()
              .then(({ inviate }) =>
                inviate > 0 ? queryClient.invalidateQueries({ queryKey: ['t'] }) : undefined,
              )
              .finally(() => {
                setInvio(false);
              });
          }}
        >
          {invio ? t('invio') : t('inviaOra')}
        </button>
      ) : null}
    </div>
  );
}
