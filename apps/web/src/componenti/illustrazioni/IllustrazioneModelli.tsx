import { Bollo, livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Foglio già impostato (intestazione e campi) con il segno della copia: modelli di documento. */
export function IllustrazioneModelli({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Foglio arretrato */}
      <rect
        x="60"
        y="12"
        width="60"
        height="80"
        rx="10"
        transform="rotate(8 90 52)"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      {/* Modello in primo piano: intestazione, due campi, due righe */}
      <rect x="36" y="22" width="66" height="86" rx="10" className={livello.davanti} />
      <rect x="46" y="32" width="46" height="13" rx="4.500" className={livello.tinta} />
      <rect x="46" y="53" width="20" height="13" rx="4.500" className={livello.riga} />
      <rect x="72" y="53" width="20" height="13" rx="4.500" className={livello.riga} />
      <path d="M46 78h46M46 90h26" className={livello.riga} strokeWidth={3} />
      {/* Copia: il modello si usa come base */}
      <Bollo x={114} y={90}>
        <rect
          x="111.500"
          y="87.500"
          width="9.500"
          height="9.500"
          rx="2.500"
          className={livello.segno}
        />
        <path d="M107.500 92.500v-7a2 2 0 0 1 2-2h7" className={livello.segno} />
      </Bollo>
      <Scintilla x={22} y={32} />
      <Scintilla x={136} y={46} misura={4} />
    </Tela>
  );
}
