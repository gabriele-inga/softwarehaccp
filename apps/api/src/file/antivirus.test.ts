/**
 * F-100: scansione antivirus dei file caricati. Con la funzione `antivirus_upload` (piano Pro) e
 * l'antivirus configurato la conferma mette il file `in_attesa` e accoda la scansione al worker;
 * un file `infetto` non si scarica più. Senza la funzione la scansione non è richiesta (`n/d`).
 */
import { createHash } from 'node:crypto';
import type { JobScansione } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const accodati: JobScansione[] = [];
const appTest = creaAppTest({
  accodaScansione: (job) => {
    accodati.push(job);
    return Promise.resolve();
  },
});
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin, archivio } = appTest;

async function carica(t: string, sedeId: string, u: Parameters<typeof chiama>[2]) {
  const contenuto = Buffer.from('%PDF-1.7\nverbale di prova');
  const avvio = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'verbale.pdf',
    mime: 'application/pdf',
    dimensione: contenuto.length,
    sha256: createHash('sha256').update(contenuto).digest('hex'),
    funzionalita: 'documenti',
    sedeId,
  });
  expect(avvio.statusCode).toBe(201);
  const { fileId, url, headers } = avvio.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, contenuto);
  return { fileId, conferma: await chiama('POST', `${t}/file/${fileId}/conferma`, u) };
}

describe('antivirus sugli upload', () => {
  it('piano Pro: in attesa e scansione accodata; file infetto non scaricabile', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const { fileId, conferma } = await carica(t, s1, amministratore);
    expect(conferma.json()).toMatchObject({ statoScansione: 'in_attesa' });
    expect(accodati).toContainEqual({ tenantId, fileId });
    // Finché la scansione non si conclude il file resta scaricabile.
    expect((await chiama('GET', `${t}/file/${fileId}/download`, amministratore)).statusCode).toBe(
      200,
    );
    await admin`update file set stato_scansione = 'infetto' where id = ${fileId}`;
    const bloccato = await chiama('GET', `${t}/file/${fileId}/download`, amministratore);
    expect(bloccato.statusCode).toBe(422);
    expect(codiceErrore(bloccato)).toBe('FILE_INFETTO');
    expect((await chiama('GET', `${t}/file/${fileId}`, amministratore)).json()).toMatchObject({
      statoScansione: 'infetto',
    });
  });

  it('piano senza la funzione: nessuna scansione (n/d), niente in coda', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    await admin`update tenant set piano = 'base' where id = ${tenantId}`;
    const prima = accodati.length;
    const { conferma } = await carica(t, s1, amministratore);
    expect(conferma.json()).toMatchObject({ statoScansione: 'n/d' });
    expect(accodati).toHaveLength(prima);
  });
});
