/**
 * F-246: pagine dell'azienda trovabili con la ricerca globale (Ctrl+K), filtrate con le stesse
 * regole di visibilità della navigazione e di "Altro" (permessi e funzioni del piano: docs/08).
 * Solo comodità di interfaccia: ogni pagina verifica comunque i permessi sul server.
 * Ogni corsia aggiunge le sue pagine SOLO nel proprio blocco.
 */
import type { Funzionalita, Funzione, Livello, RispostaContesto } from '@haccp/shared';
import type { RegisteredRouter } from '@tanstack/react-router';
import type { it } from '../i18n/it.js';

/** Pagine sotto `/t/$tenantId` senza altri parametri nel percorso. */
export type PercorsoPagina = Exclude<
  Extract<keyof RegisteredRouter['routesByPath'], `/t/$tenantId${string}`>,
  `/t/$tenantId${string}/$${string}` | `${string}/`
>;

export type TestoPagina =
  | `altro:${keyof (typeof it)['altro']}`
  | `nav:${keyof (typeof it)['nav']}`
  | `menu:pagine.${keyof (typeof it)['menu']['pagine']}`
  | 'lotti:riceviMerce.titolo';

/** Gruppo di parole dei clienti (`ricerca:sinonimi.*`) con cui si trova anche una pagina. */
export type ChiaveSinonimi = keyof (typeof it)['ricerca']['sinonimi'];

type ContestoPagine = Pick<RispostaContesto, 'permessi' | 'funzioni'>;

export interface PaginaRicerca {
  to: PercorsoPagina;
  testo: TestoPagina;
  /** Visibile solo se vera (senza: sempre). */
  visibile?: (c: ContestoPagine) => boolean;
}

const LIVELLI: readonly Livello[] = ['nessuno', 'lettura', 'scrittura', 'gestione'];
/** Livello aziendale almeno `minimo` sulla funzionalità (come nella navigazione). */
const almeno =
  (f: Funzionalita, minimo: Livello = 'lettura') =>
  (c: ContestoPagine) =>
    LIVELLI.indexOf(c.permessi[f]?.livello ?? 'nessuno') >= LIVELLI.indexOf(minimo);
const unoTra =
  (...fs: Funzionalita[]) =>
  (c: ContestoPagine) =>
    fs.some((f) => almeno(f)(c));
const conFunzione = (funzione: Funzione, f: Funzionalita) => (c: ContestoPagine) =>
  c.funzioni.includes(funzione) && almeno(f)(c);

