/** Dati del PDF del piano (F-078) su PostgreSQL reale: snapshot congelato e riproducibile. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import { pdfPiano } from '@haccp/pdf-templates';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiPiano } from './export-piano.js';
import { archivioWorker } from './storage.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
const archivio = archivioWorker({ tipo: 'locale', cartella: '/tmp/haccp-non-usata' });

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('dati del PDF del piano', () => {
  it('approvata: snapshot congelato, firma e hash; impronta uguale dopo una nuova revisione', async () => {
    const tenantId = randomUUID();
    const marco = randomUUID();
    const piano = randomUUID();
    const v1 = randomUUID();
    const v2 = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into utente (id, email, nome, cognome) values (${marco}, ${`${marco}@esempio.test`}, 'Marco', 'Bianchi')`;
    await admin`insert into piano (id, tenant_id, titolo) values (${piano}, ${tenantId}, 'Piano HACCP')`;
    const congelato = {
      pianoId: piano,
      titolo: 'Piano HACCP',
      sedeId: null,
      numero: 1,
      sezioni: [
        { chiave: 'scopo', titolo: 'Scopo', contenuto: 'Testo approvato', riferimenti: [] },
      ],
      fasi: [],
      pericoli: [],
      puntiCritici: [],
      diagrammaFileId: null,
    };
    await admin`insert into piano_versione (id, tenant_id, piano_id, numero, stato, snapshot, hash_snapshot, approvata_il, approvata_da, note_revisione)
      values (${v1}, ${tenantId}, ${piano}, 1, 'approvata', ${admin.json(congelato)}, ${'c'.repeat(64)}, '2026-10-01T08:00:00Z', ${marco}, 'Prima stesura')`;
    // La sezione viva della versione approvata è cambiata: il PDF usa lo snapshot.
    await admin`insert into piano_sezione (tenant_id, versione_id, chiave, titolo, contenuto)
      values (${tenantId}, ${v1}, 'scopo', 'Scopo', 'Testo modificato dopo')`;
    const leggi = (id: string) =>
      withTenant(conn.db, contestoSistema(tenantId), (tx) => datiPiano(tx, id, archivio));

    const d1 = await leggi(v1);
    expect(d1.stato).toBe('approvata');
    expect(d1.snapshot.sezioni[0]?.contenuto).toBe('Testo approvato');
    expect(d1.approvazione).toEqual({
      da: 'Marco Bianchi',
      il: '2026-10-01T08:00:00.000Z',
      hashSnapshot: 'c'.repeat(64),
    });
    const prima = pdfPiano({ azienda: 'T' }, d1, new Date());

    // Nuova revisione in bozza con contenuto vivo.
    await admin`insert into piano_versione (id, tenant_id, piano_id, numero, stato, note_revisione)
      values (${v2}, ${tenantId}, ${piano}, 2, 'bozza', 'Aggiornamento')`;
    await admin`insert into piano_sezione (tenant_id, versione_id, chiave, titolo, contenuto)
      values (${tenantId}, ${v2}, 'scopo', 'Scopo', 'Nuovo testo')`;
    const dopo = pdfPiano({ azienda: 'T' }, await leggi(v1), new Date(Date.now() + 86_400_000));
    expect(dopo.impronta).toBe(prima.impronta);
    expect(dopo.html).toContain('Aggiornamento');

    const d2 = await leggi(v2);
    expect(d2).toMatchObject({ stato: 'bozza', approvazione: null });
    expect(d2.snapshot.sezioni[0]?.contenuto).toBe('Nuovo testo');
    expect(d2.storico.map((v) => [v.numero, v.stato, v.approvataDa])).toEqual([
      [1, 'approvata', 'Marco Bianchi'],
      [2, 'bozza', null],
    ]);
    expect(pdfPiano({ azienda: 'T' }, d2, new Date()).html).toContain('>BOZZA<');
  });
});
