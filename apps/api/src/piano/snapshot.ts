/**
 * F-064: snapshot del contenuto di una versione del piano (congelato e firmato
 * all'approvazione, usato per il confronto). Le relazioni usano nomi e codici.
 */
import {
  collegamentiDi,
  elencoRiferimenti,
  fasiVersione,
  leggiPiano,
  leggiVersionePiano,
  pericoliVersione,
  puntiCriticiVersione,
  sezioniVersione,
  type Tx,
} from '@haccp/db';
import type { SnapshotPiano } from '@haccp/shared';
import { z } from 'zod';

export async function snapshotVersione(tx: Tx, versioneId: string): Promise<SnapshotPiano | null> {
  const v = await leggiVersionePiano(tx, versioneId);
  const p = v ? await leggiPiano(tx, v.pianoId) : null;
  if (!v || !p) return null;
  const [sezioni, fasi, pericoli, punti] = [
    await sezioniVersione(tx, v.id),
    await fasiVersione(tx, v.id),
    await pericoliVersione(tx, v.id),
    await puntiCriticiVersione(tx, v.id),
  ];
  const collegamenti = await collegamentiDi(
    tx,
    'piano_sezione',
    sezioni.map((s) => s.id),
  );
  const catalogo = collegamenti.length > 0 ? await elencoRiferimenti(tx) : [];
  const nomeFase = (id: string) => fasi.find((f) => f.id === id)?.nome ?? '';
  return {
    pianoId: p.id,
    titolo: p.titolo,
    sedeId: p.sedeId,
    numero: v.numero,
    sezioni: sezioni.map((s) => ({
      chiave: s.chiave,
      titolo: s.titolo,
      contenuto: s.contenuto,
      riferimenti: collegamenti
        .filter((c) => c.entitaId === s.id)
        .map((c) => catalogo.find((r) => r.id === c.riferimentoId)?.titolo ?? '')
        .sort(),
    })),
    fasi: fasi.map((f) => ({
      codice: f.codice,
      nome: f.nome,
      descrizione: f.descrizione,
      precedenti: f.fasiPrecedenti.map(nomeFase),
    })),
    pericoli: pericoli.map((x) => ({
      fase: nomeFase(x.faseId),
      categoria: x.categoria,
      descrizione: x.descrizione,
      valutazione: z.record(z.string(), z.number()).parse(x.valutazione),
      significativo: x.significativo,
      misureControllo: x.misureControllo,
    })),
    puntiCritici: punti.map((c) => ({
      codice: c.codice,
      tipo: c.tipo,
      fase: nomeFase(c.faseId),
      pericolo: pericoli.find((x) => x.id === c.pericoloId)?.descrizione ?? null,
      limitiCritici: c.limitiCritici,
      monitoraggio: c.monitoraggio,
      azioniCorrettive: c.azioniCorrettive,
      verifiche: c.verifiche,
      responsabile: c.responsabile,
    })),
    diagrammaFileId: v.diagrammaFileId,
  };
}
