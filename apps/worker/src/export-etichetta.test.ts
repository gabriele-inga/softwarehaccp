/** Etichetta di prodotto (F-304) su PostgreSQL reale: dati del PDF dai dati salvati. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiEtichetta } from './export-etichetta.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;

beforeAll(() => {
  conn = creaDb(url, { max: 2 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('etichetta di prodotto', () => {
  it('compone ingredienti, data e lotto; descrive le mancanze in italiano', async () => {
    const tenantId = randomUUID();
    const farina = randomUUID();
    const burro = randomUUID();
    const biscotti = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Forno')`;
    await admin`insert into materia_prima (id, tenant_id, nome) values
      (${farina}, ${tenantId}, 'Farina di frumento'), (${burro}, ${tenantId}, 'Burro')`;
    await admin`insert into materia_prima_scheda (tenant_id, materia_prima_id, allergeni, tracce)
      values (${tenantId}, ${farina}, ${['glutine']}, ${[]}), (${tenantId}, ${burro}, ${['latte']}, ${[]})`;
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${biscotti}, ${tenantId}, 'Biscotti', 'prodotto')`;
    await admin`insert into ricetta_ingrediente (tenant_id, ricetta_id, posizione, materia_prima_id, quantita, unita)
      values (${tenantId}, ${biscotti}, 0, ${burro}, 300, 'g'), (${tenantId}, ${biscotti}, 1, ${farina}, 500, 'g')`;
    await admin`insert into etichetta_prodotto (tenant_id, ricetta_id, denominazione, tipo_data, giorni_durata, operatore, mostra_nutrizione)
      values (${tenantId}, ${biscotti}, 'Biscotti al burro', 'tmc', 30, 'Forno Esempio', false)`;
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiEtichetta(tx, { ricettaId: biscotti, lotto: 'B1', dataProduzione: '2026-12-10' }),
    );
    expect(d.denominazione).toBe('Biscotti al burro');
    expect(d.ingredienti).toEqual([
      { testo: 'Farina di ', evidenza: false },
      { testo: 'frumento', evidenza: true },
      { testo: ', Burro (', evidenza: false },
      { testo: 'latte', evidenza: true },
      { testo: ')', evidenza: false },
    ]);
    expect(d.data).toEqual({
      dicitura: 'Da consumarsi preferibilmente entro il',
      valore: '09/01/2027',
    });
    expect(d.lotto).toBe('L B1');
    expect(d.nutrizione).toBeNull();
    expect(d.mancanze).toEqual(['quantità netta']);
    // F-308: senza impaginazione salvata, quella standard.
    expect(d.layout).toMatchObject({ scala: 100 });
    expect(d.layout?.ordine[0]).toBe('denominazione');
    await admin`insert into layout_etichetta (tenant_id, ordine, scala)
      values (${tenantId}, ${['lotto', 'denominazione']}, 125)`;
    const conLayout = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiEtichetta(tx, { ricettaId: biscotti, lotto: 'B1', dataProduzione: '2026-12-10' }),
    );
    expect(conLayout.layout?.scala).toBe(125);
    expect(conLayout.layout?.ordine.slice(0, 3)).toEqual(['lotto', 'denominazione', 'ingredienti']);
    expect(conLayout.layout?.ordine).toHaveLength(14);

    // F-305: peso variabile con peso e prezzo alla stampa.
    const pv = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiEtichetta(tx, {
        ricettaId: biscotti,
        lotto: 'B1',
        dataProduzione: '2026-12-10',
        formato: 'peso_variabile',
        pesoNettoG: 250,
        prezzoKg: 20,
      }),
    );
    expect(pv).toMatchObject({
      formato: 'peso_variabile',
      quantitaNetta: '250 g',
      prezzo: { perKg: '€ 20,00/kg', totale: '€ 5,00' },
      mancanze: [],
    });

    // F-306: GS1-128 con TMC (AI 15), peso (3103) e lotto.
    await admin`update etichetta_prodotto set gtin = '9520123456788' where ricetta_id = ${biscotti}`;
    const gs1 = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiEtichetta(tx, {
        ricettaId: biscotti,
        lotto: 'B1',
        dataProduzione: '2026-12-10',
        formato: 'peso_variabile',
        pesoNettoG: 250,
        prezzoKg: 20,
        codice: 'gs1_128',
      }),
    );
    expect(gs1.codice?.valore).toBe('(01)09520123456788(15)270109(3103)000250(10)B1');

    // F-311: in francese con le traduzioni dell'azienda; il burro senza traduzione si segnala.
    await admin`insert into traduzione_etichetta (tenant_id, lingua, ricetta_id, nome)
      values (${tenantId}, 'fr', ${biscotti}, 'Biscuits au beurre')`;
    await admin`insert into traduzione_etichetta (tenant_id, lingua, materia_prima_id, nome)
      values (${tenantId}, 'fr', ${farina}, 'Farine de blé')`;
    const fr = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiEtichetta(tx, {
        ricettaId: biscotti,
        lotto: 'B1',
        dataProduzione: '2026-12-10',
        lingua: 'fr',
      }),
    );
    expect(fr.lingua).toBe('fr');
    expect(fr.denominazione).toBe('Biscuits au beurre');
    expect(fr.intestazioni?.ingredienti).toBe('Ingrédients :');
    expect(fr.data?.dicitura).toBe('À consommer de préférence avant le');
    expect(fr.ingredienti[0]).toEqual({ testo: 'Farine de ', evidenza: false });
    expect(fr.mancanze).toContain(
      'traduzioni mancanti (denominazione, ingredienti, conservazione, istruzioni o origine): resta il testo italiano',
    );
  });
});
