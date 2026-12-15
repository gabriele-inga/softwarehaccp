/**
 * F-246: fonti della ricerca globale. Ogni modulo registra qui la sua fonte: il tipo di risultato,
 * il controllo di lettura (lo stesso delle sue rotte) e la query. Chi non può leggere una fonte
 * non ne riceve risultati (nessun errore: la ricerca è trasversale); i dati di sede si cercano
 * solo nelle sedi in cui l'utente ha il permesso, oltre alla RLS di `withTenant`.
 */
import {
  cercaDocumenti,
  cercaFornitori,
  cercaLotti,
  cercaMateriePrime,
  cercaNonConformita,
  cercaPersone,
  cercaPreparazioni,
  cercaPuntiControllo,
  cercaRicette,
  elencoCategorie,
  elencoSedi,
  type Tx,
} from '@haccp/db';
import { can, type RisultatoRicerca, type TipoRisultatoRicerca } from '@haccp/shared';
import { categorieVisibili } from '../documenti/rotte.js';
import { ErroreApi } from '../errori.js';
import { richiediLetturaMaterie } from '../lotti/rotte.js';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import { richiedi, type ContestoRichiesta } from '../tenant/ambito.js';

export interface FonteRicerca {
  tipo: TipoRisultatoRicerca;
  cerca: (
    tx: Tx,
    ctx: ContestoRichiesta,
    q: string,
    limite: number,
  ) => Promise<Omit<RisultatoRicerca, 'tipo'>[]>;
}

/** Esito di un controllo `richiedi…` del modulo come booleano (negato o fuori ambito ⇒ false). */
export function consentito(controllo: () => void): boolean {
  try {
    controllo();
    return true;
  } catch (e) {
    if (e instanceof ErroreApi && (e.stato === 403 || e.stato === 404)) return false;
    throw e;
  }
}

/** Sedi in ambito (RLS) in cui l'utente ha il permesso dato. */
async function sediConsentite(
  tx: Tx,
  ctx: ContestoRichiesta,
  verifica: (sedeId: string) => boolean,
): Promise<string[]> {
  return (await elencoSedi(tx)).map((s) => s.id).filter(verifica);
}

/** Lotti e preparazioni: "codice · sede" come seconda riga. */
const conCodice = <T extends { codice: string; sede: string }>({ codice, sede, ...r }: T) => ({
  ...r,
  dettaglio: `${codice} · ${sede}`,
});

export const FONTI_RICERCA: readonly FonteRicerca[] = [
  // ── corsia A ──
  {
    // F-139: lotti ricevuti, letti da chi legge i registri della sede.
    tipo: 'lotto',
    cerca: async (tx, ctx, q, limite) => {
      const sedi = await sediConsentite(tx, ctx, (s) => can(ctx, 'registri', 'lettura', s));
      return (await cercaLotti(tx, q, sedi, limite)).map(conCodice);
    },
  },
  {
    // F-142: preparazioni con il loro lotto interno.
    tipo: 'preparazione',
    cerca: async (tx, ctx, q, limite) => {
      const sedi = await sediConsentite(tx, ctx, (s) => can(ctx, 'registri', 'lettura', s));
      return (await cercaPreparazioni(tx, q, sedi, limite)).map(conCodice);
    },
  },
  {
    // F-142/F-300 (modulo di corsia B, stesso controllo delle sue rotte): ricette e semilavorati (prodotti).
    tipo: 'ricetta',
    cerca: async (tx, ctx, q, limite) =>
      consentito(() => richiediLetturaRicette(ctx)) ? cercaRicette(tx, q, limite) : [],
  },
  {
    tipo: 'materia_prima',
    cerca: async (tx, ctx, q, limite) =>
      consentito(() => richiediLetturaMaterie(ctx)) ? cercaMateriePrime(tx, q, limite) : [],
  },
  {
    // F-038: anagrafica dei fornitori.
    tipo: 'fornitore',
    cerca: async (tx, ctx, q, limite) =>
      consentito(() => richiedi(ctx, 'anagrafica', 'lettura')) ? cercaFornitori(tx, q, limite) : [],
  },
  {
    // F-028: archivio documentale (sede o aziendali, categorie visibili al ruolo).
    tipo: 'documento',
    cerca: async (tx, ctx, q, limite) => {
      const aziendali = can(ctx, 'documenti', 'lettura', null);
      const sedi = await sediConsentite(tx, ctx, (s) => can(ctx, 'documenti', 'lettura', s));
      if (!aziendali && sedi.length === 0) return [];
      const categorie = categorieVisibili(ctx, await elencoCategorie(tx)).map((c) => c.id);
      return cercaDocumenti(tx, q, { sedi, aziendali, categorie }, limite);
    },
  },
  {
    // Collaudo M-09 (F-051): non conformità per codice o titolo, nelle sedi in cui si leggono.
    tipo: 'non_conformita',
    cerca: async (tx, ctx, q, limite) => {
      const sedi = await sediConsentite(tx, ctx, (s) => can(ctx, 'nc', 'lettura', s));
      return (await cercaNonConformita(tx, q, sedi, limite)).map(conCodice);
    },
  },
  {
    // Collaudo M-09 (F-028): punti di controllo, letti da chi legge i registri della sede.
    tipo: 'punto_controllo',
    cerca: async (tx, ctx, q, limite) => {
      const sedi = await sediConsentite(tx, ctx, (s) => can(ctx, 'registri', 'lettura', s));
      return cercaPuntiControllo(tx, q, sedi, limite);
    },
  },
  {
    // Collaudo M-09 (F-020): persone dell'azienda, solo per chi può vedere le persone.
    tipo: 'persona',
    cerca: async (tx, ctx, q, limite) =>
      consentito(() => richiedi(ctx, 'utenti', 'lettura'))
        ? cercaPersone(tx, ctx.tenantId, q, limite)
        : [],
  },
  // ── fine corsia A ──
  // ── corsia B ──

  // ── fine corsia B ──
];
