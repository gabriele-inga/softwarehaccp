import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPianoPulizie } from '../../api/pulizie.js';
import { queryOggi, useRegistra } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/pulizie');

/**
 * F-041: compilazione rapida multipla: le voci del piano pulizie da fare ora, da selezionare e
 * segnare come eseguite insieme (una registrazione per voce, ognuna sul suo controllo atteso).
 */
export function PaginaPulizie() {
  const { t } = useTranslation('pulizie');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const sedeId = sede?.id ?? '';
  const piano = useQuery({ ...queryPianoPulizie(tenantId, sedeId), enabled: sede !== undefined });
  const oggi = useQuery({ ...queryOggi(tenantId, sedeId), enabled: sede !== undefined });
  const registra = useRegistra(tenantId, sedeId);
  const [scelte, setScelte] = useState<string[]>([]);
  const [inCorso, setInCorso] = useState(false);
  const [fatte, setFatte] = useState<number | null>(null);
  const [errore, setErrore] = useState<unknown>(null);

  const aperti = new Set(oggi.data?.daFare.filter((c) => c.inCorso).map((c) => c.puntoId) ?? []);
  const daFare = (piano.data?.voci ?? []).filter((v) => v.attivo && aperti.has(v.puntoId));

  async function segna() {
    setInCorso(true);
    setErrore(null);
    let n = 0;
    try {
      for (const v of daFare.filter((x) => scelte.includes(x.id))) {
        await registra.mutateAsync({
          id: crypto.randomUUID(),
          puntoId: v.puntoId,
          eseguitaIl: new Date().toISOString(),
          valori: { eseguita: true, ...(v.prodotto ? { prodotto: v.prodotto } : {}) },
        });
        n++;
      }
    } catch (e) {
      setErrore(e);
    } finally {
      setInCorso(false);
      setFatte(n);
      setScelte([]);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <header className="flex items-start gap-2">
        <Link
          to="/t/$tenantId"
          params={{ tenantId }}
          aria-label={t('indietro')}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-100"
        >
          <ArrowLeft aria-hidden="true" className="size-6" />
        </Link>
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      </header>
      {piano.error ? <AvvisoErrore errore={piano.error} /> : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {fatte ? <AvvisoOk>{t('registrate', { count: fatte })}</AvvisoOk> : null}
      {piano.isSuccess && oggi.isSuccess && daFare.length === 0 ? (
        <p>{t('nessunaDaFare')}</p>
      ) : null}
      {daFare.length > 0 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">{t('scegli')}</legend>
          <label className="flex min-h-tocco items-center gap-3 px-1">
            <input
              type="checkbox"
              className="size-5"
              checked={scelte.length === daFare.length}
              onChange={(e) => {
                setScelte(e.target.checked ? daFare.map((v) => v.id) : []);
              }}
            />
            <span>{t('tutte')}</span>
          </label>
          {daFare.map((v) => (
            <label
              key={v.id}
              className="flex min-h-tocco items-center gap-3 rounded-lg bg-white px-4 py-2"
            >
              <input
                type="checkbox"
                className="size-5"
                checked={scelte.includes(v.id)}
                onChange={(e) => {
                  setScelte((s) => (e.target.checked ? [...s, v.id] : s.filter((x) => x !== v.id)));
                }}
              />
              <span className="flex flex-col">
                <span className="font-medium">{v.superficie}</span>
                <span className="text-sm text-neutro-700">
                  {[v.locale, v.prodotto].filter(Boolean).join(' · ')}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {daFare.length > 0 ? (
        <Pulsante
          dimensione="grande"
          disabled={scelte.length === 0 || inCorso}
          onClick={() => void segna()}
        >
          {inCorso ? t('salvataggio') : t('segna', { count: scelte.length })}
        </Pulsante>
      ) : null}
    </div>
  );
}
