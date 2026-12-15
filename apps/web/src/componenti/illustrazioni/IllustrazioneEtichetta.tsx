import { livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Etichetta con il codice QR: etichette, scansione dei punti di controllo. */
export function IllustrazioneEtichetta({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Etichetta arretrata */}
      <path
        d="M40 30a10 10 0 0 1 10-10h52a8 8 0 0 1 6.200 3l19 23.700a8 8 0 0 1 0 10L108.200 80.400a8 8 0 0 1-6.200 3H50a10 10 0 0 1-10-10z"
        transform="rotate(10 84 52)"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      {/* Etichetta in primo piano, con il foro per il laccio */}
      <path
        d="M26 46a10 10 0 0 1 10-10h56a8 8 0 0 1 6.200 3l20.600 25.700a8 8 0 0 1 0 10L98.200 100.400a8 8 0 0 1-6.200 3H36a10 10 0 0 1-10-10z"
        className={livello.davanti}
      />
      <circle cx="103" cy="69.700" r="4.500" className={livello.tinta} />
      {/* Codice QR: tre riquadri d'angolo e alcuni moduli */}
      <rect x="36" y="46" width="16" height="16" rx="4" className={livello.segno} />
      <rect x="36" y="77" width="16" height="16" rx="4" className={livello.segno} />
      <rect x="67" y="46" width="16" height="16" rx="4" className={livello.segno} />
      <g className="fill-accento" stroke="none">
        <rect x="41" y="51" width="6" height="6" rx="1.5" />
        <rect x="41" y="82" width="6" height="6" rx="1.5" />
        <rect x="72" y="51" width="6" height="6" rx="1.5" />
        <rect x="58" y="67" width="6" height="6" rx="1.5" />
        <rect x="67" y="76" width="6" height="6" rx="1.5" />
        <rect x="77" y="67" width="6" height="6" rx="1.5" />
        <rect x="58" y="87" width="6" height="6" rx="1.5" />
        <rect x="77" y="87" width="6" height="6" rx="1.5" />
      </g>
      <g className="fill-dato-alto" stroke="none">
        <rect x="58" y="48" width="5" height="5" rx="1.5" />
        <rect x="38" y="67" width="5" height="5" rx="1.5" />
        <rect x="48" y="68" width="5" height="5" rx="1.5" />
        <rect x="68" y="88" width="5" height="5" rx="1.5" />
      </g>
      <Scintilla x={20} y={28} />
      <Scintilla x={140} y={96} misura={4} />
    </Tela>
  );
}
