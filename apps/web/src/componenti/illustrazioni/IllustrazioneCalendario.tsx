import { Bollo, livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

const COLONNE = [46, 63, 80, 97];
const RIGHE = [54, 70, 86];

/** Calendario con un giorno in evidenza e l'orologio: scadenze. */
export function IllustrazioneCalendario({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Lastra arretrata */}
      <rect
        x="48"
        y="16"
        width="78"
        height="76"
        rx="12"
        transform="rotate(6 87 54)"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      {/* Calendario */}
      <rect x="36" y="24" width="80" height="80" rx="12" className={livello.davanti} />
      <path
        d="M37 44v-8a11 11 0 0 1 11-11h56a11 11 0 0 1 11 11v8z"
        className="fill-accento-tenue"
        stroke="none"
      />
      <path d="M36 44h80" className={livello.segno} />
      <path d="M56 17v13M96 17v13" className={livello.segno} strokeWidth={2.5} />
      {/* Giorni: uno in scadenza */}
      <g stroke="none">
        {RIGHE.flatMap((y, r) =>
          COLONNE.map((x, c) =>
            r === 1 && c === 2 ? null : (
              <rect
                key={`${String(r)}-${String(c)}`}
                x={x}
                y={y}
                width="10"
                height="10"
                rx="3"
                className="fill-primario-tenue"
              />
            ),
          ),
        )}
      </g>
      <rect
        x="79"
        y="69"
        width="12"
        height="12"
        rx="4"
        className="fill-tono-attenzione-sfondo stroke-tono-attenzione"
        strokeWidth={1.5}
      />
      {/* Orologio */}
      <Bollo x={120} y={90}>
        <path d="M120 82v8.5l5.5 3.5" className={livello.segno} strokeWidth={2.5} />
      </Bollo>
      <Scintilla x={24} y={36} />
      <Scintilla x={138} y={40} misura={4} />
    </Tela>
  );
}
