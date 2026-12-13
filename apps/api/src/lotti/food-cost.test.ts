/**
 * F-207: food cost dei prodotti (costo dalla scheda o dall'ultimo arrivo, semilavorati, parametri,
 * margine e prezzo consigliato), costo d'acquisto dei lotti ricevuti e costo effettivo del lotto
 * di produzione. Permessi (anagrafica; costo del lotto solo a chi la vede), audit, isolamento.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Voce {
  ricettaId: string;
  nome: string;
  unitaVendita: string;
  costoMaterieKg: number | null;
  costoUnita: number | null;
  margineRealePerc: number | null;
  prezzoConsigliato: number | null;
  sottoObiettivo: boolean;
  incompleto: boolean;
  mancanze: string[];
}

describe('food cost', () => {
  it('costi da scheda e ultimo arrivo, parametri, costo effettivo del lotto', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    // ESEMPIO – valori dimostrativi.
    const farina = randomUUID();
    const uova = randomUUID();
    const sale = randomUUID();
    await admin`insert into materia_prima (id, tenant_id, nome, unita) values
      (${farina}, ${tenantId}, 'Farina', 'kg'), (${uova}, ${tenantId}, 'Uova', 'pz'),
      (${sale}, ${tenantId}, 'Sale', 'kg')`;
    await admin`insert into materia_prima_scheda (tenant_id, materia_prima_id, costo_acquisto, costo_unita, peso_unitario_g) values
      (${tenantId}, ${farina}, 0.8, 'kg', null), (${tenantId}, ${uova}, 0.3, 'pz', 50)`;
    const pasta = randomUUID();
    const salata = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo, peso_porzione_g) values
      (${pasta}, ${tenantId}, 'Pasta fresca', 'prodotto', null),
      (${salata}, ${tenantId}, 'Pasta salata', 'prodotto', 250)`;
    await admin`insert into ricetta_ingrediente (tenant_id, ricetta_id, posizione, materia_prima_id, sotto_ricetta_id, quantita, unita) values
      (${tenantId}, ${pasta}, 1, ${farina}, null, 1, 'kg'),
      (${tenantId}, ${pasta}, 2, ${uova}, null, 4, 'pz'),
      (${tenantId}, ${salata}, 1, null, ${pasta}, 1, 'kg'),
      (${tenantId}, ${salata}, 2, ${sale}, null, 10, 'g')`;

    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', `${t}/food-cost`, dipendente)).statusCode).toBe(403);
    const elenco = async () =>
      (await chiama('GET', `${t}/food-cost`, amministratore)).json<{ prodotti: Voce[] }>().prodotti;
    const [primo, s] = await elenco();
    let p = primo;
    // Scheda: 0,80 + 4 × 0,30 = 2,00 € per 1,2 kg ⇒ 1,67 €/kg.
    expect(p).toMatchObject({ nome: 'Pasta fresca', costoMaterieKg: 1.67, incompleto: false });
    // Sale senza costo: incompleto, con la mancanza.
    expect(s).toMatchObject({ nome: 'Pasta salata', incompleto: true, mancanze: ['Sale'] });

    // Arrivo di farina a 0,50 €/kg: prevale sulla scheda (1,70 € / 1,2 kg = 1,42 €/kg).
    const lotto = randomUUID();
    await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, ricevuto_il, creato_da)
      values (${lotto}, ${tenantId}, ${s1}, ${farina}, 'FAR-1', 25, 'kg', now(), ${amministratore.id})`;
    expect(
      (
        await chiama('PUT', `${t}/sedi/${s2}/lotti/${lotto}/costo`, amministratore, {
          costoUnitario: 0.5,
          unita: 'kg',
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('PUT', `${t}/sedi/${s1}/lotti/${lotto}/costo`, dipendente, {
          costoUnitario: 0.5,
          unita: 'kg',
        })
      ).statusCode,
    ).toBe(204);
    [p] = await elenco();
    expect(p?.costoMaterieKg).toBe(1.42);
    const giacenza = async (u: typeof dipendente) =>
      (await chiama('GET', `${t}/sedi/${s1}/lotti?giacenza=true`, u)).json<{
        lotti: { codice: string; costo: unknown }[];
      }>().lotti;
    // F-211: chi registra i ricevimenti scrive il costo ma non lo rilegge (serve `food_cost`).
    expect((await giacenza(dipendente)).find((l) => l.codice === 'FAR-1')?.costo).toBeNull();
    expect((await giacenza(amministratore)).find((l) => l.codice === 'FAR-1')?.costo).toEqual({
      costoUnitario: 0.5,
      unita: 'kg',
    });

    // Parametri: il dipendente no; margine obiettivo 60%, IVA 10%, prezzo 3,30 €/kg.
    const parametri = {
      manodoperaKg: 1,
      energiaKg: null,
      speseGeneraliPerc: null,
      imballoPezzo: null,
      etichettaPezzo: null,
      margineObiettivoPerc: 60,
      ivaPerc: 10,
      prezzoAttuale: 3.3,
    };
    expect((await chiama('PUT', `${t}/food-cost/${pasta}`, dipendente, parametri)).statusCode).toBe(
      403,
    );
    expect(
      (
        await chiama('PUT', `${t}/food-cost/${pasta}`, amministratore, {
          ...parametri,
          margineObiettivoPerc: 100,
        })
      ).statusCode,
    ).toBe(400);
    const salvato = await chiama('PUT', `${t}/food-cost/${pasta}`, amministratore, parametri);
    expect(salvato.statusCode).toBe(200);
    // Costo 1,4166… + 1 = 2,42 €/kg; netto 3,00 €: margine 19,4%, sotto il 60%.
    expect(salvato.json<Voce>()).toMatchObject({
      unitaVendita: 'kg',
      costoUnita: 2.42,
      margineRealePerc: 19.4,
      prezzoConsigliato: 6.65,
      sottoObiettivo: true,
    });
    const [voceAudit] = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'food_cost_prodotto' and entita_id = ${pasta}`;
    expect(voceAudit?.azione).toBe('crea');

    // Costo effettivo del lotto di produzione: 2 kg di farina a 0,50 € per 4 kg prodotti.
    const prodotto = await chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
      ricettaId: pasta,
      prodottoIl: '2026-12-12',
      quantita: 4,
      unita: 'kg',
      codice: `PF-${randomUUID().slice(0, 6)}`,
      stato: 'aperto',
      consumi: [{ lottoId: lotto, quantita: 2 }],
    });
    const lp = prodotto.json<{ id: string }>().id;
    const dettaglio = (who: typeof amministratore) =>
      chiama('GET', `${t}/sedi/${s1}/lotti-produzione/${lp}`, who);
    expect(
      (await dettaglio(amministratore)).json<{ costoEffettivo: number }>().costoEffettivo,
    ).toBe(0.25);
    // Il dipendente (senza anagrafica in lettura) non vede il costo.
    const perDipendente = await dettaglio(dipendente);
    expect(perDipendente.statusCode).toBe(200);
    expect(perDipendente.json<Record<string, unknown>>()['costoEffettivo']).toBeUndefined();

    // Altro tenant: il prodotto non esiste.
    const altra = await azienda();
    expect(
      (await chiama('PUT', `${altra.t}/food-cost/${pasta}`, altra.amministratore, parametri))
        .statusCode,
    ).toBe(404);
  });
});
