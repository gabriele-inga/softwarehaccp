/**
 * F-172: link in sola lettura per l'organo di controllo su PostgreSQL reale: permessi di
 * generazione e revoca, un link per sede, token scaduti/revocati/non validi/di un'azienda
 * disdetta ⇒ 404, sole sezioni incluse, file della sede e delle sezioni incluse, nessuna
 * scrittura con il token, audit, limiti di frequenza.
 */
import { createHash, randomUUID } from 'node:crypto';
import { HEADER_TOKEN_ISPETTORE } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest, CSRF } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
const appLimiti = creaAppTest({ limitiAccesso: true });
afterAll(async () => {
  await appTest.chiudi();
  await appLimiti.chiudi();
});
const { chiama, azienda } = scenario(appTest);
const { app, admin, archivio, exportAccodati } = appTest;

interface Creato {
  id: string;
  url: string;
  qrSvg: string;
  sezioni: string[];
  dal: string;
  al: string;
  scadeIl: string;
  pacchetto: string | null;
}

const tokenDi = (c: Creato) => c.url.split('#')[1] ?? '';

/** Richiesta dell'ispettore: nessun cookie, solo il token nell'header. */
const ispettore = (
  token: string | null,
  url = '',
  metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
  a = app,
) =>
  a.inject({
    method: metodo,
    url: `/api/v1/ispettore${url}`,
    headers: {
      ...(token === null ? {} : { [HEADER_TOKEN_ISPETTORE]: token }),
      ...(metodo === 'GET' ? {} : CSRF),
    },
    ...(metodo === 'GET' ? {} : { payload: {} }),
  });

async function genera(t: string, sede: string, u: Utente, corpo: object) {
  return chiama('POST', `${t}/sedi/${sede}/accesso-ispettore`, u, corpo);
}

