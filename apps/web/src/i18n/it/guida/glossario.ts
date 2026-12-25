// Guida (F-438): il glossario delle sigle. Le definizioni stanno in `../sigle.ts`, le stesse che
// compaiono accanto alla sigla nelle pagine: qui diventano un argomento per sigla
// (`glossario-ccp`), così la ricerca della guida le trova.
import { testiSigle } from '../sigle.js';
import type { AreaGuida, ArticoloGuida } from './tipi.js';

const { voci, glossario, fonte } = testiSigle.sigle;
interface Voce {
  estesa: string;
  definizione: string;
  fonte?: string;
}

export const guidaGlossario: AreaGuida = {
  id: 'glossario',
  titolo: glossario.titolo,
  intro: glossario.intro,
  articoli: Object.entries(voci as Record<string, Voce>).map(([sigla, voce]): ArticoloGuida => ({
    id: `glossario-${sigla.toLowerCase()}`,
    titolo: `${sigla}: ${voce.estesa}`,
    pagine: [],
    intro: voce.definizione,
    procedure: [],
    daSapere: voce.fonte ? [fonte.replace('{{fonte}}', voce.fonte)] : [],
    parole: `sigla glossario significato ${voce.estesa}`,
  })),
};
