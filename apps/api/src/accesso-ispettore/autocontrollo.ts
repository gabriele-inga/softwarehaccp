/**
 * F-253: procedure e strumenti di misura nella vista senza account dell'organo di controllo
 * (F-172), come nel pacchetto dell'ispezione (F-252, `apps/worker/src/export-autocontrollo-ispezione.ts`).
 * Minimo indispensabile (Q-208): niente nomi delle persone (chi ha approvato o eseguito).
 * Tutto dentro `withTenant` sulla sede del link (RLS e filtri espliciti).
 */
import {
  elencoProcedure,
  elencoStrumenti,
  leggiFile,
  verificheStrumentiPeriodo,
  versioniInVigore,
  type Tx,
} from '@haccp/db';
import {
  ESITI_VERIFICA_STRUMENTO,
  schemaContenutoProceduraGrezzo,
  SEZIONI_PROCEDURA,
  TIPI_STRUMENTO,
  TIPI_VERIFICA_STRUMENTO,
  TITOLI_SEZIONI_PROCEDURA,
  type VistaIspettore,
} from '@haccp/shared';
import { z } from 'zod';

const tipoStrumento = z.enum(TIPI_STRUMENTO);
const tipoVerifica = z.enum(TIPI_VERIFICA_STRUMENTO);
const esito = z.enum(ESITI_VERIFICA_STRUMENTO);

/** Procedure in vigore: non archiviate, aziendali o della sede, con una versione approvata. */
export async function procedureIspezione(
  tx: Tx,
  sedeId: string,
): Promise<NonNullable<VistaIspettore['procedure']>> {
  const inVigore = await versioniInVigore(tx);
  return (await elencoProcedure(tx))
    .filter((p) => !p.archiviata && (p.sedeId === null || p.sedeId === sedeId))
    .flatMap((p) => {
      const v = inVigore.get(p.id);
      if (!v) return [];
      // Contenuto salvato grezzo (issue #186): qui servono solo titolo e testo delle sezioni.
      const c = schemaContenutoProceduraGrezzo.parse(v.contenuto);
      return [
        {
          id: p.id,
          titolo: c.titolo,
          aziendale: p.sedeId === null,
          versione: v.numero,
          approvataIl: v.approvataIl.toISOString(),
          sezioni: SEZIONI_PROCEDURA.map((s) => ({
            titolo: TITOLI_SEZIONI_PROCEDURA[s],
            testo: c.sezioni[s],
          })).filter((s) => s.testo.trim().length > 0),
        },
      ];
    });
}

/**
 * Strumenti attivi della sede e verifiche del periodo. I rapporti allegati entrano solo se il file
 * è caricato e non infetto; i loro id finiscono in `file`, l'elenco dei file scaricabili col link.
 */
export async function strumentiIspezione(
  tx: Tx,
  o: { sedeId: string; dal: string; al: string },
  file: Set<string>,
): Promise<NonNullable<VistaIspettore['strumenti']>> {
  const verifiche: NonNullable<VistaIspettore['strumenti']>['verifiche'] = [];
  for (const v of await verificheStrumentiPeriodo(tx, o)) {
    const rapporti: { fileId: string; nome: string }[] = [];
    for (const id of v.certificati) {
      const f = await leggiFile(tx, id);
      if (f?.stato !== 'caricato' || f.statoScansione === 'infetto') continue;
      if (f.sedeId !== null && f.sedeId !== o.sedeId) continue;
      rapporti.push({ fileId: f.id, nome: f.nomeOriginale });
      file.add(f.id);
    }
    verifiche.push({
      strumento: v.strumento,
      codice: v.codice,
      tipo: tipoVerifica.parse(v.tipo),
      eseguitaIl: v.eseguitaIl,
      unitaMisura: v.unitaMisura,
      valoreRiferimento: v.valoreRiferimento,
      valoreLetto: v.valoreLetto,
      tolleranza: v.tolleranza,
      esito: esito.parse(v.esito),
      note: v.note,
      rapporti,
    });
  }
  return {
    strumenti: (await elencoStrumenti(tx, { sedeId: o.sedeId, soloAttivi: true })).map((s) => ({
      id: s.id,
      nome: s.nome,
      tipo: tipoStrumento.parse(s.tipo),
      codice: s.codice,
      attrezzatura: s.attrezzatura,
      ultimaVerificaIl: s.ultimaVerificaIl,
      ultimoEsito: s.ultimoEsito === null ? null : esito.parse(s.ultimoEsito),
      prossimaVerificaIl: s.prossimaVerificaIl,
    })),
    verifiche,
  };
}
