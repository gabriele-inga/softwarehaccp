import { classi } from '@haccp/ui';
import type { ReactNode } from 'react';

/**
 * F-262: illustrazioni del prodotto. Oggetti semplici a più livelli «di vetro»: una luce tenue
 * dietro, una lastra arretrata, l'oggetto in primo piano con il tratto delle icone lucide
 * (spessore 2, estremità tonde) e una o due scintille Frosted Blue. Disegnate a mano, senza
 * marchi né testi; i colori vengono solo dai token (classi `fill-*` e `stroke-*`), quindi
 * cambiano con il tema. Sono decorative: il significato sta nel testo accanto.
 */
export interface ProprietaIllustrazione {
  /** Misura (es. `w-28`): l'altezza segue la proporzione 4:3. */
  className?: string;
}

/** Colori dei livelli, uguali in tutte le illustrazioni. */
export const livello = {
  /** Luce dietro al soggetto. */
  luce: 'fill-accento-tenue',
  /** Lastra arretrata: più tenue, bordo luminoso. */
  dietro: 'fill-primario-tenue stroke-barra-bordo',
  /** Oggetto in primo piano. */
  davanti: 'fill-superficie stroke-accento',
  /** Parte colorata di un oggetto in primo piano. */
  tinta: 'fill-accento-tenue stroke-accento',
  /** Segni dentro gli oggetti (righe di testo, tacche). */
  riga: 'stroke-barra-bordo',
  /** Segno pieno (spunta, lancetta, freccia). */
  segno: 'stroke-accento',
} as const;

export function Tela({ className, children }: ProprietaIllustrazione & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={classi('h-auto w-32 shrink-0', className)}
    >
      {children}
    </svg>
  );
}

/** Luce morbida dietro al soggetto: due ellissi sovrapposte, come le luci dello sfondo di pagina. */
export function Luce() {
  return (
    <g stroke="none">
      <ellipse cx="78" cy="66" rx="66" ry="46" className={livello.luce} opacity="0.55" />
      <ellipse cx="96" cy="50" rx="44" ry="34" className={livello.luce} opacity="0.7" />
    </g>
  );
}

/** Scintilla a quattro punte (riflesso sul vetro), centrata in `x`,`y`. */
export function Scintilla({ x, y, misura = 5 }: { x: number; y: number; misura?: number }) {
  const m = misura;
  const c = m * 0.24;
  return (
    <path
      d={`M${String(x)} ${String(y - m)}q${String(c)} ${String(m - c)} ${String(m)} ${String(m)}q${String(-(m - c))} ${String(c)} ${String(-m)} ${String(m)}q${String(-c)} ${String(-(m - c))} ${String(-m)} ${String(-m)}q${String(m - c)} ${String(-c)} ${String(m)} ${String(-m)}z`}
      className="fill-dato-alto"
      stroke="none"
    />
  );
}

/** Tondo in primo piano che porta un segno (spunta, più, freccia, orologio). */
export function Bollo({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <g>
      <circle cx={x} cy={y} r="15" className={livello.davanti} />
      {children}
    </g>
  );
}
