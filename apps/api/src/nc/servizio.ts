/**
 * Non conformità (F-051): apertura con codice progressivo, vista pubblica e permessi sulla
 * singola NC. Usato dalle rotte delle NC e dalla NC automatica delle registrazioni (F-052).
 */
import {
  accodaNotifica,
  aggiungiEventoNc,
  audit,
  elencoGravita,
  elencoPunti,
  inserisciNc,
  leggiGravita,
  nomiUtenti,
  prossimoNumeroNc,
  type RigaGravita,
  type RigaNc,
  type Tx,
} from '@haccp/db';
import {
  can,
  codiceNc,
  dataLocale,
  ncFinale,
  transizioneDaApprovare,
  transizioniDa,
  type NonConformita,
  type OrigineNc,
  type StatoNc,
} from '@haccp/shared';
import { ErroreApi } from '../errori.js';
import { contestoAudit, type ContestoRichiesta } from '../tenant/ambito.js';
import { gravitaPubblica } from './gravita.js';

export interface DatiApertura {
  /** F-401: id deciso dal client (apertura manuale), per non creare doppioni. */
  id?: string;
  sedeId: string;
  origine: OrigineNc;
  titolo: string;
  descrizione?: string | null;
  gravitaId?: string | null;
  azioneImmediata?: string | null;
  puntoId?: string | null;
  registrazioneId?: string | null;
  rilevataIl: Date;
}

/** La gravità indicata deve essere una gravità attiva dell'azienda. */
export async function controllaGravita(tx: Tx, gravitaId: string | null | undefined) {
  if (!gravitaId) return;
  const g = await leggiGravita(tx, gravitaId);
  if (!g?.attiva) throw new ErroreApi(422, 'GRAVITA_NON_VALIDA', 'Gravità non valida');
}

/**
 * Apre una NC: numero progressivo dell'anno (fuso Europe/Rome), evento `creata`, audit.
 * `null` se la registrazione ha già la sua NC (F-052).
 */
export async function apriNc(
  tx: Tx,
  ctx: ContestoRichiesta,
  d: DatiApertura,
): Promise<RigaNc | null> {
  const anno = Number(dataLocale(d.rilevataIl).slice(0, 4));
  const codice = codiceNc(anno, await prossimoNumeroNc(tx, ctx.tenantId, anno));
  const nc = await inserisciNc(tx, {
    ...(d.id ? { id: d.id } : {}),
    tenantId: ctx.tenantId,
    sedeId: d.sedeId,
    codice,
    origine: d.origine,
    registrazioneId: d.registrazioneId ?? null,
    puntoControlloId: d.puntoId ?? null,
    titolo: d.titolo,
    descrizione: d.descrizione ?? null,
    rilevataIl: d.rilevataIl,
    rilevataDa: ctx.userId,
    gravitaId: d.gravitaId ?? null,
    azioneImmediata: d.azioneImmediata ?? null,
  });
  if (!nc) return null;
  await aggiungiEventoNc(tx, {
    tenantId: ctx.tenantId,
    sedeId: nc.sedeId,
    ncId: nc.id,
    tipo: 'creata',
    dati: { codice, origine: d.origine },
    utenteId: ctx.userId,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: 'crea',
    entitaTipo: 'non_conformita',
    entitaId: nc.id,
    sedeId: nc.sedeId,
    dopo: {
      codice,
      origine: d.origine,
      titolo: nc.titolo,
      gravitaId: nc.gravitaId,
      registrazioneId: nc.registrazioneId,
      azioneImmediata: nc.azioneImmediata,
    },
  });
  // F-066 (docs/09): NC aperta ⇒ notifica ai responsabili HACCP della sede (non a chi l'ha aperta).
  await accodaNotifica(tx, {
    tenantId: ctx.tenantId,
    sedeId: nc.sedeId,
    evento: 'nc.aperta',
    chiave: `nc:${nc.id}:aperta`,
    titolo: `Nuova non conformità ${codice}`,
    corpo: nc.titolo,
    link: `/t/${ctx.tenantId}/nc/${nc.id}`,
    ruoli: ['responsabile_haccp'],
    escludi: [ctx.userId],
  });
  return nc;
}

