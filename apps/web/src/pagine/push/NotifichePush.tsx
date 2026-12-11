import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPush, useIscrizionePush } from '../../api/push.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  base64urlInByte,
  descriviDispositivo,
  registrazioneServiceWorker,
  supportoPush,
} from './push-browser.js';

const data = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', dateStyle: 'short' });

/**
 * F-094 (corsia B): iscrizione di questo browser alle notifiche Web Push e dispositivi iscritti.
 * Le notifiche arrivano per gli eventi che l'azienda invia anche come «Notifica push» (regole
 * di notifica, piano con la funzione `notifiche_push`) e che l'utente non ha spento.
 */
export function NotifichePush() {
  const { t } = useTranslation('notifichePush');
  const stato = useQuery(queryPush);
  const { iscrivi, disiscrivi } = useIscrizionePush();
  const [supporto] = useState(() => supportoPush(window));
  const [registrazione, setRegistrazione] = useState<ServiceWorkerRegistration | null>();
  const [corrente, setCorrente] = useState<string | null>(null);
  const [permesso, setPermesso] = useState(() =>
    'Notification' in window ? Notification.permission : 'default',
  );
  const [errore, setErrore] = useState<string | null>(null);
  const [inCorso, setInCorso] = useState(false);

  useEffect(() => {
    if (supporto !== 'si') return;
    let attivo = true;
    void (async () => {
      const r = await registrazioneServiceWorker();
      const sub = r ? await r.pushManager.getSubscription() : null;
      if (!attivo) return;
      setRegistrazione(r);
      setCorrente(sub?.endpoint ?? null);
    })();
    return () => {
      attivo = false;
    };
  }, [supporto]);

  const chiave = stato.data?.chiavePubblica ?? null;
  const dispositivi = stato.data?.dispositivi ?? [];
  const iscrittoQui = corrente !== null && dispositivi.some((d) => d.endpoint === corrente);

  async function attiva() {
    if (!registrazione || !chiave) return;
    setErrore(null);
    setInCorso(true);
    try {
      const p = await Notification.requestPermission();
      setPermesso(p);
      if (p !== 'granted') return;
      const chiaveByte = base64urlInByte(chiave);
      let sub = await registrazione.pushManager.getSubscription();
      // Un'iscrizione fatta con un'altra chiave VAPID (server rigenerato) non riceverebbe nulla.
      const vecchia = sub?.options.applicationServerKey;
      if (sub && vecchia && !stessiByte(new Uint8Array(vecchia), chiaveByte)) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await registrazione.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: chiaveByte,
      });
      const json = sub.toJSON();
      await iscrivi.mutateAsync({
        endpoint: sub.endpoint,
        keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
        dispositivo: descriviDispositivo(navigator.userAgent) || undefined,
      });
      setCorrente(sub.endpoint);
    } catch (e) {
      if (!iscrivi.isError) setErrore(e instanceof Error ? e.message : String(e));
    } finally {
      setInCorso(false);
    }
  }

  async function disattivaQui() {
    if (!registrazione || !corrente) return;
    setErrore(null);
    setInCorso(true);
    try {
      const sub = await registrazione.pushManager.getSubscription();
      await sub?.unsubscribe();
      await disiscrivi.mutateAsync(corrente);
      setCorrente(null);
    } catch (e) {
      if (!disiscrivi.isError) setErrore(e instanceof Error ? e.message : String(e));
    } finally {
      setInCorso(false);
    }
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="titolo-notifiche-push">
      <h2 id="titolo-notifiche-push" className="text-lg font-semibold">
        {t('titolo')}
      </h2>
      <p className="text-sm text-neutro-700">{t('spiegazione')}</p>
      {stato.error ? <AvvisoErrore errore={stato.error} /> : null}
      {stato.data && !chiave ? (
        <p>{t('nonConfigurate')}</p>
      ) : supporto === 'installa_ios' ? (
        <p>{t('installaIos')}</p>
      ) : supporto === 'no' || registrazione === null ? (
        <p>{t('nonDisponibile')}</p>
      ) : permesso === 'denied' ? (
        <p>{t('bloccate')}</p>
      ) : stato.data && registrazione ? (
        iscrittoQui ? (
          <div className="flex flex-col gap-2">
            <p>{t('attiveQui')}</p>
            <Pulsante variante="secondario" disabled={inCorso} onClick={() => void disattivaQui()}>
              {t('disattivaQui')}
            </Pulsante>
          </div>
        ) : (
          <Pulsante disabled={inCorso} onClick={() => void attiva()}>
            {inCorso ? t('attivazione') : t('attivaQui')}
          </Pulsante>
        )
      ) : null}
      {iscrivi.error ? <AvvisoErrore errore={iscrivi.error} /> : null}
      {disiscrivi.error ? <AvvisoErrore errore={disiscrivi.error} /> : null}
      {errore ? <p role="alert">{t('erroreBrowser', { dettaglio: errore })}</p> : null}
      {dispositivi.length > 0 ? (
        <>
          <h3 className="font-medium">{t('dispositivi')}</h3>
          <ul className="flex flex-col gap-2">
            {dispositivi.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-neutro-100 p-3"
              >
                <span className="flex flex-col">
                  <span className="font-medium">
                    {d.dispositivo || t('dispositivoSenzaNome')}
                    {d.endpoint === corrente ? ` (${t('questo')})` : ''}
                  </span>
                  <span className="text-sm text-neutro-700">
                    {d.ultimoInvioIl
                      ? t('ultimoInvio', { data: data(d.ultimoInvioIl) })
                      : t('attivatoIl', { data: data(d.creataIl) })}
                  </span>
                </span>
                <Pulsante
                  variante="fantasma"
                  disabled={disiscrivi.isPending}
                  onClick={() => {
                    if (d.endpoint === corrente) void disattivaQui();
                    else disiscrivi.mutate(d.endpoint);
                  }}
                >
                  {t('rimuovi')}
                </Pulsante>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function stessiByte(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}
