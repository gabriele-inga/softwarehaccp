/** Archivio documenti (F-055) su PostgreSQL reale: categorie, ricerca, scadenze, ambito, audit. */
import { createHash, randomUUID } from 'node:crypto';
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

  it('approvazione (F-058): con firma da chi ha il flag A; rifiuto con nota; audit', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const manuale = (
      await chiama('POST', `${t}/categorie-documento`, amministratore, {
        nome: 'Manuale',
        richiedeApprovazione: true,
        visibileDipendenti: true,
      })
    ).json<{ id: string }>().id;
    const doc = (
      await chiama('POST', `${t}/documenti`, amministratore, {
        titolo: 'Manuale di autocontrollo',
        categoriaId: manuale,
        sedeId: s1,
        fileId: await carica(amministratore, t, s1),
      })
    ).json<{ id: string }>().id;
    interface Dettaglio {
      documento: { versioneCorrente: { numero: number } | null };
      versioni: { id: string; numero: number; stato: string; notaRifiuto: string | null }[];
      approvabile: boolean;
    }
    const dettaglio = async (u: Utente) =>
      (await chiama('GET', `${t}/documenti/${doc}`, u)).json<Dettaglio>();
    const bozza = async () =>
      (await dettaglio(amministratore)).versioni.find((v) => v.stato === 'bozza')?.id ?? '';
    const firma = async (u: Utente, versioneId: string, azione: string) =>
      (
        await chiama('POST', `${t}/firme`, u, {
          entitaTipo: 'documento_versione',
          entitaId: versioneId,
          azione,
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
    const esito = (u: Utente, versioneId: string, corpo: object) =>
      chiama('POST', `${t}/documenti/${doc}/versioni/${versioneId}/esito`, u, corpo);

    // La Responsabile della sede ha il flag A; la Consulente no (solo scrittura).
    const responsabile = await membro('responsabile_haccp', [s1]);
    const consulente = await membro('consulente', [s1]);
    expect((await dettaglio(responsabile)).approvabile).toBe(true);
    expect((await dettaglio(consulente)).approvabile).toBe(false);
    const v1 = await bozza();
    // F-402: chi non ha il flag A non firma nemmeno (403), quindi non approva.
    const firmaConsulente = await chiama('POST', `${t}/firme`, consulente, {
      entitaTipo: 'documento_versione',
      entitaId: v1,
      azione: 'approva',
      password: 'una-password-lunga-1',
    });
    expect(firmaConsulente.statusCode).toBe(403);
    expect(
      (
        await esito(consulente, v1, {
          esito: 'approvata',
          firmaId: '00000000-0000-4000-8000-000000000000',
        })
      ).statusCode,
    ).toBe(403);

    // Senza firma valida (di altri, azione diversa) ⇒ FIRMA_OBBLIGATORIA.
    const firmaAdmin = await firma(amministratore, v1, 'approva');
    expect(
      codiceErrore(await esito(responsabile, v1, { esito: 'approvata', firmaId: firmaAdmin })),
    ).toBe('FIRMA_OBBLIGATORIA');
    const firmaRifiuto = await firma(responsabile, v1, 'rifiuta');
    expect(
      codiceErrore(await esito(responsabile, v1, { esito: 'approvata', firmaId: firmaRifiuto })),
    ).toBe('FIRMA_OBBLIGATORIA');
    // Rifiuto: nota obbligatoria.
    expect(
      (await esito(responsabile, v1, { esito: 'rifiutata', firmaId: firmaRifiuto })).statusCode,
    ).toBe(400);
    let res = await esito(responsabile, v1, {
      esito: 'rifiutata',
      firmaId: firmaRifiuto,
      nota: 'Manca la procedura di ricevimento',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      stato: 'rifiutata',
      corrente: false,
      notaRifiuto: 'Manca la procedura di ricevimento',
      firmaId: firmaRifiuto,
    });
    expect((await dettaglio(amministratore)).documento.versioneCorrente).toBeNull();
    // Una versione già decisa non si decide di nuovo.
    expect(
      codiceErrore(
        await esito(responsabile, v1, {
          esito: 'approvata',
          firmaId: await firma(responsabile, v1, 'approva'),
        }),
      ),
    ).toBe('VERSIONE_NON_IN_BOZZA');

    // Nuova versione, approvata: diventa quella in vigore.
    await chiama('POST', `${t}/documenti/${doc}/versioni`, amministratore, {
      fileId: await carica(amministratore, t, s1),
      note: 'Corretta',
    });
    const v2 = await bozza();
    res = await esito(responsabile, v2, {
      esito: 'approvata',
      firmaId: await firma(responsabile, v2, 'approva'),
    });
    expect(res.json()).toMatchObject({ numero: 2, stato: 'approvata', corrente: true });
    expect((await dettaglio(amministratore)).documento.versioneCorrente).toMatchObject({
      numero: 2,
    });
    // La firma resta verificabile (il contenuto firmato non cambia con l'approvazione).
    const firmaV2 = res.json<{ firmaId: string }>().firmaId;
    expect(
      (await chiama('GET', `${t}/firme/${firmaV2}/verifica`, amministratore)).json(),
    ).toMatchObject({ valida: true });

    // Il Dipendente vede solo la versione approvata.
    const dipendente = await membro('dipendente', [s1]);
    expect((await dettaglio(dipendente)).versioni.map((v) => v.numero)).toEqual([2]);

    // Audit: rifiuto e approvazione.
    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'documento_versione'
        and entita_id in (${v1}, ${v2}) and azione in ('approva', 'rifiuta')
      order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['rifiuta', 'approva']);
    // Altra azienda: non trovata.
    const altra = await azienda();
    expect(
      (
        await chiama(
          'POST',
          `${altra.t}/documenti/${doc}/versioni/${v2}/esito`,
          altra.amministratore,
          { esito: 'approvata', firmaId: firmaV2 },
        )
      ).statusCode,
    ).toBe(404);
  });
});

