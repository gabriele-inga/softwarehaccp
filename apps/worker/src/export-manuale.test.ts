/** Manuale di autocontrollo (F-210) su PostgreSQL reale: dati, archiviazione e job. */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import type { DocumentoPdf } from '@haccp/pdf-templates';
import { testiDiPartenza } from '@haccp/shared';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema, type ContestoJob } from './coda.js';
import { archiviaManuale, datiManuale } from './export-manuale.js';
import { jobExport } from './export.js';
import { archivioWorker } from './storage.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
const cartella = mkdtempSync(join(tmpdir(), 'manuale-'));

beforeAll(() => {
  conn = creaDb(url, { max: 2 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  rmSync(cartella, { recursive: true, force: true });
});

/** Azienda con una sede, un utente e il manuale HACCP (categoria con approvazione). */
async function azienda() {
  const tenantId = randomUUID();
  const sede = randomUUID();
  const altra = randomUUID();
  const utente = randomUUID();
  const categoria = randomUUID();
  const documento = randomUUID();
  await admin`insert into tenant (id, ragione_sociale, piva) values (${tenantId}, 'Trattoria', '01234567890')`;
  await admin`insert into sede (id, tenant_id, nome, indirizzo) values
    (${sede}, ${tenantId}, 'Centro', 'Via Roma 1'), (${altra}, ${tenantId}, 'Mare', null)`;
  await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Anna')`;
  await admin`insert into categoria_documento (id, tenant_id, nome, richiede_approvazione)
    values (${categoria}, ${tenantId}, 'Manuale HACCP', true)`;
  await admin`insert into documento (id, tenant_id, sede_id, categoria_id, titolo, creato_da)
    values (${documento}, ${tenantId}, ${sede}, ${categoria}, 'Manuale HACCP', ${utente})`;
  return { tenantId, sede, altra, utente, documento };
}

describe('manuale di autocontrollo nel worker', () => {
  it('compone i dati della sola sede e segnala ciò che manca', async () => {
    const a = await azienda();
    await admin`insert into locale (tenant_id, sede_id, nome) values
      (${a.tenantId}, ${a.sede}, 'Cucina'), (${a.tenantId}, ${a.altra}, 'Locale di un’altra sede')`;
    const piano = randomUUID();
    const versione = randomUUID();
    await admin`insert into piano (id, tenant_id, sede_id, titolo) values (${piano}, ${a.tenantId}, ${a.sede}, 'Piano Centro')`;
    await admin`insert into piano_versione (id, tenant_id, piano_id, numero, stato, approvata_il)
      values (${versione}, ${a.tenantId}, ${piano}, 1, 'approvata', now())`;
    await admin`insert into fase_processo (tenant_id, versione_id, nome) values (${a.tenantId}, ${versione}, 'Ricevimento')`;
    await admin`insert into procedura (tenant_id, sede_id, modello_codice, titolo, sezioni, creata_da)
      values (${a.tenantId}, ${a.sede}, 'pulizia-sanificazione', 'Pulizie della cucina', '{}', ${a.utente})`;
    await admin`insert into procedura (tenant_id, sede_id, modello_codice, titolo, sezioni, creata_da)
      values (${a.tenantId}, ${a.altra}, 'gestione-allergeni', 'Allergeni al mare', '{}', ${a.utente})`;

    const m = await withTenant(conn.db, contestoSistema(a.tenantId), (tx) =>
      datiManuale(tx, {
        tenantId: a.tenantId,
        sedeId: a.sede,
        p: {
          manualeId: randomUUID(),
          documentoId: a.documento,
          tipologia: 'negozio',
          capitoli: { ...testiDiPartenza('negozio'), prodotti: 'I nostri prodotti' },
        },
        adesso: new Date(),
      }),
    );
    expect(m.tipologia).toBe('Negozio');
    expect(m.dati.impresa).toMatchObject({ ragioneSociale: 'Trattoria', piva: '01234567890' });
    expect(m.dati.locali).toEqual(['Cucina']);
    expect(m.dati.piano).toMatchObject({ titolo: 'Piano Centro', numero: 1 });
    expect(m.dati.piano?.fasi.map((f) => f.nome)).toEqual(['Ricevimento']);
    expect(m.dati.procedure.map((p) => p.titolo)).toEqual(['Pulizie della cucina']);
    const di = (k: string) => m.capitoli.find((c) => c.chiave === k);
    expect(di('prodotti')?.testo).toBe('I nostri prodotti');
    expect(di('pulizia')?.procedure).toEqual([
      expect.objectContaining({ titolo: 'Pulizie della cucina', stato: 'bozza' }),
    ]);
    expect(di('dati_impresa')?.daCompletare).toContain('Titolare o legale rappresentante');
    expect(di('analisi_pericoli')?.daCompletare).toContain('Analisi dei pericoli nel piano HACCP');
    // Tipologia "negozio": niente cottura tra le procedure proposte.
    expect(di('temperature')?.procedure.map((p) => p.titolo)).not.toContain('Cottura');
  });

  it('archivia il PDF come bozza del manuale, mai due bozze né su un documento archiviato', async () => {
    const a = await azienda();
    const archivio = archivioWorker({ tipo: 'locale', cartella });
    const archivia = () =>
      withTenant(conn.db, contestoSistema(a.tenantId), (tx) =>
        archiviaManuale(tx, {
          tenantId: a.tenantId,
          sedeId: a.sede,
          documentoId: a.documento,
          richiestoDa: a.utente,
          exportId: randomUUID(),
          pdf: Buffer.from('%PDF-manuale'),
          archivio,
          adesso: new Date('2026-12-12T10:00:00Z'),
        }),
      );
    expect(await archivia()).toEqual({
      esito: 'archiviato',
      documentoId: a.documento,
      versione: 1,
      stato: 'bozza',
    });
    const [f] = await admin<{ nome_originale: string; funzionalita: string }[]>`
      select f.nome_originale, f.funzionalita from documento_versione v join file f on f.id = v.file_id
       where v.documento_id = ${a.documento}`;
    expect(f).toEqual({
      nome_originale: 'manuale-di-autocontrollo-2026-12-12.pdf',
      funzionalita: 'documenti',
    });
    const [log] = await admin<{ azione: string; dopo: { manualeAutocontrollo: boolean } }[]>`
      select azione, dopo from audit_log where tenant_id = ${a.tenantId} and entita_tipo = 'documento_versione'`;
    expect(log).toMatchObject({ azione: 'crea', dopo: { manualeAutocontrollo: true } });
    expect(await archivia()).toEqual({ esito: 'saltato', motivo: 'versione già in approvazione' });
    await admin`update documento set stato = 'archiviato' where id = ${a.documento}`;
    expect(await archivia()).toEqual({ esito: 'saltato', motivo: 'documento non attivo' });
  });

  it('il job stampa il manuale e lo salva come nuova versione del manuale HACCP', async () => {
    const a = await azienda();
    const manuale = randomUUID();
    const exportId = randomUUID();
    await admin`insert into manuale_autocontrollo (id, tenant_id, sede_id, tipologia, capitoli, modello_versione, creato_da, aggiornato_da)
      values (${manuale}, ${a.tenantId}, ${a.sede}, 'bar', '{}', 'x', ${a.utente}, ${a.utente})`;
    await admin`insert into export_job (id, tenant_id, sede_id, richiesto_da, tipo, parametri)
      values (${exportId}, ${a.tenantId}, ${a.sede}, ${a.utente}, 'manuale_autocontrollo', ${admin.json(
        {
          manualeId: manuale,
          documentoId: a.documento,
          tipologia: 'bar',
          capitoli: { descrizione_attivita: 'Bar <di> quartiere' },
        },
      )})`;
    const stampati: DocumentoPdf[] = [];
    const ctx: ContestoJob = {
      id: randomUUID(),
      ripetizione: 0,
      db: conn.db,
      log: () => undefined,
      accoda: () => Promise.resolve(null),
    };
    const archivio = archivioWorker({ tipo: 'locale', cartella });
    await jobExport({
      stampa: (d) => {
        stampati.push(d);
        return Promise.resolve(Buffer.from('%PDF-manuale'));
      },
      archivio,
    }).esegui({ tenantId: a.tenantId, exportId }, ctx);
    const [e] = await admin<
      { stato: string }[]
    >`select stato from export_job where id = ${exportId}`;
    expect(e?.stato).toBe('completato');
    expect(stampati[0]?.html).toContain('Bar &lt;di&gt; quartiere');
    expect(stampati[0]?.html).toContain('Tipologia di attività: Bar');
    const versioni = await admin<{ stato: string; note: string }[]>`
      select stato, note from documento_versione where documento_id = ${a.documento}`;
    expect(versioni).toEqual([{ stato: 'bozza', note: 'Generato dal manuale di autocontrollo' }]);
  });
});
