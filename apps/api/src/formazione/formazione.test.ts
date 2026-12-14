/** Formazione (F-059): attestati, visibilità (il Dipendente solo i propri), scadenze, audit. */
import { dataLocale } from '@haccp/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Attestato {
  id: string;
  addetto: string;
  tipo: string;
  statoScadenza: string;
}

const giorno = (n: number) => dataLocale(new Date(Date.now() + n * 86_400_000));

describe('formazione', () => {
  it('attestati per addetto; il Dipendente vede solo i propri; scadenze e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1], 'Ahmed');
    const addetto = async (nome: string, sedi: string[], utenteId?: string) =>
      (
        await chiama('POST', `${t}/addetti`, amministratore, {
          nome,
          cognome: 'Prova',
          sedi,
          ...(utenteId ? { utenteId } : {}),
        })
      ).json<{ id: string }>().id;
    const ahmed = await addetto('Ahmed', [s1], dipendente.id);
    const luca = await addetto('Luca', [s1]);
    const sara = await addetto('Sara', [s2]);

    const nuovo = (addettoId: string, extra: object = {}) =>
      chiama('POST', `${t}/formazione/attestati`, amministratore, {
        addettoId,
        tipo: 'Corso alimentaristi',
        ente: 'Ente di esempio',
        rilasciatoIl: giorno(-300),
        ...extra,
      });
    // Scadenze inserite a mano (Q-015): nessuna calcolata dal sistema.
    const r = await nuovo(ahmed, { scadeIl: giorno(10), preavvisoGiorni: 30 });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ addetto: 'Ahmed Prova', statoScadenza: 'in_scadenza' });
    expect((await nuovo(luca, { scadeIl: giorno(-1) })).json()).toMatchObject({
      statoScadenza: 'scaduto',
    });
    expect((await nuovo(sara)).json()).toMatchObject({ statoScadenza: 'nessuna' });
    expect((await nuovo(luca, { scadeIl: giorno(-400) })).statusCode).toBe(400);

    const elenco = async (u: typeof amministratore) =>
      (await chiama('GET', `${t}/formazione/attestati`, u)).json<{ attestati: Attestato[] }>()
        .attestati;
    expect((await elenco(amministratore)).map((a) => a.addetto).sort()).toEqual([
      'Ahmed Prova',
      'Luca Prova',
      'Sara Prova',
    ]);
    expect((await elenco(dipendente)).map((a) => a.addetto)).toEqual(['Ahmed Prova']);
    // Il Dipendente non scrive; il Responsabile della sede 1 non vede la sede 2.
    expect(
      (
        await chiama('POST', `${t}/formazione/attestati`, dipendente, {
          addettoId: ahmed,
          tipo: 'x',
          rilasciatoIl: giorno(-1),
        })
      ).statusCode,
    ).toBe(403);
    const responsabile = await membro('responsabile_haccp', [s1]);
    expect((await elenco(responsabile)).map((a) => a.addetto).sort()).toEqual([
      'Ahmed Prova',
      'Luca Prova',
    ]);
    expect(
      codiceErrore(
        await chiama('POST', `${t}/formazione/attestati`, responsabile, {
          addettoId: sara,
          tipo: 'x',
          rilasciatoIl: giorno(-1),
        }),
      ),
    ).toBe('NON_TROVATO');

    // Scadenze unificate: il Dipendente vede solo la propria.
    const scadenze = async (u: typeof amministratore) =>
      (await chiama('GET', `${t}/scadenze`, u))
        .json<{ scadenze: { tipo: string; titolo: string; stato: string }[] }>()
        .scadenze.filter((s) => s.tipo === 'formazione');
    expect(await scadenze(amministratore)).toEqual([
      expect.objectContaining({ titolo: 'Luca Prova: Corso alimentaristi', stato: 'scaduto' }),
      expect.objectContaining({ titolo: 'Ahmed Prova: Corso alimentaristi', stato: 'in_scadenza' }),
    ]);
    expect((await scadenze(dipendente)).map((s) => s.titolo)).toEqual([
      'Ahmed Prova: Corso alimentaristi',
    ]);

    // Archiviazione con audit.
    const id = r.json<Attestato>().id;
    expect(
      (
        await chiama('PATCH', `${t}/formazione/attestati/${id}`, amministratore, { attivo: false })
      ).json(),
    ).toMatchObject({ attivo: false });
    expect(await elenco(dipendente)).toEqual([]);
    const audit = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${id} order by id`;
    expect(audit.map((a) => a.azione)).toEqual(['crea', 'modifica']);

    // File: solo di formazione e caricato; altra azienda non vede nulla.
    const file = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
        nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${file}, ${tenantId}, null, 'documenti', ${`t/${tenantId}/${file}`}, 'a.pdf',
        'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
    expect(codiceErrore(await nuovo(luca, { fileId: file }))).toBe('FILE_NON_VALIDO');
    const altra = await azienda();
    expect(
      (
        await chiama('PATCH', `${altra.t}/formazione/attestati/${id}`, altra.amministratore, {
          attivo: true,
        })
      ).statusCode,
    ).toBe(404);
  });

  it('file degli attestati (F-158): si aprono solo vedendo l’addetto', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1], 'Ahmed');
    const addetto = async (nome: string, utenteId?: string) =>
      (
        await chiama('POST', `${t}/addetti`, amministratore, {
          nome,
          cognome: 'Prova',
          sedi: [s1],
          ...(utenteId ? { utenteId } : {}),
        })
      ).json<{ id: string }>().id;
    const file = async () => {
      const id = randomUUID();
      await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
          nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
        values (${id}, ${tenantId}, null, 'formazione', ${`t/${tenantId}/${id}`}, 'a.pdf',
          'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
      return id;
    };
    const proprio = await file();
    const altrui = await file();
    const sciolto = await file();
    for (const [addettoId, fileId] of [
      [await addetto('Ahmed', dipendente.id), proprio],
      [await addetto('Luca'), altrui],
    ] as const) {
      await chiama('POST', `${t}/formazione/attestati`, amministratore, {
        addettoId,
        tipo: 'Corso',
        rilasciatoIl: giorno(-10),
        fileId,
      });
    }
    const scarica = (u: typeof amministratore, id: string) =>
      chiama('GET', `${t}/file/${id}/download`, u).then((r) => r.statusCode);
    expect(await scarica(dipendente, proprio)).toBe(200);
    expect(await scarica(dipendente, altrui)).toBe(404);
    expect(await scarica(dipendente, sciolto)).toBe(404);
    expect(await scarica(amministratore, altrui)).toBe(200);
    expect(await scarica(amministratore, sciolto)).toBe(200);
  });
});
