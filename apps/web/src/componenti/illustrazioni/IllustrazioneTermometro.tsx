import { livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Frigorifero con il termometro in primo piano: temperature, limiti dei punti di controllo. */
export function IllustrazioneTermometro({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Lastra arretrata */}
      <rect
        x="44"
        y="12"
        width="54"
        height="88"
        rx="11"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      {/* Frigorifero */}
      <rect x="32" y="20" width="54" height="88" rx="11" className={livello.davanti} />
      <path d="M32 52h54" className={livello.segno} />
      <path d="M43 31v10M43 62v16" className={livello.segno} />
      <path d="M56 86h20M56 94h12" className={livello.riga} strokeWidth={3} />
      {/* Termometro */}
      <path d="M103 34a8 8 0 0 1 16 0v38.6a15 15 0 1 1-16 0z" className={livello.davanti} />
      <path d="M111 86V52" className={livello.segno} strokeWidth={5} />
      <circle cx="111" cy="86" r="8" className="fill-accento" stroke="none" />
      <path d="M126 38h6M126 48h4M126 58h6" className={livello.riga} />
      <Scintilla x={22} y={34} />
      <Scintilla x={138} y={22} misura={4} />
    </Tela>
  );
}
