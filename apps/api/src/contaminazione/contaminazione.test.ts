/**
 * Matrice della contaminazione crociata (F-321): righe di sede, pulizia richiesta per gli
 * allergeni con attrezzature condivise, voce del piano pulizie della stessa sede, audit,
 * permessi di sede, isolamento, PDF.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Riga {
  id: string;
  tipo: string;
  allergeni: string[];
  misure: string[];
  vocePulizia: { id: string; superficie: string } | null;
  attiva: boolean;
  responsabile: string | null;
}

const base = {
  sorgente: 'Farina',
  destinazione: 'Preparazioni senza glutine',
  tipo: 'allergene',
  allergeni: ['glutine'],
  categoriaPericolo: 'allergene',
};

describe('contaminazione crociata (F-321)', () => {
  it('crea, collega la pulizia della sede, modifica, disattiva, audit e PDF', async () => {
    const { t, tenantId, s1, s2, amministratore } = await azienda();
    const voce = (
      await chiama('POST', `${t}/sedi/${s1}/piano-pulizie`, amministratore, {
        superficie: 'Tagliere',
      })
    ).json<{ id: string }>().id;
    const voceS2 = (
      await chiama('POST', `${t}/sedi/${s2}/piano-pulizie`, amministratore, {
        superficie: 'Banco',
      })
    ).json<{ id: string }>().id;
    const url = `${t}/sedi/${s1}/contaminazioni`;

    // Allergene con attrezzature condivise: serve la pulizia (Reg. 852/2004 All. II cap. IX p. 9).
    const senza = await chiama('POST', url, amministratore, {
      ...base,
      misure: ['separazione_temporale'],
    });
    expect(senza.statusCode).toBe(400);
    expect(senza.body).toContain('residui visibili');

    const r = await chiama('POST', url, amministratore, {
      ...base,
      misure: ['separazione_temporale', 'pulizia'],
      descrizioneMisure: ' Prima le preparazioni senza glutine ',
      responsabile: 'Capo cuoco',
      vocePuliziaId: voce,
    });
    expect(r.statusCode, r.body).toBe(201);
    const riga = r.json<Riga>();
    expect(riga).toMatchObject({
      allergeni: ['glutine'],
      vocePulizia: { id: voce, superficie: 'Tagliere' },
      attiva: true,
    });
    // La voce del piano pulizie deve essere della stessa sede.
    expect(
      codiceErrore(
        await chiama('POST', url, amministratore, {
          ...base,
          misure: ['pulizia'],
          vocePuliziaId: voceS2,
        }),
      ),
    ).toBe('VALIDAZIONE');
    // Crudo → cotto: gli allergeni non si salvano.
    const crudo = await chiama('POST', url, amministratore, {
      sorgente: 'Carne cruda',
      destinazione: 'Verdure cotte',
      tipo: 'crudo_cotto',
      allergeni: ['uova'],
      categoriaPericolo: 'biologico',
      misure: ['utensili_dedicati'],
    });
    expect(crudo.json<Riga>().allergeni).toEqual([]);

    // Togliere la pulizia restando allergene condiviso: rifiutato.
    expect(
      (
        await chiama('PATCH', `${url}/${riga.id}`, amministratore, {
          misure: ['separazione_temporale'],
        })
      ).statusCode,
    ).toBe(400);
    const mod = await chiama('PATCH', `${url}/${riga.id}`, amministratore, {
      misure: ['contenitori_dedicati'],
      vocePuliziaId: null,
      attiva: false,
    });
    expect(mod.statusCode, mod.body).toBe(200);
    expect(mod.json<Riga>()).toMatchObject({ vocePulizia: null, attiva: false });

    const elenco = (await chiama('GET', url, amministratore)).json<{ righe: Riga[] }>();
    expect(elenco.righe.map((x) => x.tipo)).toEqual(['allergene', 'crudo_cotto']);
    expect(
      (await chiama('GET', `${t}/sedi/${s2}/contaminazioni`, amministratore)).json<{
        righe: unknown[];
      }>().righe,
    ).toEqual([]);

    const azioni = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'contaminazione_crociata' order by id`;
    expect(azioni.map((a) => a.azione)).toEqual(['crea', 'crea', 'modifica']);

    const pdf = await chiama('POST', `${t}/export`, amministratore, {
      tipo: 'contaminazione_crociata',
      sedeId: s1,
    });
    expect(pdf.statusCode, pdf.body).toBe(202);
    expect(
      (await chiama('POST', `${t}/export`, amministratore, { tipo: 'contaminazione_crociata' }))
        .statusCode,
    ).toBe(400);
  });

  it('permessi di sede e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const rigaB = (
      await chiama('POST', `${b.t}/sedi/${b.s1}/contaminazioni`, b.amministratore, {
        ...base,
        misure: ['pulizia'],
      })
    ).json<{ id: string }>().id;
    expect(
      (await chiama('GET', `${a.t}/sedi/${b.s1}/contaminazioni`, a.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('PATCH', `${a.t}/sedi/${a.s1}/contaminazioni/${rigaB}`, a.amministratore, {
          attiva: false,
        })
      ).statusCode,
    ).toBe(404);

    const dipendente = await a.membro('dipendente', [a.s1]);
    expect(
      (
        await chiama('POST', `${a.t}/sedi/${a.s1}/contaminazioni`, dipendente, {
          ...base,
          misure: ['pulizia'],
        })
      ).statusCode,
    ).toBe(403);
    // Un responsabile della sola sede 1 non vede la sede 2 (404: la sede è fuori ambito).
    const resp = await a.membro('responsabile_haccp', [a.s1]);
    expect(
      (
        await chiama('POST', `${a.t}/sedi/${a.s1}/contaminazioni`, resp, {
          ...base,
          misure: ['pulizia'],
        })
      ).statusCode,
    ).toBe(201);
    expect((await chiama('GET', `${a.t}/sedi/${a.s2}/contaminazioni`, resp)).statusCode).toBe(404);
  });
  it("F-323: prodotto di pulizia della riga, solo attivo e dell'azienda, nel PDF e nell'audit", async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const altra = await azienda();
    const prodotto = (nome: string, a = { t, amministratore }) =>
      chiama('POST', `${a.t}/prodotti-pulizia`, a.amministratore, {
        nome,
        tipo: 'detergente_sanificante',
        dosaggio: '20 ml per litro', // ESEMPIO – valore dimostrativo
        tempoContattoMinuti: 5, // ESEMPIO – valore dimostrativo
        risciacquo: true,
      }).then((r) => r.json<{ id: string }>().id);
    const p1 = await prodotto('Sanificante A');
    const p2 = await prodotto('Sanificante B');
    const pAltra = await prodotto("Di un'altra azienda", altra);
    const url = `${t}/sedi/${s1}/contaminazioni`;

    const r = await chiama('POST', url, amministratore, {
      ...base,
      misure: ['pulizia'],
      prodottoPuliziaId: p1,
    });
    expect(r.statusCode, r.body).toBe(201);
    const riga = r.json<Riga & { prodottoPulizia: unknown }>();
    expect(riga.prodottoPulizia).toEqual({
      id: p1,
      nome: 'Sanificante A',
      dosaggio: '20 ml per litro',
      tempoContattoMinuti: 5,
      risciacquo: true,
      attivo: true,
    });
    // Prodotto di un'altra azienda: non si vede (RLS), quindi non valido.
    expect(
      codiceErrore(
        await chiama('POST', url, amministratore, {
          ...base,
          misure: ['pulizia'],
          prodottoPuliziaId: pAltra,
        }),
      ),
    ).toBe('VALIDAZIONE');

    // Disattivato: resta sulla riga che lo usa, ma non si collega a una riga nuova o diversa.
    expect(
      (await chiama('PATCH', `${t}/prodotti-pulizia/${p1}`, amministratore, { attivo: false }))
        .statusCode,
    ).toBe(200);
    const stessa = await chiama('PATCH', `${url}/${riga.id}`, amministratore, {
      responsabile: 'Capo cuoco',
    });
    expect(stessa.statusCode, stessa.body).toBe(200);
    expect(stessa.json<{ prodottoPulizia: { attivo: boolean } }>().prodottoPulizia.attivo).toBe(
      false,
    );
    expect(
      codiceErrore(
        await chiama('POST', url, amministratore, {
          ...base,
          misure: ['pulizia'],
          prodottoPuliziaId: p1,
        }),
      ),
    ).toBe('VALIDAZIONE');
    const cambio = await chiama('PATCH', `${url}/${riga.id}`, amministratore, {
      prodottoPuliziaId: p2,
    });
    expect(cambio.json<{ prodottoPulizia: { id: string } }>().prodottoPulizia.id).toBe(p2);
    const tolto = await chiama('PATCH', `${url}/${riga.id}`, amministratore, {
      prodottoPuliziaId: null,
    });
    expect(tolto.json<{ prodottoPulizia: unknown }>().prodottoPulizia).toBeNull();

    const audit = await admin<{ dopo: { prodottoPuliziaId?: string | null } }[]>`
      select dopo from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'contaminazione_crociata' order by id`;
    expect(audit.map((a) => a.dopo.prodottoPuliziaId)).toEqual([p1, undefined, p2, null]); // l'audit tiene solo i campi cambiati
  });
});
