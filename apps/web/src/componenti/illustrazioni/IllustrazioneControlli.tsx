import { Bollo, livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Lavagna dei controlli con le spunte: controlli del giorno, punti di controllo. */
export function IllustrazioneControlli({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Lastra arretrata */}
      <rect
        x="52"
        y="12"
        width="70"
        height="88"
        rx="11"
        transform="rotate(7 87 56)"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      {/* Lavagna con la molla */}
      <rect x="38" y="22" width="72" height="88" rx="11" className={livello.davanti} />
      <rect x="60" y="14" width="28" height="15" rx="6" className={livello.tinta} />
      {/* Due controlli fatti, uno da fare */}
      <rect
        x="48"
        y="41"
        width="14"
        height="14"
        rx="4.5"
        className="fill-stato-ok-sfondo"
        stroke="none"
      />
      <path d="M51.5 48.2l2.6 2.6 4.6-5.2" className="stroke-stato-ok" />
      <path d="M70 48h30" className={livello.riga} strokeWidth={3} />
      <rect
        x="48"
        y="62"
        width="14"
        height="14"
        rx="4.5"
        className="fill-stato-ok-sfondo"
        stroke="none"
      />
      <path d="M51.5 69.2l2.6 2.6 4.6-5.2" className="stroke-stato-ok" />
      <path d="M70 69h22" className={livello.riga} strokeWidth={3} />
      <rect x="49" y="84" width="12" height="12" rx="4" className={livello.riga} />
      <path d="M70 90h16" className={livello.riga} strokeWidth={3} />
      {/* Spunta in primo piano */}
      <Bollo x={118} y={90}>
        <path d="M111 90.5l4.8 4.8 8.6-9.8" className={livello.segno} strokeWidth={2.5} />
      </Bollo>
      <Scintilla x={24} y={40} />
      <Scintilla x={136} y={30} misura={4} />
    </Tela>
  );
}
