/** Compilazione dei modelli di documento (F-166): validazione, PDF in coda, ambito, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('compilazioni', () => {
  it('valori controllati sul modello, PDF richiesto al worker, elenco e isolamento', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const compila = (u: Parameters<typeof chiama>[2], corpo: object) =>
      chiama('POST', `${t}/compilazioni`, u, corpo);

    const errato = await compila(amministratore, {
      modelloId: 'scheda-tecnica-prodotto',
      valori: { denominazione: '', data: 'ieri' },
    });
    expect(codiceErrore(errato)).toBe('VALORI_NON_VALIDI');
    expect(errato.json<{ errore: { dettagli: unknown } }>().errore.dettagli).toEqual({
      denominazione: ['Campo obbligatorio'],
      data: ['Data non valida'],
    });

    const ok = await compila(amministratore, {
      modelloId: 'scheda-tecnica-prodotto',
      sedeId: s1,
      titolo: 'Scheda tecnica — Ragù',
      valori: { denominazione: 'Ragù della casa', data: '2026-10-06', estraneo: 'x' },
    });
    expect(ok.statusCode).toBe(201);
    const c = ok.json<{
      id: string;
      exportId: string;
      titolo: string;
      valori: Record<string, unknown>;
      compilatoDa: string;
    }>();
    expect(c.titolo).toBe('Scheda tecnica — Ragù');
    expect(c.valori['denominazione']).toBe('Ragù della casa');
    expect(c.valori).not.toHaveProperty('estraneo');
    expect(c.compilatoDa).toBe('Admin');
    const [job] = await admin<{ tipo: string; parametri: unknown; sede_id: string }[]>`
      select tipo, parametri, sede_id from export_job where id = ${c.exportId}`;
    expect(job).toEqual({
      tipo: 'documento_compilato',
      parametri: { compilazioneId: c.id },
      sede_id: s1,
    });
    expect(appTest.exportAccodati.some((j) => j.exportId === c.exportId)).toBe(true);

    expect(
      (await chiama('GET', `${t}/compilazioni?modelloId=scheda-tecnica-prodotto`, amministratore))
        .json<{ compilazioni: { id: string }[] }>()
        .compilazioni.map((x) => x.id),
    ).toEqual([c.id]);

    // Permessi e ambito: il Dipendente non compila; sede fuori ambito; tipo non richiedibile.
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await compila(dipendente, { modelloId: 'scheda-tecnica-prodotto', valori: {} })).statusCode,
    ).toBe(403);
    const responsabile = await membro('responsabile_haccp', [s1]);
    expect(
      (
        await compila(responsabile, {
          modelloId: 'scheda-tecnica-prodotto',
          sedeId: s2,
          valori: { denominazione: 'x' },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      codiceErrore(
        await chiama('POST', `${t}/export`, amministratore, { tipo: 'documento_compilato' }),
      ),
    ).toBe('TIPO_NON_RICHIEDIBILE');
    expect(
      (await compila(amministratore, { modelloId: 'inesistente', valori: {} })).statusCode,
    ).toBe(404);

    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/compilazioni/${c.id}`, altra.amministratore)).statusCode,
    ).toBe(404);
    const [voce] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'compilazione_documento'`;
    expect(voce?.n).toBe(1);
  });

  it('F-167: destinazione nell’archivio controllata subito; ultima compilazione di un documento', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const categoria = async (nome: string, richiedeApprovazione = false) =>
      (
        await chiama('POST', `${t}/categorie-documento`, amministratore, {
          nome,
          richiedeApprovazione,
          visibileDipendenti: nome === 'Schede tecniche',
        })
      ).json<{ id: string }>().id;
    const schede = await categoria('Schede tecniche');
    const procedure = await categoria('Procedure', true);
    const modello = (
      await chiama('POST', `${t}/modelli-documento/scheda-tecnica-prodotto/copia`, amministratore)
    ).json<{ id: string; categoriaId: string }>();
    expect(modello.categoriaId).toBe(schede);
    const compila = (corpo: object) =>
      chiama('POST', `${t}/compilazioni`, amministratore, {
        modelloId: modello.id,
        sedeId: s1,
        valori: { denominazione: 'Ragù' },
        ...corpo,
      });

    const nuova = await compila({ archivio: {} });
    expect(nuova.statusCode).toBe(201);
    const c = nuova.json<{
      id: string;
      archivia: boolean;
      categoriaId: string;
      documentoId: null;
    }>();
    expect(c).toMatchObject({ archivia: true, categoriaId: schede, documentoId: null });
    expect(
      codiceErrore(
        await compila({ archivio: { categoriaId: '00000000-0000-4000-8000-000000000000' } }),
      ),
    ).toBe('CATEGORIA_NON_VALIDA');

    // Il worker collega il documento creato: lo si simula con un documento della sede.
    const documento = async (sedeId: string, categoriaId: string, statoVersione = 'approvata') => {
      const [d] = await admin<{ id: string }[]>`
        insert into documento (tenant_id, sede_id, categoria_id, titolo, creato_da)
        values ((select tenant_id from sede where id = ${sedeId}), ${sedeId}, ${categoriaId}, 'Scheda', ${amministratore.id})
        returning id`;
      const fileId = crypto.randomUUID();
      await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
        values (${fileId}, (select tenant_id from sede where id = ${sedeId}), ${sedeId}, 'documenti', ${`x/${fileId}`}, 'a.pdf', 'application/pdf', 1, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
      await admin`insert into documento_versione (tenant_id, sede_id, documento_id, numero, file_id, caricata_da, stato)
        values ((select tenant_id from sede where id = ${sedeId}), ${sedeId}, ${d?.id ?? ''}, 1, ${fileId}, ${amministratore.id}, ${statoVersione})`;
      return d?.id ?? '';
    };
    const d1 = await documento(s1, schede);
    await admin`update compilazione_documento set documento_id = ${d1} where id = ${c.id}`;
    const nuovaVersione = await compila({ archivio: { documentoId: d1 } });
    const versione = nuovaVersione.json<{ id: string; documentoId: string; categoriaId: string }>();
    expect(versione).toMatchObject({
      documentoId: d1,
      categoriaId: schede,
    });
    expect(
      (await compila({ archivio: { documentoId: await documento(s2, schede) } })).statusCode,
    ).toBe(404);
    expect(
      codiceErrore(
        await compila({ archivio: { documentoId: await documento(s1, procedure, 'bozza') } }),
      ),
    ).toBe('VERSIONE_IN_APPROVAZIONE');

    const ultima = (
      await chiama('GET', `${t}/compilazioni?documentoId=${d1}`, amministratore)
    ).json<{ compilazioni: { id: string; valori: Record<string, unknown> }[] }>().compilazioni;
    expect(ultima.map((x) => x.id)).toEqual([versione.id]);
    expect(ultima[0]?.valori['denominazione']).toBe('Ragù');
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await chiama('GET', `${t}/compilazioni?documentoId=${d1}`, dipendente)).json<{
        compilazioni: unknown[];
      }>().compilazioni,
    ).toHaveLength(1);
    expect((await chiama('GET', `${t}/compilazioni`, amministratore)).statusCode).toBe(400);
  });
});
