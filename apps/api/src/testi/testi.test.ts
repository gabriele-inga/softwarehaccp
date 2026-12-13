/**
 * F-238: testo scritto nel software. Bozza automatica, salvataggio come versione con il file Word
 * generato dal contenuto, audit, permessi `documenti`, visibilità delle categorie, immagini della
 * stessa sede, contenuto validato (niente HTML) e isolamento tra tenant.
 */
import { createHash } from 'node:crypto';
import { documentoDocx, MIME_DOCX, type ContenutoTesto } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { archivio, admin } = appTest;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function carica(
  u: Utente,
  t: string,
  sedeId: string | null,
  nome: string,
  mime: string,
  dati: Buffer,
) {
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome,
    mime,
    dimensione: dati.length,
    sha256: createHash('sha256').update(dati).digest('hex'),
    funzionalita: 'documenti',
    sedeId,
  });
  const { fileId, url, headers } = res.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, dati);
  expect((await chiama('POST', `${t}/file/${fileId}/conferma`, u)).statusCode).toBe(200);
  return fileId;
}

interface Testo {
  contenuto: ContenutoTesto;
  bozza: ContenutoTesto | null;
  versioneId: string | null;
}

describe('documenti scritti nel software', () => {
  it('bozza, versione con il file Word, audit, permessi e immagini', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const categoria = (
      await chiama('POST', `${t}/categorie-documento`, amministratore, {
        nome: 'Procedure',
        visibileDipendenti: true,
      })
    ).json<{ id: string }>().id;
    const riservata = (
      await chiama('POST', `${t}/categorie-documento`, amministratore, { nome: 'Riservata' })
    ).json<{ id: string }>().id;

    const docx = (c: ContenutoTesto) => Buffer.from(documentoDocx('Pulizie', c, new Map()));
    const primo: ContenutoTesto = {
      blocchi: [
        { tipo: 'titolo', livello: 1, testo: 'Scopo' },
        { tipo: 'paragrafo', testo: 'Pulire **sempre** i piani' },
      ],
    };
    const fileDocx = await carica(amministratore, t, s1, 'pulizie.docx', MIME_DOCX, docx(primo));
    const doc = (
      await chiama('POST', `${t}/documenti`, amministratore, {
        titolo: 'Pulizie',
        categoriaId: categoria,
        sedeId: s1,
        fileId: fileDocx,
      })
    ).json<{ id: string; versioneCorrente: { id: string } }>();
    const base = `${t}/documenti/${doc.id}/testo`;

    // Nessun testo finché non si salva.
    expect((await chiama('GET', base, amministratore)).statusCode).toBe(404);
    const [versione] = await admin<{ id: string }[]>`
      select id from documento_versione where documento_id = ${doc.id}`;
    let res = await chiama('PUT', base, amministratore, {
      contenuto: primo,
      versioneId: versione?.id,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json<Testo>().versioneId).toBe(versione?.id);

    // Bozza automatica con un'immagine della stessa sede.
    const immagine = await carica(amministratore, t, s1, 'schema.png', 'image/png', PNG);
    const bozza: ContenutoTesto = {
      blocchi: [...primo.blocchi, { tipo: 'immagine', fileId: immagine, didascalia: 'Schema' }],
    };
    res = await chiama('PUT', `${base}/bozza`, amministratore, { contenuto: bozza });
    expect(res.statusCode).toBe(200);
    expect(res.json<Testo>().bozza?.blocchi).toHaveLength(3);
    expect(res.json<Testo>().contenuto).toEqual(primo);
    // Immagine di un'altra sede o un file che non è un'immagine.
    const altraSede = await carica(amministratore, t, s2, 'altro.png', 'image/png', PNG);
    for (const fileId of [altraSede, fileDocx]) {
      res = await chiama('PUT', `${base}/bozza`, amministratore, {
        contenuto: { blocchi: [{ tipo: 'immagine', fileId, didascalia: '' }] },
      });
      expect(res.statusCode).toBe(422);
      expect(codiceErrore(res)).toBe('FILE_NON_VALIDO');
    }
    // Niente HTML né blocchi sconosciuti.
    res = await chiama('PUT', `${base}/bozza`, amministratore, {
      contenuto: { blocchi: [{ tipo: 'html', testo: '<script>alert(1)</script>' }] },
    });
    expect(res.statusCode).toBe(400);

    // Seconda versione dal testo: la bozza si svuota, l'audit registra il passaggio.
    const file2 = await carica(amministratore, t, s1, 'pulizie.docx', MIME_DOCX, docx(bozza));
    const v2 = (
      await chiama('POST', `${t}/documenti/${doc.id}/versioni`, amministratore, { fileId: file2 })
    ).json<{ id: string; numero: number }>();
    expect(v2.numero).toBe(2);
    res = await chiama('PUT', base, amministratore, { contenuto: bozza, versioneId: v2.id });
    expect(res.json<Testo>()).toMatchObject({ bozza: null, versioneId: v2.id });
    const voci = await admin<{ azione: string; dopo: { numero: number; blocchi: number } }[]>`
      select azione, dopo from audit_log where tenant_id = ${tenantId} and entita_tipo = 'documento_testo'
      order by progressivo`;
    expect(voci.map((v) => [v.azione, v.dopo.numero, v.dopo.blocchi])).toEqual([
      ['crea', 1, 2],
      ['modifica', 2, 3],
    ]);

    // Versione di un altro documento.
    const altro = (
      await chiama('POST', `${t}/documenti`, amministratore, {
        titolo: 'Altro',
        categoriaId: categoria,
        sedeId: s1,
        fileId: await carica(amministratore, t, s1, 'a.docx', MIME_DOCX, docx(primo)),
      })
    ).json<{ id: string }>();
    res = await chiama('PUT', `${t}/documenti/${altro.id}/testo`, amministratore, {
      contenuto: primo,
      versioneId: v2.id,
    });
    expect(codiceErrore(res)).toBe('VERSIONE_NON_VALIDA');

    // Dipendente: legge (senza bozza) ma non scrive; sede fuori ambito ⇒ 404.
    const dipendente = await membro('dipendente', [s1]);
    await chiama('PUT', `${base}/bozza`, amministratore, { contenuto: primo });
    const letto = await chiama('GET', base, dipendente);
    expect(letto.statusCode).toBe(200);
    expect(letto.json<Testo>().bozza).toBeNull();
    expect(
      (await chiama('PUT', `${base}/bozza`, dipendente, { contenuto: primo })).statusCode,
    ).toBe(403);
    const fuori = await membro('dipendente', [s2], 'Fuori');
    expect((await chiama('GET', base, fuori)).statusCode).toBe(404);
    // Categoria non visibile ai dipendenti ⇒ 404.
    await chiama('PATCH', `${t}/documenti/${doc.id}`, amministratore, { categoriaId: riservata });
    expect((await chiama('GET', base, dipendente)).statusCode).toBe(404);

    // Altro tenant.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/documenti/${doc.id}/testo`, altra.amministratore))
        .statusCode,
    ).toBe(404);
  });

  it('F-211: chi legge soltanto non vede il testo di una versione non ancora approvata', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const categoria = (
      await chiama('POST', `${t}/categorie-documento`, amministratore, {
        nome: 'Procedure',
        visibileDipendenti: true,
      })
    ).json<{ id: string }>().id;
    const contenuto = (testo: string): ContenutoTesto => ({
      blocchi: [{ tipo: 'paragrafo', testo }],
    });
    const docx = (testo: string) =>
      Buffer.from(documentoDocx('Pulizie', contenuto(testo), new Map()));
    const f1 = await carica(amministratore, t, s1, 'p.docx', MIME_DOCX, docx('Versione uno'));
    const doc = (
      await chiama('POST', `${t}/documenti`, amministratore, {
        titolo: 'Pulizie',
        categoriaId: categoria,
        sedeId: s1,
        fileId: f1,
      })
    ).json<{ id: string; versioneCorrente: { id: string } }>();
    const base = `${t}/documenti/${doc.id}/testo`;
    await chiama('PUT', base, amministratore, {
      contenuto: contenuto('Versione uno'),
      versioneId: doc.versioneCorrente.id,
    });
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', base, dipendente)).json<Testo>().contenuto).toEqual(
      contenuto('Versione uno'),
    );

    // Da ora la categoria chiede l'approvazione: la versione 2 resta in attesa.
    await chiama('PATCH', `${t}/categorie-documento/${categoria}`, amministratore, {
      richiedeApprovazione: true,
    });
    const f2 = await carica(amministratore, t, s1, 'p.docx', MIME_DOCX, docx('Versione due'));
    const v2 = (
      await chiama('POST', `${t}/documenti/${doc.id}/versioni`, amministratore, { fileId: f2 })
    ).json<{ id: string }>();
    const res = await chiama('PUT', base, amministratore, {
      contenuto: contenuto('Versione due'),
      versioneId: v2.id,
    });
    expect(res.statusCode, res.body).toBe(200);
    // Chi scrive vede il testo nuovo; chi legge soltanto no (versione non in vigore).
    expect((await chiama('GET', base, amministratore)).json<Testo>().contenuto).toEqual(
      contenuto('Versione due'),
    );
    expect((await chiama('GET', base, dipendente)).statusCode).toBe(404);
  });
  it('F-251: immagini lette dall’api per il file Word (permessi, sede, tipo, antivirus, tenant)', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const immagine = await carica(amministratore, t, s1, 'schema.png', 'image/png', PNG);
    const url = (id: string) => `${t}/testi/immagini/${id}`;
    let res = await chiama('GET', url(immagine), amministratore);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(res.rawPayload)).toEqual(PNG);
    const [voce] = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId} and entita_tipo = 'file'
        and entita_id = ${immagine} and azione = 'anteprima'`;
    expect(voce?.azione).toBe('anteprima');

    // Chi legge i documenti della sede sì; fuori dalla sede o senza `documenti` no.
    expect((await chiama('GET', url(immagine), await membro('dipendente', [s1]))).statusCode).toBe(
      200,
    );
    expect(
      (await chiama('GET', url(immagine), await membro('dipendente', [s2], 'Fuori'))).statusCode,
    ).toBe(404);
    // Un file dei documenti che non è un'immagine: 404 (non è un proxy di qualsiasi file).
    const docx = await carica(
      amministratore,
      t,
      s1,
      'a.docx',
      MIME_DOCX,
      Buffer.from(documentoDocx('A', { blocchi: [] }, new Map())),
    );
    expect((await chiama('GET', url(docx), amministratore)).statusCode).toBe(404);
    // Antivirus: in attesa ⇒ 409, infetto ⇒ 422.
    await admin`update file set stato_scansione = 'in_attesa' where id = ${immagine}`;
    res = await chiama('GET', url(immagine), amministratore);
    expect(codiceErrore(res)).toBe('FILE_NON_VERIFICATO');
    await admin`update file set stato_scansione = 'infetto' where id = ${immagine}`;
    expect(codiceErrore(await chiama('GET', url(immagine), amministratore))).toBe('FILE_INFETTO');
    // Altro tenant.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/testi/immagini/${immagine}`, altra.amministratore))
        .statusCode,
    ).toBe(404);
  });
});
