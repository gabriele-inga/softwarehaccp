/**
 * Riesame periodico del piano (F-228): scadenza configurabile senza default, registro in bozza
 * con firma, proposte di aggiornamento (F-152) chiuse o create, scadenze e cruscotto,
 * modalità ispezione, permessi, ambito di sede e audit.
 */
import { dataLocale } from '@haccp/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;
const giorno = (n: number) => dataLocale(new Date(Date.now() + n * 86_400_000));

interface Registro {
  stato: string;
  configurazione: {
    intervallo: unknown;
    prossimoIl: string | null;
    preavvisoGiorni: number | null;
  };
  puoScrivere: boolean;
  puoConfigurare: boolean;
  puoFirmare: boolean;
  riesami: { id: string; stato: string; esito: string; propostaId: string | null }[];
  proposteAperte: { id: string; evento: string; descrizione: string }[];
  versioniPiano: { id: string; numero: number }[];
}

describe('riesame periodico del piano', () => {
  it('configurazione, bozza, firma, proposte, scadenze, ispezione, permessi e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const crea = async (titolo: string, sedeId: string | null) =>
      (await chiama('POST', `${t}/piani`, amministratore, { titolo, sedeId })).json<{
        id: string;
        versione: { id: string };
      }>();
    const piano = await crea('Piano S1', s1);
    const pianoS2 = await crea('Piano S2', s2);
    const base = `${t}/piani/${piano.id}`;
    const registro = async (u: Utente = amministratore) =>
      (await chiama('GET', `${base}/riesame`, u)).json<Registro>();

    // Senza configurazione nulla scade (nessun default).
    expect(await registro()).toMatchObject({
      stato: 'non_programmato',
      configurazione: { intervallo: null, prossimoIl: null, preavvisoGiorni: null },
      riesami: [],
      puoConfigurare: true,
      puoFirmare: true,
    });
    const scadenze = async () =>
      (await chiama('GET', `${t}/scadenze?sede=${s1}`, amministratore))
        .json<{ scadenze: { tipo: string; id: string; stato: string }[] }>()
        .scadenze.filter((s) => s.tipo === 'riesame');
    expect(await scadenze()).toEqual([]);

    // Permessi: il Responsabile (S + A) non configura, il Consulente (G) sì; Dipendente no.
    const responsabile = await membro('responsabile_haccp', [s1]);
    const consulente = await membro('consulente', '*');
    const dipendente = await membro('dipendente', [s1]);
    const auditor = await membro('auditor', [s1]);
    // ESEMPIO – valore dimostrativo: intervallo, data e preavviso solo per la prova.
    const configurazione = { intervallo: { ogni: 12, unita: 'mesi' }, prossimoIl: giorno(-2) };
    expect(
      (await chiama('PATCH', `${base}/riesame/configurazione`, responsabile, configurazione))
        .statusCode,
    ).toBe(403);
    const conf = await chiama('PATCH', `${base}/riesame/configurazione`, consulente, {
      ...configurazione,
      preavvisoGiorni: 30,
    });
    expect(conf.statusCode).toBe(200);
    expect(conf.json()).toEqual({ ...configurazione, preavvisoGiorni: 30 });
    expect((await registro(responsabile)).stato).toBe('scaduto');
    expect(await scadenze()).toEqual([expect.objectContaining({ id: piano.id, stato: 'scaduto' })]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/dashboard`, amministratore)).json<{
        inScadenza: number;
      }>().inScadenza,
    ).toBe(1);

    // Ambito di sede: il piano della sede 2 non esiste per il Responsabile della sede 1.
    expect((await chiama('GET', `${t}/piani/${pianoS2.id}/riesame`, responsabile)).statusCode).toBe(
      404,
    );

    // Una proposta aperta (F-152) da valutare nel riesame.
    await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Latteria' });
    const [proposta] = (await registro()).proposteAperte;
    expect(proposta).toMatchObject({ evento: 'fornitore' });

    // Bozza: Dipendente e Auditor no; date future e collegamenti estranei rifiutati.
    const dati = {
      eseguitoIl: giorno(-1),
      esito: 'nessuna_modifica',
      eseguitoDaTesto: 'Responsabile HACCP e consulente',
      pianoVersioneId: piano.versione.id,
      proposte: [proposta?.id],
    };
    for (const u of [dipendente, auditor]) {
      expect((await chiama('POST', `${base}/riesami`, u, dati)).statusCode).toBe(403);
    }
    expect(
      codiceErrore(
        await chiama('POST', `${base}/riesami`, responsabile, { ...dati, eseguitoIl: giorno(2) }),
      ),
    ).toBe('DATA_FUTURA');
    expect(
      codiceErrore(
        await chiama('POST', `${base}/riesami`, responsabile, {
          ...dati,
          pianoVersioneId: pianoS2.versione.id,
        }),
      ),
    ).toBe('VERSIONE_NON_VALIDA');
    expect(
      codiceErrore(
        await chiama('POST', `${base}/riesami`, responsabile, {
          ...dati,
          manualeVersioneId: randomUUID(),
        }),
      ),
    ).toBe('MANUALE_NON_VALIDO');
    expect(
      codiceErrore(
        await chiama('POST', `${base}/riesami`, responsabile, {
          ...dati,
          esito: 'modifiche_necessarie',
        }),
      ),
    ).toBe('VALIDAZIONE');
    const altroFile = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
        nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${altroFile}, ${tenantId}, ${s1}, 'manutenzioni', ${`t/${tenantId}/${altroFile}`},
        'x.pdf', 'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
    expect(
      codiceErrore(
        await chiama('POST', `${base}/riesami`, responsabile, { ...dati, allegati: [altroFile] }),
      ),
    ).toBe('ALLEGATO_NON_VALIDO');
    const verbale = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
        nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${verbale}, ${tenantId}, ${s1}, 'piano', ${`t/${tenantId}/${verbale}`},
        'verbale.pdf', 'application/pdf', 10, ${'b'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;

    const creato = await chiama('POST', `${base}/riesami`, consulente, dati);
    expect(creato.statusCode).toBe(201);
    const bozza = creato.json<{ id: string }>();
    expect(creato.json()).toMatchObject({
      stato: 'bozza',
      pianoVersione: { numero: 1 },
      proposte: [{ id: proposta?.id, stato: 'aperta' }],
      firma: null,
    });
    expect(codiceErrore(await chiama('POST', `${base}/riesami`, consulente, dati))).toBe(
      'RIESAME_IN_BOZZA',
    );
    const modificato = await chiama('PUT', `${t}/riesami/${bozza.id}`, responsabile, {
      ...dati,
      note: 'Nessuna variazione di processo nel periodo',
      allegati: [verbale],
    });
    expect(modificato.json()).toMatchObject({ allegati: [verbale], note: expect.any(String) });

    // Conferma: serve la propria firma `conferma` sul riesame; il Consulente non ha `A`.
    const firma = async (u: Utente, riesameId: string, azione = 'conferma') =>
      (
        await chiama('POST', `${t}/firme`, u, {
          entitaTipo: 'riesame_piano',
          entitaId: riesameId,
          azione,
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
    const conferma = `${t}/riesami/${bozza.id}/conferma`;
    // F-402: chi non ha il flag A non firma nemmeno (403), quindi non approva.
    const firmaConsulente = await chiama('POST', `${t}/firme`, consulente, {
      entitaTipo: 'riesame_piano',
      entitaId: bozza.id,
      azione: 'conferma',
      password: 'una-password-lunga-1',
    });
    expect(firmaConsulente.statusCode).toBe(403);
    expect(
      (
        await chiama('POST', conferma, consulente, {
          firmaId: '00000000-0000-4000-8000-000000000000',
        })
      ).statusCode,
    ).toBe(403);
    expect(
      codiceErrore(
        await chiama('POST', conferma, responsabile, {
          firmaId: await firma(amministratore, bozza.id),
        }),
      ),
    ).toBe('FIRMA_OBBLIGATORIA');
    expect(
      codiceErrore(
        await chiama('POST', conferma, responsabile, {
          firmaId: await firma(responsabile, bozza.id, 'approva'),
        }),
      ),
    ).toBe('FIRMA_OBBLIGATORIA');
    const firmato = await chiama('POST', conferma, responsabile, {
      firmaId: await firma(responsabile, bozza.id),
    });
    expect(firmato.statusCode).toBe(200);
    expect(firmato.json()).toMatchObject({
      stato: 'firmato',
      propostaId: null,
      proposte: [{ id: proposta?.id, stato: 'ignorata' }],
      firma: { metodo: 'conferma_autenticata' },
    });
    // Prossimo riesame dall'intervallo; nessuna proposta aperta; il firmato non cambia più.
    let r = await registro();
    const atteso = new Date(`${dati.eseguitoIl}T00:00:00Z`);
    atteso.setUTCMonth(atteso.getUTCMonth() + 12);
    expect(r.configurazione.prossimoIl?.slice(0, 7)).toBe(atteso.toISOString().slice(0, 7));
    expect(r).toMatchObject({ stato: 'in_corso', proposteAperte: [] });
    expect(await scadenze()).toEqual([]);
    expect(codiceErrore(await chiama('PUT', `${t}/riesami/${bozza.id}`, consulente, dati))).toBe(
      'RIESAME_FIRMATO',
    );
    expect(
      codiceErrore(
        await chiama('POST', conferma, responsabile, {
          firmaId: await firma(responsabile, bozza.id),
        }),
      ),
    ).toBe('RIESAME_FIRMATO');

    // "Modifiche necessarie": alla firma nasce la proposta con le modifiche decise.
    const secondo = (
      await chiama('POST', `${base}/riesami`, amministratore, {
        eseguitoIl: giorno(0),
        esito: 'modifiche_necessarie',
        eseguitoDaTesto: 'Amministratore',
        modifiche: 'Aggiornare il diagramma di flusso',
      })
    ).json<{ id: string }>();
    const fine = (
      await chiama('POST', `${t}/riesami/${secondo.id}/conferma`, amministratore, {
        firmaId: await firma(amministratore, secondo.id),
      })
    ).json<{ propostaId: string }>();
    r = await registro();
    expect(r.proposteAperte).toEqual([
      expect.objectContaining({
        id: fine.propostaId,
        evento: 'riesame',
        descrizione: expect.stringContaining('Aggiornare il diagramma di flusso'),
      }),
    ]);
    expect(r.riesami.map((x) => x.esito)).toEqual(['modifiche_necessarie', 'nessuna_modifica']);
    // La proposta del riesame compare anche tra quelle del piano (F-152).
    expect(
      (await chiama('GET', `${base}/proposte`, amministratore)).json<{
        proposte: { evento: string }[];
      }>().proposte,
    ).toEqual([expect.objectContaining({ evento: 'riesame' })]);

    // Modalità ispezione: ultimo riesame firmato accanto al piano approvato.
    const v1 = piano.versione.id;
    await chiama('POST', `${t}/versioni/${v1}/invia`, amministratore, {});
    const firmaPiano = (
      await chiama('POST', `${t}/firme`, amministratore, {
        entitaTipo: 'piano_versione',
        entitaId: v1,
        azione: 'approva',
        password: 'una-password-lunga-1',
      })
    ).json<{ id: string }>().id;
    await chiama('POST', `${t}/versioni/${v1}/esito`, amministratore, {
      esito: 'approvata',
      firmaId: firmaPiano,
    });
    const ispezione = (await chiama('GET', `${t}/sedi/${s1}/ispezione`, auditor)).json<{
      piani: { id: string; riesame?: { ultimoIl: string; esito: string } }[];
    }>();
    expect(ispezione.piani.find((p) => p.id === piano.id)?.riesame).toMatchObject({
      ultimoIl: giorno(0),
      esito: 'modifiche_necessarie',
    });
    // L'Auditor legge il registro ma non scrive né firma.
    expect(await registro(auditor)).toMatchObject({
      puoScrivere: false,
      puoConfigurare: false,
      puoFirmare: false,
    });

    // Audit di ogni scrittura.
    const voci = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log
      where tenant_id = ${tenantId} and entita_tipo in ('riesame_piano', 'piano')
        and azione in ('configura_riesame', 'crea', 'modifica', 'conferma', 'firma')
      order by progressivo`;
    expect(voci).toEqual(
      expect.arrayContaining([
        { azione: 'configura_riesame', entita_tipo: 'piano' },
        { azione: 'crea', entita_tipo: 'riesame_piano' },
        { azione: 'modifica', entita_tipo: 'riesame_piano' },
        { azione: 'firma', entita_tipo: 'riesame_piano' },
        { azione: 'conferma', entita_tipo: 'riesame_piano' },
      ]),
    );
  });

  it('isolamento: il riesame di un altro tenant non esiste', async () => {
    const a = await azienda();
    const b = await azienda();
    const piano = (
      await chiama('POST', `${a.t}/piani`, a.amministratore, { titolo: 'P', sedeId: null })
    ).json<{ id: string }>();
    const r = (
      await chiama('POST', `${a.t}/piani/${piano.id}/riesami`, a.amministratore, {
        eseguitoIl: giorno(0),
        esito: 'nessuna_modifica',
        eseguitoDaTesto: 'A',
      })
    ).json<{ id: string }>();
    expect(
      (await chiama('GET', `${b.t}/piani/${piano.id}/riesame`, b.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('PUT', `${b.t}/riesami/${r.id}`, b.amministratore, {
          eseguitoIl: giorno(0),
          esito: 'nessuna_modifica',
          eseguitoDaTesto: 'B',
        })
      ).statusCode,
    ).toBe(404);
  });
});
