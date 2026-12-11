/**
 * F-226: planimetrie dei locali su PostgreSQL reale: salvataggio con immagine, attrezzature,
 * punti, note e flussi; validazione (immagine, locale e riferimenti della sede), permessi,
 * ambito di sede, isolamento tra aziende, audit e vista dell'organo di controllo (sezione
 * manuale) con le immagini scaricabili.
 */
import { randomUUID } from 'node:crypto';
import {
  HEADER_TOKEN_ISPETTORE,
  type ElencoPlanimetrie,
  type PlanimetriaLocale,
} from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { app, admin } = appTest;

describe('planimetrie dei locali', () => {
  it('salva immagine, attrezzature, punti, note e flussi; permessi, ambito, isolamento e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const file = async (mime: string, sedeId: string | null, stato = 'caricato') => {
      const id = randomUUID();
      await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
          nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
        values (${id}, ${tenantId}, ${sedeId}, 'config_registri', ${`t/${tenantId}/${id}`}, 'p', ${mime},
          10, ${'a'.repeat(64)}, ${stato}, ${amministratore.id}, now())`;
      return id;
    };
    const locale = async (s: string, nome: string) =>
      (await chiama('POST', `${t}/sedi/${s}/locali`, amministratore, { nome })).json<{
        id: string;
      }>().id;
    const cucina = await locale(s1, 'Cucina');
    const magazzinoS2 = await locale(s2, 'Magazzino S2');
    const forno = (
      await chiama('POST', `${t}/sedi/${s1}/attrezzature`, amministratore, { nome: 'Forno' })
    ).json<{ id: string }>().id;
    const fornoS2 = (
      await chiama('POST', `${t}/sedi/${s2}/attrezzature`, amministratore, { nome: 'Forno S2' })
    ).json<{ id: string }>().id;
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    const punto = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Ricevimento merci',
        modelloId,
      })
    ).json<{ id: string }>().id;

    const elenco = async (u = amministratore, s = s1) =>
      (await chiama('GET', `${t}/sedi/${s}/planimetrie`, u)).json<ElencoPlanimetrie>();
    expect(await elenco()).toEqual({
      planimetrie: [],
      planimetriaSedeFileId: null,
      puoModificare: true,
    });

    const url = (s: string, l: string) => `${t}/sedi/${s}/locali/${l}/planimetria`;
    const img = await file('image/png', s1);
    const disegno = {
      fileId: img,
      proporzione: 0.5,
      marcatori: [
        {
          id: 'm1',
          tipo: 'attrezzatura',
          riferimentoId: forno,
          etichetta: 'ignorata',
          x: 0.2,
          y: 0.3,
        },
        { id: 'm2', tipo: 'punto', riferimentoId: punto, etichetta: null, x: 0.5, y: 0.5 },
        { id: 'm3', tipo: 'nota', riferimentoId: null, etichetta: 'Lavello mani', x: 0.9, y: 0.1 },
      ],
      flussi: [
        {
          id: 'f1',
          tipo: 'materie_prime',
          etichetta: 'Dal ricevimento alla cella',
          punti: [
            { x: 0, y: 0.5 },
            { x: 0.4, y: 0.5 },
            { x: 0.4, y: 0.9 },
          ],
        },
        {
          id: 'f2',
          tipo: 'rifiuti',
          etichetta: null,
          punti: [
            { x: 1, y: 1 },
            { x: 0.8, y: 0.8 },
          ],
        },
      ],
      note: 'Esempio – disegno dimostrativo',
    };
    let res = await chiama('PUT', url(s1, cucina), amministratore, disegno);
    expect(res.statusCode).toBe(200);
    const salvata = res.json<PlanimetriaLocale>();
    expect(salvata).toMatchObject({
      localeId: cucina,
      locale: 'Cucina',
      fileId: img,
      proporzione: 0.5,
      note: 'Esempio – disegno dimostrativo',
    });
    // Le etichette di attrezzature e punti sono i nomi dell'anagrafica.
    expect(salvata.marcatori.map((m) => [m.tipo, m.etichetta, m.inattivo])).toEqual([
      ['attrezzatura', 'Forno', false],
      ['punto', 'Ricevimento merci', false],
      ['nota', 'Lavello mani', false],
    ]);
    expect(salvata.flussi).toHaveLength(2);

    // Il Dipendente la consulta (registri in lettura) con l'URL firmato dell'immagine, non la modifica.
    const dipendente = await membro('dipendente', [s1]);
    const vista = await elenco(dipendente);
    expect(vista.puoModificare).toBe(false);
    expect(vista.planimetrie).toHaveLength(1);
    expect(vista.planimetrie[0]?.url).toEqual(expect.any(String));
    expect((await chiama('PUT', url(s1, cucina), dipendente, disegno)).statusCode).toBe(403);

    // Il nome attuale dell'attrezzatura e lo stato si riflettono nella planimetria.
    await chiama('PATCH', `${t}/sedi/${s1}/attrezzature/${forno}`, amministratore, {
      nome: 'Forno ventilato',
      attiva: false,
    });
    expect((await elenco()).planimetrie[0]?.marcatori[0]).toMatchObject({
      etichetta: 'Forno ventilato',
      inattivo: true,
    });

    // Validazione: immagine non valida, riferimenti di un'altra sede, locale di un'altra sede.
    for (const f of [
      await file('application/pdf', s1),
      await file('image/png', s2),
      await file('image/png', s1, 'in_attesa'),
    ]) {
      expect(
        codiceErrore(
          await chiama('PUT', url(s1, cucina), amministratore, { ...disegno, fileId: f }),
        ),
      ).toBe('PLANIMETRIA_NON_VALIDA');
    }
    for (const m of [
      { id: 'x', tipo: 'attrezzatura', riferimentoId: fornoS2, etichetta: null, x: 0, y: 0 },
      { id: 'x', tipo: 'punto', riferimentoId: forno, etichetta: null, x: 0, y: 0 },
      { id: 'x', tipo: 'attrezzatura', riferimentoId: randomUUID(), etichetta: null, x: 0, y: 0 },
    ]) {
      expect(
        codiceErrore(
          await chiama('PUT', url(s1, cucina), amministratore, { ...disegno, marcatori: [m] }),
        ),
      ).toBe('ELEMENTO_NON_VALIDO');
    }
    expect((await chiama('PUT', url(s1, magazzinoS2), amministratore, disegno)).statusCode).toBe(
      404,
    );
    // Disegno non valido: coordinate fuori pianta, freccia di un solo punto, id ripetuti.
    for (const corpo of [
      { ...disegno, marcatori: [{ ...disegno.marcatori[2], x: 1.5 }] },
      {
        ...disegno,
        flussi: [{ id: 'f', tipo: 'pulito', etichetta: null, punti: [{ x: 0, y: 0 }] }],
      },
      { ...disegno, flussi: [{ ...disegno.flussi[1], id: 'm1' }] },
      { ...disegno, proporzione: 20 },
    ]) {
      expect((await chiama('PUT', url(s1, cucina), amministratore, corpo)).statusCode).toBe(400);
    }

    // Ambito di sede e altra azienda.
    const responsabileS2 = await membro('responsabile_haccp', [s2]);
    expect((await chiama('GET', `${t}/sedi/${s1}/planimetrie`, responsabileS2)).statusCode).toBe(
      404,
    );
    expect((await chiama('PUT', url(s1, cucina), responsabileS2, disegno)).statusCode).toBe(404);
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/planimetrie`, altra.amministratore)).statusCode,
    ).toBe(404);

    // Si svuota (foglio bianco, nessun elemento): resta una sola riga per locale.
    res = await chiama('PUT', url(s1, cucina), amministratore, {
      fileId: null,
      proporzione: 0.7,
      marcatori: [],
      flussi: [],
      note: null,
    });
    expect(res.json()).toMatchObject({ fileId: null, marcatori: [], flussi: [] });
    const [{ n } = { n: 0 }] = await admin<{ n: number }[]>`
      select count(*)::int as n from planimetria_locale where locale_id = ${cucina}`;
    expect(n).toBe(1);

    // Audit: creazione e modifica con prima/dopo.
    const voci = await admin<
      { azione: string; prima: { fileId: string } | null; dopo: { fileId: string | null } }[]
    >`
      select azione, prima, dopo from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'planimetria_locale' order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica']);
    expect(voci[0]?.dopo.fileId).toBe(img);
    expect(voci[1]?.prima?.fileId).toBe(img);
    expect(voci[1]?.dopo.fileId).toBeNull();
  });

  it('la planimetria della sede (infestanti) si riusa e la vista dell’ispettore la mostra col manuale', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const img = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
        nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${img}, ${tenantId}, ${s1}, 'config_registri', ${`t/${tenantId}/${img}`}, 'p', 'image/png',
        10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
    await chiama('PUT', `${t}/sedi/${s1}/infestanti/planimetria`, amministratore, { fileId: img });
    const sala = (
      await chiama('POST', `${t}/sedi/${s1}/locali`, amministratore, { nome: 'Sala' })
    ).json<{ id: string }>().id;
    const elenco = (
      await chiama('GET', `${t}/sedi/${s1}/planimetrie`, amministratore)
    ).json<ElencoPlanimetrie>();
    expect(elenco.planimetriaSedeFileId).toBe(img);
    const res = await chiama('PUT', `${t}/sedi/${s1}/locali/${sala}/planimetria`, amministratore, {
      fileId: img,
      proporzione: 0.625,
      marcatori: [
        { id: 'n', tipo: 'nota', riferimentoId: null, etichetta: 'Uscita', x: 0.1, y: 0.1 },
      ],
      flussi: [
        {
          id: 'f',
          tipo: 'sporco',
          etichetta: null,
          punti: [
            { x: 0, y: 0 },
            { x: 1, y: 1 },
          ],
        },
      ],
      note: null,
    });
    expect(res.statusCode).toBe(200);

    const ispettore = (token: string, percorso = '') =>
      app.inject({
        method: 'GET',
        url: `/api/v1/ispettore${percorso}`,
        headers: { [HEADER_TOKEN_ISPETTORE]: token },
      });
    const genera = async (sezioni: string[]) => {
      const r = await chiama('POST', `${t}/sedi/${s1}/accesso-ispettore`, amministratore, {
        sezioni,
        durataOre: 8,
      });
      expect(r.statusCode).toBe(201);
      return r.json<{ url: string }>().url.split('#')[1] ?? '';
    };
    // Senza la sezione del manuale: niente planimetrie e immagine non scaricabile.
    let token = await genera(['registri']);
    let vista = (await ispettore(token)).json<{ planimetrie?: PlanimetriaLocale[] | null }>();
    expect(vista.planimetrie ?? null).toBeNull();
    expect((await ispettore(token, `/file/${img}`)).statusCode).toBe(404);
    // Con il manuale: planimetria con il disegno e immagine scaricabile con il token.
    token = await genera(['manuale']);
    vista = (await ispettore(token)).json<{ planimetrie?: PlanimetriaLocale[] }>();
    expect(vista.planimetrie).toHaveLength(1);
    expect(vista.planimetrie?.[0]).toMatchObject({ locale: 'Sala', fileId: img });
    const file = await ispettore(token, `/file/${img}`);
    expect(file.statusCode).toBe(200);
  });
});