async function carica(u: Utente, t: string, sedeId: string | null) {
  const dati = Buffer.from(`%PDF-1.7\n${randomUUID()}`);
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'documento.pdf',
    mime: 'application/pdf',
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

describe('accesso dell’organo di controllo', () => {
  it('generazione solo per Admin e Responsabile HACCP della sede; stato senza token; revoca', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);
    const consulente = await membro('consulente', '*');
    const responsabile = await membro('responsabile_haccp', [s1]);
    const corpo = { sezioni: ['registri'], durataOre: 8 };

    let res = await genera(t, s1, dipendente, corpo);
    expect(res.statusCode).toBe(403);
    expect(codiceErrore(res)).toBe('PERMESSO_NEGATO');
    expect((await genera(t, s1, consulente, corpo)).statusCode).toBe(403);
    // Sede fuori ambito ⇒ 404.
    expect((await genera(t, s2, responsabile, corpo)).statusCode).toBe(404);
    expect((await chiama('GET', `${t}/sedi/${s1}/accesso-ispettore`, dipendente)).statusCode).toBe(
      403,
    );

    // Durata fuori dalle scelte o nessuna sezione ⇒ 400.
    expect((await genera(t, s1, amministratore, { ...corpo, durataOre: 5 })).statusCode).toBe(400);
    expect((await genera(t, s1, amministratore, { sezioni: [], durataOre: 8 })).statusCode).toBe(
      400,
    );

    res = await genera(t, s1, responsabile, corpo);
    expect(res.statusCode).toBe(201);
    const c = res.json<Creato>();
    expect(c.url).toMatch(/\/ispettore#[A-Za-z0-9_-]{43}$/);
    expect(c.qrSvg).toContain('<svg');
    const durata = Date.parse(c.scadeIl) - Date.now();
    expect(durata).toBeGreaterThan(7.9 * 3_600_000);
    expect(durata).toBeLessThanOrEqual(8 * 3_600_000);

    // Nel DB solo l'hash del token.
    const [riga] = await admin<{ token_hash: string }[]>`
      select token_hash from accesso_ispettore where id = ${c.id}`;
    expect(riga?.token_hash).toBe(createHash('sha256').update(tokenDi(c)).digest('hex'));

    res = await chiama('GET', `${t}/sedi/${s1}/accesso-ispettore`, amministratore);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ attivo: { id: c.id, sezioni: ['registri'] } });
    expect(JSON.stringify(res.json())).not.toContain(tokenDi(c));
    expect(
      (await chiama('GET', `${t}/sedi/${s2}/accesso-ispettore`, amministratore)).json(),
    ).toEqual({ attivo: null });

    expect((await ispettore(tokenDi(c))).statusCode).toBe(200);
    expect(
      (await chiama('DELETE', `${t}/sedi/${s1}/accesso-ispettore`, dipendente)).statusCode,
    ).toBe(403);
    expect(
      (await chiama('DELETE', `${t}/sedi/${s1}/accesso-ispettore`, responsabile)).statusCode,
    ).toBe(204);
    expect((await ispettore(tokenDi(c))).statusCode).toBe(404);
    // Niente da revocare ⇒ 404.
    expect(
      (await chiama('DELETE', `${t}/sedi/${s1}/accesso-ispettore`, amministratore)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/accesso-ispettore`, amministratore)).json(),
    ).toEqual({ attivo: null });
  });

  it('un link per volta per sede: il nuovo revoca il precedente', async () => {
    const { t, tenantId, s1, s2, amministratore } = await azienda();
    const primo = (
      await genera(t, s1, amministratore, { sezioni: ['nc'], durataOre: 2 })
    ).json<Creato>();
    const altraSede = (
      await genera(t, s2, amministratore, { sezioni: ['nc'], durataOre: 2 })
    ).json<Creato>();
    const secondo = (
      await genera(t, s1, amministratore, { sezioni: ['registri'], durataOre: 24 })
    ).json<Creato>();
    expect((await ispettore(tokenDi(primo))).statusCode).toBe(404);
    expect((await ispettore(tokenDi(secondo))).statusCode).toBe(200);
    expect((await ispettore(tokenDi(altraSede))).statusCode).toBe(200);
    const righe = await admin<{ sede_id: string; attivi: string }[]>`
      select sede_id, count(*) filter (where revocato_il is null) as attivi
      from accesso_ispettore where tenant_id = ${tenantId} group by sede_id`;
    expect(righe.every((r) => Number(r.attivi) === 1)).toBe(true);
    // Il vincolo è anche nel DB (indice unico parziale).
    await expect(
      admin`insert into accesso_ispettore (tenant_id, sede_id, token_hash, sezioni, dal, al, creato_da, scade_il)
        select tenant_id, sede_id, 'altro', sezioni, dal, al, creato_da, scade_il
        from accesso_ispettore where id = ${secondo.id}`,
    ).rejects.toThrow();
  });

  it('token non valido, assente, scaduto, revocato o di un’azienda disdetta ⇒ 404', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const altra = await azienda();
    const c = (
      await genera(t, s1, amministratore, { sezioni: ['registri'], durataOre: 8 })
    ).json<Creato>();
    const token = tokenDi(c);

    expect((await ispettore(null)).statusCode).toBe(404);
    expect((await ispettore('corto')).statusCode).toBe(404);
    expect((await ispettore('A'.repeat(43))).statusCode).toBe(404);
    // Il token non apre nulla nel percorso (solo nell'header).
    expect(
      (await app.inject({ method: 'GET', url: `/api/v1/ispettore/${token}` })).statusCode,
    ).toBe(404);

    // Un'altra azienda non vede né revoca il link (sede di un altro tenant ⇒ 404).
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/accesso-ispettore`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect(
      (await chiama('DELETE', `${altra.t}/sedi/${s1}/accesso-ispettore`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect((await ispettore(token)).json()).toMatchObject({ ragioneSociale: 'T', sede: 'S1' });

    await admin`update tenant set stato = 'disdetto' where id = ${tenantId}`;
    expect((await ispettore(token)).statusCode).toBe(404);
    await admin`update tenant set stato = 'attivo' where id = ${tenantId}`;
    expect((await ispettore(token)).statusCode).toBe(200);

    await admin`update accesso_ispettore set scade_il = now() - interval '1 second' where id = ${c.id}`;
    expect((await ispettore(token)).statusCode).toBe(404);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/accesso-ispettore`, amministratore)).json(),
    ).toMatchObject({ attivo: { scaduto: true } });
  });

  it('solo le sezioni incluse, della sola sede del link, in sola lettura', async () => {
    const { t, s1, s2, amministratore } = await azienda();
    await chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo: 'Frigo rotto' });
    await chiama('POST', `${t}/sedi/${s2}/nc`, amministratore, { titolo: 'Altra sede' });

    let c = (await genera(t, s1, amministratore, { sezioni: ['nc'], durataOre: 8 })).json<Creato>();
    let res = await ispettore(tokenDi(c));
    expect(res.statusCode).toBe(200);
    const v = res.json<Record<string, unknown> & { nc: { titolo: string }[] }>();
    expect(v.nc.map((n) => n.titolo)).toEqual(['Frigo rotto']);
    for (const k of ['anagrafica', 'manuale', 'piani', 'registri', 'documenti', 'attestati', 'ddt'])
      expect(v[k], k).toBeNull();
    expect(v['pacchetto']).toBeNull();
    // Nessuna dicitura di conformità nella risposta.
    expect(res.body).not.toMatch(/conformità garantita|certificat|a norma/i);

    c = (
      await genera(t, s1, amministratore, {
        sezioni: ['anagrafica', 'manuale', 'piano', 'registri', 'documenti', 'attestati', 'ddt'],
        durataOre: 2,
        dal: '2026-01-01',
        al: '2026-01-31',
      })
    ).json<Creato>();
    res = await ispettore(tokenDi(c));
    const w = res.json<Record<string, unknown>>();
    expect(w).toMatchObject({ dal: '2026-01-01', al: '2026-01-31', nc: null });
    for (const k of ['anagrafica', 'piani', 'registri', 'documenti', 'attestati', 'ddt'])
      expect(w[k], k).not.toBeNull();

    // Nessuna rotta di scrittura raggiungibile con il token (con o senza header anti-CSRF).
    for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      for (const percorso of ['', '/file/' + randomUUID(), '/pacchetto']) {
        const r = await ispettore(tokenDi(c), percorso, metodo);
        expect([404, 405], `${metodo} ${percorso}`).toContain(r.statusCode);
      }
    }
    // Il token non è una sessione: le rotte aziendali restano chiuse.
    res = await app.inject({
      method: 'GET',
      url: `/api/v1${t}/sedi/${s1}/ispezione`,
      headers: { [HEADER_TOKEN_ISPETTORE]: tokenDi(c) },
    });
    expect(res.statusCode).toBe(401);
  });

  it('pulizie (F-173): con chi e quando, solo se incluse, del periodo e della sede del link', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    // ESEMPIO – da definire dal consulente HACCP: frequenza usata solo per provare il meccanismo.
    const voce = async (sede: string, superficie: string) =>
      (
        await chiama('POST', `${t}/sedi/${sede}/piano-pulizie`, amministratore, {
          frequenza: { tipo: 'a_evento' },
          superficie,
        })
      ).json<{ puntoId: string }>().puntoId;
    const banco = await voce(s1, 'Banco');
    const bar = await voce(s2, 'Banco bar');
    const ahmed = await membro('dipendente', [s1], 'Ahmed');
    const registra = async (u: Utente, sede: string, puntoId: string, il: string) => {
      const res = await chiama('POST', `${t}/sedi/${sede}/registrazioni`, u, {
        id: randomUUID(),
        puntoId,
        eseguitaIl: il,
        valori: { eseguita: true },
      });
      expect(res.statusCode).toBe(201);
    };
    await registra(ahmed, s1, banco, '2026-10-02T18:00:00Z');
    await registra(amministratore, s1, banco, '2026-10-05T18:00:00Z');
    // Fuori periodo e di un'altra sede: non compaiono.
    await registra(amministratore, s1, banco, '2026-11-05T18:00:00Z');
    await registra(amministratore, s2, bar, '2026-10-03T18:00:00Z');
    const periodo = { durataOre: 8, dal: '2026-10-01', al: '2026-10-31' };

    let c = (
      await genera(t, s1, amministratore, { sezioni: ['pulizie'], ...periodo })
    ).json<Creato>();
    let res = await ispettore(tokenDi(c));
    expect(res.statusCode).toBe(200);
    const v = res.json<{
      pulizie: {
        totale: number;
        voci: { superficie: string; addetto: string; eseguitaIl: string }[];
      };
    }>();
    expect(v.pulizie.totale).toBe(2);
    expect(v.pulizie.voci.map((x) => [x.superficie, x.eseguitaIl])).toEqual([
      ['Banco', '2026-10-05T18:00:00.000Z'],
      ['Banco', '2026-10-02T18:00:00.000Z'],
    ]);
    expect(v.pulizie.voci[1]?.addetto).toBe('Ahmed');
    expect(res.body).not.toContain('Banco bar');

    // Non inclusa ⇒ null (anche se i registri lo sono).
    c = (await genera(t, s1, amministratore, { sezioni: ['registri'], ...periodo })).json<Creato>();
    res = await ispettore(tokenDi(c));
    expect(res.json<{ pulizie: unknown }>().pulizie).toBeNull();
  });

  it('procedure e strumenti (F-253): in vigore, della sede, del periodo, senza nomi', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const utente = amministratore.id;
    const sezioni = {
      scopo: 'Tenere pulita la cucina',
      campo_applicazione: '',
      responsabilita: 'Responsabile HACCP',
      modalita_operative: '',
      monitoraggio: '',
      azioni_correttive: '',
      verifica: '',
      documenti_collegati: '',
    };
    const procedura = async (titolo: string, sedeId: string | null, approvata: boolean) => {
      const id = randomUUID();
      await admin`insert into procedura (id, tenant_id, sede_id, titolo, sezioni, stato, archiviata, creata_da)
        values (${id}, ${tenantId}, ${sedeId}, ${titolo}, ${admin.json(sezioni)}, ${approvata ? 'approvata' : 'bozza'}, false, ${utente})`;
      if (!approvata) return;
      const firma = randomUUID();
      await admin`insert into firma (id, tenant_id, utente_id, entita_tipo, entita_id, azione, hash_contenuto, metodo)
        values (${firma}, ${tenantId}, ${utente}, 'procedura', ${id}, 'approva', ${'e'.repeat(64)}, 'conferma_autenticata')`;
      await admin`insert into procedura_versione (tenant_id, procedura_id, sede_id, numero, contenuto, firma_id, approvata_da, approvata_il)
        values (${tenantId}, ${id}, ${sedeId}, 1, ${admin.json({
          titolo,
          tipologie: ['ristorante'],
          sezioni,
          // Contenuto come lo salva l'api (grezzo: chiavi e id). Prima dava 500 (issue #186).
          sezioniPiano: ['prerequisiti'],
          modelliRegistro: [randomUUID()],
          puntiControllo: [randomUUID()],
        })}, ${firma}, ${utente}, '2026-09-10T08:00:00Z')`;
    };
    await procedura('Pulizia e sanificazione', null, true);
    await procedura('Allergeni', s1, false);
    await procedura('Procedura di S2', s2, true);

    const strumento = async (sede: string, nome: string) => {
      const id = randomUUID();
      await admin`insert into strumento_misura (id, tenant_id, sede_id, nome, tipo, codice, unita_misura)
        values (${id}, ${tenantId}, ${sede}, ${nome}, 'sonda', 'T-01', '°C')`;
      return id;
    };
    const sonda = await strumento(s1, 'Termometro sonda');
    const sondaS2 = await strumento(s2, 'Sonda di S2');
    const rapporto = await carica(amministratore, t, s1);
    const infetto = await carica(amministratore, t, s1);
    await admin`update file set stato_scansione = 'infetto' where id = ${infetto}`;
    const rapportoS2 = await carica(amministratore, t, s2);
    await admin`insert into verifica_strumento (tenant_id, sede_id, strumento_id, tipo, eseguita_il, eseguita_da_testo, valore_riferimento, valore_letto, tolleranza, esito, certificati, registrato_da)
      values (${tenantId}, ${s1}, ${sonda}, 'taratura', '2026-10-05', 'Laboratorio Metro', 0, 0.3, 0.5, 'entro_tolleranza', ${[rapporto, infetto]}, ${utente}),
             (${tenantId}, ${s1}, ${sonda}, 'verifica', '2026-08-05', 'Giulia', null, null, null, 'entro_tolleranza', '{}', ${utente}),
             (${tenantId}, ${s2}, ${sondaS2}, 'taratura', '2026-10-06', 'Lab', 0, 0.1, 0.5, 'entro_tolleranza', ${[rapportoS2]}, ${utente})`;

    const periodo = { durataOre: 8, dal: '2026-10-01', al: '2026-10-31' };
    let res = await genera(t, s1, amministratore, {
      sezioni: ['procedure', 'strumenti'],
      ...periodo,
    });
    expect(res.statusCode).toBe(201);
    const token = tokenDi(res.json<Creato>());
    res = await ispettore(token);
    expect(res.statusCode).toBe(200);
    const v = res.json<{
      procedure: {
        titolo: string;
        aziendale: boolean;
        versione: number;
        approvataIl: string;
        sezioni: { titolo: string; testo: string }[];
      }[];
      strumenti: {
        strumenti: { nome: string }[];
        verifiche: { strumento: string; eseguitaIl: string; rapporti: { fileId: string }[] }[];
      };
    }>();
    // Solo le procedure in vigore, aziendali o della sede; sezioni vuote omesse.
    expect(v.procedure).toEqual([
      {
        id: expect.any(String) as string,
        titolo: 'Pulizia e sanificazione',
        aziendale: true,
        versione: 1,
        approvataIl: '2026-09-10T08:00:00.000Z',
        sezioni: [
          { titolo: expect.any(String) as string, testo: 'Tenere pulita la cucina' },
          { titolo: expect.any(String) as string, testo: 'Responsabile HACCP' },
        ],
      },
    ]);
    expect(v.strumenti.strumenti.map((x) => x.nome)).toEqual(['Termometro sonda']);
    expect(v.strumenti.verifiche.map((x) => [x.strumento, x.eseguitaIl])).toEqual([
      ['Termometro sonda', '2026-10-05'],
    ]);
    expect(v.strumenti.verifiche[0]?.rapporti.map((x) => x.fileId)).toEqual([rapporto]);
    // Minimo indispensabile: niente nomi di chi ha eseguito o approvato.
    expect(res.body).not.toContain('Laboratorio Metro');
    expect(res.body).not.toContain('Admin');
    expect(res.body).not.toContain('S2');
    // Il rapporto si scarica con il link; il file infetto e quello di S2 no.
    expect((await ispettore(token, `/file/${rapporto}`)).statusCode).toBe(200);
    expect((await ispettore(token, `/file/${infetto}`)).statusCode).toBe(404);
    expect((await ispettore(token, `/file/${rapportoS2}`)).statusCode).toBe(404);

    // Sezioni non incluse ⇒ null e rapporto non scaricabile.
    const senza = tokenDi(
      (await genera(t, s1, amministratore, { sezioni: ['registri'], ...periodo })).json<Creato>(),
    );
    const vuota = (await ispettore(senza)).json<{ procedure: unknown; strumenti: unknown }>();
    expect(vuota.procedure).toBeNull();
    expect(vuota.strumenti).toBeNull();
    expect((await ispettore(senza, `/file/${rapporto}`)).statusCode).toBe(404);

    // Chi genera deve poter leggere ciò che condivide: senza `manutenzioni` niente strumenti.
    const responsabile = await membro('responsabile_haccp', [s1]);
    await admin`insert into permesso_override (tenant_id, membership_id, funzionalita, livello, approvazione)
      select ${tenantId}, id, 'manutenzioni', 'nessuno', false from membership
      where utente_id = ${responsabile.id} and tenant_id = ${tenantId}`;
    res = await genera(t, s1, responsabile, { sezioni: ['strumenti'], durataOre: 8 });
    expect(res.statusCode).toBe(403);
    expect(
      (await genera(t, s1, responsabile, { sezioni: ['procedure'], durataOre: 8 })).statusCode,
    ).toBe(201);
  });

  it('file: solo quelli delle sezioni incluse e della sede del link', async () => {
    const { t, s1, s2, amministratore } = await azienda();
    const categoriaId = (
      await chiama('POST', `${t}/categorie-documento`, amministratore, { nome: 'Procedure' })
    ).json<{ id: string }>().id;
    const documento = async (sedeId: string | null, titolo: string) => {
      const fileId = await carica(amministratore, t, sedeId);
      const res = await chiama('POST', `${t}/documenti`, amministratore, {
        titolo,
        categoriaId,
        sedeId,
        fileId,
      });
      expect(res.statusCode).toBe(201);
      return fileId;
    };
    const fileS1 = await documento(s1, 'Procedura S1');
    const fileAziendale = await documento(null, 'Procedura aziendale');
    const fileS2 = await documento(s2, 'Procedura S2');

    const conDocumenti = (
      await genera(t, s1, amministratore, { sezioni: ['documenti'], durataOre: 8 })
    ).json<Creato>();
    const token = tokenDi(conDocumenti);
    const vista = (await ispettore(token)).json<{
      documenti: { titolo: string; fileId: string | null }[];
    }>();
    expect(vista.documenti.map((d) => d.titolo).sort()).toEqual([
      'Procedura S1',
      'Procedura aziendale',
    ]);
    expect(vista.documenti.map((d) => d.fileId).sort()).toEqual([fileS1, fileAziendale].sort());

    let res = await ispettore(token, `/file/${fileS1}`);
    expect(res.statusCode).toBe(200);
    expect(res.json<{ url: string }>().url).toBeTruthy();
    expect((await ispettore(token, `/file/${fileAziendale}`)).statusCode).toBe(200);
    // File di un'altra sede o inesistente ⇒ 404.
    expect((await ispettore(token, `/file/${fileS2}`)).statusCode).toBe(404);
    expect((await ispettore(token, `/file/${randomUUID()}`)).statusCode).toBe(404);
    expect((await ispettore('B'.repeat(43), `/file/${fileS1}`)).statusCode).toBe(404);

    // F-237: anteprima nel visualizzatore con lo stesso perimetro, evento `anteprima`.
    expect((await ispettore(token, `/file/${fileS1}?scopo=anteprima`)).statusCode).toBe(200);
    expect((await ispettore(token, `/file/${fileS2}?scopo=anteprima`)).statusCode).toBe(404);
    await admin`update file set stato_scansione = 'in_attesa' where id = ${fileAziendale}`;
    res = await ispettore(token, `/file/${fileAziendale}?scopo=anteprima`);
    expect(res.statusCode).toBe(409);
    expect(codiceErrore(res)).toBe('FILE_NON_VERIFICATO');
    const azioni = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'file' and entita_id = ${fileS1}
        and azione in ('scarica', 'anteprima') order by progressivo`;
    expect(azioni.map((a) => a.azione)).toEqual(['scarica', 'anteprima']);

    // Sezione documenti non inclusa ⇒ lo stesso file non si scarica più.
    const senza = (
      await genera(t, s1, amministratore, { sezioni: ['registri'], durataOre: 8 })
    ).json<Creato>();
    expect((await ispettore(tokenDi(senza), `/file/${fileS1}`)).statusCode).toBe(404);
    res = await ispettore(tokenDi(senza), '/pacchetto');
    expect(res.statusCode).toBe(404);
  });

  it('pacchetto PDF generato con il link, scaricabile quando pronto', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const fileId = await carica(amministratore, t, s1);
    const responsabile = await membro('responsabile_haccp', [s1]);
    const c = (
      await genera(t, s1, responsabile, { sezioni: ['pacchetto'], durataOre: 24 })
    ).json<Creato>();
    expect(c.pacchetto).toBe('in_coda');
    const [riga] = await admin<{ export_id: string }[]>`
      select export_id from accesso_ispettore where id = ${c.id}`;
    expect(exportAccodati).toContainEqual({ tenantId, exportId: riga?.export_id });
    expect((await ispettore(tokenDi(c), '/pacchetto')).statusCode).toBe(404);
    expect((await ispettore(tokenDi(c))).json()).toMatchObject({ pacchetto: 'in_coda' });

    await admin`update export_job set stato = 'completato', file_id = ${fileId},
      completato_il = now(), scade_il = now() + interval '7 days' where id = ${riga?.export_id ?? ''}`;
    expect((await ispettore(tokenDi(c))).json()).toMatchObject({ pacchetto: 'completato' });
    const res = await ispettore(tokenDi(c), '/pacchetto');
    expect(res.statusCode).toBe(200);
    expect(res.json<{ url: string }>().url).toBeTruthy();
    // F-237: anteprima del pacchetto, nell'audit come `anteprima`.
    expect((await ispettore(tokenDi(c), '/pacchetto?scopo=anteprima')).statusCode).toBe(200);
    const azioni = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'export_job'
        and entita_id = ${riga?.export_id ?? ''} order by progressivo`;
    expect(azioni.map((a) => a.azione).slice(-2)).toEqual(['scarica', 'anteprima']);
  });

  it('generazione, aperture, scaricamenti e revoche nell’audit log', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const c = (
      await genera(t, s1, amministratore, { sezioni: ['registri'], durataOre: 8 })
    ).json<Creato>();
    await ispettore(tokenDi(c));
    await ispettore(tokenDi(c));
    await chiama('DELETE', `${t}/sedi/${s1}/accesso-ispettore`, amministratore);
    const righe = await admin<{ azione: string; attore: string; sede_id: string; dopo: unknown }[]>`
      select azione, attore, sede_id, dopo from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'accesso_ispettore' and entita_id = ${c.id}
      order by progressivo`;
    expect(righe.map((r) => [r.azione, r.attore])).toEqual([
      ['crea', 'utente'],
      ['apertura', 'sistema'],
      ['apertura', 'sistema'],
      ['revoca', 'utente'],
    ]);
    expect(righe.every((r) => r.sede_id === s1)).toBe(true);
    expect(righe[0]?.dopo).toMatchObject({ sezioni: ['registri'], durataOre: 8 });
    // Mai il token nell'audit.
    expect(JSON.stringify(righe)).not.toContain(tokenDi(c));
  });

  it('limiti di frequenza sulle richieste pubbliche', async () => {
    const tentativi = [];
    for (let i = 0; i < 25; i++)
      tentativi.push(await ispettore('C'.repeat(43), '', 'GET', appLimiti.app));
    const stati = tentativi.map((r) => r.statusCode);
    expect(stati.slice(0, 20).every((s) => s === 404)).toBe(true);
    expect(stati.slice(20).every((s) => s === 429)).toBe(true);
    const ultimo = tentativi.at(-1);
    expect(ultimo?.headers['retry-after']).toBeTruthy();
  });
});
