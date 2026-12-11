/**
 * Organigramma (F-227, corsia B): addetti attivi al giorno dato, raggruppati per sede e mansione,
 * con i Responsabili HACCP in carica e il ruolo nell'app degli utenti collegati. Solo lettura,
 * dentro `withTenant`. `sedi` limita la vista alle sedi di chi la chiede (`'*'` = tutte).
 */
import { and, eq, inArray } from 'drizzle-orm';
import { elencoAddetti, storicoResponsabili, type RigaAddetto } from './addetti.js';
import type { Tx } from './client.js';
import { membership } from './schema.js';
import { elencoSedi } from './sedi.js';

type Ruolo = (typeof membership.$inferSelect)['ruolo'];
export interface PersonaOrganigramma {
  addettoId: string;
  nome: string;
  mansione: string | null;
  ruolo: Ruolo | null;
}
export interface GruppoOrganigramma {
  mansione: string | null;
  addetti: PersonaOrganigramma[];
}
type ResponsabileOrganigramma = PersonaOrganigramma & { dal: string };
export interface Organigramma {
  data: string;
  responsabileAziendale: ResponsabileOrganigramma | null;
  sedi: {
    id: string;
    nome: string;
    responsabile: ResponsabileOrganigramma | null;
    gruppi: GruppoOrganigramma[];
  }[];
  senzaSede: GruppoOrganigramma[];
}

const confronta = (a: string, b: string) => a.localeCompare(b, 'it', { sensitivity: 'base' });

function raggruppa(persone: PersonaOrganigramma[]): GruppoOrganigramma[] {
  const gruppi = new Map<string | null, PersonaOrganigramma[]>();
  for (const p of persone) {
    const chiave = p.mansione?.trim() ? p.mansione.trim() : null;
    gruppi.set(chiave, [...(gruppi.get(chiave) ?? []), p]);
  }
  return [...gruppi.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : confronta(a, b)))
    .map(([mansione, addetti]) => ({ mansione, addetti }));
}

export async function organigramma(
  tx: Tx,
  o: { oggi: string; sedi: '*' | readonly string[] },
): Promise<Organigramma> {
  const visibile = (s: string) => o.sedi === '*' || o.sedi.includes(s);
  const tutti = await elencoAddetti(tx, {});
  const attivi = tutti.filter(
    (a) => a.attivo && (a.dataCessazione === null || a.dataCessazione > o.oggi),
  );
  const utenti = attivi.flatMap((a) => (a.utenteId ? [a.utenteId] : []));
  const ruoli = new Map<string, Ruolo>(
    utenti.length
      ? (
          await tx
            .select({ utenteId: membership.utenteId, ruolo: membership.ruolo })
            .from(membership)
            .where(and(inArray(membership.utenteId, utenti), eq(membership.stato, 'attivo')))
        ).map((r) => [r.utenteId, r.ruolo])
      : [],
  );
  const persona = (a: RigaAddetto): PersonaOrganigramma => ({
    addettoId: a.id,
    nome: `${a.nome} ${a.cognome}`,
    mansione: a.mansione,
    ruolo: a.utenteId ? (ruoli.get(a.utenteId) ?? null) : null,
  });
  const inCarica = (await storicoResponsabili(tx)).filter(
    (r) => r.dal <= o.oggi && (r.al === null || r.al >= o.oggi),
  );
  const responsabile = (sedeId: string | null) => {
    const r = inCarica.find((x) => x.sedeId === sedeId);
    const a = r ? tutti.find((x) => x.id === r.addettoId) : undefined;
    return r && a ? { ...persona(a), dal: r.dal } : null;
  };
  const sedi = (await elencoSedi(tx)).filter((s) => visibile(s.id));
  return {
    data: o.oggi,
    responsabileAziendale: responsabile(null),
    sedi: sedi.map((s) => ({
      id: s.id,
      nome: s.nome,
      responsabile: responsabile(s.id),
      gruppi: raggruppa(attivi.filter((a) => a.sedi.includes(s.id)).map(persona)),
    })),
    senzaSede: raggruppa(attivi.filter((a) => a.sedi.length === 0).map(persona)),
  };
}
