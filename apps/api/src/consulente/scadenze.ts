/**
 * F-431: scadenziario unico del consulente. Per ogni azienda in cui si è Consulente, nel contesto
 * di quella azienda (RLS del tenant e delle sedi della membership), le scadenze di documenti,
 * attestati, manutenzioni, verifiche degli strumenti e riesami del piano fino a `a`; ogni voce
 * resta solo se la membership può leggere il modulo in quella sede (`verificaPermesso`, con gli
 * override), come farebbero le rotte dell'azienda.
 */
import {
  attestatiInScadenza,
  documentiInScadenza,
  manutenzioniInScadenza,
  riesamiInScadenza,
  strumentiInScadenza,
  withTenant,
  type Db,
  type ScadenzaDaValutare,
  type Tx,
} from '@haccp/db';
import {
  schemaVoceOverride,
  statoScadenza,
  verificaPermesso,
  type ContestoPermessi,
  type Funzionalita,
  type TipoScadenzaConsulente,
  type VoceScadenzaConsulente,
} from '@haccp/shared';
import { aziendeDaConsulente, inParallelo, PARALLELE, type AziendaConsulente } from './aziende.js';

interface Tipo {
  tipo: TipoScadenzaConsulente;
  funzionalita: Funzionalita;
  elenco: (tx: Tx, entro: string) => Promise<ScadenzaDaValutare[]>;
  /** Percorso della pagina dell'azienda che mostra la scadenza (gli stessi degli avvisi, F-070). */
  percorso: (t: string, s: ScadenzaDaValutare) => string;
}

const TIPI: readonly Tipo[] = [
  {
    tipo: 'documento',
    funzionalita: 'documenti',
    elenco: documentiInScadenza,
    percorso: (t, s) => `/t/${t}/documenti/${s.id}`,
  },
  {
    tipo: 'attestato',
    funzionalita: 'formazione',
    elenco: attestatiInScadenza,
    percorso: (t) => `/t/${t}/formazione`,
  },
  {
    tipo: 'manutenzione',
    funzionalita: 'manutenzioni',
    elenco: manutenzioniInScadenza,
    percorso: (t, s) => `/t/${t}/attrezzature/${s.sedeId ?? ''}/${s.attrezzaturaId ?? ''}`,
  },
  {
    tipo: 'strumento',
    funzionalita: 'manutenzioni',
    elenco: strumentiInScadenza,
    percorso: (t, s) => `/t/${t}/strumenti/${s.sedeId ?? ''}/${s.id}`,
  },
  {
    tipo: 'riesame',
    funzionalita: 'piano',
    elenco: riesamiInScadenza,
    percorso: (t, s) => `/t/${t}/piano/${s.id}/riesame`,
  },
];

/** Ruolo, sedi e override della membership, validati come in `/t/:tenantId` (F-021). */
function permessiDi(a: AziendaConsulente): ContestoPermessi {
  return {
    ruolo: a.ambito.ruolo,
    sedi: a.ambito.sedi,
    override: a.ambito.override.flatMap((o) => {
      const v = schemaVoceOverride.safeParse(o);
      return v.success
        ? [
            {
              sedeId: v.data.sedeId,
              funzionalita: v.data.funzionalita,
              permesso: { livello: v.data.livello, approvazione: v.data.approvazione },
            },
          ]
        : [];
    }),
  };
}

const STATO = { scaduto: 'scaduta', in_scadenza: 'in_scadenza' } as const;

export async function scadenzeConsulente(
  db: Db,
  utenteId: string,
  filtro: { da?: string | undefined; a: string; tenantId?: string | undefined; oggi: string },
): Promise<VoceScadenzaConsulente[]> {
  const aziende = (await aziendeDaConsulente(db, utenteId)).filter(
    (x) => !filtro.tenantId || x.tenantId === filtro.tenantId,
  );
  const perAzienda = await inParallelo(aziende, PARALLELE, (a) =>
    withTenant(db, { tenantId: a.tenantId, userId: utenteId, sedi: a.ambito.sedi }, async (tx) => {
      const ctx = permessiDi(a);
      const voci: VoceScadenzaConsulente[] = [];
      for (const t of TIPI) {
        for (const s of await t.elenco(tx, filtro.a)) {
          if (filtro.da && s.scadenza < filtro.da) continue;
          // Anche la sede: il piano non ha la policy sede_scope (piani aziendali con sede nulla).
          if (verificaPermesso(ctx, t.funzionalita, 'lettura', s.sedeId) !== 'consentito') continue;
          const stato = statoScadenza(s.scadenza, s.preavvisoGiorni, filtro.oggi);
          voci.push({
            tenantId: a.tenantId,
            ragioneSociale: a.ragioneSociale,
            tipo: t.tipo,
            id: s.id,
            sedeId: s.sedeId,
            nome: s.descrizione ? `${s.nome} — ${s.descrizione}` : s.nome,
            scadenza: s.scadenza,
            stato: stato === 'scaduto' || stato === 'in_scadenza' ? STATO[stato] : 'prevista',
            percorso: t.percorso(a.tenantId, s),
          });
        }
      }
      return voci;
    }),
  );
  return perAzienda
    .flat()
    .sort(
      (x, y) =>
        x.scadenza.localeCompare(y.scadenza) ||
        x.ragioneSociale.localeCompare(y.ragioneSociale, 'it') ||
        x.nome.localeCompare(y.nome, 'it'),
    );
}