/**
 * Cosa può fare chi chiede su questa NC (docs/08): chi ha `gestione` tutto; chi ha `scrittura`
 * modifica le NC che ha rilevato o di cui è responsabile e, se responsabile, le porta avanti;
 * chiusura e annullamento solo con il flag `A`. Una NC chiusa o annullata non cambia più.
 */
export function permessiNc(ctx: ContestoRichiesta, nc: RigaNc) {
  const stato = nc.stato as StatoNc;
  const gestione = can(ctx, 'nc', 'gestione', nc.sedeId);
  const scrittura = can(ctx, 'nc', 'scrittura', nc.sedeId);
  const approva = can(ctx, 'nc', 'approvazione', nc.sedeId);
  const responsabile = nc.responsabileId === ctx.userId;
  const finale = ncFinale(stato);
  return {
    gestione,
    responsabile,
    verifica: stato === 'in_verifica' && (gestione || approva),
    modifica:
      !finale && (gestione || (scrittura && (responsabile || nc.rilevataDa === ctx.userId))),
    transizioni: finale
      ? []
      : transizioniDa(stato).filter((a) =>
          transizioneDaApprovare(a) ? approva : gestione || (scrittura && responsabile),
        ),
  };
}

/** Righe del DB ⇒ risposta, con nomi di persone, gravità e punti. */
export async function ncPubbliche(
  tx: Tx,
  ctx: ContestoRichiesta,
  righe: readonly RigaNc[],
): Promise<NonConformita[]> {
  const nomi = await nomiUtenti(
    tx,
    righe.flatMap((r) => [
      r.rilevataDa,
      ...(r.responsabileId ? [r.responsabileId] : []),
      ...(r.verificataDa ? [r.verificataDa] : []),
    ]),
  );
  const gravita = new Map<string, RigaGravita>(
    (await elencoGravita(tx, true)).map((g) => [g.id, g]),
  );
  const punti = new Map<string, string>();
  for (const sedeId of new Set(righe.filter((r) => r.puntoControlloId).map((r) => r.sedeId))) {
    for (const p of await elencoPunti(tx, sedeId)) punti.set(p.id, p.nome);
  }
  const persona = (id: string) => ({ id, nome: nomi.get(id) ?? '' });
  return righe.map((r) => {
    const g = r.gravitaId ? gravita.get(r.gravitaId) : undefined;
    const p = permessiNc(ctx, r);
    return {
      id: r.id,
      codice: r.codice,
      sedeId: r.sedeId,
      origine: r.origine as OrigineNc,
      registrazioneId: r.registrazioneId,
      punto: r.puntoControlloId
        ? { id: r.puntoControlloId, nome: punti.get(r.puntoControlloId) ?? '' }
        : null,
      titolo: r.titolo,
      descrizione: r.descrizione,
      rilevataIl: r.rilevataIl.toISOString(),
      rilevataDa: persona(r.rilevataDa),
      gravita: g ? gravitaPubblica(g) : null,
      responsabile: r.responsabileId ? persona(r.responsabileId) : null,
      stato: r.stato as StatoNc,
      azioneImmediata: r.azioneImmediata,
      causa: r.causa,
      azioneCorrettiva: r.azioneCorrettiva,
      scadenzaAzione: r.scadenzaAzione,
      chiusaIl: r.chiusaIl ? r.chiusaIl.toISOString() : null,
      esitoVerifica: (r.esitoVerifica as 'efficace' | 'non_efficace' | null) ?? null,
      verificataDa: r.verificataDa ? persona(r.verificataDa) : null,
      verificataIl: r.verificataIl ? r.verificataIl.toISOString() : null,
      firmaChiusuraId: r.firmaChiusuraId,
      aggiornataIl: r.aggiornatoIl.toISOString(),
      permessi: {
        modifica: p.modifica,
        transizioni: [...p.transizioni],
        verifica: p.verifica,
      },
    };
  });
}
