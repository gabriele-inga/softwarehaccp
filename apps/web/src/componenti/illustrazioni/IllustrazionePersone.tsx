import { livello, Luce, Scintilla, Tela, type ProprietaIllustrazione } from './base.js';

/** Due persone e il segno «più»: inviti, persone dell'azienda. */
export function IllustrazionePersone({ className }: ProprietaIllustrazione) {
  return (
    <Tela className={className}>
      <Luce />
      {/* Persona arretrata */}
      <circle cx="104" cy="40" r="12" className={livello.dietro} strokeWidth={1.5} />
      <path
        d="M80 92c0-16 10-26 24-26s24 10 24 26a4 4 0 0 1-4 4H84a4 4 0 0 1-4-4z"
        className={livello.dietro}
        strokeWidth={1.5}
      />
      {/* Persona in primo piano */}
      <circle cx="64" cy="46" r="15" className={livello.davanti} />
      <path
        d="M34 104c0-19 12-31 30-31s30 12 30 31a4 4 0 0 1-4 4H38a4 4 0 0 1-4-4z"
        className={livello.davanti}
      />
      <path d="M52 92h24" className={livello.riga} strokeWidth={3} />
      {/* Invito */}
      <circle cx="120" cy="88" r="15" className={livello.tinta} />
      <path d="M120 81v14M113 88h14" className={livello.segno} strokeWidth={2.5} />
      <Scintilla x={28} y={34} />
      <Scintilla x={136} y={52} misura={4} />
    </Tela>
  );
}
