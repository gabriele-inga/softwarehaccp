/**
 * Dati del titolare, SCIA e visura camerale (F-171) su PostgreSQL reale: campi facoltativi,
 * permessi (modifica solo Admin/Consulente di default), ambito di sede, allegati nell'archivio,
 * export e cancellazione dei dati personali del titolare, ispezione, audit e isolamento.
 */
import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { archivio, admin } = appTest;
const PDF = Buffer.from('%PDF-1.7\nricevuta di prova');
// Codice fiscale di esempio formalmente valido (persona fittizia).
const CF = 'RSSMRA85T10A562S';

async function carica(u: Utente, t: string, sedeId: string | null, testo = 'documento') {
  const dati = Buffer.concat([PDF, Buffer.from(testo)]);
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'allegato.pdf',
    mime: 'application/pdf',
    dimensione: dati.length,
    sha256: createHash('sha256').update(dati).digest('hex'),
    funzionalita: 'documenti',
    sedeId,
  });
  expect(res.statusCode).toBe(201);
  const { fileId, url, headers } = res.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, dati);
  expect((await chiama('POST', `${t}/file/${fileId}/conferma`, u)).statusCode).toBe(200);
  return fileId;
}

interface Allegato {
  documentoId: string;
  dataDocumento: string | null;
  versione: { numero: number; nomeFile: string } | null;
}
interface DatiLegali {
  puoModificare: boolean;
  puoAllegare: boolean;
  campi: Record<string, string | null>;
  visura: Allegato | null;
}
interface Scia {
  puoModificare: boolean;
  campi: Record<string, string | null>;
  ricevuta: Allegato | null;
}

