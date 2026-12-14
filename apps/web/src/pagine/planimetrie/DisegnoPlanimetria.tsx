/**
 * F-226: disegno di una planimetria (immagine o foglio bianco) con marcatori numerati e frecce
 * di flusso in SVG. Coordinate normalizzate 0–1 come nell'api; larghezza 1000 e altezza
 * 1000 × proporzione, come nel PDF. Con `onTocco` la pianta riceve i tocchi (posizionamento).
 */
import {
  COLORI_FLUSSO,
  coordinateFlusso,
  type Flusso,
  type PuntoPlanimetria,
  type TipoFlusso,
  type TipoMarcatore,
} from '@haccp/shared';
import { useId, type MouseEvent } from 'react';

export interface MarcatoreDisegno {
  id: string;
  tipo: TipoMarcatore;
  x: number;
  y: number;
  inattivo?: boolean;
}

const RAGGIO = 22;
// F-247: colori dai token del design system (cambiano col tema chiaro/scuro).
const RIEMPIMENTO: Record<TipoMarcatore, string> = {
  attrezzatura: 'fill-neutro-900',
  punto: 'fill-stato-attenzione',
  nota: 'fill-superficie',
};

/** Punto toccato in coordinate normalizzate (0–1) rispetto al riquadro dell'elemento. */
export function puntoToccato(
  e: Pick<MouseEvent, 'clientX' | 'clientY'>,
  r: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): PuntoPlanimetria {
  const limita = (v: number) => Math.min(1, Math.max(0, Math.round(v * 10_000) / 10_000));
  return {
    x: limita(r.width ? (e.clientX - r.left) / r.width : 0),
    y: limita(r.height ? (e.clientY - r.top) / r.height : 0),
  };
}

export function DisegnoPlanimetria({
  etichetta,
  url,
  proporzione,
  marcatori,
  flussi,
  bozza,
  tipoBozza,
  evidenziato,
  onTocco,
}: {
  /** Nome accessibile della pianta. */
  etichetta: string;
  url: string | null;
  proporzione: number;
  marcatori: readonly MarcatoreDisegno[];
  flussi: readonly Flusso[];
  /** Freccia in corso di disegno. */
  bozza?: readonly PuntoPlanimetria[];
  tipoBozza?: TipoFlusso;
  /** Marcatore da evidenziare (es. quello da spostare). */
  evidenziato?: string | null;
  onTocco?: (p: PuntoPlanimetria) => void;
}) {
  const id = useId().replaceAll(':', '');
  const w = 1000;
  const h = Math.round(1000 * proporzione);
  const colori = [
    ...new Set([...flussi.map((f) => f.tipo), ...(tipoBozza ? [tipoBozza] : [])]),
  ].map((t) => COLORI_FLUSSO[t]);
  const punta = (colore: string) => `${id}-punta-${colore.slice(1)}`;

  return (
    <svg
      viewBox={`0 0 ${String(w)} ${String(h)}`}
      role="img"
      aria-label={etichetta}
      data-testid="disegno-planimetria"
      className={`block h-auto w-full rounded-md border border-bordo bg-superficie ${onTocco ? 'cursor-crosshair touch-manipulation' : ''}`}
      onClick={
        onTocco
          ? (e) => {
              onTocco(puntoToccato(e, e.currentTarget.getBoundingClientRect()));
            }
          : undefined
      }
    >
      <defs>
        <pattern id={`${id}-griglia`} width="50" height="50" patternUnits="userSpaceOnUse">
          <path d="M 50 0 L 0 0 0 50" fill="none" className="stroke-neutro-200" strokeWidth="2" />
        </pattern>
        {colori.map((c) => (
          <marker
            key={c}
            id={punta(c)}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill={c} />
          </marker>
        ))}
      </defs>
      {url ? (
        <image href={url} x="0" y="0" width={w} height={h} preserveAspectRatio="none" />
      ) : (
        <rect x="0" y="0" width={w} height={h} fill={`url(#${id}-griglia)`} />
      )}
      {flussi.map((f) => (
        <polyline
          key={f.id}
          data-testid="freccia-flusso"
          points={coordinateFlusso(f.punti, proporzione)}
          fill="none"
          stroke={COLORI_FLUSSO[f.tipo]}
          strokeWidth="7"
          strokeLinejoin="round"
          strokeLinecap="round"
          markerEnd={`url(#${punta(COLORI_FLUSSO[f.tipo])})`}
        />
      ))}
      {bozza && tipoBozza && bozza.length > 0 ? (
        <g>
          {bozza.length > 1 ? (
            <polyline
              points={coordinateFlusso(bozza, proporzione)}
              fill="none"
              stroke={COLORI_FLUSSO[tipoBozza]}
              strokeWidth="7"
              strokeDasharray="14 10"
              strokeLinecap="round"
              markerEnd={`url(#${punta(COLORI_FLUSSO[tipoBozza])})`}
            />
          ) : null}
          {bozza.map((p, i) => (
            <circle key={i} cx={p.x * w} cy={p.y * h} r="9" fill={COLORI_FLUSSO[tipoBozza]} />
          ))}
        </g>
      ) : null}
      {marcatori.map((m, i) => (
        <g key={m.id} data-testid="marcatore-planimetria">
          {evidenziato === m.id ? (
            <circle
              cx={m.x * w}
              cy={m.y * h}
              r={RAGGIO + 12}
              fill="none"
              className="stroke-tono-info"
              strokeWidth="6"
            />
          ) : null}
          <circle
            cx={m.x * w}
            cy={m.y * h}
            r={RAGGIO}
            className={`${RIEMPIMENTO[m.tipo]} stroke-neutro-900`}
            strokeWidth="4"
            strokeDasharray={m.inattivo ? '6 4' : undefined}
          />
          <text
            x={m.x * w}
            y={m.y * h}
            dy="8"
            textAnchor="middle"
            fontSize="24"
            fontWeight="bold"
            className={m.tipo === 'nota' ? 'fill-neutro-900' : 'fill-superficie'}
          >
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}
