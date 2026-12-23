/**
 * Ricette e prodotti (F-300): composizione con quantità, semilavorati annidati, niente cicli
 * (anche con salvataggi concorrenti), massimo di livelli, permessi, audit, isolamento.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Dettaglio {
  id: string;
  composizione: { nome: string; quantita: number; unita: string; sottoRicettaId: string | null }[];
  usataIn: { id: string; nome: string }[];
}

describe('ricette (F-300)', () => {
  it('composizione con materie prime e semilavorati, albero, cicli vietati, audit', async () => {
    const { t, tenantId, amministratore, membro } = await azienda();
    const responsabile = await membro('responsabile_haccp', '*');
    const materia = async (nome: string) =>
      (await chiama('POST', `${t}/materie-prime`, amministratore, { nome })).json<{ id: string }>()
        .id;
    const latte = await materia('Latte');
    const uova = await materia('Uova');
    const farina = await materia('Farina');
    const ricetta = async (corpo: object) => {
      const r = await chiama('POST', `${t}/ricette`, responsabile, corpo);
      expect(r.statusCode, r.body).toBe(201);
      return r.json<{ id: string; tipo: string; resaPercentuale: number | null }>();
    };
    const componi = (id: string, righe: object[]) =>
      chiama('PUT', `${t}/ricette/${id}/composizione`, responsabile, { righe });

    // Valori di fantasia per la prova: nessun valore precaricato dal software.
    const crema = await ricetta({ nome: 'Crema', tipo: 'semilavorato', resaPercentuale: 90 });
    expect(crema).toMatchObject({ tipo: 'semilavorato', resaPercentuale: 90 });
    const frolla = await ricetta({ nome: 'Frolla', tipo: 'semilavorato' });
    const torta = await ricetta({ nome: 'Torta', pesoPorzioneG: 120, porzioniPerRicetta: 8 });
    expect(torta).toMatchObject({ tipo: 'prodotto', resaPercentuale: null });

    const r1 = await componi(crema.id, [
      { materiaPrimaId: latte, quantita: 1, unita: 'l' },
      { materiaPrimaId: uova, quantita: 4, unita: 'pz' },
    ]);
    expect(r1.statusCode, r1.body).toBe(200);
    // F-315: niente più `ingredienti` (uuid[]): le materie prime si leggono dalla composizione.
    expect(r1.json<Dettaglio>()).not.toHaveProperty('ingredienti');
    const r2 = await componi(frolla.id, [{ materiaPrimaId: farina, quantita: 500, unita: 'g' }]);
    expect(r2.statusCode, r2.body).toBe(200);
    const r3 = await componi(torta.id, [
      { sottoRicettaId: frolla.id, quantita: 400, unita: 'g' },
      { sottoRicettaId: crema.id, quantita: 0.5, unita: 'kg' },
      { materiaPrimaId: uova, quantita: 1, unita: 'pz' },
    ]);
    expect(r3.statusCode, r3.body).toBe(200);
    const dTorta = r3.json<Dettaglio>();
    expect(dTorta.composizione.map((c) => `${c.nome}:${String(c.quantita)}${c.unita}`)).toEqual([
      'Frolla:400g',
      'Crema:0.5kg',
      'Uova:1pz',
    ]);
    expect(
      (await chiama('GET', `${t}/ricette/${crema.id}`, responsabile)).json<Dettaglio>().usataIn,
    ).toEqual([{ id: torta.id, nome: 'Torta' }]);

    const albero = (await chiama('GET', `${t}/ricette/${torta.id}/albero`, responsabile)).json<{
      righe: { nome: string; livello: number }[];
    }>();
    expect(albero.righe.map((r) => `${String(r.livello)}:${r.nome}`)).toEqual([
      '1:Frolla',
      '2:Farina',
      '1:Crema',
      '2:Latte',
      '2:Uova',
      '1:Uova',
    ]);

    // Cicli: diretto (la crema dentro sé stessa) e indiretto (crema ⊃ torta ⊃ crema).
    expect(
      codiceErrore(
        await componi(crema.id, [{ sottoRicettaId: crema.id, quantita: 1, unita: 'g' }]),
      ),
    ).toBe('CICLO_RICETTA');
    const ciclo = await componi(crema.id, [{ sottoRicettaId: torta.id, quantita: 1, unita: 'g' }]);
    expect(codiceErrore(ciclo)).toBe('CICLO_RICETTA');
    expect(ciclo.json<{ errore: { messaggio: string } }>().errore.messaggio).toContain(
      'Crema → Torta → Crema',
    );
    // Ingredienti non validi, quantità nulla, semilavorato in uso non disattivabile.
    expect(
      codiceErrore(
        await componi(torta.id, [
          { materiaPrimaId: '00000000-0000-4000-8000-000000000000', quantita: 1, unita: 'g' },
        ]),
      ),
    ).toBe('INGREDIENTE_NON_VALIDO');
    expect(
      (await componi(torta.id, [{ materiaPrimaId: uova, quantita: 0, unita: 'g' }])).statusCode,
    ).toBe(400);
    expect(
      codiceErrore(
        await chiama('PATCH', `${t}/ricette/${crema.id}`, responsabile, { attiva: false }),
      ),
    ).toBe('RICETTA_IN_USO');

    // Solo le tre composizioni riuscite sono nell'audit (gli errori annullano la transazione).
    const [n] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'ricetta' and azione = 'modifica'`;
    expect(n?.n).toBe(3);
  });

  it('permessi: chi registra legge, solo config_registri scrive', async () => {
    const { t, s1, membro } = await azienda();
    const responsabile = await membro('responsabile_haccp', '*');
    const dipendente = await membro('dipendente', [s1]);
    const id = (await chiama('POST', `${t}/ricette`, responsabile, { nome: 'Sugo' })).json<{
      id: string;
    }>().id;
    expect((await chiama('GET', `${t}/ricette/${id}`, dipendente)).statusCode).toBe(200);
    expect((await chiama('GET', `${t}/ricette/${id}/albero`, dipendente)).statusCode).toBe(200);
    expect(
      (await chiama('PUT', `${t}/ricette/${id}/composizione`, dipendente, { righe: [] }))
        .statusCode,
    ).toBe(403);
    expect(
      (await chiama('PATCH', `${t}/ricette/${id}`, dipendente, { resaPercentuale: 80 })).statusCode,
    ).toBe(403);
  });

  it('F-412: nuova ricetta inviata più volte con lo stesso id ⇒ una sola, sempre 201', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const id = randomUUID();
    const invia = (nome = 'Tiramisù') =>
      chiama('POST', `${t}/ricette`, amministratore, { id, nome, tipo: 'prodotto' });
    const tre = await Promise.all([invia(), invia(), invia()]);
    expect(tre.map((r) => r.statusCode)).toEqual([201, 201, 201]);
    expect(new Set(tre.map((r) => r.json<{ id: string }>().id))).toEqual(new Set([id]));
    expect((await invia()).json()).toMatchObject({ id, nome: 'Tiramisù' });
    const [righe] = await admin<{ n: number }[]>`
      select count(*)::int as n from ricetta where tenant_id = ${tenantId}`;
    expect(righe?.n).toBe(1);
    const [voci] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log where entita_id = ${id} and azione = 'crea'`;
    expect(voci?.n).toBe(1);
    const altro = await invia('Panna cotta');
    expect(altro.statusCode).toBe(409);
    expect(codiceErrore(altro)).toBe('ID_GIA_USATO');
    expect(
      codiceErrore(await chiama('POST', `${t}/ricette`, amministratore, { nome: 'Tiramisù' })),
    ).toBe('NOME_DUPLICATO');
  });

  it('F-411: nome già usato anche con maiuscole o spazi diversi, in creazione e in modifica', async () => {
    const { t, amministratore } = await azienda();
    const crea = (nome: string) => chiama('POST', `${t}/ricette`, amministratore, { nome });
    const crostata = await crea('Crostata di noci');
    expect(crostata.statusCode, crostata.body).toBe(201);
    for (const nome of ['crostata di noci ', 'CROSTATA  DI NOCI', ' Crostata di Noci']) {
      const doppia = await crea(nome);
      expect(doppia.statusCode, nome).toBe(409);
      expect(codiceErrore(doppia)).toBe('NOME_DUPLICATO');
    }
    const sacher = (await crea('Sacher')).json<{ id: string }>().id;
    const rinomina = (id: string, nome: string) =>
      chiama('PATCH', `${t}/ricette/${id}`, amministratore, { nome });
    expect(codiceErrore(await rinomina(sacher, 'crostata DI noci'))).toBe('NOME_DUPLICATO');
    // Cambiare solo le maiuscole del proprio nome è permesso.
    expect((await rinomina(sacher, 'SACHER')).statusCode).toBe(200);
    // Anche una ricetta disattivata tiene il nome (come il vincolo sul nome identico).
    const id = crostata.json<{ id: string }>().id;
    await chiama('PATCH', `${t}/ricette/${id}`, amministratore, { attiva: false });
    expect(codiceErrore(await crea('CROSTATA DI NOCI'))).toBe('NOME_DUPLICATO');
    // Due invii insieme con nomi «uguali»: ne passa uno solo.
    const insieme = await Promise.all([crea('Torta della nonna'), crea('torta della NONNA')]);
    expect(insieme.map((r) => r.statusCode).sort()).toEqual([201, 409]);
  });

  it('isolamento: le ricette di un’altra azienda non si leggono né si usano', async () => {
    const a = await azienda();
    const b = await azienda();
    const respA = await a.membro('responsabile_haccp', '*');
    const respB = await b.membro('responsabile_haccp', '*');
    const ricettaB = (
      await chiama('POST', `${b.t}/ricette`, respB, { nome: 'Segreta', tipo: 'semilavorato' })
    ).json<{ id: string }>().id;
    const ricettaA = (await chiama('POST', `${a.t}/ricette`, respA, { nome: 'Mia' })).json<{
      id: string;
    }>().id;
    expect((await chiama('GET', `${a.t}/ricette/${ricettaB}`, respA)).statusCode).toBe(404);
    expect(
      codiceErrore(
        await chiama('PUT', `${a.t}/ricette/${ricettaA}/composizione`, respA, {
          righe: [{ sottoRicettaId: ricettaB, quantita: 1, unita: 'g' }],
        }),
      ),
    ).toBe('INGREDIENTE_NON_VALIDO');
  });

  it('salvataggi concorrenti incrociati (A usa B, B usa A): al massimo uno passa', async () => {
    const { t, membro } = await azienda();
    const resp = await membro('responsabile_haccp', '*');
    const crea = async (nome: string) =>
      (await chiama('POST', `${t}/ricette`, resp, { nome, tipo: 'semilavorato' })).json<{
        id: string;
      }>().id;
    for (let prova = 0; prova < 5; prova++) {
      const a = await crea(`A${String(prova)}`);
      const b = await crea(`B${String(prova)}`);
      const esiti = await Promise.all([
        chiama('PUT', `${t}/ricette/${a}/composizione`, resp, {
          righe: [{ sottoRicettaId: b, quantita: 1, unita: 'g' }],
        }),
        chiama('PUT', `${t}/ricette/${b}/composizione`, resp, {
          righe: [{ sottoRicettaId: a, quantita: 1, unita: 'g' }],
        }),
      ]);
      expect(esiti.filter((e) => e.statusCode === 200)).toHaveLength(1);
      const rifiutata = esiti.find((e) => e.statusCode !== 200);
      expect(rifiutata && codiceErrore(rifiutata)).toBe('CICLO_RICETTA');
    }
  });

  it('massimo di livelli di semilavorati', async () => {
    const { t, membro } = await azienda();
    const resp = await membro('responsabile_haccp', '*');
    const ids: string[] = [];
    for (let i = 0; i < 11; i++)
      ids.push(
        (
          await chiama('POST', `${t}/ricette`, resp, {
            nome: `L${String(i)}`,
            tipo: 'semilavorato',
          })
        ).json<{ id: string }>().id,
      );
    // L0 ⊃ L1 ⊃ … ⊃ L9: 10 livelli ammessi; L9 ⊃ L10 sarebbe l'undicesimo.
    for (let i = 0; i < 9; i++) {
      const r = await chiama('PUT', `${t}/ricette/${ids[i] ?? ''}/composizione`, resp, {
        righe: [{ sottoRicettaId: ids[i + 1], quantita: 1, unita: 'g' }],
      });
      expect(r.statusCode, r.body).toBe(200);
    }
    expect(
      codiceErrore(
        await chiama('PUT', `${t}/ricette/${ids[9] ?? ''}/composizione`, resp, {
          righe: [{ sottoRicettaId: ids[10], quantita: 1, unita: 'g' }],
        }),
      ),
    ).toBe('TROPPO_ANNIDATA');
  });
});
