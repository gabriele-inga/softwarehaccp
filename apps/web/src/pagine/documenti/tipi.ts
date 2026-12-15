/**
 * F-263: conti e aspetto dei tipi di documento (le categorie dell'azienda) per la pagina a card.
 * Tutto si ricava dall'elenco dei documenti e delle categorie che l'API già fornisce.
 */
import type { CategoriaDocumento, Documento } from '@haccp/shared';
import type { ColoreRiquadro } from '@haccp/ui';
import {
  Award,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  Handshake,
  Landmark,
  ListChecks,
  ScrollText,
  ShieldCheck,
  SprayCan,
  Stamp,
  Truck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { TIPO_TUTTI, type RicercaDocumenti } from './ricerca.js';

export interface AspettoTipo {
  /** Nome della regola che ha scelto l'icona (`generico` se nessuna parola è stata riconosciuta). */
  id: string;
  Icona: LucideIcon;
  colore: ColoreRiquadro;
}

/**
 * Icona di un tipo dalle parole del suo nome. È solo presentazione: le categorie le crea
 * l'azienda con i nomi che vuole, quindi non c'è un elenco fisso e chi non viene riconosciuto ha
 * l'icona generica. Vale la prima regola che corrisponde (i fornitori prima delle schede, il
 * manuale prima del piano). Azzurro per ciò che riguarda l'autocontrollo, acciaio per le carte
 * dell'azienda: ambra e rosso restano alle scadenze e alle non conformità.
 */
const REGOLE: readonly (AspettoTipo & { parole: RegExp })[] = [
  { id: 'fornitori', parole: /fornitor/, Icona: Truck, colore: 'acciaio' },
  {
    id: 'scheda',
    parole: /sched[ae] tecnic|sched[ae] di sicurezza|specifich/,
    Icona: ScrollText,
    colore: 'acciaio',
  },
  { id: 'haccp', parole: /haccp/, Icona: ShieldCheck, colore: 'azzurro' },
  { id: 'manuale', parole: /manual/, Icona: BookOpen, colore: 'azzurro' },
  { id: 'piano', parole: /\bpian[oi]\b|autocontroll/, Icona: ClipboardList, colore: 'azzurro' },
  {
    id: 'procedura',
    parole: /procedur|istruzion|protocoll/,
    Icona: ListChecks,
    colore: 'azzurro',
  },
  {
    id: 'analisi',
    parole: /analisi|laborator|rapport[oi] di prova|campion|tampon/,
    Icona: FlaskConical,
    colore: 'azzurro',
  },
  {
    id: 'formazione',
    parole: /formazion|\bcors[oi]\b|addestr/,
    Icona: GraduationCap,
    colore: 'azzurro',
  },
  {
    id: 'attestato',
    parole: /attestat|certificat|diplom|abilitaz|idoneit/,
    Icona: Award,
    colore: 'azzurro',
  },
  {
    id: 'contratto',
    parole: /contratt|appalt|incaric|convenzion/,
    Icona: Handshake,
    colore: 'acciaio',
  },
  {
    id: 'autorizzazione',
    parole: /\bscia\b|notifica|autorizzaz|licenz|riconosciment|nulla osta/,
    Icona: Stamp,
    colore: 'acciaio',
  },
  { id: 'visura', parole: /visur|camerale|statut/, Icona: Landmark, colore: 'acciaio' },
  {
    id: 'manutenzione',
    parole: /manutenz|attrezzatur|taratur|impiant/,
    Icona: Wrench,
    colore: 'acciaio',
  },
  {
    id: 'pulizia',
    parole: /pulizi|sanific|disinfest|derattizz|infestant/,
    Icona: SprayCan,
    colore: 'acciaio',
  },
  {
    id: 'verbale',
    parole: /verbal|ispezion|controll[oi] ufficial|audit/,
    Icona: ClipboardCheck,
    colore: 'acciaio',
  },
];

const GENERICO: AspettoTipo = { id: 'generico', Icona: FileText, colore: 'acciaio' };
/** La card «Tutti i documenti» e l'elenco senza un tipo. */
export const ASPETTO_TUTTI: AspettoTipo = { id: 'tutti', Icona: FolderOpen, colore: 'azzurro' };

/** Minuscole senza accenti: «Idoneità» e «idoneita» sono la stessa parola. */
export const semplifica = (testo: string) =>
  testo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function aspettoTipo(nome: string): AspettoTipo {
  const n = semplifica(nome);
  return REGOLE.find((r) => r.parole.test(n)) ?? GENERICO;
}

export interface ConteggioTipo {
  totale: number;
  scaduti: number;
  inScadenza: number;
}

const zero = (): ConteggioTipo => ({ totale: 0, scaduti: 0, inScadenza: 0 });

function aggiungi(c: ConteggioTipo, d: Documento): void {
  c.totale += 1;
  if (d.statoScadenza === 'scaduto') c.scaduti += 1;
  if (d.statoScadenza === 'in_scadenza') c.inScadenza += 1;
}

/** Documenti, scaduti e in scadenza: in tutto e per categoria. */
export function contaPerTipo(documenti: readonly Documento[]): {
  tutti: ConteggioTipo;
  perTipo: ReadonlyMap<string, ConteggioTipo>;
} {
  const tutti = zero();
  const perTipo = new Map<string, ConteggioTipo>();
  for (const d of documenti) {
    aggiungi(tutti, d);
    const c = perTipo.get(d.categoria.id) ?? zero();
    aggiungi(c, d);
    perTipo.set(d.categoria.id, c);
  }
  return { tutti, perTipo };
}

export interface SchedaTipo {
  id: string;
  nome: string;
  conteggio: ConteggioTipo;
}

/**
 * Le card dei tipi, nell'ordine dell'elenco delle categorie: quelle attive (anche vuote, perché
 * dicono che cosa si può archiviare), quelle disattivate solo se hanno ancora documenti e, in
 * coda, le categorie che compaiono nei documenti ma non nell'elenco.
 */
export function schedeTipi(
  categorie: readonly Pick<CategoriaDocumento, 'id' | 'nome' | 'attiva'>[],
  documenti: readonly Documento[],
): SchedaTipo[] {
  const { perTipo } = contaPerTipo(documenti);
  const schede: SchedaTipo[] = categorie
    .filter((c) => c.attiva || perTipo.has(c.id))
    .map((c) => ({ id: c.id, nome: c.nome, conteggio: perTipo.get(c.id) ?? zero() }));
  const note = new Set(categorie.map((c) => c.id));
  for (const d of documenti) {
    if (note.has(d.categoria.id)) continue;
    note.add(d.categoria.id);
    schede.push({
      id: d.categoria.id,
      nome: d.categoria.nome,
      conteggio: perTipo.get(d.categoria.id) ?? zero(),
    });
  }
  return schede;
}

/**
 * I documenti dell'elenco aperto: del tipo scelto (o tutti), con il testo nel titolo (senza
 * badare a maiuscole e accenti), lo stato della scadenza e, se chiesto, solo quelli dell'azienda.
 */
export function filtraDocumenti(
  documenti: readonly Documento[],
  { tipo, q, scadenza, aziendali }: RicercaDocumenti,
): Documento[] {
  const cercato = q ? semplifica(q.trim()) : '';
  return documenti.filter(
    (d) =>
      (tipo === undefined || tipo === TIPO_TUTTI || d.categoria.id === tipo) &&
      (cercato === '' || semplifica(d.titolo).includes(cercato)) &&
      (scadenza === undefined || d.statoScadenza === scadenza) &&
      (!aziendali || d.sedeId === null),
  );
}

/**
 * Gli ultimi documenti caricati: l'elenco dell'API porta la data di caricamento della versione
 * in vigore (non una data di modifica), quindi chi è ancora in attesa di approvazione non c'è.
 */
export function ultimiCaricati(documenti: readonly Documento[], quanti: number): Documento[] {
  const istante = (d: Documento) => Date.parse(d.versioneCorrente?.caricataIl ?? '');
  return documenti
    .filter((d) => d.versioneCorrente !== null)
    .sort((a, b) => istante(b) - istante(a))
    .slice(0, quanti);
}
