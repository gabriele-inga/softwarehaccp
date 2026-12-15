import { livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Stampante con il foglio che esce: moduli e fogli dei registri da stampare. */
export function IllustrazioneStampa({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Carta nel vassoio, arretrata */}
      <rect
        x="54"
        y="12"
        width="52"
        height="46"
        rx="9"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      <path d="M65 26h30M65 37h20" className={livello.riga} strokeWidth={3} />
      {/* Corpo della stampante: pulsante, spia e fessura */}
      <rect x="30" y="46" width="100" height="42" rx="12" className={livello.davanti} />
      <path d="M43 58h11" className={livello.segno} strokeWidth={3} />
      <circle cx="116" cy="58" r="3" className="fill-dato-alto" stroke="none" />
      <path d="M46 72h68" className={livello.segno} />
      {/* Foglio che esce */}
      <path d="M54 72h52v27a8 8 0 0 1-8 8H62a8 8 0 0 1-8-8z" className={livello.davanti} />
      <path d="M64 84h32M64 95h20" className={livello.riga} strokeWidth={3} />
      <Scintilla x={20} y={34} />
      <Scintilla x={140} y={102} misura={4} />
    </Tela>
  );
}
