import type { AzioneFirma, EntitaFirmabile, Firma as DatiFirma } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useId, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFirma } from '../api/firme.js';
import { InviaModulo } from '../pagine/accesso/comune.js';
import { AvvisoErrore } from './AvvisoErrore.js';
import { Campo } from './Campo.js';

/** Area per disegnare la firma (facoltativa): mouse, dito o penna. */
function AreaDisegno({ onCambia }: { onCambia: (vuota: boolean) => void }) {
  const { t } = useTranslation('firma');
  const tela = useRef<HTMLCanvasElement>(null);
  const disegna = useRef(false);
  const punto = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * e.currentTarget.width,
      y: ((e.clientY - r.top) / r.height) * e.currentTarget.height,
    };
  };
  return (
    <div className="flex flex-col gap-1">
      <canvas
        ref={tela}
        width={600}
        height={200}
        role="img"
        aria-label={t('areaDisegno')}
        className="tema-chiaro h-32 w-full touch-none rounded-md border border-bordo-controllo bg-superficie"
        onPointerDown={(e) => {
          const c = e.currentTarget.getContext('2d');
          if (!c) return;
          disegna.current = true;
          const p = punto(e);
          c.lineWidth = 3;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(p.x, p.y);
        }}
        onPointerMove={(e) => {
          if (!disegna.current) return;
          const c = e.currentTarget.getContext('2d');
          const p = punto(e);
          c?.lineTo(p.x, p.y);
          c?.stroke();
          onCambia(false);
        }}
        onPointerUp={() => {
          disegna.current = false;
        }}
      />
      <Pulsante
        variante="fantasma"
        className="self-start"
        onClick={() => {
          const c = tela.current;
          c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
          onCambia(true);
        }}
      >
        {t('cancellaDisegno')}
      </Pulsante>
    </div>
  );
}

/**
 * F-035: firma elettronica semplice (Q-016): riepilogo di cosa si firma, conferma, password e
 * firma disegnata facoltativa. Mai "firma digitale" o "qualificata".
 *
 * F-266 (collaudo A-02): un secondo clic su «Firma» mentre la prima richiesta è in viaggio non
 * ne manda un'altra. Il blocco è un riferimento letto in modo sincrono, perché `isPending` arriva
 * solo al disegno successivo; il pulsante resta disattivato anche finché chi usa la firma sta
 * completando la sua azione (`occupato`).
 */
export function Firma({
  tenantId,
  sedeId,
  entitaTipo,
  entitaId,
  azione,
  riepilogo,
  onFirmata,
  occupato = false,
}: {
  tenantId: string;
  sedeId: string | null;
  entitaTipo: EntitaFirmabile;
  entitaId: string;
  azione: AzioneFirma;
  riepilogo: string;
  onFirmata: (f: DatiFirma) => void;
  /** L'azione che usa la firma appena apposta è ancora in corso (es. la chiusura della NC). */
  occupato?: boolean;
}) {
  const { t } = useTranslation('firma');
  const idConferma = useId();
  const firma = useFirma(tenantId);
  const [password, setPassword] = useState('');
  const [confermo, setConfermo] = useState(false);
  const [vuota, setVuota] = useState(true);
  const [disegnare, setDisegnare] = useState(false);
  const contenitore = useRef<HTMLDivElement>(null);
  // Vero dal clic su «Firma» alla risposta del server: fa cadere i clic successivi.
  const inInvio = useRef(false);

  async function invia(e: FormEvent) {
    e.preventDefault();
    if (!confermo || !password || occupato || inInvio.current) return;
    inInvio.current = true;
    const tela = contenitore.current?.querySelector('canvas');
    const disegno =
      disegnare && !vuota && tela
        ? await new Promise<Blob | null>((ok) => {
            tela.toBlob(ok, 'image/png');
          })
        : null;
    firma.mutate(
      { entitaTipo, entitaId, azione, password, disegno, sedeId },
      {
        onSuccess: onFirmata,
        onSettled: () => {
          inInvio.current = false;
        },
      },
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => void invia(e)}
      className="flex flex-col gap-3 rounded-lg border-2 border-accento bg-superficie p-4 shadow-scheda"
    >
      <h3 className="text-titolo-sezione">{t('titolo')}</h3>
      <p className="whitespace-pre-line text-sm">{riepilogo}</p>
      <label htmlFor={idConferma} className="flex min-h-tocco items-center gap-3">
        <input
          id={idConferma}
          type="checkbox"
          className="size-5"
          checked={confermo}
          onChange={(e) => {
            setConfermo(e.target.checked);
          }}
        />
        <span>{t('confermo')}</span>
      </label>
      <Campo
        etichetta={t('password')}
        aiuto={t('aiutoPassword')}
        segreto="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
        }}
      />
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={disegnare}
          onChange={(e) => {
            setDisegnare(e.target.checked);
          }}
        />
        <span>{t('aggiungiDisegno')}</span>
      </label>
      {disegnare ? (
        <div ref={contenitore}>
          <AreaDisegno onCambia={setVuota} />
        </div>
      ) : null}
      <p className="text-sm text-neutro-600">{t('nota')}</p>
      {firma.error ? <AvvisoErrore errore={firma.error} /> : null}
      {confermo && password ? (
        <InviaModulo
          inCorso={firma.isPending || occupato}
          testo={t('firma')}
          testoInCorso={t('inCorso')}
        />
      ) : (
        <Pulsante type="submit" className="w-full" disabled>
          {t('firma')}
        </Pulsante>
      )}
    </form>
  );
}
