/**
 * F-292: quale pagina del programma apre un nome scritto nella guida. Sono nomi di pagina:
 * - le etichette delle pagine del menu (`[[menu:pagine.controlliOggi]]`, `[[altro:lotti]]`);
 * - il titolo di un argomento che parla di una pagina, quando è un nome solo: l'argomento
 *   «[[ricette:titolo]]» spiega la pagina delle ricette, quindi quel nome la apre ovunque;
 * - Inizio, Menu e le voci della barra inferiore.
 * Pulsanti, campi e stati restano solo in grassetto.
 */
import type { PezzoTesto } from '../../componenti/nomi-interfaccia.js';
import { GUIDA } from '../../i18n/it/guida/indice.js';
import {
  GRUPPI_IMPOSTAZIONI,
  paginaConsentita,
  SEZIONI_MENU,
  type ContestoMenu,
  type PaginaMenu,
} from '../../menu.js';

/** Pagine sempre aperte a chi è nell'azienda: non stanno tra le voci con permessi di `menu.ts`. */
const SEMPRE_APERTE = {
  'nav:inizio': '/t/$tenantId',
  'nav:altro': '/t/$tenantId/altro',
  'menu:titolo': '/t/$tenantId/altro',
  'menu:impostazioni': '/t/$tenantId/altro',
} as const;

/** Altri nomi con cui l'interfaccia chiama una pagina del menu. */
const ALTRI_NOMI: Record<string, PaginaMenu['to']> = {
  'nav:registri': '/t/$tenantId/registri',
  'nav:nonConformita': '/t/$tenantId/nc',
  'nav:documenti': '/t/$tenantId/documenti',
  'oggi:titolo': '/t/$tenantId/oggi',
};

export type PaginaCollegata = PaginaMenu['to'] | (typeof SEMPRE_APERTE)[keyof typeof SEMPRE_APERTE];

export const PAGINE_MENU: readonly PaginaMenu[] = [
  ...SEZIONI_MENU.flatMap((s) => s.voci.flatMap((v): readonly PaginaMenu[] => v.pagine)),
  ...GRUPPI_IMPOSTAZIONI.flatMap((g): readonly PaginaMenu[] => g.pagine),
];

/** Argomenti il cui titolo è un nome solo, con la prima pagina di cui parlano. */
function daiTitoliDegliArgomenti(): [string, PaginaCollegata][] {
  const trovati = new Map<string, PaginaCollegata | null>();
  for (const { titolo, pagine } of GUIDA.flatMap((a) => a.articoli)) {
    const chiave = /^\[\[([^\]|]+)\]\]$/.exec(titolo)?.[1];
    const pagina = pagine[0];
    if (!chiave || !pagina) continue;
    // Lo stesso nome per due pagine diverse non ne indica nessuna.
    const gia = trovati.get(chiave);
    trovati.set(chiave, gia === undefined || gia === pagina ? pagina : null);
  }
  return [...trovati].filter((voce): voce is [string, PaginaCollegata] => voce[1] !== null);
}

/** Dalla chiave del nome (`namespace:chiave`) alla pagina. Le etichette del menu vincono. */
export const PAGINA_DEL_NOME: ReadonlyMap<string, PaginaCollegata> = new Map<
  string,
  PaginaCollegata
>([
  ...daiTitoliDegliArgomenti(),
  ...Object.entries(ALTRI_NOMI),
  ...Object.entries(SEMPRE_APERTE),
  ...PAGINE_MENU.map((p): [string, PaginaCollegata] => [p.etichetta, p.to]),
]);

/** La pagina che il nome apre, se è il nome di una pagina. */
export function paginaDelNome(pezzo: PezzoTesto): PaginaCollegata | undefined {
  return pezzo.nome && pezzo.chiave ? PAGINA_DEL_NOME.get(pezzo.chiave) : undefined;
}

/** Vero se chi guarda può aprire la pagina (stessa regola del menu; il server verifica sempre). */
export function siPuoAprire(pagina: PaginaCollegata, contesto: ContestoMenu | undefined): boolean {
  if (!contesto) return false;
  return (
    Object.values<string>(SEMPRE_APERTE).includes(pagina) ||
    paginaConsentita(pagina as PaginaMenu['to'], contesto)
  );
}
