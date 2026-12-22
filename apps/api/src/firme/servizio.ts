/**
 * Firma elettronica semplice (F-035, Q-016): ri-autenticazione con la password, SHA-256 del
 * JSON canonico dell'entità, riga append-only e audit. Usata dalle rotte e dalla chiusura
 * delle NC (F-053).
 */
import { createHash } from 'node:crypto';
import {
  audit,
  elencoCategorie,
  firmaAppenaApposta,
  hashPasswordUtente,
  inserisciFirma,
  leggiDocumento,
  leggiFile,
  leggiNc,
  leggiPiano,
  leggiProcedura,
  leggiRiesame,
  leggiVersioneDocumento,
  leggiVersionePiano,
  versioniProcedura,
  type Db,
  type RigaFirma,
  type RigaProcedura,
  type RigaRiesame,
  type Tx,
} from '@haccp/db';
import {
  jsonCanonico,
  schemaSezioniProcedura,
  type AzioneFirma,
  type EntitaFirmabile,
  type Funzionalita,
} from '@haccp/shared';
import { verificaPassword } from '../auth/password.js';
import { ErroreApi } from '../errori.js';
import { versioneLeggibile } from '../piano/in-vigore.js';
import { snapshotPiano } from '../piano/snapshot.js';
import { contestoAudit, richiedi, type ContestoRichiesta } from '../tenant/ambito.js';

export const hashCanonico = (v: unknown) =>
  createHash('sha256').update(jsonCanonico(v), 'utf8').digest('hex');

/**
 * Contenuto firmabile di un'entità: solo i dati di sostanza (non stato né orari di processo),
 * così la firma resta verificabile anche dopo il passaggio di stato che la segue.
 */
export async function contenutoFirmabile(
  tx: Tx,
  tipo: EntitaFirmabile,
  id: string,
): Promise<{ sedeId: string | null; funzionalita: Funzionalita; contenuto: unknown } | null> {
  switch (tipo) {
    case 'non_conformita': {
      const nc = await leggiNc(tx, id);
      if (!nc) return null;
      return {
        sedeId: nc.sedeId,
        funzionalita: 'nc',
        contenuto: {
          id: nc.id,
          codice: nc.codice,
          titolo: nc.titolo,
          descrizione: nc.descrizione,
          azioneImmediata: nc.azioneImmediata,
          gravitaId: nc.gravitaId,
          responsabileId: nc.responsabileId,
          causa: nc.causa,
          azioneCorrettiva: nc.azioneCorrettiva,
          scadenzaAzione: nc.scadenzaAzione,
          esitoVerifica: nc.esitoVerifica,
        },
      };
    }
    case 'piano_versione': {
      // F-064: si firma lo snapshot del contenuto della versione del piano (F-330: con i prodotti).
      const snapshot = await snapshotPiano(tx, id);
      if (!snapshot) return null;
      return { sedeId: snapshot.sedeId, funzionalita: 'piano', contenuto: snapshot };
    }
    case 'documento_versione': {
      // F-058: si firma il file della versione (impronta SHA-256) con titolo, numero e note.
      const v = await leggiVersioneDocumento(tx, id);
      const d = v ? await leggiDocumento(tx, v.documentoId) : null;
      if (!v || !d) return null;
      return {
        sedeId: v.sedeId,
        funzionalita: 'documenti',
        contenuto: {
          id: v.id,
          documentoId: d.id,
          titolo: d.titolo,
          numero: v.numero,
          fileId: v.fileId,
          sha256File: v.sha256,
          note: v.note,
        },
      };
    }
    case 'riesame_piano': {
      // F-228: si firma il contenuto del riesame (non lo stato né gli orari di processo).
      const r = await leggiRiesame(tx, id);
      const p = r ? await leggiPiano(tx, r.pianoId) : null;
      if (!r || !p) return null;
      return { sedeId: p.sedeId, funzionalita: 'piano', contenuto: contenutoRiesame(r) };
    }
    case 'procedura': {
      // F-231: si firma il testo di lavoro della procedura (diventa la versione in vigore).
      const p = await leggiProcedura(tx, id);
      if (!p) return null;
      return { sedeId: p.sedeId, funzionalita: 'piano', contenuto: contenutoProcedura(p) };
    }
  }
}

/** F-231: contenuto firmato e salvato nelle versioni della procedura (in ordine stabile). */
export function contenutoProcedura(p: RigaProcedura) {
  return {
    id: p.id,
    titolo: p.titolo,
    tipologie: [...p.tipologie].sort(),
    sezioni: schemaSezioniProcedura.parse(p.sezioni),
    sezioniPiano: [...p.sezioniPiano].sort(),
    modelliRegistro: [...p.modelliRegistro].sort(),
    puntiControllo: [...p.puntiControllo].sort(),
  };
}