export const PAGINE_RICERCA: readonly PaginaRicerca[] = [
  { to: '/t/$tenantId', testo: 'nav:inizio' },
  { to: '/t/$tenantId/registri', testo: 'nav:registri', visibile: almeno('registri') },
  { to: '/t/$tenantId/nc', testo: 'nav:nonConformita', visibile: almeno('nc') },
  { to: '/t/$tenantId/documenti', testo: 'nav:documenti', visibile: almeno('documenti') },
  { to: '/t/$tenantId/altro', testo: 'altro:titolo' },
  // Impostazioni dell'azienda
  {
    to: '/t/$tenantId/impostazioni/azienda',
    testo: 'altro:datiAzienda',
    visibile: almeno('anagrafica'),
  },
  {
    to: '/t/$tenantId/impostazioni/dati-legali',
    testo: 'altro:datiLegali',
    visibile: almeno('anagrafica'),
  },
  { to: '/t/$tenantId/impostazioni/sedi', testo: 'altro:sedi', visibile: almeno('anagrafica') },
  {
    to: '/t/$tenantId/impostazioni/addetti',
    testo: 'altro:addetti',
    visibile: almeno('anagrafica'),
  },
  {
    to: '/t/$tenantId/impostazioni/fornitori',
    testo: 'altro:fornitori',
    visibile: almeno('anagrafica'),
  },
  {
    to: '/t/$tenantId/impostazioni/punti-controllo',
    testo: 'altro:punti',
    visibile: almeno('config_registri'),
  },
  {
    to: '/t/$tenantId/impostazioni/modelli',
    testo: 'altro:modelli',
    visibile: almeno('config_registri'),
  },
  {
    to: '/t/$tenantId/impostazioni/piano-pulizie',
    testo: 'altro:pianoPulizie',
    visibile: almeno('config_registri'),
  },
  {
    to: '/t/$tenantId/impostazioni/infestanti',
    testo: 'altro:infestanti',
    visibile: almeno('config_registri'),
  },
  {
    to: '/t/$tenantId/impostazioni/attrezzature',
    testo: 'altro:attrezzature',
    visibile: unoTra('config_registri', 'manutenzioni'),
  },
  { to: '/t/$tenantId/impostazioni/persone', testo: 'altro:persone', visibile: almeno('utenti') },
  {
    to: '/t/$tenantId/impostazioni/dispositivi',
    testo: 'altro:dispositivi',
    visibile: almeno('utenti'),
  },
  {
    to: '/t/$tenantId/impostazioni/categorie-documento',
    testo: 'altro:categorieDocumento',
    visibile: almeno('documenti', 'gestione'),
  },
  {
    to: '/t/$tenantId/impostazioni/gravita',
    testo: 'altro:gravita',
    visibile: almeno('nc', 'gestione'),
  },
  {
    to: '/t/$tenantId/impostazioni/notifiche',
    testo: 'altro:regoleNotifica',
    visibile: almeno('notifiche', 'gestione'),
  },
  // Piano e documentazione
  { to: '/t/$tenantId/piano', testo: 'altro:pianoHaccp', visibile: almeno('piano') },
  {
    to: '/t/$tenantId/documenti/manuale',
    testo: 'altro:manualeHaccp',
    visibile: almeno('documenti'),
  },
  { to: '/t/$tenantId/riferimenti', testo: 'altro:riferimenti', visibile: almeno('piano') },
  { to: '/t/$tenantId/matrice-rischio', testo: 'altro:matrice', visibile: almeno('piano') },
  { to: '/t/$tenantId/formazione', testo: 'altro:formazione', visibile: almeno('formazione') },
  // Tracciabilità e attività
  { to: '/t/$tenantId/lotti', testo: 'altro:lotti', visibile: almeno('registri') },
  { to: '/t/$tenantId/ddt', testo: 'altro:ddt', visibile: almeno('registri') },
  { to: '/t/$tenantId/preparazioni', testo: 'altro:preparazioni', visibile: almeno('registri') },
  { to: '/t/$tenantId/tracciabilita', testo: 'altro:tracciabilita', visibile: almeno('registri') },
  { to: '/t/$tenantId/moduli', testo: 'altro:moduli', visibile: almeno('export', 'scrittura') },
  {
    to: '/t/$tenantId/report',
    testo: 'altro:report',
    visibile: conFunzione('report_avanzati', 'dashboard'),
  },
  {
    to: '/t/$tenantId/verifiche',
    testo: 'altro:verifiche',
    visibile: conFunzione('audit_interni', 'piano'),
  },
  {
    to: '/t/$tenantId/calendario',
    testo: 'altro:calendario',
    visibile: (c) => c.funzioni.includes('calendario_attivita'),
  },
  { to: '/t/$tenantId/audit', testo: 'altro:audit', visibile: almeno('audit') },
  { to: '/t/$tenantId/esportazioni', testo: 'altro:esportazioni', visibile: almeno('export') },
  // ── corsia A ──
  // F-404 (collaudo B-10): le pagine più usate ogni giorno, prima mancanti.
  {
    to: '/t/$tenantId/oggi',
    testo: 'menu:pagine.controlliOggi',
    visibile: almeno('registri', 'scrittura'),
  },
  {
    to: '/t/$tenantId/pulizie',
    testo: 'menu:pagine.pulizie',
    visibile: almeno('registri', 'scrittura'),
  },
  {
    to: '/t/$tenantId/ricevi-merce',
    testo: 'lotti:riceviMerce.titolo',
    visibile: almeno('registri', 'scrittura'),
  },
  {
    to: '/t/$tenantId/scansiona',
    testo: 'menu:pagine.scansiona',
    visibile: almeno('registri', 'scrittura'),
  },
  {
    to: '/t/$tenantId/pulizie/storico',
    testo: 'menu:pagine.storicoPulizie',
    visibile: almeno('registri'),
  },
  { to: '/t/$tenantId/emergenze', testo: 'menu:pagine.emergenze', visibile: almeno('registri') },
  { to: '/t/$tenantId/ispezione', testo: 'menu:pagine.ispezione', visibile: almeno('registri') },
  {
    to: '/t/$tenantId/preparazione-controllo',
    testo: 'menu:pagine.preparazioneControllo',
    visibile: almeno('dashboard'),
  },
  {
    to: '/t/$tenantId/impostazioni/strumenti',
    testo: 'altro:strumenti',
    visibile: unoTra('config_registri', 'manutenzioni'),
  },
  { to: '/t/$tenantId/analisi', testo: 'altro:analisi', visibile: unoTra('piano', 'registri') },
  { to: '/t/$tenantId/procedure', testo: 'altro:procedure', visibile: almeno('piano') },
  {
    to: '/t/$tenantId/impostazioni/materie-prime',
    testo: 'altro:materiePrime',
    visibile: almeno('anagrafica'),
  },
  // ── fine corsia A ──
  // ── corsia B ──
  {
    to: '/t/$tenantId/impostazioni/ricette',
    testo: 'altro:ricette',
    visibile: almeno('config_registri'),
  },
  {
    to: '/t/$tenantId/impostazioni/schede-materie',
    testo: 'altro:schedeMaterie',
    visibile: unoTra('anagrafica', 'config_registri'),
  },
  {
    to: '/t/$tenantId/allergeni',
    testo: 'altro:matriceAllergeni',
    visibile: almeno('config_registri'),
  },
  { to: '/t/$tenantId/contaminazione', testo: 'altro:contaminazione', visibile: almeno('piano') },
  {
    to: '/t/$tenantId/etichette-interne',
    testo: 'altro:etichetteInterne',
    visibile: almeno('registri'),
  },
  { to: '/t/$tenantId/giacenze', testo: 'altro:giacenze', visibile: almeno('registri') },
  {
    to: '/t/$tenantId/impostazioni/rifiuti',
    testo: 'altro:rifiuti',
    visibile: almeno('config_registri'),
  },
  { to: '/t/$tenantId/organigramma', testo: 'altro:organigramma', visibile: almeno('anagrafica') },
  {
    to: '/t/$tenantId/impostazioni/regione',
    testo: 'altro:regione',
    visibile: almeno('formazione'),
  },
  { to: '/t/$tenantId/personale/disponibilita', testo: 'altro:disponibilita' },
  // ── fine corsia B ──
];