describe('dati del titolare e dell’azienda', () => {
  it('tutti facoltativi, modifica Admin/Consulente, lettura secondo i permessi, audit', async () => {
    const { t, tenantId, amministratore, membro } = await azienda();
    const url = `${t}/azienda/dati-legali`;

    // Nulla di compilato: tutti i campi vuoti.
    let res = await chiama('GET', url, amministratore);
    expect(res.statusCode).toBe(200);
    let d = res.json<DatiLegali>();
    expect(d).toMatchObject({ puoModificare: true, puoAllegare: true, visura: null });
    expect(Object.values(d.campi).every((v) => v === null)).toBe(true);

    // Un salvataggio vuoto è valido (nessun campo obbligatorio) e non scrive nulla.
    expect((await chiama('PATCH', url, amministratore, {})).statusCode).toBe(200);

    // Controlli formali: codice fiscale, PEC, provincia, CAP.
    res = await chiama('PATCH', url, amministratore, {
      titolareCodiceFiscale: 'RSSMRA85T10A562A',
      pec: 'non-una-pec',
      sedeLegaleProvincia: 'Roma',
      sedeLegaleCap: '123',
    });
    expect(res.statusCode).toBe(400);
    expect(
      Object.keys(res.json<{ errore: { dettagli: object } }>().errore.dettagli).sort(),
    ).toEqual(['pec', 'sedeLegaleCap', 'sedeLegaleProvincia', 'titolareCodiceFiscale']);

    res = await chiama('PATCH', url, amministratore, {
      titolareNome: 'Mario',
      titolareCognome: 'Rossi',
      titolareCodiceFiscale: CF.toLowerCase(),
      titolareQualifica: 'Legale rappresentante',
      titolareEmail: 'mario@esempio.test',
      sedeLegaleComune: 'Roma',
      sedeLegaleProvincia: 'rm',
      numeroRea: 'RM-1234567',
      cameraCommercio: 'Roma',
      pec: 'azienda@pec.esempio.test',
      titolareTelefono: '',
    });
    expect(res.statusCode).toBe(200);
    d = res.json<DatiLegali>();
    expect(d.campi).toMatchObject({
      titolareNome: 'Mario',
      titolareCodiceFiscale: CF,
      sedeLegaleProvincia: 'RM',
      titolareTelefono: null,
      sedeLegaleIndirizzo: null,
    });

    // Il Consulente modifica; il Responsabile HACCP legge soltanto; il Dipendente non legge.
    const consulente = await membro('consulente', '*');
    res = await chiama('PATCH', url, consulente, { numeroRea: 'RM-7654321' });
    expect(res.statusCode).toBe(200);
    const responsabile = await membro('responsabile_haccp', '*');
    res = await chiama('GET', url, responsabile);
    expect(res.statusCode).toBe(200);
    expect(res.json<DatiLegali>()).toMatchObject({
      puoModificare: false,
      campi: { numeroRea: 'RM-7654321', titolareCognome: 'Rossi' },
    });
    expect((await chiama('PATCH', url, responsabile, { pec: null })).statusCode).toBe(403);
    expect((await chiama('DELETE', `${url}/titolare`, responsabile)).statusCode).toBe(403);
    expect((await chiama('GET', `${url}/titolare/export`, responsabile)).statusCode).toBe(403);
    const dipendente = await membro('dipendente', '*');
    res = await chiama('GET', url, dipendente);
    expect(res.statusCode).toBe(403);
    expect(codiceErrore(res)).toBe('PERMESSO_NEGATO');

    // Audit: crea + modifica; i dati personali del titolare non vi sono copiati.
    const voci = await admin<{ azione: string; prima: unknown; dopo: unknown }[]>`
      select azione, prima, dopo from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'dati_legali_azienda'
      order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica']);
    expect(voci[0]?.dopo).toMatchObject({
      numeroRea: 'RM-1234567',
      titolareModificato: expect.arrayContaining(['titolareNome', 'titolareCodiceFiscale']),
    });
    expect(voci[1]).toMatchObject({
      prima: { numeroRea: 'RM-1234567' },
      dopo: { numeroRea: 'RM-7654321' },
    });
    expect(JSON.stringify(voci)).not.toContain(CF);
    expect(JSON.stringify(voci)).not.toContain('Mario');
  });

  it('export e cancellazione dei dati personali del titolare (docs/10)', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const url = `${t}/azienda/dati-legali`;
    await chiama('PATCH', url, amministratore, {
      titolareNome: 'Mario',
      titolareCognome: 'Rossi',
      titolareCodiceFiscale: CF,
      pec: 'azienda@pec.esempio.test',
    });

    let res = await chiama('GET', `${url}/titolare/export`, amministratore);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="dati-titolare-/);
    expect(res.json()).toMatchObject({
      ragioneSociale: 'T',
      titolare: { titolareNome: 'Mario', titolareCodiceFiscale: CF, titolareEmail: null },
    });

    res = await chiama('DELETE', `${url}/titolare`, amministratore);
    expect(res.statusCode).toBe(200);
    const d = res.json<DatiLegali>();
    expect(d.campi).toMatchObject({
      titolareNome: null,
      titolareCognome: null,
      titolareCodiceFiscale: null,
      pec: 'azienda@pec.esempio.test',
    });
    // Nel database (e quindi nell'export completo) non resta traccia dei dati personali.
    const righe = await admin`select * from dati_legali_azienda where tenant_id = ${tenantId}`;
    expect(JSON.stringify(righe)).not.toContain(CF);
    const audit = await admin<{ azione: string; dopo: unknown }[]>`
      select azione, dopo from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'dati_legali_azienda'
      order by progressivo`;
    expect(audit.map((v) => v.azione)).toEqual([
      'crea',
      'export_dati_personali',
      'cancellazione_dati_personali',
    ]);
    expect(audit[2]?.dopo).toEqual({
      titolareCancellato: ['titolareNome', 'titolareCognome', 'titolareCodiceFiscale'],
    });
    expect(JSON.stringify(audit)).not.toContain(CF);
  });

  it('visura camerale nell’archivio documenti con la data del documento', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const url = `${t}/azienda/dati-legali/visura`;

    // File di una sede: la visura è un documento aziendale.
    let res = await chiama('POST', url, amministratore, {
      fileId: await carica(amministratore, t, s1),
      dataDocumento: '2026-11-03',
    });
    expect(res.statusCode).toBe(422);

    res = await chiama('POST', url, amministratore, {
      fileId: await carica(amministratore, t, null, 'v1'),
      dataDocumento: '2026-11-03',
    });
    expect(res.statusCode).toBe(200);
    const v1 = res.json<DatiLegali>().visura;
    expect(v1).toMatchObject({ dataDocumento: '2026-11-03', versione: { numero: 1 } });

    // Nuova visura: stessa voce dell'archivio, versione 2 e nuova data.
    res = await chiama('POST', url, amministratore, {
      fileId: await carica(amministratore, t, null, 'v2'),
      dataDocumento: '2026-12-01',
    });
    const v2 = res.json<DatiLegali>().visura;
    expect(v2).toMatchObject({
      documentoId: v1?.documentoId,
      dataDocumento: '2026-12-01',
      versione: { numero: 2 },
    });
    const doc = await chiama('GET', `${t}/documenti/${v1?.documentoId ?? ''}`, amministratore);
    expect(doc.json()).toMatchObject({
      documento: {
        titolo: 'Visura camerale',
        sedeId: null,
        categoria: { nome: 'Visura camerale' },
      },
    });

    // Il Responsabile HACCP (anagrafica in lettura) non allega.
    const responsabile = await membro('responsabile_haccp', '*');
    res = await chiama('POST', url, responsabile, {
      fileId: await carica(amministratore, t, null, 'v3'),
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('SCIA della sede', () => {
  it('dati, ricevuta, ambito di sede, ispezione e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const url = (s: string) => `${t}/sedi/${s}/scia`;

    let res = await chiama('GET', url(s1), amministratore);
    expect(res.json<Scia>()).toMatchObject({ puoModificare: true, ricevuta: null });

    res = await chiama('PATCH', url(s1), amministratore, { dataPresentazione: '03/11/2026' });
    expect(res.statusCode).toBe(400);

    res = await chiama('PATCH', url(s1), amministratore, {
      numeroProtocollo: 'PROT-2026-0042',
      dataPresentazione: '2026-03-15',
      comuneSuap: 'SUAP di Roma',
      attivitaDichiarate: 'Ristorazione con somministrazione',
      riconoscimentoNumero: '',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json<Scia>().campi).toMatchObject({
      numeroProtocollo: 'PROT-2026-0042',
      dataPresentazione: '2026-03-15',
      riconoscimentoNumero: null,
    });

    res = await chiama('POST', `${url(s1)}/ricevuta`, amministratore, {
      fileId: await carica(amministratore, t, s1),
      dataDocumento: '2026-03-16',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json<Scia>().ricevuta).toMatchObject({
      dataDocumento: '2026-03-16',
      versione: { numero: 1 },
    });
    // Ricevuta con il file di un'altra sede: rifiutata.
    res = await chiama('POST', `${url(s1)}/ricevuta`, amministratore, {
      fileId: await carica(amministratore, t, s2),
    });
    expect(res.statusCode).toBe(422);

    // Il Consulente di S1 modifica S1 ma non S2; il Responsabile legge soltanto.
    const consulente = await membro('consulente', [s1]);
    expect(
      (await chiama('PATCH', url(s1), consulente, { comuneSuap: 'Comune di Roma' })).statusCode,
    ).toBe(200);
    expect([403, 404]).toContain(
      (await chiama('PATCH', url(s2), consulente, { comuneSuap: 'X' })).statusCode,
    );
    expect([403, 404]).toContain((await chiama('GET', url(s2), consulente)).statusCode);
    const responsabile = await membro('responsabile_haccp', [s1]);
    expect((await chiama('GET', url(s1), responsabile)).json<Scia>().puoModificare).toBe(false);
    expect((await chiama('PATCH', url(s1), responsabile, { comuneSuap: 'X' })).statusCode).toBe(
      403,
    );

    // Modalità ispezione: azienda, titolare e SCIA della sede; nulla per chi non legge
    // l'anagrafica (Dipendente).
    await chiama('PATCH', `${t}/azienda/dati-legali`, amministratore, {
      titolareCognome: 'Rossi',
      numeroRea: 'RM-1',
    });
    res = await chiama('GET', `${t}/sedi/${s1}/ispezione`, responsabile);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      anagrafica: {
        ragioneSociale: 'T',
        azienda: { titolareCognome: 'Rossi', numeroRea: 'RM-1' },
        scia: { numeroProtocollo: 'PROT-2026-0042', comuneSuap: 'Comune di Roma' },
        ricevuta: { dataDocumento: '2026-03-16' },
      },
    });
    res = await chiama('GET', `${t}/sedi/${s2}/ispezione`, amministratore);
    expect(res.json()).toMatchObject({ anagrafica: { scia: null, ricevuta: null } });
    const dipendente = await membro('dipendente', [s1]);
    res = await chiama('GET', `${t}/sedi/${s1}/ispezione`, dipendente);
    expect(res.json()).toMatchObject({ anagrafica: null });

    const voci = await admin<{ azione: string; sede_id: string }[]>`
      select azione, sede_id from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'scia_sede' order by progressivo`;
    expect(voci).toEqual([
      { azione: 'crea', sede_id: s1 },
      { azione: 'modifica', sede_id: s1 },
      { azione: 'modifica', sede_id: s1 },
    ]);
  });

  it('isolamento: un’altra azienda non legge né modifica (404)', async () => {
    const A = await azienda();
    const B = await azienda();
    await chiama('PATCH', `${A.t}/azienda/dati-legali`, A.amministratore, { numeroRea: 'A-1' });
    await chiama('PATCH', `${A.t}/sedi/${A.s1}/scia`, A.amministratore, { numeroProtocollo: 'P' });
    for (const [m, u] of [
      ['GET', `${A.t}/azienda/dati-legali`],
      ['PATCH', `${A.t}/azienda/dati-legali`],
      ['GET', `${A.t}/sedi/${A.s1}/scia`],
      ['PATCH', `${A.t}/sedi/${A.s1}/scia`],
    ] as const)
      expect(
        (await chiama(m, u, B.amministratore, m === 'GET' ? undefined : {})).statusCode,
        `${m} ${u}`,
      ).toBe(404);
    // Con la propria azienda ma la sede dell'altra: la sede non esiste.
    expect((await chiama('GET', `${B.t}/sedi/${A.s1}/scia`, B.amministratore)).statusCode).toBe(
      404,
    );
    // B vede solo i propri dati (vuoti).
    const b = (
      await chiama('GET', `${B.t}/azienda/dati-legali`, B.amministratore)
    ).json<DatiLegali>();
    expect(b.campi['numeroRea']).toBeNull();
  });
});
