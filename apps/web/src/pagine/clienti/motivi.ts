import { dataLocale, type Cliente } from '@haccp/shared';
import { giorniDallUltima } from './ordina.js';

/**
 * F-434: perché un cliente richiede attenzione, in parole, per la prima pagina «Da fare». Ordine
 * fisso e documentato (docs/ricerche/F-433-vista-consulente.md, «Prima pagina proposta»), senza
 * punteggi:
 * - «Chiama ora»: NC gravi aperte, registrazioni ferme, scadenze già superate;
 * - «Questa settimana»: altre NC aperte, controlli mancati, scadenze in arrivo (secondo il
 *   preavviso dell'azienda), riesami del piano, versioni da approvare;
 * - «Da configurare»: punti con valori di ESEMPIO, punti da configurare o nessun punto.
 * I motivi «tocca a me» sono il lavoro del consulente (approvare, configurare, riesaminare).
 */
export const GRUPPI = ['chiama', 'settimana', 'configura'] as const;
export type Gruppo = (typeof GRUPPI)[number];

export type Destinazione = 'nc' | 'registri' | 'scadenze' | 'piano' | 'punti';

/** I tipi di motivo, nell'ordine di importanza. */
export const IMPORTANZA = [
  'ncGravi',
  'ferme',
  'scadute',
  'ncAperte',
  'mancati',
  'inArrivo',
  'riesami',
  'daApprovare',
  'valoriEsempio',
  'daConfigurare',
] as const;
export type TipoMotivo = (typeof IMPORTANZA)[number];

export interface Motivo {
  tipo: TipoMotivo;
  gruppo: Gruppo;
  /** Quanti (NC, scadenze, punti…); 0 per «nessun punto» e «nessuna registrazione». */
  count: number;
  /** Da quanti giorni (calendario, ora italiana), se si sa. */
  giorni: number | null;
  /** Lavoro del consulente, non del cliente. */
  toccaAMe: boolean;
  destinazione: Destinazione;
}

const giorno = (d: Date) => Date.parse(`${dataLocale(d)}T00:00:00Z`);
/** Giorni di calendario tra una data (ISO o YYYY-MM-DD) e oggi, in ora italiana. */
function giorniDa(quando: string | null, adesso: Date): number | null {
  if (!quando) return null;
  const da = quando.length === 10 ? Date.parse(`${quando}T00:00:00Z`) : giorno(new Date(quando));
  return Math.max(0, Math.round((giorno(adesso) - da) / 86_400_000));
}

/** I motivi del cliente, già nell'ordine di importanza. */
export function motiviCliente(c: Cliente, adesso = new Date()): Motivo[] {
  const m: Motivo[] = [];
  const aggiungi = (
    tipo: TipoMotivo,
    gruppo: Gruppo,
    count: number,
    destinazione: Destinazione,
    giorni: number | null = null,
    toccaAMe = false,
  ) => {
    m.push({ tipo, gruppo, count, giorni, toccaAMe, destinazione });
  };
  if (c.ncGravi > 0)
    aggiungi('ncGravi', 'chiama', c.ncGravi, 'nc', giorniDa(c.ncGravePiuVecchia, adesso));
  if (c.registrazioniFerme) aggiungi('ferme', 'chiama', 0, 'registri', giorniDallUltima(c, adesso));
  if (c.scadute > 0)
    aggiungi('scadute', 'chiama', c.scadute, 'scadenze', giorniDa(c.scadutaPiuVecchia, adesso));
  const ncNonGravi = c.ncAperte - c.ncGravi;
  if (ncNonGravi > 0)
    aggiungi('ncAperte', 'settimana', ncNonGravi, 'nc', giorniDa(c.ncPiuVecchia, adesso));
  if (c.mancati > 0) aggiungi('mancati', 'settimana', c.mancati, 'registri');
  if (c.scadenze > c.scadute) aggiungi('inArrivo', 'settimana', c.scadenze - c.scadute, 'scadenze');
  if (c.riesami > 0) aggiungi('riesami', 'settimana', c.riesami, 'piano', null, true);
  if (c.daApprovare > 0) aggiungi('daApprovare', 'settimana', c.daApprovare, 'piano', null, true);
  if (c.valoriEsempio > 0)
    aggiungi('valoriEsempio', 'configura', c.valoriEsempio, 'punti', null, true);
  if (c.punti === 0 || c.puntiDaConfigurare > 0)
    aggiungi('daConfigurare', 'configura', c.puntiDaConfigurare, 'punti', null, true);
  return m;
}

export interface ClienteDaFare {
  cliente: Cliente;
  /** I motivi da mostrare (con «tocca a me» solo quelli del consulente). */
  motivi: Motivo[];
}

/**
 * Clienti divisi per gruppo (quello del loro primo motivo) e, dentro il gruppo, per importanza
 * del primo motivo, poi per quanti, poi da quanto tempo, poi per nome. Chi non ha motivi è «in
 * ordine»; con «tocca a me» chi ha solo motivi del cliente non compare.
 */
export function dividiPerGruppo(
  clienti: readonly Cliente[],
  { toccaAMe = false, adesso = new Date() }: { toccaAMe?: boolean; adesso?: Date } = {},
): { gruppi: Record<Gruppo, ClienteDaFare[]>; inOrdine: Cliente[] } {
  const gruppi: Record<Gruppo, ClienteDaFare[]> = { chiama: [], settimana: [], configura: [] };
  const inOrdine: Cliente[] = [];
  for (const c of clienti) {
    const tutti = motiviCliente(c, adesso);
    const motivi = toccaAMe ? tutti.filter((x) => x.toccaAMe) : tutti;
    const primo = motivi[0];
    if (primo) gruppi[primo.gruppo].push({ cliente: c, motivi });
    else if (tutti.length === 0) inOrdine.push(c);
  }
  const peso = (v: ClienteDaFare) => IMPORTANZA.indexOf(v.motivi[0]?.tipo ?? 'daConfigurare');
  for (const g of GRUPPI)
    gruppi[g].sort(
      (a, b) =>
        peso(a) - peso(b) ||
        (b.motivi[0]?.count ?? 0) - (a.motivi[0]?.count ?? 0) ||
        (b.motivi[0]?.giorni ?? 0) - (a.motivi[0]?.giorni ?? 0) ||
        a.cliente.ragioneSociale.localeCompare(b.cliente.ragioneSociale, 'it'),
    );
  inOrdine.sort((a, b) => a.ragioneSociale.localeCompare(b.ragioneSociale, 'it'));
  return { gruppi, inOrdine };
}
