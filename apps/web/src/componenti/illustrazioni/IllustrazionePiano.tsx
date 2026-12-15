import { livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Scudo con la spunta davanti a un foglio: piano HACCP, preparazione al controllo. */
export function IllustrazionePiano({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Foglio arretrato */}
      <rect
        x="66"
        y="14"
        width="62"
        height="82"
        rx="10"
        transform="rotate(8 97 55)"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      <path
        d="M84 36h30M84 48h30M84 60h20"
        transform="rotate(8 97 55)"
        className={livello.riga}
        strokeWidth={3}
      />
      {/* Scudo: metà in luce */}
      <path
        d="M70 22l28 9.5a4 4 0 0 1 2.7 3.8V56c0 21-12.4 35.6-28.9 43.6a4 4 0 0 1-3.6 0C51.700 91.600 39.300 77 39.300 56V35.300a4 4 0 0 1 2.700-3.800z"
        className={livello.davanti}
      />
      <path
        d="M70 22v78a4 4 0 0 1-1.800-.4C51.700 91.600 39.300 77 39.300 56V35.300a4 4 0 0 1 2.700-3.800z"
        className="fill-accento-tenue"
        stroke="none"
        opacity="0.8"
      />
      <path
        d="M70 22l28 9.5a4 4 0 0 1 2.7 3.8V56c0 21-12.4 35.600-28.900 43.600a4 4 0 0 1-3.600 0C51.700 91.600 39.300 77 39.300 56V35.300a4 4 0 0 1 2.700-3.800z"
        className={livello.segno}
      />
      <path d="M57 60.500l9 9 17-19.500" className={livello.segno} strokeWidth={3} />
      <Scintilla x={24} y={30} />
      <Scintilla x={134} y={98} misura={4} />
    </Tela>
  );
}
