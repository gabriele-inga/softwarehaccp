import type { Funzionalita } from '@haccp/shared';
import {
  Bell,
  BookOpen,
  Building2,
  Calculator,
  Calendar,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  Factory,
  FlaskConical,
  Folder,
  GitBranch,
  GraduationCap,
  Handshake,
  Layers,
  Leaf,
  ListChecks,
  MapPin,
  Package,
  ScanSearch,
  ShieldCheck,
  Tag,
  Tags,
  TriangleAlert,
  Truck,
  Users,
  Utensils,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

/**
 * F-261: il menu dell'azienda. Cinque sezioni; ogni sezione ha delle voci (quelle della barra
 * laterale su desktop); ogni voce raccoglie una o più pagine, la prima è quella che si apre.
 * Le impostazioni stanno in gruppi a parte. La pagina «Menu» (ex «Altro») elenca tutte le pagine.
 *
 * Ogni pagina dichiara quando è visibile con le stesse condizioni che aveva in «Altro» (permessi
 * effettivi, capacità e funzioni del piano: docs/08). È solo interfaccia: i permessi li verifica
 * sempre il server.
 */
export interface ContestoMenu {
  permessi: Record<Funzionalita, { livello: string }>;
  capacita: readonly string[];
  funzioni: readonly string[];
}

type Regola = (c: ContestoMenu) => boolean;

const ha =
  (f: Funzionalita): Regola =>
  (c) =>
    c.permessi[f].livello !== 'nessuno';
const scrive =
  (f: Funzionalita): Regola =>
  (c) =>
    ['scrittura', 'gestione'].includes(c.permessi[f].livello);
const gestisce =
  (f: Funzionalita): Regola =>
  (c) =>
    c.permessi[f].livello === 'gestione';
const funzione =
  (nome: string): Regola =>
  (c) =>
    c.funzioni.includes(nome);
const capacita =
  (nome: string): Regola =>
  (c) =>
    c.capacita.includes(nome);
const unaTra =
  (...regole: Regola[]): Regola =>
  (c) =>
    regole.some((r) => r(c));
const tutte =
  (...regole: Regola[]): Regola =>
  (c) =>
    regole.every((r) => r(c));
const sempre: Regola = () => true;

interface DefPagina {
  to: `/t/$tenantId/${string}`;
  etichetta: `altro:${string}` | `menu:pagine.${string}`;
  visibile: Regola;
}
interface DefVoce {
  id: string;
  Icona: LucideIcon;
  pagine: readonly DefPagina[];
}
interface DefSezione {
  id: string;
  voci: readonly DefVoce[];
}

const SEZIONI = [
  {
    id: 'oggi',
    voci: [
      {
        id: 'controlli',
        Icona: ClipboardCheck,
        pagine: [
          {
            to: '/t/$tenantId/oggi',
            etichetta: 'menu:pagine.controlliOggi',
            visibile: scrive('registri'),
          },
          {
            to: '/t/$tenantId/pulizie',
            etichetta: 'menu:pagine.pulizie',
            visibile: scrive('registri'),
          },
          {
            to: '/t/$tenantId/scansiona',
            etichetta: 'menu:pagine.scansiona',
            visibile: scrive('registri'),
          },
        ],
      },
      {
        id: 'registri',
        Icona: ClipboardList,
        pagine: [
          {
            to: '/t/$tenantId/registri',
            etichetta: 'menu:pagine.registri',
            visibile: ha('registri'),
          },
          {
            to: '/t/$tenantId/pulizie/storico',
            etichetta: 'menu:pagine.storicoPulizie',
            visibile: ha('registri'),
          },
        ],
      },
      {
        id: 'nc',
        Icona: TriangleAlert,
        pagine: [
          { to: '/t/$tenantId/nc', etichetta: 'menu:pagine.nc', visibile: ha('nc') },
          {
            to: '/t/$tenantId/emergenze',
            etichetta: 'menu:pagine.emergenze',
            visibile: ha('registri'),
          },
        ],
      },
      {
        id: 'calendario',
        Icona: Calendar,
        pagine: [
          {
            to: '/t/$tenantId/calendario',
            etichetta: 'altro:calendario',
            visibile: funzione('calendario_attivita'),
          },
        ],
      },
    ],
  },
  {
    id: 'produzione',
    voci: [
      {
        id: 'ricevimento',
        Icona: Package,
        pagine: [
          { to: '/t/$tenantId/lotti', etichetta: 'altro:lotti', visibile: ha('registri') },
          { to: '/t/$tenantId/ddt', etichetta: 'altro:ddt', visibile: ha('registri') },
        ],
      },
      {
        id: 'preparazioni',
        Icona: Layers,
        pagine: [
          {
            to: '/t/$tenantId/preparazioni',
            etichetta: 'altro:preparazioni',
            visibile: ha('registri'),
          },
        ],
      },
      {
        id: 'lottiProduzione',
        Icona: Factory,
        pagine: [
          {
            to: '/t/$tenantId/lotti-produzione',
            etichetta: 'altro:lottiProduzione',
            visibile: ha('produzione'),
          },
        ],
      },
      {
        id: 'spedizioni',
        Icona: Truck,
        pagine: [
          {
            to: '/t/$tenantId/spedizioni',
            etichetta: 'altro:spedizioni',
            visibile: ha('spedizioni'),
          },
          {
            to: '/t/$tenantId/spedizioni/clienti',
            etichetta: 'altro:clientiSpedizioni',
            visibile: ha('anagrafica'),
          },
        ],
      },
      {
        id: 'tracciabilita',
        Icona: GitBranch,
        pagine: [
          {
            to: '/t/$tenantId/tracciabilita',
            etichetta: 'altro:tracciabilita',
            visibile: ha('registri'),
          },
          {
            to: '/t/$tenantId/tracciabilita/clienti',
            etichetta: 'altro:richiamo',
            visibile: ha('richiami'),
          },
          {
            to: '/t/$tenantId/richiami',
            etichetta: 'altro:registroRichiami',
            visibile: ha('richiami'),
          },
        ],
      },
    ],
  },
  // ── corsia B ──
  {
    id: 'prodotti',
    voci: [
      {
        id: 'ricette',
        Icona: Utensils,
        pagine: [
          {
            to: '/t/$tenantId/impostazioni/ricette',
            etichetta: 'altro:ricette',
            visibile: ha('config_registri'),
          },
        ],
      },
      {
        id: 'materie',
        Icona: Leaf,
        pagine: [
          {
            to: '/t/$tenantId/impostazioni/materie-prime',
            etichetta: 'altro:materiePrime',
            visibile: ha('anagrafica'),
          },
          {
            to: '/t/$tenantId/impostazioni/schede-materie',
            etichetta: 'altro:schedeMaterie',
            visibile: unaTra(ha('anagrafica'), ha('config_registri')),
          },
          {
            to: '/t/$tenantId/allergeni',
            etichetta: 'altro:matriceAllergeni',
            visibile: ha('config_registri'),
          },
          {
            to: '/t/$tenantId/contaminazione',
            etichetta: 'altro:contaminazione',
            visibile: ha('piano'),
          },
        ],
      },
      {
        id: 'etichette',
        Icona: Tag,
        pagine: [
          {
            to: '/t/$tenantId/etichette-interne',
            etichetta: 'altro:etichetteInterne',
            visibile: ha('registri'),
          },
          { to: '/t/$tenantId/giacenze', etichetta: 'altro:giacenze', visibile: ha('registri') },
        ],
      },
      {
        id: 'foodCost',
        Icona: Calculator,
        pagine: [
          { to: '/t/$tenantId/food-cost', etichetta: 'altro:foodCost', visibile: ha('food_cost') },
        ],
      },
    ],
  },
  // ── fine corsia B ──
  {
    id: 'piano',
    voci: [
      {
        id: 'piano',
        Icona: ShieldCheck,
        pagine: [
          { to: '/t/$tenantId/piano', etichetta: 'altro:pianoHaccp', visibile: ha('piano') },
          { to: '/t/$tenantId/matrice-rischio', etichetta: 'altro:matrice', visibile: ha('piano') },
          { to: '/t/$tenantId/riferimenti', etichetta: 'altro:riferimenti', visibile: ha('piano') },
        ],
      },
      {
        id: 'manuale',
        Icona: BookOpen,
        pagine: [
          {
            to: '/t/$tenantId/documenti/manuale',
            etichetta: 'altro:manualeHaccp',
            visibile: ha('documenti'),
          },
          { to: '/t/$tenantId/procedure', etichetta: 'altro:procedure', visibile: ha('piano') },
          { to: '/t/$tenantId/cultura', etichetta: 'altro:cultura', visibile: ha('piano') },
        ],
      },
      {
        id: 'documenti',
        Icona: Folder,
        pagine: [
          {
            to: '/t/$tenantId/documenti',
            etichetta: 'menu:pagine.documenti',
            visibile: ha('documenti'),
          },
          {
            to: '/t/$tenantId/documenti/modelli',
            etichetta: 'menu:pagine.modelliDocumento',
            visibile: ha('documenti'),
          },
          { to: '/t/$tenantId/moduli', etichetta: 'altro:moduli', visibile: scrive('export') },
        ],
      },
      {
        id: 'formazione',
        Icona: GraduationCap,
        pagine: [
          {
            to: '/t/$tenantId/formazione',
            etichetta: 'altro:formazione',
            visibile: ha('formazione'),
          },
          {
            to: '/t/$tenantId/personale/disponibilita',
            etichetta: 'altro:disponibilita',
            visibile: sempre,
          },
        ],
      },
    ],
  },
  {
    id: 'verifiche',
    voci: [
      {
        id: 'audit',
        Icona: FlaskConical,
        pagine: [
          {
            to: '/t/$tenantId/verifiche',
            etichetta: 'altro:verifiche',
            visibile: tutte(funzione('audit_interni'), ha('piano')),
          },
          {
            to: '/t/$tenantId/analisi',
            etichetta: 'altro:analisi',
            visibile: unaTra(ha('piano'), ha('registri')),
          },
          // F-436: verbali delle visite (di solito del consulente).
          {
            to: '/t/$tenantId/verbali',
            etichetta: 'altro:verbali',
            visibile: ha('piano'),
          },
        ],
      },
      {
        id: 'attrezzature',
        Icona: Wrench,
        pagine: [
          {
            to: '/t/$tenantId/impostazioni/attrezzature',
            etichetta: 'altro:attrezzature',
            visibile: unaTra(ha('config_registri'), ha('manutenzioni')),
          },
          {
            to: '/t/$tenantId/impostazioni/strumenti',
            etichetta: 'altro:strumenti',
            visibile: unaTra(ha('config_registri'), ha('manutenzioni')),
          },
        ],
      },
      {
        id: 'controllo',
        Icona: ScanSearch,
        pagine: [
          {
            to: '/t/$tenantId/preparazione-controllo',
            etichetta: 'menu:pagine.preparazioneControllo',
            visibile: ha('dashboard'),
          },
          {
            to: '/t/$tenantId/ispezione',
            etichetta: 'menu:pagine.ispezione',
            visibile: ha('registri'),
          },
        ],
      },
      {
        id: 'statistiche',
        Icona: ChartColumn,
        pagine: [
          {
            to: '/t/$tenantId/statistiche',
            etichetta: 'altro:statistiche',
            visibile: ha('report'),
          },
          {
            to: '/t/$tenantId/cruscotto-produzione',
            etichetta: 'altro:cruscottoProduzione',
            visibile: ha('report'),
          },
          {
            to: '/t/$tenantId/report',
            etichetta: 'altro:report',
            visibile: tutte(funzione('report_avanzati'), ha('dashboard')),
          },
          {
            to: '/t/$tenantId/esportazioni',
            etichetta: 'altro:esportazioni',
            visibile: ha('export'),
          },
          { to: '/t/$tenantId/audit', etichetta: 'altro:audit', visibile: ha('audit') },
        ],
      },
    ],
  },
] as const satisfies readonly DefSezione[];

const GRUPPI = [
  {
    id: 'azienda',
    Icona: Building2,
    pagine: [
      {
        to: '/t/$tenantId/impostazioni/azienda',
        etichetta: 'altro:datiAzienda',
        visibile: ha('anagrafica'),
      },
      {
        to: '/t/$tenantId/impostazioni/dati-legali',
        etichetta: 'altro:datiLegali',
        visibile: ha('anagrafica'),
      },
      {
        to: '/t/$tenantId/impostazioni/regione',
        etichetta: 'altro:regione',
        visibile: ha('formazione'),
      },
      {
        to: '/t/$tenantId/impostazioni/conservazione',
        etichetta: 'altro:conservazione',
        visibile: capacita('export_completo'),
      },
    ],
  },
  {
    id: 'sedi',
    Icona: MapPin,
    pagine: [
      { to: '/t/$tenantId/impostazioni/sedi', etichetta: 'altro:sedi', visibile: ha('anagrafica') },
      {
        to: '/t/$tenantId/impostazioni/planimetrie',
        etichetta: 'altro:planimetrie',
        visibile: ha('registri'),
      },
    ],
  },
  {
    id: 'persone',
    Icona: Users,
    pagine: [
      {
        to: '/t/$tenantId/impostazioni/persone',
        etichetta: 'altro:persone',
        visibile: ha('utenti'),
      },
      {
        to: '/t/$tenantId/impostazioni/addetti',
        etichetta: 'altro:addetti',
        visibile: ha('anagrafica'),
      },
      {
        to: '/t/$tenantId/organigramma',
        etichetta: 'altro:organigramma',
        visibile: ha('anagrafica'),
      },
      {
        to: '/t/$tenantId/impostazioni/dispositivi',
        etichetta: 'altro:dispositivi',
        visibile: ha('utenti'),
      },
    ],
  },
  {
    id: 'registri',
    Icona: ListChecks,
    pagine: [
      {
        to: '/t/$tenantId/impostazioni/punti-controllo',
        etichetta: 'altro:punti',
        visibile: ha('config_registri'),
      },
      {
        to: '/t/$tenantId/impostazioni/modelli',
        etichetta: 'altro:modelli',
        visibile: ha('config_registri'),
      },
      {
        // F-407: solo chi può cambiarli (l'api lo verifica comunque).
        to: '/t/$tenantId/impostazioni/plausibilita',
        etichetta: 'altro:plausibilita',
        visibile: gestisce('config_registri'),
      },
      {
        to: '/t/$tenantId/impostazioni/piano-pulizie',
        etichetta: 'altro:pianoPulizie',
        visibile: ha('config_registri'),
      },
      {
        to: '/t/$tenantId/impostazioni/infestanti',
        etichetta: 'altro:infestanti',
        visibile: ha('config_registri'),
      },
      {
        to: '/t/$tenantId/impostazioni/rifiuti',
        etichetta: 'altro:rifiuti',
        visibile: ha('config_registri'),
      },
    ],
  },
  {
    id: 'fornitori',
    Icona: Handshake,
    pagine: [
      {
        to: '/t/$tenantId/impostazioni/fornitori',
        etichetta: 'altro:fornitori',
        visibile: ha('anagrafica'),
      },
    ],
  },
  {
    id: 'nc',
    Icona: TriangleAlert,
    pagine: [
      {
        to: '/t/$tenantId/impostazioni/gravita',
        etichetta: 'altro:gravita',
        visibile: gestisce('nc'),
      },
      {
        to: '/t/$tenantId/impostazioni/checklist-verifica',
        etichetta: 'altro:checklistVerifica',
        visibile: tutte(funzione('audit_interni'), scrive('piano')),
      },
    ],
  },
  {
    id: 'notifiche',
    Icona: Bell,
    pagine: [
      {
        to: '/t/$tenantId/impostazioni/notifiche',
        etichetta: 'altro:regoleNotifica',
        visibile: gestisce('notifiche'),
      },
    ],
  },
  {
    id: 'documentiLotti',
    Icona: Tags,
    pagine: [
      {
        to: '/t/$tenantId/impostazioni/categorie-documento',
        etichetta: 'altro:categorieDocumento',
        visibile: gestisce('documenti'),
      },
      {
        to: '/t/$tenantId/codici-lotto',
        etichetta: 'altro:codiciLotto',
        visibile: ha('config_registri'),
      },
    ],
  },
] as const satisfies readonly DefVoce[];

export type SezioneMenu = (typeof SEZIONI)[number];
export type VoceMenu = SezioneMenu['voci'][number];
export type GruppoImpostazioni = (typeof GRUPPI)[number];
export type PaginaMenu = (VoceMenu | GruppoImpostazioni)['pagine'][number];
export type IdSezione = SezioneMenu['id'];
export type IdVoce = VoceMenu['id'];
export type IdGruppo = GruppoImpostazioni['id'];

export const SEZIONI_MENU: readonly SezioneMenu[] = SEZIONI;
export const GRUPPI_IMPOSTAZIONI: readonly GruppoImpostazioni[] = GRUPPI;

/** Percorso reale di una pagina del menu nell'azienda `tenantId`. */
export function percorsoPagina(pagina: { to: string }, tenantId: string): string {
  return pagina.to.replace('$tenantId', tenantId);
}

/** Pagine di una voce (o di un gruppo) che il contesto consente; senza contesto nessuna. */
export function pagineVisibili<P extends { visibile: Regola }>(
  pagine: readonly P[],
  contesto: ContestoMenu | undefined,
): P[] {
  return contesto ? pagine.filter((p) => p.visibile(contesto)) : [];
}

export interface VoceVisibile {
  voce: VoceMenu;
  pagine: PaginaMenu[];
}
export interface SezioneVisibile {
  sezione: SezioneMenu;
  voci: VoceVisibile[];
}

/** Sezioni con le sole voci che hanno almeno una pagina visibile (la prima è quella da aprire). */
export function sezioniVisibili(contesto: ContestoMenu | undefined): SezioneVisibile[] {
  return SEZIONI_MENU.map((sezione) => ({
    sezione,
    voci: sezione.voci
      .map((voce) => ({ voce, pagine: pagineVisibili<PaginaMenu>(voce.pagine, contesto) }))
      .filter((v) => v.pagine.length > 0),
  })).filter((s) => s.voci.length > 0);
}

export interface GruppoVisibile {
  gruppo: GruppoImpostazioni;
  pagine: PaginaMenu[];
}

export function gruppiVisibili(contesto: ContestoMenu | undefined): GruppoVisibile[] {
  return GRUPPI_IMPOSTAZIONI.map((gruppo) => ({
    gruppo,
    pagine: pagineVisibili<PaginaMenu>(gruppo.pagine, contesto),
  })).filter((g) => g.pagine.length > 0);
}

/**
 * Voce a cui appartiene il percorso corrente: quella con la pagina dal percorso più lungo che lo
 * contiene (così `/documenti/manuale` è di «Manuale e procedure» e non di «Documenti»).
 */
export function voceDelPercorso(
  percorso: string,
  tenantId: string,
  sezioni: readonly SezioneVisibile[],
): VoceVisibile | undefined {
  let migliore: { voce: VoceVisibile; lunghezza: number } | undefined;
  for (const { voci } of sezioni) {
    for (const voce of voci) {
      for (const pagina of voce.pagine) {
        const base = percorsoPagina(pagina, tenantId);
        if (percorso === base || percorso.startsWith(`${base}/`)) {
          if (!migliore || base.length > migliore.lunghezza) {
            migliore = { voce, lunghezza: base.length };
          }
        }
      }
    }
  }
  return migliore?.voce;
}

// ── corsia A ──
/**
 * F-262: le azioni rapide della pagina iniziale riusano le condizioni del menu, così un'azione
 * compare solo a chi vede anche la pagina che apre.
 */
const TUTTE_LE_PAGINE: readonly DefPagina[] = [
  ...(SEZIONI as readonly DefSezione[]).flatMap((s) => s.voci.flatMap((v) => v.pagine)),
  ...(GRUPPI as readonly DefVoce[]).flatMap((g) => g.pagine),
];

/** Vero se la pagina del menu `to` è visibile nel contesto (stessa regola della barra laterale). */
export function paginaConsentita(
  to: PaginaMenu['to'],
  contesto: ContestoMenu | undefined,
): boolean {
  if (!contesto) return false;
  return TUTTE_LE_PAGINE.find((p) => p.to === to)?.visibile(contesto) ?? false;
}

/** Vero se nel contesto la funzionalità si può almeno leggere. */
export function puoLeggere(f: Funzionalita, contesto: ContestoMenu | undefined): boolean {
  return contesto ? ha(f)(contesto) : false;
}

/** Vero se nel contesto la funzionalità si può scrivere (pagine «nuovo…», fuori dal menu). */
export function puoScrivere(f: Funzionalita, contesto: ContestoMenu | undefined): boolean {
  return contesto ? scrive(f)(contesto) : false;
}
// ── fine corsia A ──
