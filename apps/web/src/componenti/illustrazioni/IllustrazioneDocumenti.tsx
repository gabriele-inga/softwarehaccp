import { Bollo, livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Documenti impilati con la freccia del caricamento: manuale, archivio dei documenti. */
export function IllustrazioneDocumenti({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Due fogli arretrati */}
      <rect
        x="58"
        y="12"
        width="60"
        height="80"
        rx="10"
        transform="rotate(9 88 52)"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      <rect
        x="48"
        y="17"
        width="60"
        height="80"
        rx="10"
        transform="rotate(-5 78 57)"
        className="fill-accento-tenue stroke-barra-bordo"
        strokeWidth={1.5}
      />
      {/* Foglio in primo piano, con l'angolo piegato */}
      <path
        d="M42 36a10 10 0 0 1 10-10h32l18 18v52a10 10 0 0 1-10 10H52a10 10 0 0 1-10-10z"
        className={livello.davanti}
      />
      <path d="M84 26v11a7 7 0 0 0 7 7h11" className={livello.tinta} />
      <path d="M53 60h36M53 72h28M53 84h18" className={livello.riga} strokeWidth={3} />
      {/* Freccia del caricamento */}
      <Bollo x={114} y={90}>
        <path
          d="M114 97.5v-15M107.5 89l6.5-6.5 6.5 6.5"
          className={livello.segno}
          strokeWidth={2.5}
        />
      </Bollo>
      <Scintilla x={26} y={30} />
      <Scintilla x={134} y={46} misura={4} />
    </Tela>
  );
}
