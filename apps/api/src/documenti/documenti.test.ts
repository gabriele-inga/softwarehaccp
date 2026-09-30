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

  it('versioni (F-056): progressive, mai eliminate; con approvazione la corrente non cambia', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const categoria = async (corpo: object) =>
      (await chiama('POST', `${t}/categorie-documento`, amministratore, corpo)).json<{
        id: string;
      }>().id;
    const procedure = await categoria({ nome: 'Procedure', visibileDipendenti: true });
    const manuale = await categoria({
      nome: 'Manuale',
      richiedeApprovazione: true,
      visibileDipendenti: true,
    });
    const crea = async (categoriaId: string, sedeId: string | null) =>
      (
        await chiama('POST', `${t}/documenti`, amministratore, {
          titolo: 'Doc',
          categoriaId,
          sedeId,
          fileId: await carica(amministratore, t, sedeId),
        })
      ).json<{ id: string }>().id;
    interface Versione {
      numero: number;
      stato: string;
      corrente: boolean;
      note: string | null;
      caricataDa: { nome: string };
    }
    interface Dettaglio {
      documento: { scadenza: string | null; versioneCorrente: { numero: number } | null };
      versioni: Versione[];
    }
    const dettaglio = async (u: Utente, id: string) =>
      (await chiama('GET', `${t}/documenti/${id}`, u)).json<Dettaglio>();
    const versione = async (u: Utente, id: string, corpo: object, sede: string | null = s1) =>
      chiama('POST', `${t}/documenti/${id}/versioni`, u, {
        fileId: await carica(amministratore, t, sede),
        ...corpo,
      });

    // Senza approvazione: la nuova versione è subito in vigore, la precedente resta.
    const proc = await crea(procedure, s1);
    let res = await versione(amministratore, proc, {
      note: 'Aggiornata la frequenza',
      scadenza: oggiPiu(200),
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      numero: 2,
      stato: 'approvata',
      corrente: true,
      note: 'Aggiornata la frequenza',
    });
    res = await versione(amministratore, proc, {});
    expect(res.json()).toMatchObject({ numero: 3, corrente: true });
    let d = await dettaglio(amministratore, proc);
    expect(d.documento).toMatchObject({ scadenza: oggiPiu(200), versioneCorrente: { numero: 3 } });
    expect(d.versioni.map((v) => [v.numero, v.corrente])).toEqual([
      [3, true],
      [2, false],
      [1, false],
    ]);

    // Con approvazione: la versione nasce in bozza e la corrente non cambia; una sola bozza.
    const man = await crea(manuale, null);
    await admin`update documento_versione set stato = 'approvata' where documento_id = ${man}`;
    await admin`update documento set versione_corrente_id =
      (select id from documento_versione where documento_id = ${man}) where id = ${man}`;
    res = await versione(amministratore, man, { note: 'Revisione' }, null);
    expect(res.json()).toMatchObject({ numero: 2, stato: 'bozza', corrente: false });
    d = await dettaglio(amministratore, man);
    expect(d.documento.versioneCorrente).toMatchObject({ numero: 1 });
    expect(codiceErrore(await versione(amministratore, man, {}, null))).toBe(
      'VERSIONE_IN_APPROVAZIONE',
    );
    // Il Dipendente vede solo le versioni approvate e non può caricarne.
    const dipendente = await membro('dipendente', [s1]);
    expect((await dettaglio(dipendente, man)).versioni.map((v) => v.numero)).toEqual([1]);
    expect((await versione(dipendente, proc, {})).statusCode).toBe(403);

    // File di un'altra sede, documento archiviato, altra sede e altra azienda.
    expect(codiceErrore(await versione(amministratore, proc, {}, s2))).toBe('FILE_NON_VALIDO');
    const consulente2 = await membro('consulente', [s2]);
    expect((await versione(consulente2, proc, {}, s1)).statusCode).toBe(404);
    const altra = await azienda();
    expect(
      (
        await chiama('POST', `${altra.t}/documenti/${proc}/versioni`, altra.amministratore, {
          fileId: await carica(altra.amministratore, altra.t, null),
        })
      ).statusCode,
    ).toBe(404);
    await chiama('PATCH', `${t}/documenti/${proc}`, amministratore, { stato: 'archiviato' });
    expect(codiceErrore(await versione(amministratore, proc, {}))).toBe('DOCUMENTO_ARCHIVIATO');

    // Audit: ogni nuova versione con prima/dopo.
    const voci = await admin<{ dopo: { numero: number; stato: string } }[]>`
      select dopo from audit_log where entita_tipo = 'documento_versione'
        and dopo->>'documentoId' in (${proc}, ${man}) order by progressivo`;
    expect(voci.map((v) => [v.dopo.numero, v.dopo.stato])).toEqual([
      [2, 'approvata'],
      [3, 'approvata'],
      [2, 'bozza'],
    ]);
  });
});
