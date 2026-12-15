import { livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Foglio con le righe e la matita che scrive: documento scritto nel software. */
export function IllustrazioneScrittura({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Foglio arretrato */}
      <rect
        x="56"
        y="12"
        width="60"
        height="80"
        rx="10"
        transform="rotate(8 86 52)"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      {/* Foglio in primo piano: tre righe scritte e una in corso */}
      <rect x="34" y="24" width="62" height="84" rx="10" className={livello.davanti} />
      <path d="M45 42h40M45 54h40M45 66h30" className={livello.riga} strokeWidth={3} />
      <path d="M45 80h17" className={livello.segno} strokeWidth={3} />
      {/* Matita: la punta sulla riga in corso */}
      <g transform="translate(66 81) rotate(-40)">
        <path d="M13-7.500h37a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H13z" className={livello.davanti} />
        <path d="M42-7.500h8a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-8z" className={livello.tinta} />
        <path d="M13-7.500L0 0l13 7.500z" className={livello.tinta} />
        <path d="M5-2.900L0 0l5 2.900z" className="fill-accento stroke-accento" strokeWidth={1} />
      </g>
      <Scintilla x={22} y={36} />
      <Scintilla x={132} y={98} misura={4} />
    </Tela>
  );
}
