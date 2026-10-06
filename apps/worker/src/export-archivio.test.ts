/** Archiviazione dei modelli compilati (F-167) su PostgreSQL reale e storage locale. */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { contestoSistema, type ContestoJob } from './coda.js';
import { archiviaCompilazione } from './export-archivio.js';
import { jobExport } from './export.js';
import { stampanteChromium } from './pdf.js';
import { archivioWorker } from './storage.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
const cartella = mkdtempSync(join(tmpdir(), 'archivio-'));

beforeAll(() => {
  conn = creaDb(url, { max: 2 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
const stampante = stampanteChromium(process.env['CHROMIUM_PATH']);
const chromiumPresente = existsSync(process.env['CHROMIUM_PATH'] ?? chromium.executablePath());

afterAll(async () => {
  await stampante.chiudi();
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  rmSync(cartella, { recursive: true, force: true });
});

describe('archiviazione dei compilati', () => {
  it('nuovo documento, poi nuova versione; in bozza con approvazione e senza doppioni', async () => {
    const tenantId = randomUUID();
    const sede = randomUUID();
    const utente = randomUUID();
    const libera = randomUUID();
    const conApprovazione = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'Via Roma 1')`;
    await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Anna')`;
    await admin`insert into categoria_documento (id, tenant_id, nome, richiede_approvazione) values
      (${libera}, ${tenantId}, 'Schede tecniche', false),
      (${conApprovazione}, ${tenantId}, 'Procedure', true)`;
    const compilazione = async (o: {
      categoria: string;
      documento?: string | null;
      archivia?: boolean;
    }) => {
      const id = randomUUID();
      await admin`insert into compilazione_documento (id, tenant_id, sede_id, modello_id, titolo, sezioni, valori, compilato_da, archivia, categoria_id, documento_id)
        values (${id}, ${tenantId}, ${sede}, 'scheda-tecnica-prodotto', 'Scheda — Ragù', '[]', '{}', ${utente},
          ${o.archivia ?? true}, ${o.categoria}, ${o.documento ?? null})`;
      return id;
    };
    const archivio = archivioWorker({ tipo: 'locale', cartella });
    const archivia = (id: string) =>
      withTenant(conn.db, contestoSistema(tenantId), (tx) =>
        archiviaCompilazione(tx, { compilazioneId: id, pdf: Buffer.from('%PDF-prova'), archivio }),
      );

    expect(await archivia(await compilazione({ categoria: libera, archivia: false }))).toEqual({
      esito: 'saltato',
      motivo: 'non richiesto',
    });
    const prima = await compilazione({ categoria: libera });
    const r1 = await archivia(prima);
    expect(r1).toMatchObject({ esito: 'archiviato', versione: 1, stato: 'approvata' });
    if (r1.esito !== 'archiviato') throw new Error('atteso');
    const [doc] = await admin<
      { titolo: string; versione_corrente_id: string | null; sede_id: string }[]
    >`
      select titolo, versione_corrente_id, sede_id from documento where id = ${r1.documentoId}`;
    expect(doc).toMatchObject({ titolo: 'Scheda — Ragù', sede_id: sede });
    expect(doc?.versione_corrente_id).not.toBeNull();
    const [c] = await admin<{ documento_id: string }[]>`
      select documento_id from compilazione_documento where id = ${prima}`;
    expect(c?.documento_id).toBe(r1.documentoId);
    const [f] = await admin<{ funzionalita: string; nome_originale: string }[]>`
      select f.funzionalita, f.nome_originale from documento_versione v join file f on f.id = v.file_id
       where v.documento_id = ${r1.documentoId}`;
    expect(f).toEqual({ funzionalita: 'documenti', nome_originale: 'Scheda-Ragu.pdf' });

    const r2 = await archivia(await compilazione({ categoria: libera, documento: r1.documentoId }));
    expect(r2).toMatchObject({ esito: 'archiviato', documentoId: r1.documentoId, versione: 2 });

    // Categoria con approvazione: bozza, e una seconda bozza non si crea.
    const r3 = await archivia(await compilazione({ categoria: conApprovazione }));
    expect(r3).toMatchObject({ esito: 'archiviato', versione: 1, stato: 'bozza' });
    if (r3.esito !== 'archiviato') throw new Error('atteso');
    expect(
      await archivia(await compilazione({ categoria: conApprovazione, documento: r3.documentoId })),
    ).toEqual({ esito: 'saltato', motivo: 'versione già in approvazione' });
  });

  it.skipIf(!chromiumPresente)('il job del PDF compilato archivia il documento', async () => {
    const tenantId = randomUUID();
    const utente = randomUUID();
    const categoria = randomUUID();
    const compilazione = randomUUID();
    const exportId = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Anna')`;
    await admin`insert into categoria_documento (id, tenant_id, nome) values (${categoria}, ${tenantId}, 'Schede')`;
    await admin`insert into compilazione_documento (id, tenant_id, modello_id, titolo, sezioni, valori, compilato_da, archivia, categoria_id, export_id)
      values (${compilazione}, ${tenantId}, 'x', 'Verbale', ${admin.json([
        {
          titolo: 'Dati',
          testo: null,
          campi: [{ id: 'nome', etichetta: 'Nome', tipo: 'testo', obbligatorio: true }],
        },
      ])}, ${admin.json({ nome: 'Ragù' })}, ${utente}, true, ${categoria}, ${exportId})`;
    await admin`insert into export_job (id, tenant_id, richiesto_da, tipo, parametri)
      values (${exportId}, ${tenantId}, ${utente}, 'documento_compilato', ${admin.json({ compilazioneId: compilazione })})`;
    const ctx: ContestoJob = {
      id: randomUUID(),
      ripetizione: 0,
      db: conn.db,
      log: () => undefined,
      accoda: () => Promise.resolve(null),
    };
    const archivio = archivioWorker({ tipo: 'locale', cartella });
    await jobExport({ stampa: stampante.stampa, archivio }).esegui({ tenantId, exportId }, ctx);
    const [e] = await admin<
      { stato: string }[]
    >`select stato from export_job where id = ${exportId}`;
    expect(e?.stato).toBe('completato');
    const [c] = await admin<{ documento_id: string | null }[]>`
      select documento_id from compilazione_documento where id = ${compilazione}`;
    expect(c?.documento_id).not.toBeNull();
  });
});
