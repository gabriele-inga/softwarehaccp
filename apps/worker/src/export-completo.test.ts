/** Export completo (F-080) su PostgreSQL reale: niente righe di altri tenant né segreti. */
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import { unzipSync } from 'fflate';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { csv, exportCompleto } from './export-completo.js';
import { archivioWorker } from './storage.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
const cartella = mkdtempSync(join(tmpdir(), 'completo-'));

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  rmSync(cartella, { recursive: true, force: true });
});

const SEGRETI = {
  pin: `pin-segreto-${randomUUID()}`,
  invito: `invito-segreto-${randomUUID()}`,
  dispositivo: `dispositivo-segreto-${randomUUID()}`,
  qr: `qr${randomUUID().replaceAll('-', '')}`,
};

async function azienda(nome: string, segreti = false) {
  const tenantId = randomUUID();
  const sede = randomUUID();
  const utente = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, ${nome})`;
  await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, ${`Sede di ${nome}`})`;
  await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
  await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, pin_hash)
    values (${utente}, ${tenantId}, 'admin', 'attivo', true, ${segreti ? SEGRETI.pin : null})`;
  if (segreti) {
    await admin`insert into invito (tenant_id, email, ruolo, token_hash, scade_il, invitato_da)
      values (${tenantId}, 'nuovo@esempio.test', 'dipendente', ${SEGRETI.invito}, now() + interval '1 day', ${utente})`;
    await admin`insert into dispositivo (tenant_id, sede_id, nome, token_hash, creato_da)
      values (${tenantId}, ${sede}, 'Tablet cucina', ${SEGRETI.dispositivo}, ${utente})`;
    const modello = randomUUID();
    await admin`insert into modello_registro (id, tenant_id, tipo, nome) values (${modello}, ${tenantId}, 'temperatura', 'Temperature')`;
    await admin`insert into punto_controllo (tenant_id, sede_id, modello_id, nome, qr_token)
      values (${tenantId}, ${sede}, ${modello}, 'Frigo; "carni"', ${SEGRETI.qr})`;
    const fileId = randomUUID();
    const chiave = `t/${tenantId}/${fileId}`;
    mkdirSync(dirname(join(cartella, chiave)), { recursive: true });
    writeFileSync(join(cartella, chiave), '%PDF-1.7 contratto');
    await admin`insert into file (id, tenant_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da)
      values (${fileId}, ${tenantId}, 'documenti', ${chiave}, 'contratto.pdf', 'application/pdf', 18, ${'a'.repeat(64)}, 'caricato', ${utente})`;
  }
  return { tenantId, sede, utente };
}

describe('export completo', () => {
  it('tabelle in JSON e CSV, file, manifest; nessun altro tenant e nessun segreto', async () => {
    const a = await azienda('Trattoria Alfa', true);
    const b = await azienda('Pizzeria Beta');
    const genera = await withTenant(conn.db, contestoSistema(a.tenantId), (tx) =>
      exportCompleto(tx, {
        intestazione: { azienda: 'Trattoria Alfa' },
        adesso: new Date(),
        archivio: archivioWorker({ tipo: 'locale', cartella }),
      }),
    );
    const prodotto = await genera(() => Promise.reject(new Error('nessun PDF atteso')));
    const zip = unzipSync(prodotto.contenuto);
    const nomi = Object.keys(zip);
    for (const t of [
      'tenant',
      'sede',
      'membership',
      'punto_controllo',
      'registrazione',
      'audit_log',
    ])
      expect(nomi).toContain(`dati/json/${t}.json`);
    expect(nomi).toContain('dati/csv/membership.csv');
    expect(nomi.some((n) => n.startsWith('file/') && n.endsWith('-contratto.pdf'))).toBe(true);

    const testo = nomi.map((n) => Buffer.from(zip[n] ?? []).toString('latin1')).join('\n');
    expect(testo).toContain(a.tenantId);
    expect(testo).not.toContain(b.tenantId);
    expect(testo).not.toContain(b.utente);
    expect(testo).not.toContain('Pizzeria Beta');
    for (const s of Object.values(SEGRETI)) expect(testo).not.toContain(s);
    expect(testo).not.toMatch(/"(pin_hash|token_hash|qr_token|codice_hash)"/);

    const membership = JSON.parse(
      Buffer.from(zip['dati/json/membership.json'] ?? []).toString(),
    ) as object[];
    expect(membership).toHaveLength(1);
    const manifestBytes = zip['manifest.json'] ?? new Uint8Array();
    expect(createHash('sha256').update(manifestBytes).digest('hex')).toBe(prodotto.impronta);
    const manifest = JSON.parse(Buffer.from(manifestBytes).toString()) as {
      file: { percorso: string; sha256: string }[];
    };
    for (const v of manifest.file)
      expect(
        createHash('sha256')
          .update(zip[v.percorso] ?? new Uint8Array())
          .digest('hex'),
      ).toBe(v.sha256);
  });

  it('CSV con separatore punto e virgola e virgolette', () => {
    expect(
      csv(
        ['a', 'b'],
        [
          { a: 'x;y', b: { k: '"z"' } },
          { a: null, b: 3 },
        ],
      ),
    ).toBe('a;b\r\n"x;y";"{""k"":""\\""z\\""""}"\r\n;3\r\n');
  });
});
