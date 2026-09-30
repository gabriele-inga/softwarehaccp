/** Archivio documenti (F-055) su PostgreSQL reale: categorie, ricerca, scadenze, ambito, audit. */
import { createHash } from 'node:crypto';
import { dataLocale } from '@haccp/shared';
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

// Giorni di calendario nel fuso dell'app (non UTC): niente sorprese vicino alla mezzanotte.
// Giorni di calendario (non 24 h: attorno al cambio d'ora 24 h non sono un giorno).
const oggiPiu = (giorni: number) => {
  const [a, m, g] = dataLocale(new Date()).split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, g + giorni)).toISOString().slice(0, 10);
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

  it('scadenze (F-057): solo in scadenza o scadute, dalla più vicina, nell’ambito', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const cat = async (preavviso: number | null) =>
      (
        await chiama('POST', `${t}/categorie-documento`, amministratore, {
          nome: `C${String(preavviso)}`,
          preavvisoScadenzaGiorni: preavviso,
        })
      ).json<{ id: string }>().id;
    // ESEMPIO – preavviso di 30 giorni usato solo per provare il meccanismo.
    const con = await cat(30);
    const senza = await cat(null);
    const doc = async (
      titolo: string,
      categoriaId: string,
      sedeId: string | null,
      giorni: number,
    ) =>
      chiama('POST', `${t}/documenti`, amministratore, {
        titolo,
        categoriaId,
        sedeId,
        scadenza: oggiPiu(giorni),
        fileId: await carica(amministratore, t, sedeId),
      });
    await doc('Oggi', con, null, 0);
    await doc('Tra 30 giorni', con, null, 30);
    await doc('Tra 31 giorni', con, null, 31);
    await doc('Senza preavviso tra 5', senza, null, 5);
    await doc('Scaduto sede 2', senza, s2, -3);
    await doc('Scaduto sede 1', senza, s1, -1);
    const elenco = async (u: Utente, q = '') =>
      (await chiama('GET', `${t}/scadenze${q}`, u))
        .json<{
          scadenze: { titolo: string; stato: string }[];
        }>()
        .scadenze.map((x) => `${x.titolo}:${x.stato}`);
    expect(await elenco(amministratore)).toEqual([
      'Scaduto sede 2:scaduto',
      'Scaduto sede 1:scaduto',
      'Oggi:in_scadenza',
      'Tra 30 giorni:in_scadenza',
    ]);
    expect(await elenco(amministratore, `?sede=${s1}`)).toEqual([
      'Scaduto sede 1:scaduto',
      'Oggi:in_scadenza',
      'Tra 30 giorni:in_scadenza',
    ]);
    const consulente = await membro('consulente', [s1]);
    expect(await elenco(consulente)).not.toContain('Scaduto sede 2:scaduto');
    expect((await chiama('GET', `${t}/scadenze?sede=${s2}`, consulente)).statusCode).toBe(404);
  });
});
