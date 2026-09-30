import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tokenDaTesto } from './lettura.js';

const rotta = getRouteApi('/t/$tenantId/scansiona');

interface RilevatoreCodici {
  detect: (sorgente: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}
type CostruttoreRilevatore = new (o: { formats: string[] }) => RilevatoreCodici;

/**
 * F-036: scansione in-app del QR di un punto con la fotocamera: `BarcodeDetector` dove c'è,
 * altrimenti la libreria zxing. Un QR valido apre `/q/<token>`.
 */
export function PaginaScansiona() {
  const { t } = useTranslation('qr');
  const { tenantId } = rotta.useParams();
  const navigate = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const [errore, setErrore] = useState<'fotocamera' | 'codice' | null>(null);

  useEffect(() => {
    let finito = false;
    let ferma: (() => void) | undefined;
    const trovato = (testo: string) => {
      const token = tokenDaTesto(testo);
      if (!token) {
        setErrore('codice');
        return false;
      }
      finito = true;
      ferma?.();
      void navigate({ to: '/q/$token', params: { token } });
      return true;
    };
    async function avvia() {
      const v = video.current;
      if (!v) return;
      const Rilevatore = (globalThis as { BarcodeDetector?: CostruttoreRilevatore })
        .BarcodeDetector;
      try {
        if (Rilevatore) {
          const flusso = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
          });
          ferma = () => {
            for (const traccia of flusso.getTracks()) traccia.stop();
          };
          if (finito) {
            ferma();
            return;
          }
          v.srcObject = flusso;
          await v.play();
          const rilevatore = new Rilevatore({ formats: ['qr_code'] });
          const ciclo = async () => {
            if (finito) return;
            const codici = await rilevatore.detect(v).catch(() => []);
            const primo = codici[0];
            if (primo && trovato(primo.rawValue)) return;
            setTimeout(() => void ciclo(), 250);
          };
          void ciclo();
        } else {
          const { BrowserQRCodeReader } = await import('@zxing/browser');
          const controlli = await new BrowserQRCodeReader().decodeFromVideoDevice(
            undefined,
            v,
            (risultato) => {
              if (risultato && !finito) trovato(risultato.getText());
            },
          );
          ferma = () => {
            controlli.stop();
          };
          if (finito) ferma();
        }
      } catch {
        setErrore('fotocamera');
      }
    }
    void avvia();
    return () => {
      finito = true;
      ferma?.();
    };
  }, [navigate]);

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
        <h1 className="text-2xl font-bold">{t('scansiona')}</h1>
      </header>
      <p>{t('istruzioni')}</p>
      <video
        ref={video}
        muted
        playsInline
        aria-label={t('anteprima')}
        className="aspect-square w-full rounded-lg bg-neutro-900 object-cover"
      />
      {errore ? (
        <p role="alert" className="rounded-md bg-stato-attenzione-sfondo p-3">
          {errore === 'fotocamera' ? t('fotocamera') : t('codiceNonValido')}
        </p>
      ) : null}
    </div>
  );
}