/**
 * F-404 (collaudo B-10): parole dei clienti per pagina, usate dalla ricerca globale e dal filtro
 * del Menu. Una pagina senza voce si trova solo dal nome.
 */
export const SINONIMI_PAGINA: Readonly<Partial<Record<string, ChiaveSinonimi>>> = {
  '/t/$tenantId/oggi': 'oggi',
  '/t/$tenantId/pulizie': 'pulizie',
  '/t/$tenantId/pulizie/storico': 'storicoPulizie',
  '/t/$tenantId/impostazioni/piano-pulizie': 'pianoPulizie',
  '/t/$tenantId/ricevi-merce': 'riceviMerce',
  '/t/$tenantId/lotti': 'lotti',
  '/t/$tenantId/ddt': 'ddt',
  '/t/$tenantId/registri': 'registri',
  '/t/$tenantId/nc': 'nc',
  '/t/$tenantId/documenti': 'documenti',
  '/t/$tenantId/ispezione': 'ispezione',
  '/t/$tenantId/preparazione-controllo': 'preparazioneControllo',
  '/t/$tenantId/etichette-interne': 'etichette',
  '/t/$tenantId/giacenze': 'giacenze',
  '/t/$tenantId/impostazioni/punti-controllo': 'punti',
  '/t/$tenantId/calendario': 'calendario',
  '/t/$tenantId/formazione': 'formazione',
  '/t/$tenantId/impostazioni/persone': 'persone',
  '/t/$tenantId/emergenze': 'emergenze',
  '/t/$tenantId/scansiona': 'scansiona',
  '/t/$tenantId/tracciabilita': 'tracciabilita',
  '/t/$tenantId/impostazioni/fornitori': 'fornitori',
};

/** Radice di una parola: senza l'ultima vocale («etichetta» → «etichett», «controllo» → «controll»). */
function radice(parola: string): string {
  return parola.length >= 5 ? parola.replace(/[aeiou]$/, '') : parola;
}

/**
 * Vero se il testo cercato corrisponde al nome della pagina o alle sue parole: ogni parola
 * cercata deve trovarsi (anche solo con la radice, all'inizio di una parola) nel nome o tra i
 * sinonimi. «temperatura frigo» trova «Controlli di oggi», «etichetta» trova «Etichette interne».
 */
export function corrispondePagina(nome: string, sinonimi: string, cercato: string): boolean {
  const parole = normalizza(cercato).split(/\s+/).filter(Boolean);
  if (parole.length === 0) return true;
  const testo = normalizza(`${nome} ${sinonimi}`);
  const pezzi = testo.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return parole.every((p) => {
    if (testo.includes(p)) return true;
    const r = radice(p);
    return r.length >= 4 && pezzi.some((x) => x.startsWith(r));
  });
}

/** Pagine consentite dal contesto (senza contesto: solo quelle sempre visibili). */
export function pagineConsentite(contesto: ContestoPagine | undefined): PaginaRicerca[] {
  return PAGINE_RICERCA.filter((p) => !p.visibile || (contesto ? p.visibile(contesto) : false));
}

/** Confronto senza maiuscole né accenti ("tracciabilita" trova "Tracciabilità"). */
export function normalizza(testo: string): string {
  return testo
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}
