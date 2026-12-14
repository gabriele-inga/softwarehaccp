import { Avviso, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { lottoDaTesto, tokenDaTesto } from './lettura.js';

const rotta = getRouteApi('/t/$tenantId/scansiona');

interface RilevatoreCodici {
  detect: (sorgente: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}
type CostruttoreRilevatore = new (o: { formats: string[] }) => RilevatoreCodici;

/**
 * F-036: scansione in-app del QR di un punto con la fotocamera: `BarcodeDetector` dove c'è,
 * altrimenti la libreria zxing. Un QR valido apre `/qr/<token>` (F-170) o la scheda del lotto (F-242).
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
      // F-242: QR dell'etichetta di un lotto di materia prima.
      const lotto = lottoDaTesto(testo);
      if (lotto) {
        finito = true;
        ferma?.();
        void navigate({ to: '/t/$tenantId/lotti/$sedeId/$lottoId', params: lotto });
        return true;
      }
      const token = tokenDaTesto(testo);
      if (!token) {
        setErrore('codice');
        return false;
      }
      finito = true;
      ferma?.();
      void navigate({ to: '/qr/$token', params: { token } });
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('scansiona')}
        indietro={
          <Link
            to="/t/$tenantId"
            params={{ tenantId }}
            aria-label={t('indietro')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      <p className="text-neutro-600">{t('istruzioni')}</p>
      <video
        ref={video}
        muted
        playsInline
        aria-label={t('anteprima')}
        className="aspect-square w-full rounded-lg bg-neutro-900 object-cover shadow-scheda"
      />
      {errore ? (
        <Avviso tono="attenzione" role="alert">
          {errore === 'fotocamera' ? t('fotocamera') : t('codiceNonValido')}
        </Avviso>
      ) : null}
    </ContenitorePagina>
  );
}
