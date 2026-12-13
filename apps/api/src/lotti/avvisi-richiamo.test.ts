/**
 * F-249: avviso al consumatore e avviso di revoca di un richiamo. Campi proposti dal registro,
 * permessi (lettura per vedere, approvazione per salvare e stampare), solo richiami al
 * consumatore, foto della sede, stampa solo con i campi obbligatori e almeno una foto, audit di
 * salvataggio, stampa e ristampa, sede fuori ambito.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Avviso {
  id: string;
  tipo: string;
  campi: Record<string, string>;
  foto1FileId: string | null;
  canali: string[];
  promemoria: string[];
  stampe: number;
  ultimaStampaIl: string | null;
}

async function prepara() {
  const a = await azienda();
  const { t, tenantId, s1, s2, amministratore } = a;
  const materia = randomUUID();
  await admin`insert into materia_prima (id, tenant_id, nome, unita) values (${materia}, ${tenantId}, 'Mozzarella', 'kg')`;
  const lotto = randomUUID();
  await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, ricevuto_il, creato_da, scadenza)
    values (${lotto}, ${tenantId}, ${s1}, ${materia}, 'MZ-9', 10, 'kg', now(), ${amministratore.id}, '2026-12-20')`;
  const apri = async (tipo: string) =>
    (
      await chiama('POST', `${t}/sedi/${s1}/richiami`, amministratore, {
        tipo,
        lottoId: lotto,
        motivo: 'Possibile presenza di Listeria monocytogenes rilevata dal laboratorio',
      })
    ).json<{ id: string }>().id;
  const foto = async (sedeId: string, mime = 'image/jpeg', funzionalita = 'richiami') => {
    const id = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${id}, ${tenantId}, ${sedeId}, ${funzionalita}, ${`x/${id}`}, 'foto.jpg', ${mime}, 1, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
    return id;
  };
  return { ...a, lotto, apri, foto, s2 };
}

const completi = {
  data: '2026-12-13',
  marchio: 'Trattoria',
  denominazione: 'Mozzarella',
  operatore: 'Trattoria da Esempio',
  lotto: 'MZ-9',
  produttore: 'Caseificio',
  sedeStabilimento: 'Via Roma 1, Bologna',
  scadenza: '20/12/2026',
  pesoVolume: '250 g',
  motivo: 'Possibile presenza di Listeria monocytogenes rilevata dal laboratorio',
  avvertenze: 'Non consumare il prodotto e riportarlo al punto vendita. Numero verde 800 000 000.',
};

describe('avviso di richiamo al consumatore (F-249)', () => {
  it('propone i campi dal registro, salva, stampa con foto e traccia le ristampe', async () => {
    const { t, s1, amministratore, membro, apri, foto } = await prepara();
    const id = await apri('richiamo');
    const base = `${t}/sedi/${s1}/richiami/${id}/avvisi`;
    const dipendente = await membro('dipendente', [s1]);

    const vista = await chiama('GET', base, dipendente);
    expect(vista.statusCode).toBe(200);
    const v = vista.json<{
      consentito: boolean;
      avvisi: unknown[];
      proposta: Record<string, string>;
    }>();
    expect(v.consentito).toBe(true);
    expect(v.avvisi).toEqual([]);
    expect(v.proposta).toMatchObject({
      denominazione: 'Mozzarella',
      lotto: 'MZ-9',
      scadenza: '20/12/2026',
      motivo: completi.motivo,
    });
    expect(v.proposta['data']).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Il dipendente vede ma non salva.
    expect(
      (await chiama('PUT', `${base}/richiamo`, dipendente, { campi: completi })).statusCode,
    ).toBe(403);
    // Salvataggio incompleto consentito, stampa no (manca la foto).
    const salvato = await chiama('PUT', `${base}/richiamo`, amministratore, {
      campi: completi,
      canali: ['cartellonistica', 'sito'],
      promemoria: ['autorita'],
    });
    expect(salvato.statusCode).toBe(200);
    expect(codiceErrore(await chiama('POST', `${base}/richiamo/stampa`, amministratore))).toBe(
      'AVVISO_INCOMPLETO',
    );

    // Foto non valide: altra funzionalità, non immagine.
    for (const f of [
      await foto(s1, 'image/jpeg', 'documenti'),
      await foto(s1, 'application/pdf'),
    ]) {
      expect(
        codiceErrore(
          await chiama('PUT', `${base}/richiamo`, amministratore, {
            campi: completi,
            foto1FileId: f,
          }),
        ),
      ).toBe('FILE_NON_VALIDO');
    }
    const f1 = await foto(s1);
    const conFoto = await chiama('PUT', `${base}/richiamo`, amministratore, {
      campi: completi,
      foto1FileId: f1,
      canali: ['cartellonistica', 'sito'],
      promemoria: ['autorita', 'asl'],
    });
    expect(conFoto.json<Avviso>()).toMatchObject({
      foto1FileId: f1,
      promemoria: ['autorita', 'asl'],
    });
    expect((await chiama('POST', `${base}/richiamo/stampa`, dipendente)).statusCode).toBe(403);
    const s1a = await chiama('POST', `${base}/richiamo/stampa`, amministratore);
    expect(s1a.statusCode).toBe(200);
    expect(s1a.json<Avviso>().stampe).toBe(1);
    const s1b = await chiama('POST', `${base}/richiamo/stampa`, amministratore);
    expect(s1b.json<Avviso>().stampe).toBe(2);

    // Avviso di revoca dello stesso richiamo, separato.
    const revoca = await chiama('PUT', `${base}/revoca`, amministratore, {
      campi: { ...completi, motivo: 'Analisi di revisione favorevole' },
      foto1FileId: f1,
    });
    expect(revoca.statusCode).toBe(200);
    const elenco = (await chiama('GET', base, dipendente)).json<{ avvisi: Avviso[] }>().avvisi;
    expect(elenco.map((a) => a.tipo).sort()).toEqual(['revoca', 'richiamo']);

    const avviso = conFoto.json<Avviso>().id;
    const voci = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log where entita_id = ${avviso} order by id`;
    expect(voci).toEqual([
      { azione: 'crea', entita_tipo: 'avviso_richiamo' },
      { azione: 'modifica', entita_tipo: 'avviso_richiamo' },
      { azione: 'crea', entita_tipo: 'avviso_richiamo_stampa' },
      { azione: 'ristampa', entita_tipo: 'avviso_richiamo_stampa' },
    ]);
  });

  it('niente avviso per simulazioni e ritiri, niente foto di un’altra sede', async () => {
    const { t, s1, s2, amministratore, membro, apri, foto } = await prepara();
    const simulazione = await apri('simulazione');
    const base = `${t}/sedi/${s1}/richiami/${simulazione}/avvisi`;
    expect(
      (await chiama('GET', base, amministratore)).json<{ consentito: boolean }>().consentito,
    ).toBe(false);
    expect(
      codiceErrore(await chiama('PUT', `${base}/richiamo`, amministratore, { campi: completi })),
    ).toBe('AVVISO_NON_PREVISTO');

    const richiamo = await apri('richiamo');
    const altra = await foto(s2);
    expect(
      codiceErrore(
        await chiama(
          'PUT',
          `${t}/sedi/${s1}/richiami/${richiamo}/avvisi/richiamo`,
          amministratore,
          {
            campi: completi,
            foto1FileId: altra,
          },
        ),
      ),
    ).toBe('FILE_NON_VALIDO');

    // Sede fuori ambito: chi lavora solo nella seconda sede non vede il richiamo della prima.
    const altroResponsabile = await membro('responsabile_haccp', [s2]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/richiami/${richiamo}/avvisi`, altroResponsabile))
        .statusCode,
    ).toBe(404);
    // Richiamo della prima sede chiesto sulla seconda: non trovato.
    expect(
      (await chiama('GET', `${t}/sedi/${s2}/richiami/${richiamo}/avvisi`, amministratore))
        .statusCode,
    ).toBe(404);
  });
});
