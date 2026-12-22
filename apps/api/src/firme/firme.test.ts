/** Firma elettronica semplice (F-035) su PostgreSQL reale: password, hash, verifica, append-only. */
import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin, archivio } = appTest;
const PDF = Buffer.from('%PDF-1.7\ndocumento di prova');

async function carica(u: Utente, t: string) {
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'contratto.pdf',
    mime: 'application/pdf',
    dimensione: PDF.length,
    sha256: createHash('sha256').update(PDF).digest('hex'),
    funzionalita: 'documenti',
    sedeId: null,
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
const PASSWORD = 'una-password-lunga-1';

describe('firme', () => {
  it('password obbligatoria; contenuto modificato ⇒ verifica fallita; audit; append-only', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const nc = (
      await chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo: 'Frigo rotto' })
    ).json<{ id: string }>();
    const corpo = { entitaTipo: 'non_conformita', entitaId: nc.id, azione: 'chiude' };

    const errata = await chiama('POST', `${t}/firme`, amministratore, { ...corpo, password: 'x' });
    expect(errata.statusCode).toBe(403);
    expect(codiceErrore(errata)).toBe('RIAUTENTICAZIONE_FALLITA');

    const res = await chiama('POST', `${t}/firme`, amministratore, {
      ...corpo,
      password: PASSWORD,
    });
    expect(res.statusCode).toBe(201);
    const firma = res.json<{ id: string; hashContenuto: string; metodo: string }>();
    expect(firma.hashContenuto).toMatch(/^[0-9a-f]{64}$/);
    expect(firma.metodo).toBe('conferma_autenticata');
    const verifica = async () =>
      (await chiama('GET', `${t}/firme/${firma.id}/verifica`, amministratore)).json<{
        valida: boolean;
      }>().valida;
    expect(await verifica()).toBe(true);
    // Un passaggio di stato non tocca il contenuto firmato; una modifica sì.
    await chiama('POST', `${t}/nc/${nc.id}/transizioni`, amministratore, { a: 'in_trattamento' });
    expect(await verifica()).toBe(true);
    await chiama('PATCH', `${t}/nc/${nc.id}`, amministratore, { causa: 'Cambiata dopo la firma' });
    expect(await verifica()).toBe(false);

    const [voce] = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${nc.id} and azione = 'firma'`;
    expect(voce?.azione).toBe('firma');
    const permessi = await admin<{ privilege_type: string }[]>`
      select privilege_type from information_schema.role_table_grants
      where grantee = 'app_user' and table_name = 'firma' order by 1`;
    expect(permessi.map((p) => p.privilege_type)).toEqual(['INSERT', 'SELECT']);

    // Isolamento: un'altra azienda non verifica né firma; una sede fuori ambito è 404.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/firme/${firma.id}/verifica`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${altra.t}/firme`, altra.amministratore, {
          ...corpo,
          password: PASSWORD,
        })
      ).statusCode,
    ).toBe(404);
    const dipendenteS2 = await membro('dipendente', [s2]);
    expect(
      (await chiama('POST', `${t}/firme`, dipendenteS2, { ...corpo, password: PASSWORD }))
        .statusCode,
    ).toBe(404);
  });

  it('F-272: due firme identiche insieme diventano una; dopo, o con altro contenuto, si rifirma', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const nc = (
      await chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo: 'Frigo rotto' })
    ).json<{ id: string }>();
    const firma = async (u = amministratore, azione = 'chiude') => {
      const r = await chiama('POST', `${t}/firme`, u, {
        entitaTipo: 'non_conformita',
        entitaId: nc.id,
        azione,
        password: PASSWORD,
      });
      expect(r.statusCode).toBe(201);
      return r.json<{ id: string }>().id;
    };
    const conta = async () => {
      const [r] = await admin<{ firme: number; audit: number }[]>`
        select (select count(*)::int from firma where entita_id = ${nc.id}) as firme,
          (select count(*)::int from audit_log
            where entita_id = ${nc.id} and azione = 'firma') as audit`;
      return r;
    };

    const insieme = await Promise.all([firma(), firma(), firma()]);
    expect(new Set(insieme).size).toBe(1);
    expect(await firma()).toBe(insieme[0]);
    expect(await conta()).toEqual({ firme: 1, audit: 1 });

    // Un'altra persona, un'altra azione o un contenuto diverso sono firme diverse.
    expect(await firma(await membro('responsabile_haccp', [s1]))).not.toBe(insieme[0]);
    expect(await firma(amministratore, 'conferma')).not.toBe(insieme[0]);
    await chiama('PATCH', `${t}/nc/${nc.id}`, amministratore, { causa: 'Guarnizione' });
    const aggiornata = await firma();
    expect(insieme).not.toContain(aggiornata);
    expect(await conta()).toEqual({ firme: 4, audit: 4 });

    // Passata la finestra la stessa persona può firmare di nuovo lo stesso contenuto.
    await admin`update firma set firmata_il = now() - interval '1 minute' where id = ${aggiornata}`;
    expect(await firma()).not.toBe(aggiornata);
  });

  it('F-402: regole di riga della lettura (404) e permesso di approvare (403)', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);
    const firma = (u: Utente, entitaTipo: string, entitaId: string, azione: string) =>
      chiama('POST', `${t}/firme`, u, { entitaTipo, entitaId, azione, password: PASSWORD });

    // Documento di una categoria non visibile ai dipendenti: la lettura e la firma sono 404.
    const categoria = async (nome: string, visibileDipendenti: boolean) =>
      (
        await chiama('POST', `${t}/categorie-documento`, amministratore, {
          nome,
          visibileDipendenti,
          richiedeApprovazione: true,
        })
      ).json<{ id: string }>().id;
    const documento = async (titolo: string, categoriaId: string) => {
      const d = (
        await chiama('POST', `${t}/documenti`, amministratore, {
          titolo,
          categoriaId,
          sedeId: null,
          fileId: await carica(amministratore, t),
        })
      ).json<{ id: string }>();
      const [v] = await admin<{ id: string }[]>`
        select id from documento_versione where documento_id = ${d.id}`;
      return { id: d.id, versione: v?.id ?? '' };
    };
    const riservato = await documento('Contratto', await categoria('Contratti', false));
    expect((await chiama('GET', `${t}/documenti/${riservato.id}`, dipendente)).statusCode).toBe(
      404,
    );
    const rifiuto = await firma(dipendente, 'documento_versione', riservato.versione, 'rifiuta');
    expect(rifiuto.statusCode).toBe(404);

    // Documento visibile ma senza il permesso di approvare: 403, nessuna firma scritta.
    const visibile = await documento('Procedura', await categoria('Procedure', true));
    const senzaA = await firma(dipendente, 'documento_versione', visibile.versione, 'approva');
    expect(senzaA.statusCode).toBe(403);

    // NC leggibile dal dipendente: la chiusura è un'approvazione (403).
    const nc = (
      await chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo: 'Frigo rotto' })
    ).json<{ id: string }>();
    expect((await chiama('GET', `${t}/nc/${nc.id}`, dipendente)).statusCode).toBe(200);
    expect((await firma(dipendente, 'non_conformita', nc.id, 'chiude')).statusCode).toBe(403);

    const [r] = await admin<{ n: number }[]>`
      select count(*)::int as n from firma where utente_id = ${dipendente.id}`;
    expect(r?.n).toBe(0);
    // Chi può approvare firma come prima.
    expect(
      (await firma(amministratore, 'documento_versione', riservato.versione, 'rifiuta')).statusCode,
    ).toBe(201);
  });
});
