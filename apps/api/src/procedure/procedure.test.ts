/**
 * Procedure operative (F-231): adozione di un modello del catalogo, modifica in bozza,
 * collegamenti verificati, approvazione con firma e versioni, Dipendente "solo in vigore",
 * modalità ispezione, archiviazione, permessi, ambito di sede, isolamento e audit.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Contenuto {
  titolo: string;
  tipologie: string[];
  sezioni: Record<string, string>;
  sezioniPiano: { chiave: string; titolo: string }[];
  modelliRegistro: { id: string; nome: string }[];
  puntiControllo: { id: string; nome: string }[];
}
interface Procedura {
  id: string;
  sedeId: string | null;
  modello: { codice: string } | null;
  stato: string;
  archiviata: boolean;
  contenuto: Contenuto;
  inVigore: { numero: number; contenuto: Contenuto } | null;
  versioni: { numero: number; approvataDa: string }[];
  puoScrivere: boolean;
  puoApprovare: boolean;
}
interface Elenco {
  procedure: { id: string; titolo: string; stato: string; inVigore: { numero: number } | null }[];
  puoScrivere: boolean;
}

const dati = (c: Contenuto, extra: object = {}) => ({
  titolo: c.titolo,
  tipologie: c.tipologie,
  sezioni: c.sezioni,
  sezioniPiano: c.sezioniPiano.map((s) => s.chiave),
  modelliRegistro: c.modelliRegistro.map((m) => m.id),
  puntiControllo: c.puntiControllo.map((p) => p.id),
  ...extra,
});

describe('procedure operative', () => {
  it('adozione, modifica, collegamenti, approvazione con firma, versioni, ispezione e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const firma = async (u: Utente, id: string) =>
      (
        await chiama('POST', `${t}/firme`, u, {
          entitaTipo: 'procedura',
          entitaId: id,
          azione: 'approva',
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;

    // Un modello di registro nato dal template "temperatura" viene proposto in adozione.
    const modelloTemp = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    const puntoS1 = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Frigo 1',
        modelloId: modelloTemp,
      })
    ).json<{ id: string }>().id;
    const puntoS2 = (
      await chiama('POST', `${t}/sedi/${s2}/punti-controllo`, amministratore, {
        nome: 'Frigo S2',
        modelloId: modelloTemp,
      })
    ).json<{ id: string }>().id;

    const responsabile = await membro('responsabile_haccp', [s1]);
    const consulente = await membro('consulente', '*');
    const dipendente = await membro('dipendente', [s1]);
    const auditor = await membro('auditor', [s1]);

    // Adozione: Dipendente e Auditor no; modello inesistente 400.
    for (const u of [dipendente, auditor]) {
      expect(
        (
          await chiama('POST', `${t}/procedure`, u, {
            modelloCodice: 'gestione-frigoriferi',
            sedeId: s1,
          })
        ).statusCode,
      ).toBe(403);
    }
    expect(
      (await chiama('POST', `${t}/procedure`, consulente, { modelloCodice: 'x', sedeId: s1 }))
        .statusCode,
    ).toBe(400);
    // Il Responsabile della sede 1 non adotta per la sede 2 (fuori ambito ⇒ 404).
    expect(
      (
        await chiama('POST', `${t}/procedure`, responsabile, {
          modelloCodice: 'gestione-frigoriferi',
          sedeId: s2,
        })
      ).statusCode,
    ).toBe(404);

    const adotta = await chiama('POST', `${t}/procedure`, responsabile, {
      modelloCodice: 'gestione-frigoriferi',
      sedeId: s1,
    });
    expect(adotta.statusCode).toBe(201);
    const p = adotta.json<Procedura>();
    expect(p).toMatchObject({
      sedeId: s1,
      modello: { codice: 'gestione-frigoriferi' },
      stato: 'bozza',
      inVigore: null,
      versioni: [],
      puoScrivere: true,
      puoApprovare: true,
    });
    expect(p.contenuto.titolo).toBe('Gestione dei frigoriferi');
    expect(p.contenuto.sezioni.modalita_operative).toContain('[da definire dal consulente HACCP]');
    expect(p.contenuto.sezioniPiano.map((s) => s.chiave)).toEqual([
      'prerequisiti',
      'punti_critici',
    ]);
    expect(p.contenuto.modelliRegistro).toEqual([{ id: modelloTemp, nome: expect.any(String) }]);
    // Procedura aziendale vuota: serve il titolo.
    expect(codiceErrore(await chiama('POST', `${t}/procedure`, consulente, { sedeId: null }))).toBe(
      'TITOLO_OBBLIGATORIO',
    );
    const aziendale = (
      await chiama('POST', `${t}/procedure`, consulente, { titolo: 'Accoglienza', sedeId: null })
    ).json<Procedura>();
    expect(aziendale).toMatchObject({ sedeId: null, modello: null, stato: 'bozza' });

    // Modifica: collegamenti verificati (punto di un'altra sede, modello inesistente).
    const url = `${t}/procedure/${p.id}`;
    const base = dati(p.contenuto);
    expect(
      codiceErrore(await chiama('PUT', url, responsabile, { ...base, puntiControllo: [puntoS2] })),
    ).toBe('PUNTO_NON_VALIDO');
    expect(
      codiceErrore(
        await chiama('PUT', url, responsabile, {
          ...base,
          modelliRegistro: ['00000000-0000-4000-8000-000000000000'],
        }),
      ),
    ).toBe('MODELLO_NON_VALIDO');
    expect((await chiama('PUT', url, dipendente, base)).statusCode).toBe(403);
    // La procedura aziendale accetta punti di qualsiasi sede.
    expect(
      (
        await chiama('PUT', `${t}/procedure/${aziendale.id}`, consulente, {
          ...dati(aziendale.contenuto),
          puntiControllo: [puntoS2],
        })
      ).statusCode,
    ).toBe(200);
    const modificata = await chiama('PUT', url, responsabile, {
      ...base,
      titolo: 'Frigoriferi della cucina',
      tipologie: ['ristorante'],
      puntiControllo: [puntoS1],
      sezioni: { ...p.contenuto.sezioni, scopo: 'Tenere sotto controllo i frigoriferi.' },
    });
    expect(modificata.statusCode).toBe(200);
    expect(modificata.json<Procedura>().contenuto).toMatchObject({
      titolo: 'Frigoriferi della cucina',
      tipologie: ['ristorante'],
      puntiControllo: [{ id: puntoS1, nome: 'Frigo 1' }],
    });

    // Il Dipendente non vede le procedure senza versione in vigore.
    expect((await chiama('GET', url, dipendente)).statusCode).toBe(404);
    expect(
      (await chiama('GET', `${t}/procedure?sede=${s1}`, dipendente)).json<Elenco>().procedure,
    ).toEqual([]);

    // Approvazione: serve la firma propria sul testo attuale e l'approvazione A.
    // F-402: chi non ha il flag A non firma nemmeno (403), quindi non approva.
    const firmaConsulente = await chiama('POST', `${t}/firme`, consulente, {
      entitaTipo: 'procedura',
      entitaId: p.id,
      azione: 'approva',
      password: 'una-password-lunga-1',
    });
    expect(firmaConsulente.statusCode).toBe(403);
    expect(
      (
        await chiama('POST', `${url}/approva`, consulente, {
          firmaId: '00000000-0000-4000-8000-000000000000',
        })
      ).statusCode,
    ).toBe(403);
    const firmaVecchia = await firma(responsabile, p.id);
    await chiama('PUT', url, responsabile, {
      ...dati(modificata.json<Procedura>().contenuto),
      sezioni: { ...p.contenuto.sezioni, scopo: 'Testo cambiato dopo la firma.' },
    });
    expect(
      codiceErrore(await chiama('POST', `${url}/approva`, responsabile, { firmaId: firmaVecchia })),
    ).toBe('FIRMA_OBBLIGATORIA');
    const approva = await chiama('POST', `${url}/approva`, responsabile, {
      firmaId: await firma(responsabile, p.id),
    });
    expect(approva.statusCode).toBe(200);
    expect(approva.json<Procedura>()).toMatchObject({
      stato: 'approvata',
      inVigore: { numero: 1 },
      versioni: [{ numero: 1 }],
    });
    expect(
      codiceErrore(
        await chiama('POST', `${url}/approva`, responsabile, {
          firmaId: await firma(responsabile, p.id),
        }),
      ),
    ).toBe('GIA_APPROVATA');
    // La firma resta verificabile.
    const [firmaApprovata] = await admin<{ id: string }[]>`
      select id from firma where entita_id = ${p.id} and azione = 'approva' order by firmata_il desc limit 1`;
    expect(
      (await chiama('GET', `${t}/firme/${firmaApprovata?.id}/verifica`, responsabile)).json(),
    ).toMatchObject({ valida: true });

    // Una modifica riporta in bozza; la versione in vigore resta (e il Dipendente vede quella).
    const v2 = await chiama('PUT', url, responsabile, {
      ...dati(approva.json<Procedura>().contenuto),
      titolo: 'Frigoriferi (revisione)',
    });
    expect(v2.json<Procedura>()).toMatchObject({
      stato: 'bozza',
      contenuto: { titolo: 'Frigoriferi (revisione)' },
      inVigore: { numero: 1, contenuto: { titolo: 'Frigoriferi della cucina' } },
    });
    expect((await chiama('GET', url, dipendente)).json<Procedura>()).toMatchObject({
      stato: 'approvata',
      contenuto: { titolo: 'Frigoriferi della cucina' },
      versioni: [{ numero: 1 }],
      puoScrivere: false,
      puoApprovare: false,
    });
    expect(
      (await chiama('GET', `${t}/procedure?sede=${s1}`, dipendente)).json<Elenco>().procedure,
    ).toEqual([expect.objectContaining({ id: p.id, titolo: 'Frigoriferi della cucina' })]);
    // Salvare senza cambiare nulla non riporta in bozza.
    await chiama('POST', `${url}/approva`, responsabile, {
      firmaId: await firma(responsabile, p.id),
    });
    const invariata = await chiama('PUT', url, responsabile, {
      ...dati((await chiama('GET', url, responsabile)).json<Procedura>().contenuto),
    });
    expect(invariata.json<Procedura>()).toMatchObject({
      stato: 'approvata',
      inVigore: { numero: 2 },
    });

    // Elenco: filtri per sede, tipologia e "in vigore"; ambito di sede.
    const elenco = async (q: string, u: Utente = amministratore) =>
      (await chiama('GET', `${t}/procedure?${q}`, u)).json<Elenco>().procedure.map((x) => x.id);
    expect(await elenco(`sede=${s1}`)).toEqual(expect.arrayContaining([p.id, aziendale.id]));
    expect(await elenco(`sede=${s2}`)).toEqual([aziendale.id]);
    expect(await elenco('tipologia=ristorante')).toEqual([p.id]);
    expect(await elenco('inVigore=true')).toEqual([p.id]);
    expect((await chiama('GET', `${t}/procedure?sede=${s2}`, responsabile)).statusCode).toBe(404);

    // Modalità ispezione: procedure in vigore della sede (e aziendali).
    const ispezione = (await chiama('GET', `${t}/sedi/${s1}/ispezione`, auditor)).json<{
      procedure: { id: string; versione: number; aziendale: boolean }[];
    }>();
    expect(ispezione.procedure).toEqual([
      expect.objectContaining({ id: p.id, versione: 2, aziendale: false }),
    ]);
    expect(
      (await chiama('GET', `${t}/sedi/${s2}/ispezione`, amministratore)).json<{
        procedure: unknown[];
      }>().procedure,
    ).toEqual([]);

    // Archiviazione: niente modifiche finché non si ripristina; esce dall'ispezione.
    const archivia = await chiama('POST', `${url}/archiviazione`, responsabile, {
      archiviata: true,
    });
    expect(archivia.json<Procedura>()).toMatchObject({ archiviata: true, puoApprovare: false });
    expect(codiceErrore(await chiama('PUT', url, responsabile, base))).toBe('PROCEDURA_ARCHIVIATA');
    expect(await elenco(`sede=${s1}`)).toEqual([aziendale.id]);
    expect(await elenco(`sede=${s1}&archiviate=true`)).toEqual(
      expect.arrayContaining([p.id, aziendale.id]),
    );
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/ispezione`, auditor)).json<{ procedure: unknown[] }>()
        .procedure,
    ).toEqual([]);
    await chiama('POST', `${url}/archiviazione`, responsabile, { archiviata: false });

    // Audit di ogni scrittura.
    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'procedura' and entita_id = ${p.id}
      order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(
      expect.arrayContaining(['crea', 'modifica', 'firma', 'approva', 'archivia', 'ripristina']),
    );
  });

  it('isolamento: la procedura di un altro tenant non esiste', async () => {
    const a = await azienda();
    const b = await azienda();
    const p = (
      await chiama('POST', `${a.t}/procedure`, a.amministratore, {
        modelloCodice: 'igiene-personale',
        sedeId: a.s1,
      })
    ).json<Procedura>();
    expect((await chiama('GET', `${b.t}/procedure/${p.id}`, b.amministratore)).statusCode).toBe(
      404,
    );
    expect(
      (await chiama('PUT', `${b.t}/procedure/${p.id}`, b.amministratore, dati(p.contenuto)))
        .statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${b.t}/procedure`, b.amministratore)).json<Elenco>().procedure,
    ).toEqual([]);
    // Un modello di registro dell'altra azienda non si collega.
    const modelloB = (
      await chiama('POST', `${b.t}/modelli-registro/da-template`, b.amministratore, {
        codice: 'pulizia',
      })
    ).json<{ id: string }>().id;
    expect(
      codiceErrore(
        await chiama(
          'PUT',
          `${a.t}/procedure/${p.id}`,
          a.amministratore,
          dati(p.contenuto, { modelliRegistro: [modelloB] }),
        ),
      ),
    ).toBe('MODELLO_NON_VALIDO');
  });
});
