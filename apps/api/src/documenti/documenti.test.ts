/** Archivio documenti (F-055) su PostgreSQL reale: categorie, ricerca, scadenze, ambito, audit. */
import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { archivio, admin } = appTest;
const PDF = Buffer.from('%PDF-1.7\ndocumento di prova');

async function carica(u: Utente, t: string, sedeId: string | null) {
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'contratto.pdf',
    mime: 'application/pdf',
    dimensione: PDF.length,
    sha256: createHash('sha256').update(PDF).digest('hex'),
    funzionalita: 'documenti',
    sedeId,
  });
  const { fileId, url, headers } = res.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, PDF);
  expect((await chiama('POST', `${t}/file/${fileId}/conferma`, u)).statusCode).toBe(200);
  return fileId;
}

const oggiPiu = (giorni: number) => {
  const d = new Date(Date.now() + giorni * 86_400_000);
  return d.toISOString().slice(0, 10);
};

interface Documento {
  id: string;
  titolo: string;
  statoScadenza: string;
  versioneCorrente: { numero: number; nomeFile: string } | null;
}

describe('archivio documenti', () => {
  it('categorie, documenti aziendali e di sede, ricerca, scadenze, visibilità e audit', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const categoria = async (corpo: object) =>
      (await chiama('POST', `${t}/categorie-documento`, amministratore, corpo)).json<{
        id: string;
      }>().id;
    // ESEMPIO – preavviso di 30 giorni usato solo per provare il meccanismo.
    const contratti = await categoria({ nome: 'Contratti', preavvisoScadenzaGiorni: 30 });
    const procedure = await categoria({ nome: 'Procedure', visibileDipendenti: true });
    const manuale = await categoria({ nome: 'Manuale', richiedeApprovazione: true });

    const nuovo = async (u: Utente, corpo: object) => chiama('POST', `${t}/documenti`, u, corpo);
    let res = await nuovo(amministratore, {
      titolo: 'Contratto disinfestazione',
      categoriaId: contratti,
      sedeId: null,
      scadenza: oggiPiu(10),
      fileId: await carica(amministratore, t, null),
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      statoScadenza: 'in_scadenza',
      versioneCorrente: { numero: 1, nomeFile: 'contratto.pdf' },
    });
    const idContratto = res.json<Documento>().id;
    await nuovo(amministratore, {
      titolo: 'Procedura pulizie Via Roma',
      categoriaId: procedure,
      sedeId: s1,
      scadenza: oggiPiu(-1),
      fileId: await carica(amministratore, t, s1),
    });
    res = await nuovo(amministratore, {
      titolo: 'Manuale di autocontrollo',
      categoriaId: manuale,
      sedeId: null,
      fileId: await carica(amministratore, t, null),
    });
    // Categoria con approvazione: la prima versione è in bozza, nessuna versione corrente.
    expect(res.json()).toMatchObject({ versioneCorrente: null, statoScadenza: 'nessuna' });

    const titoli = async (u: Utente, q = '') =>
      (await chiama('GET', `${t}/documenti${q}`, u))
        .json<{ documenti: Documento[] }>()
        .documenti.map((d) => d.titolo);
    expect(await titoli(amministratore)).toEqual([
      'Contratto disinfestazione',
      'Manuale di autocontrollo',
      'Procedura pulizie Via Roma',
    ]);
    expect(await titoli(amministratore, '?q=PULIZ')).toEqual(['Procedura pulizie Via Roma']);
    expect(await titoli(amministratore, `?categoria=${contratti}`)).toEqual([
      'Contratto disinfestazione',
    ]);
    expect(await titoli(amministratore, '?scadenza=scaduto')).toEqual([
      'Procedura pulizie Via Roma',
    ]);
    expect(await titoli(amministratore, '?sede=aziendali')).toEqual([
      'Contratto disinfestazione',
      'Manuale di autocontrollo',
    ]);

    // Dipendente della sede 1: solo le categorie visibili ai dipendenti.
    const dipendente1 = await membro('dipendente', [s1]);
    expect(await titoli(dipendente1)).toEqual(['Procedura pulizie Via Roma']);
    expect((await chiama('GET', `${t}/documenti/${idContratto}`, dipendente1)).statusCode).toBe(
      404,
    );
    expect(
      (
        await nuovo(dipendente1, {
          titolo: 'x',
          categoriaId: procedure,
          sedeId: s1,
          fileId: await carica(amministratore, t, s1),
        })
      ).statusCode,
    ).toBe(403);
    // La consulente (sede 2) non vede i documenti della sede 1.
    const consulente = await membro('consulente', [s2]);
    expect(await titoli(consulente)).toEqual([
      'Contratto disinfestazione',
      'Manuale di autocontrollo',
    ]);

    // File di un'altra sede e categoria di un'altra azienda.
    expect(
      codiceErrore(
        await nuovo(amministratore, {
          titolo: 'x',
          categoriaId: procedure,
          sedeId: s2,
          fileId: await carica(amministratore, t, s1),
        }),
      ),
    ).toBe('FILE_NON_VALIDO');
    const altra = await azienda();
    expect(
      codiceErrore(
        await chiama('POST', `${altra.t}/documenti`, altra.amministratore, {
          titolo: 'x',
          categoriaId: contratti,
          sedeId: null,
          fileId: await carica(altra.amministratore, altra.t, null),
        }),
      ),
    ).toBe('CATEGORIA_NON_VALIDA');
    expect(
      (await chiama('GET', `${altra.t}/documenti/${idContratto}`, altra.amministratore)).statusCode,
    ).toBe(404);

    // Modifica e archiviazione nell'audit con prima/dopo.
    res = await chiama('PATCH', `${t}/documenti/${idContratto}`, amministratore, {
      scadenza: oggiPiu(100),
    });
    expect(res.json()).toMatchObject({ statoScadenza: 'valido' });
    await chiama('PATCH', `${t}/documenti/${idContratto}`, amministratore, { stato: 'archiviato' });
    expect(await titoli(amministratore, '?sede=aziendali')).toEqual(['Manuale di autocontrollo']);
    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${idContratto} order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica', 'modifica']);
    // Categorie: solo chi gestisce i documenti.
    expect(
      (await chiama('POST', `${t}/categorie-documento`, consulente, { nome: 'x' })).statusCode,
    ).toBe(403);
  });
});
