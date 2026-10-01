/** Controllo infestanti (F-042): postazioni, esito "Attività rilevata" non conforme, planimetria. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('controllo infestanti', () => {
  it('postazioni dal template: "Attività rilevata" è non conforme e apre una NC', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const res = await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
      template: 'infestanti',
      apparecchi: [{ nome: 'Postazione 1 – magazzino' }, { nome: 'Postazione 2 – cucina' }],
    });
    expect(res.statusCode).toBe(201);
    const [p1] = res.json<{ punti: { id: string; limiti: unknown; apreNcAuto: boolean }[] }>()
      .punti;
    if (!p1) throw new Error('postazione mancante');
    expect(p1).toMatchObject({
      limiti: { esito: { ammessi: ['Nessuna attività'] } },
      apreNcAuto: true,
    });
    // A evento per la prova (la frequenza la decide il consulente).
    await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${p1.id}`, amministratore, {
      frequenza: { tipo: 'a_evento' },
    });

    const dipendente = await membro('dipendente', [s1]);
    // F-156: la compilazione indica il template, per mostrare la planimetria.
    expect(
      (
        await chiama('GET', `${t}/sedi/${s1}/punti-controllo/${p1.id}/compilazione`, dipendente)
      ).json(),
    ).toMatchObject({ template: 'infestanti' });
    const registra = (valori: object, azioneCorrettiva?: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId: p1.id,
        eseguitaIl: new Date().toISOString(),
        valori,
        ...(azioneCorrettiva ? { azioneCorrettiva } : {}),
      });
    expect((await registra({ esito: 'Nessuna attività' })).json()).toMatchObject({
      esito: 'conforme',
      ncId: null,
    });
    const r = await registra(
      {
        esito: 'Attività rilevata',
        tipo_infestante: 'Roditori',
        ditta: 'Ditta di esempio',
      },
      'Chiamata la ditta incaricata',
    );
    expect(r.json()).toMatchObject({ esito: 'non_conforme', fuoriLimite: ['esito'] });
    expect(r.json<{ ncId: string | null }>().ncId).toBeTruthy();
    // Esito fuori dalle opzioni: rifiutato.
    expect((await registra({ esito: 'Forse' })).statusCode).toBe(400);
  });

  it('il modello modificato senza il campo esito non riceve limiti precompilati', async () => {
    const { t, s1, amministratore } = await azienda();
    const modello = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'infestanti',
      })
    ).json<{ id: string }>();
    await chiama('PATCH', `${t}/modelli-registro/${modello.id}`, amministratore, {
      campi: [{ chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: true }],
    });
    const p = await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Postazione',
      modelloId: modello.id,
    });
    expect(p.statusCode).toBe(201);
    expect(p.json()).toMatchObject({ limiti: {} });
  });

  it('planimetria: immagine caricata della sede, permessi, ambito e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const file = async (mime: string, sedeId: string | null, stato = 'caricato') => {
      const id = randomUUID();
      await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
          nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
        values (${id}, ${tenantId}, ${sedeId}, 'config_registri', ${`t/${tenantId}/${id}`}, 'p', ${mime},
          10, ${'a'.repeat(64)}, ${stato}, ${amministratore.id}, now())`;
      return id;
    };
    const url = `${t}/sedi/${s1}/infestanti/planimetria`;
    expect((await chiama('GET', url, amministratore)).json()).toEqual({
      fileId: null,
      url: null,
      scadeIl: null,
    });
    const img = await file('image/png', s1);
    expect((await chiama('PUT', url, amministratore, { fileId: img })).json()).toEqual({
      fileId: img,
    });
    const dipendente = await membro('dipendente', [s1]);
    // Il Dipendente (senza config_registri) la vede con l'URL firmato.
    expect((await chiama('GET', url, dipendente)).json()).toMatchObject({
      fileId: img,
      url: expect.any(String),
    });
    expect((await chiama('PUT', url, dipendente, { fileId: null })).statusCode).toBe(403);
    for (const f of [
      await file('application/pdf', s1),
      await file('image/png', s2),
      await file('image/png', s1, 'in_attesa'),
    ]) {
      expect(codiceErrore(await chiama('PUT', url, amministratore, { fileId: f }))).toBe(
        'PLANIMETRIA_NON_VALIDA',
      );
    }
    const consulente2 = await membro('consulente', [s2]);
    expect((await chiama('GET', url, consulente2)).statusCode).toBe(404);
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/infestanti/planimetria`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect((await chiama('PUT', url, amministratore, { fileId: null })).json()).toEqual({
      fileId: null,
    });
    const voci = await admin<{ prima: unknown; dopo: unknown }[]>`
      select prima, dopo from audit_log where entita_tipo = 'sede' and entita_id = ${s1}
        and azione = 'modifica' order by id`;
    expect(voci).toEqual([
      { prima: { planimetriaInfestantiFileId: null }, dopo: { planimetriaInfestantiFileId: img } },
      { prima: { planimetriaInfestantiFileId: img }, dopo: { planimetriaInfestantiFileId: null } },
    ]);
  });
});
