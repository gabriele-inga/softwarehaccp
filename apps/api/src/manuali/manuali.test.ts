/**
 * Manuale HACCP della sede (F-174) su PostgreSQL reale: creazione da file (PDF o Word) o per la
 * compilazione, una sola versione in vigore con approvazione e firma, permessi, ambito di sede,
 * isolamento tra aziende, ispezione e audit.
 */
import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { archivio, admin } = appTest;
const PDF = Buffer.from('%PDF-1.7\nmanuale di prova');
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DOCX = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x03, 0x04, 20, 0]),
  Buffer.from('[Content_Types].xml word/document.xml'),
]);

async function carica(
  u: Utente,
  t: string,
  sedeId: string | null,
  o: { nome: string; mime: string; dati: Buffer } = {
    nome: 'manuale.pdf',
    mime: 'application/pdf',
    dati: PDF,
  },
) {
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: o.nome,
    mime: o.mime,
    dimensione: o.dati.length,
    sha256: createHash('sha256').update(o.dati).digest('hex'),
    funzionalita: 'documenti',
    sedeId,
  });
  expect(res.statusCode).toBe(201);
  const { fileId, url, headers } = res.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, o.dati);
  expect((await chiama('POST', `${t}/file/${fileId}/conferma`, u)).statusCode).toBe(200);
  return fileId;
}

interface Manuale {
  puoScrivere: boolean;
  modelloId: string | null;
  dettaglio: {
    documento: { id: string; titolo: string; versioneCorrente: { numero: number } | null };
    versioni: { id: string; numero: number; stato: string; corrente: boolean; nomeFile: string }[];
    approvabile: boolean;
  } | null;
}

