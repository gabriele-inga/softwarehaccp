/** Limite di storage del piano (F-132): somma su tutto il tenant, 422 oltre il limite. */
import { createHash, randomUUID } from 'node:crypto';
import { BYTE_PER_GB, CONFIG_PIANI } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;
const PDF = Buffer.from('%PDF-1.7\nprova');

const richiedi = (u: Utente, t: string, sedeId: string | null) =>
  chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'documento.pdf',
    mime: 'application/pdf',
    dimensione: PDF.length,
    sha256: createHash('sha256').update(PDF).digest('hex'),
    funzionalita: 'documenti',
    sedeId,
  });

describe('spazio per i file', () => {
  it('oltre il limite del piano ⇒ 422 LIMITE_PIANO (conteggio su tutte le sedi)', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    // Piano pro (scenario): limite da CONFIG_PIANI (ESEMPIO – Q-203).
    const limite = (CONFIG_PIANI.pro.limiti.storageGb ?? 0) * BYTE_PER_GB;
    // Un file della sede 2, invisibile alla consulente della sede 1, quasi al limite.
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage, nome_originale,
        mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${randomUUID()}, ${tenantId}, ${s2}, 'documenti', ${`t/${tenantId}/${randomUUID()}`},
        'grande.pdf', 'application/pdf', ${limite - 5}, ${'a'.repeat(64)}, 'caricato',
        ${amministratore.id}, now())`;
    const consulente = await membro('consulente', [s1]);
    const spazio = await chiama('GET', `${t}/file/spazio`, consulente);
    expect(spazio.json()).toEqual({ usatoByte: limite - 5, limiteByte: limite });
    const res = await richiedi(consulente, t, s1);
    expect(res.statusCode).toBe(422);
    expect(codiceErrore(res)).toBe('LIMITE_PIANO');
    expect(res.json()).toMatchObject({
      errore: { dettagli: { limite: 'storage', massimoByte: limite, usatoByte: limite - 5 } },
    });

    // Piano senza limite: nessun blocco.
    await admin`update tenant set piano = 'enterprise' where id = ${tenantId}`;
    expect((await richiedi(consulente, t, s1)).statusCode).toBe(201);
    expect((await chiama('GET', `${t}/file/spazio`, consulente)).json()).toMatchObject({
      limiteByte: null,
    });
  });

  it('sotto il limite: caricamento consentito, anche i file in attesa contano', async () => {
    const { t, amministratore } = await azienda();
    expect((await richiedi(amministratore, t, null)).statusCode).toBe(201);
    expect(
      (await chiama('GET', `${t}/file/spazio`, amministratore)).json<{ usatoByte: number }>()
        .usatoByte,
    ).toBe(PDF.length);
  });
});