describe('invii ripetuti e due schede (F-401)', () => {
  it('stesso id: un documento e una versione sola; versione da una scheda vecchia: 409', async () => {
    const { t, s1, amministratore } = await azienda();
    const categoriaId = (
      await chiama('POST', `${t}/categorie-documento`, amministratore, { nome: 'Procedure' })
    ).json<{ id: string }>().id;
    const id = randomUUID();
    const corpo = { id, titolo: 'Procedura', categoriaId, sedeId: s1 };
    // Tre invii con file diversi (ogni tocco carica il suo): un documento solo.
    const file = await Promise.all([1, 2, 3].map(() => carica(amministratore, t, s1)));
    const risposte = await Promise.all(
      file.map((fileId) => chiama('POST', `${t}/documenti`, amministratore, { ...corpo, fileId })),
    );
    expect(risposte.map((r) => r.statusCode)).toEqual([201, 201, 201]);
    const [n] = await admin<{ n: number }[]>`
      select count(*)::int as n from documento where id = ${id}`;
    expect(n?.n).toBe(1);
    const versioni = async () =>
      (await chiama('GET', `${t}/documenti/${id}`, amministratore)).json<{
        versioni: { id: string; numero: number }[];
      }>().versioni;
    const v1 = (await versioni())[0]?.id ?? '';
    expect(await versioni()).toHaveLength(1);

    // Nuova versione ripetuta con lo stesso id: una sola v2.
    const idV2 = randomUUID();
    const nuova = async (corpoVersione: object) =>
      chiama('POST', `${t}/documenti/${id}/versioni`, amministratore, {
        fileId: await carica(amministratore, t, s1),
        ...corpoVersione,
      });
    const doppie = await Promise.all([1, 2].map(() => nuova({ id: idV2, dopoVersioneId: v1 })));
    expect(doppie.map((r) => r.statusCode)).toEqual([201, 201]);
    expect((await versioni()).map((v) => v.numero)).toEqual([2, 1]);
    // L'altra scheda aveva visto solo la v1: la sua versione non scavalca la v2 in silenzio.
    const vecchia = await nuova({ id: randomUUID(), dopoVersioneId: v1 });
    expect(vecchia.statusCode).toBe(409);
    expect(codiceErrore(vecchia)).toBe('VERSIONE_CAMBIATA');
    expect(await versioni()).toHaveLength(2);
    // Senza `dopoVersioneId` (caricamento di un file) nessun controllo, come prima.
    expect((await nuova({})).statusCode).toBe(201);
  });
});