describe('manuale HACCP della sede', () => {
  it('carica, una sola versione in vigore, approvazione con firma, permessi, ispezione e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const url = (s: string) => `${t}/sedi/${s}/manuale-haccp`;
    const leggi = async (u: Utente, s = s1) => (await chiama('GET', url(s), u)).json<Manuale>();

    // Nessun manuale: la sede lo mostra vuoto.
    expect(await leggi(amministratore)).toMatchObject({ puoScrivere: true, dettaglio: null });

    // Primo caricamento (Word): nasce il documento nella categoria "Manuale HACCP" con
    // approvazione, la versione 1 è in bozza e nessuna è ancora in vigore.
    let res = await chiama('POST', url(s1), amministratore, {
      fileId: await carica(amministratore, t, s1, {
        nome: 'manuale.docx',
        mime: DOCX_MIME,
        dati: DOCX,
      }),
      note: 'Prima stesura',
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ versione: { numero: 1, stato: 'bozza' } });
    const documentoId = res.json<{ documentoId: string }>().documentoId;
    const categorie = (await chiama('GET', `${t}/categorie-documento`, amministratore)).json<{
      categorie: { nome: string; richiedeApprovazione: boolean }[];
    }>().categorie;
    expect(categorie).toEqual([
      expect.objectContaining({ nome: 'Manuale HACCP', richiedeApprovazione: true }),
    ]);
    let m = await leggi(amministratore);
    expect(m.dettaglio?.documento).toMatchObject({
      id: documentoId,
      titolo: 'Manuale HACCP',
      versioneCorrente: null,
    });

    // Una seconda versione mentre la prima attende l'approvazione ⇒ 409.
    expect(
      codiceErrore(
        await chiama('POST', url(s1), amministratore, {
          fileId: await carica(amministratore, t, s1),
        }),
      ),
    ).toBe('VERSIONE_IN_APPROVAZIONE');

    // Approvazione con firma (F-058): la versione 1 diventa quella in vigore.
    const firma = async (u: Utente, versioneId: string) =>
      (
        await chiama('POST', `${t}/firme`, u, {
          entitaTipo: 'documento_versione',
          entitaId: versioneId,
          azione: 'approva',
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
    const approva = async (versioneId: string) =>
      chiama('POST', `${t}/documenti/${documentoId}/versioni/${versioneId}/esito`, amministratore, {
        esito: 'approvata',
        firmaId: await firma(amministratore, versioneId),
      });
    const v1 = m.dettaglio?.versioni[0]?.id ?? '';
    expect((await approva(v1)).statusCode).toBe(200);

    // Nuova versione (PDF): in bozza, quella in vigore resta la 1 finché non si approva.
    res = await chiama('POST', url(s1), amministratore, {
      fileId: await carica(amministratore, t, s1),
    });
    expect(res.json()).toMatchObject({ documentoId, versione: { numero: 2, stato: 'bozza' } });
    m = await leggi(amministratore);
    expect(m.dettaglio?.documento.versioneCorrente?.numero).toBe(1);
    expect(m.dettaglio?.versioni.filter((v) => v.corrente).map((v) => v.numero)).toEqual([1]);
    const v2 = m.dettaglio?.versioni.find((v) => v.numero === 2)?.id ?? '';
    expect((await approva(v2)).statusCode).toBe(200);
    m = await leggi(amministratore);
    // Una sola versione in vigore; la precedente resta consultabile.
    expect(m.dettaglio?.versioni.map((v) => [v.numero, v.corrente])).toEqual([
      [2, true],
      [1, false],
    ]);
    expect(m.dettaglio?.versioni.map((v) => v.nomeFile)).toEqual(['manuale.pdf', 'manuale.docx']);

    // Ispezione: il manuale in vigore in evidenza.
    const ispezione = (await chiama('GET', `${t}/sedi/${s1}/ispezione`, amministratore)).json<{
      manuale: { documentoId: string; versione: { numero: number; nomeFile: string } | null };
    }>();
    expect(ispezione.manuale).toMatchObject({
      documentoId,
      versione: { numero: 2, nomeFile: 'manuale.pdf' },
    });

    // Permessi: il Dipendente non ha `documenti` in scrittura (403) e non vede la categoria;
    // l'Auditor legge; la consulente della sede 2 non vede la sede 1 (fuori ambito: 404).
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('POST', url(s1), dipendente, {})).statusCode).toBe(403);
    expect(await leggi(dipendente)).toMatchObject({ puoScrivere: false, dettaglio: null });
    const auditor = await membro('auditor', [s1]);
    const letto = await leggi(auditor);
    expect(letto.puoScrivere).toBe(false);
    expect(letto.dettaglio?.versioni.map((v) => v.numero)).toEqual([2, 1]);
    expect((await chiama('POST', url(s1), auditor, {})).statusCode).toBe(403);
    const consulente2 = await membro('consulente', [s2]);
    expect((await chiama('GET', url(s1), consulente2)).statusCode).toBe(404);
    expect((await chiama('POST', url(s1), consulente2, {})).statusCode).toBe(404);
    // Sede 2: manuale distinto, preparato per la compilazione (senza file).
    res = await chiama('POST', url(s2), consulente2, { titolo: 'Manuale sede 2' });
    expect(res.json()).toMatchObject({ versione: null });
    const doc2 = res.json<{ documentoId: string }>().documentoId;
    expect(doc2).not.toBe(documentoId);
    // Ancora la stessa chiamata: stesso documento (uno solo per sede).
    expect(
      (await chiama('POST', url(s2), consulente2, {})).json<{ documentoId: string }>().documentoId,
    ).toBe(doc2);
    // File di un'altra sede ⇒ 422.
    expect(
      codiceErrore(
        await chiama('POST', url(s2), amministratore, {
          fileId: await carica(amministratore, t, s1),
        }),
      ),
    ).toBe('FILE_NON_VALIDO');

    // Archiviato il manuale, la sede ne crea uno nuovo (il precedente resta nell'archivio).
    await chiama('PATCH', `${t}/documenti/${doc2}`, amministratore, { stato: 'archiviato' });
    const doc3 = (await chiama('POST', url(s2), amministratore, {})).json<{ documentoId: string }>()
      .documentoId;
    expect(doc3).not.toBe(doc2);
    expect((await leggi(amministratore, s2)).dettaglio?.documento.id).toBe(doc3);

    // Audit: documento, collegamento alla sede e versioni.
    const voci = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log
      where tenant_id = ${tenantId}
        and entita_tipo in ('manuale_haccp', 'documento', 'documento_versione', 'categoria_documento')
      order by progressivo`;
    expect(voci.slice(0, 5)).toEqual([
      { azione: 'crea', entita_tipo: 'categoria_documento' },
      { azione: 'crea', entita_tipo: 'documento' },
      { azione: 'crea', entita_tipo: 'manuale_haccp' },
      { azione: 'crea', entita_tipo: 'documento_versione' },
      { azione: 'firma', entita_tipo: 'documento_versione' },
    ]);
    expect(voci).toContainEqual({ azione: 'approva', entita_tipo: 'documento_versione' });
    expect(voci).toContainEqual({ azione: 'modifica', entita_tipo: 'manuale_haccp' });
  });

  it('isolamento: un’altra azienda non vede né crea il manuale (404)', async () => {
    const A = await azienda();
    const B = await azienda();
    await chiama('POST', `${A.t}/sedi/${A.s1}/manuale-haccp`, A.amministratore, {});
    expect(
      (await chiama('GET', `${A.t}/sedi/${A.s1}/manuale-haccp`, B.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('POST', `${A.t}/sedi/${A.s1}/manuale-haccp`, B.amministratore, {})).statusCode,
    ).toBe(404);
    // Con la propria azienda ma la sede dell'altra: la sede non esiste (404).
    expect(
      (await chiama('GET', `${B.t}/sedi/${A.s1}/manuale-haccp`, B.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('POST', `${B.t}/sedi/${A.s1}/manuale-haccp`, B.amministratore, {})).statusCode,
    ).toBe(404);
  });
});