/** F-228: dati di sostanza del riesame firmati (proposte e allegati in ordine stabile). */
export function contenutoRiesame(r: RigaRiesame) {
  return {
    id: r.id,
    pianoId: r.pianoId,
    eseguitoIl: r.eseguitoIl,
    esito: r.esito,
    eseguitoDaTesto: r.eseguitoDaTesto,
    modifiche: r.modifiche,
    note: r.note,
    pianoVersioneId: r.pianoVersioneId,
    manualeVersioneId: r.manualeVersioneId,
    proposte: [...r.proposte].sort(),
    allegati: [...r.allegati].sort(),
  };
}

/**
 * F-402 (B-14): le regole di riga della lettura, oltre al permesso del modulo. Chi non può
 * leggere l'entità riceve 404 come nella lettura: la firma non rivela che esiste.
 * - documento: il Dipendente solo nelle categorie visibili ai dipendenti (documenti/rotte.ts);
 * - versione del piano e procedura: il Dipendente solo la versione in vigore (F-332).
 */
async function entitaLeggibile(
  tx: Tx,
  ctx: ContestoRichiesta,
  tipo: EntitaFirmabile,
  id: string,
): Promise<boolean> {
  if (ctx.ruolo !== 'dipendente') return true;
  switch (tipo) {
    case 'documento_versione': {
      const v = await leggiVersioneDocumento(tx, id);
      const d = v ? await leggiDocumento(tx, v.documentoId) : null;
      if (!d) return false;
      const categorie = await elencoCategorie(tx);
      return categorie.some((c) => c.id === d.categoriaId && c.visibileDipendenti);
    }
    case 'piano_versione': {
      const v = await leggiVersionePiano(tx, id);
      return v !== null && versioneLeggibile(ctx, v);
    }
    case 'procedura':
      return (await versioniProcedura(tx, id)).length > 0;
    case 'non_conformita':
    case 'riesame_piano':
      return true;
  }
}

/** Contenuto firmabile e leggibile da chi chiede (permesso del modulo e regole di riga). */
export async function contenutoLeggibile(
  tx: Tx,
  ctx: ContestoRichiesta,
  tipo: EntitaFirmabile,
  id: string,
) {
  const c = await contenutoFirmabile(tx, tipo, id);
  if (!c) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
  richiedi(ctx, c.funzionalita, 'lettura', c.sedeId);
  if (!(await entitaLeggibile(tx, ctx, tipo, id))) {
    throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
  }
  return c;
}

/** La password è quella dell'utente? Altrimenti 403 `RIAUTENTICAZIONE_FALLITA`. */
export async function riautentica(db: Db, utenteId: string, password: string): Promise<void> {
  const hash = await hashPasswordUtente(db, utenteId);
  if (!hash || !(await verificaPassword({ hash, password }))) {
    throw new ErroreApi(
      403,
      'RIAUTENTICAZIONE_FALLITA',
      'Password non corretta: firma non apposta',
    );
  }
}

export interface DatiFirma {
  entitaTipo: EntitaFirmabile;
  entitaId: string;
  azione: AzioneFirma;
  immagineFileId?: string | null | undefined;
  ip: string;
  userAgent: string | null;
}

/** Firma nella transazione `tx` (la password va verificata prima con `riautentica`). */
export async function firmaEntita(
  tx: Tx,
  ctx: ContestoRichiesta,
  d: DatiFirma,
): Promise<RigaFirma> {
  const c = await contenutoLeggibile(tx, ctx, d.entitaTipo, d.entitaId);
  // F-402 (B-14): ogni azione di firma (approva, rifiuta, chiude una NC, conferma un riesame)
  // è un'approvazione: serve il flag `A` del modulo sulla sede, come nelle rotte che la usano.
  richiedi(ctx, c.funzionalita, 'approvazione', c.sedeId);
  if (d.immagineFileId) {
    const f = await leggiFile(tx, d.immagineFileId);
    if (f?.stato !== 'caricato' || f.mime !== 'image/png') {
      throw new ErroreApi(422, 'FILE_NON_VALIDO', 'Immagine della firma non valida');
    }
  }
  const dati = {
    utenteId: ctx.userId,
    entitaTipo: d.entitaTipo,
    entitaId: d.entitaId,
    azione: d.azione,
    hashContenuto: hashCanonico(c.contenuto),
    metodo: d.immagineFileId ? 'grafometrica' : 'conferma_autenticata',
  };
  // F-272: doppio clic o richiesta ripetuta: vale la firma già apposta, senza una seconda riga.
  const apposta = await firmaAppenaApposta(tx, dati);
  if (apposta) return apposta;
  const riga = await inserisciFirma(tx, {
    tenantId: ctx.tenantId,
    ...dati,
    immagineFileId: d.immagineFileId ?? null,
    ip: d.ip,
    userAgent: d.userAgent,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: 'firma',
    entitaTipo: d.entitaTipo,
    entitaId: d.entitaId,
    sedeId: c.sedeId,
    dopo: { firmaId: riga.id, azione: d.azione, hash: riga.hashContenuto, metodo: riga.metodo },
  });
  return riga;
}
