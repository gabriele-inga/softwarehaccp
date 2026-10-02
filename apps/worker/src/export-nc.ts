/** F-079: dati del PDF delle non conformità di una sede rilevate in un periodo. */
import { elencoGravita, elencoNc, eventiNc, nomiUtenti, type Tx } from '@haccp/db';
import type { DatiNc, NcPdf } from '@haccp/pdf-templates';
import { giornoLocale } from '@haccp/shared';

const STATI: Record<string, string> = {
  aperta: 'Aperta',
  in_trattamento: 'In trattamento',
  in_verifica: 'In verifica',
  chiusa: 'Chiusa',
  annullata: 'Annullata',
};
const ORIGINI: Record<string, string> = {
  automatica: 'automatica (valore fuori limite)',
  manuale: 'manuale',
  audit: 'da audit',
};
const stato = (s: unknown) => STATI[String(s)] ?? String(s);

function descriviEvento(
  tipo: string,
  dati: Record<string, unknown>,
  nomi: Map<string, string>,
): string {
  switch (tipo) {
    case 'creata':
      return 'Aperta';
    case 'stato':
      return `Stato: ${stato(dati['da'])} → ${stato(dati['a'])}${typeof dati['nota'] === 'string' ? ` (${dati['nota']})` : ''}`;
    case 'assegnata':
      return typeof dati['responsabileId'] === 'string'
        ? `Assegnata a ${nomi.get(dati['responsabileId']) ?? 'un utente'}`
        : 'Responsabile tolto';
    case 'modificata':
      return 'Dati modificati';
    case 'commento':
      return `Commento: ${typeof dati['testo'] === 'string' ? dati['testo'] : ''}`;
    case 'allegato':
      return `Allegato: ${typeof dati['nome'] === 'string' ? dati['nome'] : ''}`;
    default:
      return tipo;
  }
}

export async function datiNc(tx: Tx, sedeId: string, dal: string, al: string): Promise<DatiNc> {
  const righe = (
    await elencoNc(tx, sedeId, {
      da: giornoLocale(dal).inizio,
      a: giornoLocale(al).fine,
      limite: 5000,
    })
  ).reverse();
  const gravita = new Map((await elencoGravita(tx, true)).map((g) => [g.id, g.nome]));
  const eventi = new Map(
    await Promise.all(righe.map(async (n) => [n.id, await eventiNc(tx, n.id)] as const)),
  );
  const ids = new Set<string>();
  for (const n of righe) {
    for (const u of [n.rilevataDa, n.responsabileId, n.verificataDa]) if (u) ids.add(u);
    for (const e of eventi.get(n.id) ?? []) {
      if (e.utenteId) ids.add(e.utenteId);
      const r = (e.dati as Record<string, unknown>)['responsabileId'];
      if (typeof r === 'string') ids.add(r);
    }
  }
  const nomi = await nomiUtenti(tx, [...ids]);
  const nc: NcPdf[] = righe.map((n) => {
    const ev = eventi.get(n.id) ?? [];
    return {
      codice: n.codice,
      titolo: n.titolo,
      stato: stato(n.stato),
      origine: ORIGINI[n.origine] ?? n.origine,
      gravita: n.gravitaId ? (gravita.get(n.gravitaId) ?? null) : null,
      rilevataIl: n.rilevataIl.toISOString(),
      rilevataDa: nomi.get(n.rilevataDa) ?? '',
      responsabile: n.responsabileId ? (nomi.get(n.responsabileId) ?? null) : null,
      descrizione: n.descrizione,
      azioneImmediata: n.azioneImmediata,
      causa: n.causa,
      azioneCorrettiva: n.azioneCorrettiva,
      scadenzaAzione: n.scadenzaAzione,
      esitoVerifica: n.esitoVerifica,
      verificata:
        n.verificataIl && n.verificataDa
          ? `${nomi.get(n.verificataDa) ?? ''}, ${n.verificataIl.toISOString().slice(0, 10).split('-').reverse().join('/')}`
          : null,
      chiusaIl: n.chiusaIl?.toISOString() ?? null,
      eventi: ev.map((e) => ({
        il: e.il.toISOString(),
        autore: e.utenteId ? (nomi.get(e.utenteId) ?? null) : null,
        testo: descriviEvento(e.tipo, e.dati as Record<string, unknown>, nomi),
      })),
      allegati: ev.flatMap((e) => {
        const nome = (e.dati as Record<string, unknown>)['nome'];
        return e.tipo === 'allegato' && typeof nome === 'string' ? [nome] : [];
      }),
    };
  });
  return { dal, al, nc };
}
