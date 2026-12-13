/**
 * F-208: statistiche della sede su un periodo (produzione, consumi con valore, fornitori, clienti,
 * scadenze, richiami, costi), CSV con audit; valori economici solo con l'anagrafica; isolamento
 * per sede e tenant.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Statistica {
  colonne: { chiave: string; etichetta: string; formato: string }[];
  righe: Record<string, string | number | null>[];
  totali: Record<string, string | number | null> | null;
  valoriIncompleti: boolean;
}

const PERIODO = 'dal=2026-12-01&al=2026-12-31';

describe('statistiche', () => {
  it('produzione, consumi, fornitori, clienti, scadenze, costi; permessi e CSV', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const materia = randomUUID();
    await admin`insert into materia_prima (id, tenant_id, nome, unita) values (${materia}, ${tenantId}, 'Pomodoro', 'kg')`;
    const fornitore = randomUUID();
    await admin`insert into fornitore (id, tenant_id, ragione_sociale) values (${fornitore}, ${tenantId}, 'Orto Srl')`;
    const lottoMp = async (sedeId: string, codice: string, scadenza: string) => {
      const id = randomUUID();
      await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, scadenza, fornitore_id, ricevuto_il, creato_da)
        values (${id}, ${tenantId}, ${sedeId}, ${materia}, ${codice}, 100, 'kg', ${scadenza}, ${fornitore}, '2026-12-10T10:00:00Z', ${amministratore.id})`;
      return id;
    };
    const pomodoro = await lottoMp(s1, 'POM-1', '2026-12-20');
    await lottoMp(s1, 'POM-2', '2027-02-01');
    await lottoMp(s2, 'POM-S2', '2026-12-20');
    // ESEMPIO – valore dimostrativo: 0,50 €/kg.
    await admin`insert into lotto_costo (tenant_id, sede_id, lotto_id, costo_unitario, unita)
      values (${tenantId}, ${s1}, ${pomodoro}, 0.5, 'kg')`;
    const sugo = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${sugo}, ${tenantId}, 'Sugo', 'prodotto')`;
    const prodotto = await chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
      ricettaId: sugo,
      prodottoIl: '2026-12-12',
      quantita: 20,
      unita: 'kg',
      scadenza: '2026-12-22',
      codice: `SUGO-${randomUUID().slice(0, 6)}`,
      stato: 'rilasciato',
      consumi: [{ lottoId: pomodoro, quantita: 30 }],
    });
    expect(prodotto.statusCode).toBe(201);
    const lp = prodotto.json<{ id: string; codice: string }>();
    const cliente = (
      await chiama('POST', `${t}/clienti-spedizioni`, amministratore, {
        ragioneSociale: 'Bar Centrale',
      })
    ).json<{ id: string }>().id;
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/spedizioni`, amministratore, {
          clienteId: cliente,
          speditaIl: '2026-12-13',
          righe: [{ lottoProduzioneId: lp.id, quantita: 4 }],
        })
      ).statusCode,
    ).toBe(201);

    const leggi = async (tipo: string, chi = amministratore, sede = s1) => {
      const r = await chiama('GET', `${t}/sedi/${sede}/statistiche?tipo=${tipo}&${PERIODO}`, chi);
      expect(r.statusCode).toBe(200);
      return r.json<Statistica>();
    };

    const produzione = await leggi('produzione');
    expect(produzione.righe).toEqual([
      { prodotto: 'Sugo', lotti: 1, quantita: 20, unita: 'kg', bloccati: 0 },
    ]);
    expect(produzione.totali).toMatchObject({ lotti: 1, bloccati: 0 });

    // 30 kg a 0,50 €/kg.
    const consumi = await leggi('consumi');
    expect(consumi.righe).toEqual([
      { materia: 'Pomodoro', lotti: 1, quantita: 30, unita: 'kg', valore: 15 },
    ]);
    expect(consumi.valoriIncompleti).toBe(false);

    // Due lotti ricevuti nella sede 1 (POM-S2 è dell'altra sede); uno solo con il costo.
    const fornitori = await leggi('fornitori');
    expect(fornitori.righe).toEqual([
      { fornitore: 'Orto Srl', consegne: 0, lotti: 2, respinti: 0, nc: 0, acquistato: 50 },
    ]);
    expect(fornitori.valoriIncompleti).toBe(true);

    const clienti = await leggi('clienti');
    expect(clienti.righe).toEqual([
      { cliente: 'Bar Centrale', spedizioni: 1, lotti: 1, quantita: 4, unita: 'kg' },
    ]);

    // Giacenza: pomodoro 100 − 30; sugo 20 − 4. POM-2 scade dopo il periodo.
    const scadenze = await leggi('scadenze');
    expect(scadenze.righe).toEqual([
      {
        scadenza: '2026-12-20',
        tipo: 'Materia prima',
        codice: 'POM-1',
        nome: 'Pomodoro',
        residuo: 70,
        unita: 'kg',
      },
      {
        scadenza: '2026-12-22',
        tipo: 'Prodotto',
        codice: lp.codice,
        nome: 'Sugo',
        residuo: 16,
        unita: 'kg',
      },
    ]);

    // 15 € per 20 kg.
    const costi = await leggi('costi');
    expect(costi.righe).toEqual([
      {
        prodottoIl: '2026-12-12',
        codice: lp.codice,
        prodotto: 'Sugo',
        quantita: 20,
        unita: 'kg',
        costoUnitario: 0.75,
        costoTotale: 15,
      },
    ]);

    const richiami = await leggi('richiami');
    expect(richiami.righe).toEqual([]);
    expect(richiami.totali).toBeNull();

    // Il dipendente vede le statistiche della sua sede senza i valori economici.
    const dipendente = await membro('dipendente', [s1]);
    const perDipendente = await leggi('consumi', dipendente);
    expect(perDipendente.colonne.map((c) => c.chiave)).not.toContain('valore');
    expect(perDipendente.righe[0]).not.toHaveProperty('valore');
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/statistiche?tipo=costi&${PERIODO}`, dipendente))
        .statusCode,
    ).toBe(403);
    expect(
      [403, 404].includes(
        (await chiama('GET', `${t}/sedi/${s2}/statistiche?tipo=produzione&${PERIODO}`, dipendente))
          .statusCode,
      ),
    ).toBe(true);
    // Periodo rovesciato o più lungo di un anno.
    for (const q of ['dal=2026-12-31&al=2026-12-01', 'dal=2025-01-01&al=2026-12-31']) {
      expect(
        (await chiama('GET', `${t}/sedi/${s1}/statistiche?tipo=produzione&${q}`, amministratore))
          .statusCode,
      ).toBe(400);
    }

    // CSV con la riga dei totali e la voce di audit.
    const file = await chiama(
      'GET',
      `${t}/sedi/${s1}/statistiche.csv?tipo=consumi&${PERIODO}`,
      amministratore,
    );
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toContain('text/csv');
    const righe = file.body
      .replace(/^\uFEFF/, '')
      .trim()
      .split('\r\n');
    expect(righe).toEqual([
      'Materia prima;Lotti usati;Quantità consumata;Unità;Valore (€)',
      'Pomodoro;1;30;kg;15',
      'Totale;1;;;15',
    ]);
    const [voce] = await admin<{ dopo: { tipo: string } }[]>`
      select dopo from audit_log where tenant_id = ${tenantId} and entita_tipo = 'statistica'`;
    expect(voce?.dopo.tipo).toBe('consumi');

    // Altro tenant: nessun dato.
    const altra = await azienda();
    const vuota = await chiama(
      'GET',
      `${altra.t}/sedi/${altra.s1}/statistiche?tipo=fornitori&${PERIODO}`,
      altra.amministratore,
    );
    expect(vuota.json<Statistica>().righe).toEqual([]);
  });
});
