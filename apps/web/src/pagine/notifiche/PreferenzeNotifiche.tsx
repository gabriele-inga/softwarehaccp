import {
  CANALI_PREFERENZA,
  EVENTI_NOTIFICA,
  schemaPreferenzeNotifiche,
  type PreferenzeNotifiche as Preferenze,
} from '@haccp/shared';
import { classiControllo } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const CHIAVE = ['me', 'preferenze-notifiche'] as const;
const ORE = Array.from({ length: 24 }, (_, i) => i);

function Modulo({ iniziali }: { iniziali: Preferenze }) {
  const { t } = useTranslation('preferenzeNotifiche');
  const { t: tR } = useTranslation('regoleNotifica');
  const queryClient = useQueryClient();
  const [digest, setDigest] = useState(iniziali.digest);
  const [spente, setSpente] = useState(
    new Set(iniziali.spente.map((s) => `${s.evento}|${s.canale}`)),
  );
  const salva = useMutation({
    mutationFn: (d: Preferenze) =>
      api.put('/me/preferenze-notifiche', d, schemaPreferenzeNotifiche),
    onSuccess: (d) => {
      queryClient.setQueryData(CHIAVE, d);
    },
  });
  function invia(e: FormEvent) {
    e.preventDefault();
    salva.mutate({
      digest,
      spente: [...spente].map((k) => {
        const [evento, canale] = k.split('|');
        return { evento, canale } as Preferenze['spente'][number];
      }),
    });
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3">
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={digest.attivo}
          onChange={(e) => {
            setDigest((d) => ({ ...d, attivo: e.target.checked }));
          }}
        />
        <span>{t('digestAttivo')}</span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('oraDigest')}</span>
        <select
          className={classiControllo()}
          value={digest.ora}
          disabled={!digest.attivo}
          onChange={(e) => {
            setDigest((d) => ({ ...d, ora: Number(e.target.value) }));
          }}
        >
          {ORE.map((o) => (
            <option key={o} value={o}>
              {`${String(o).padStart(2, '0')}:00`}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-neutro-600">{t('spiegazione')}</p>
      <ul className="flex flex-col gap-2">
        {EVENTI_NOTIFICA.map((ev) => (
          <li key={ev.evento} className="flex flex-col gap-1 rounded-lg bg-superficie-tenue p-3">
            <span className="font-medium">{tR(`eventi.${ev.evento}`)}</span>
            <span className="flex flex-wrap gap-x-4">
              {CANALI_PREFERENZA.map((c) => {
                const k = `${ev.evento}|${c}`;
                return (
                  <label key={c} className="flex min-h-tocco items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={!spente.has(k)}
                      onChange={(e) => {
                        setSpente((s) => {
                          const n = new Set(s);
                          if (e.target.checked) n.delete(k);
                          else n.add(k);
                          return n;
                        });
                      }}
                    />
                    <span>{t(`canali.${c}`)}</span>
                  </label>
                );
              })}
            </span>
          </li>
        ))}
      </ul>
      {salva.isSuccess ? <AvvisoOk>{t('salvate')}</AvvisoOk> : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

/** F-071: preferenze personali (email immediate e digest per evento, ora del digest). */
export function PreferenzeNotifiche() {
  const { t } = useTranslation('preferenzeNotifiche');
  const q = useQuery({
    queryKey: CHIAVE,
    queryFn: ({ signal }) => api.get('/me/preferenze-notifiche', schemaPreferenzeNotifiche, signal),
  });
  return (
    <section className="flex flex-col gap-3" aria-label={t('titolo')}>
      <h2 className="text-titolo-sezione">{t('titolo')}</h2>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {q.data ? <Modulo iniziali={q.data} /> : null}
    </section>
  );
}
