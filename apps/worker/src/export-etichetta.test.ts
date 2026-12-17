/** Etichetta di prodotto (F-304) su PostgreSQL reale: dati del PDF dai dati salvati. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { FORMATI_ETICHETTA_PDF } from '@haccp/pdf-templates';
import { MISURE_FORMATO_ETICHETTA } from '@haccp/shared';
import { datiEtichetta, documentoEtichetta } from './export-etichetta.js';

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
    expect(d.mancanze).toEqual([
      'quantità netta',
      'sede dello stabilimento di produzione o confezionamento (D.Lgs. 145/2017), se non coincide con l’operatore',
    ]);
    // F-335: stabilimento e marchio salvati arrivano al PDF.
    await admin`update etichetta_prodotto set stabilimento = 'Via dei Mulini 2, Verona',
      marchio_paese = 'IT', marchio_numero = 'X 0000' where ricetta_id = ${biscotti}`;
    const conStabilimento = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiEtichetta(tx, { ricettaId: biscotti, lotto: null, dataProduzione: null }),
    );
    expect(conStabilimento).toMatchObject({
      stabilimento: 'Via dei Mulini 2, Verona',
      marchio: { paese: 'IT', numero: 'X 0000' },
      mancanze: ['quantità netta'],
    });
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
    expect(conLayout.layout?.ordine).toHaveLength(16);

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

  it('F-337: per la Svizzera paese, contaminazioni dopo gli ingredienti; per il Regno Unito importatore', async () => {
    const tenantId = randomUUID();
    const pane = randomUUID();
    const farina = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Forno')`;
    await admin`insert into materia_prima (id, tenant_id, nome) values (${farina}, ${tenantId}, 'Farina di frumento')`;
    await admin`insert into materia_prima_scheda (tenant_id, materia_prima_id, allergeni, tracce)
      values (${tenantId}, ${farina}, ${['glutine']}, ${[]})`;
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${pane}, ${tenantId}, 'Pane', 'prodotto')`;
    await admin`insert into ricetta_ingrediente (tenant_id, ricetta_id, posizione, materia_prima_id, quantita, unita)
      values (${tenantId}, ${pane}, 0, ${farina}, 500, 'g')`;
    await admin`insert into etichetta_prodotto (tenant_id, ricetta_id, denominazione, operatore, mostra_nutrizione,
        importatore_uk, paese_produzione, origine_ingredienti, contaminazioni)
      values (${tenantId}, ${pane}, 'Pane', 'Forno Esempio', false,
        'Esempio Ltd, London', 'IT', 'farina: Germania', ${['soia']})`;
    await admin`insert into layout_etichetta (tenant_id, ordine, scala)
      values (${tenantId}, ${['tracce', 'lotto', 'denominazione', 'ingredienti']}, 100)`;
    const per = (mercato: 'ue' | 'uk' | 'ch', lingua: 'it' | 'en') =>
      withTenant(conn.db, contestoSistema(tenantId), (tx) =>
        datiEtichetta(tx, { ricettaId: pane, lotto: 'P1', dataProduzione: null, mercato, lingua }),
      );
    const ch = await per('ch', 'it');
    expect(ch).toMatchObject({
      mercato: 'ch',
      produzione: { voce: 'Paese di produzione:', testo: 'Italia' },
      origineIngredienti: { voce: 'Origine degli ingredienti:', testo: 'farina: Germania' },
      importatore: null,
    });
    expect(ch.tracce).toContain('soia');
    expect(ch.layout?.ordine.slice(0, 5)).toEqual([
      'lotto',
      'denominazione',
      'ingredienti',
      'contiene',
      'tracce',
    ]);
    const uk = await per('uk', 'en');
    expect(uk).toMatchObject({
      importatore: { voce: 'Imported by:', testo: 'Esempio Ltd, London' },
      produzione: null,
      tracce: null,
    });
    const ue = await per('ue', 'it');
    expect(ue).toMatchObject({ importatore: null, produzione: null, tracce: null });
    expect(ue.layout?.ordine[0]).toBe('tracce');
  });

  it('F-307: copie sul foglio del registro; misure dei formati uguali nei modelli PDF', async () => {
    for (const [formato, m] of Object.entries(MISURE_FORMATO_ETICHETTA)) {
      const pdf = FORMATI_ETICHETTA_PDF[formato as keyof typeof FORMATI_ETICHETTA_PDF];
      expect([pdf.larghezza, pdf.altezza], formato).toEqual([m.larghezzaMm, m.altezzaMm]);
    }
    const tenantId = randomUUID();
    const pane = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Forno')`;
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${pane}, ${tenantId}, 'Pane', 'prodotto')`;
    const base = { ricettaId: pane, lotto: 'P1', dataProduzione: null, formato: 'minima' as const };
    const foglio = {
      id: randomUUID(),
      nome: 'Rotolo',
      tipo: 'rotolo' as const,
      paginaLarghezzaMm: 62,
      paginaAltezzaMm: 30,
      etichettaLarghezzaMm: 62,
      etichettaAltezzaMm: 30,
      colonne: 1,
      righe: 1,
      margineAltoMm: 0,
      margineSinistroMm: 0,
      spazioColonneMm: 0,
      spazioRigheMm: 0,
      copie: 3,
      salta: 0,
    };
    const [singola, rotolo] = await withTenant(conn.db, contestoSistema(tenantId), async (tx) => [
      await documentoEtichetta(tx, base, { azienda: 'Forno' }, new Date()),
      await documentoEtichetta(tx, { ...base, foglio }, { azienda: 'Forno' }, new Date()),
    ]);
    expect(singola.senzaIntestazione).toBeUndefined();
    expect(singola.html).toContain('Calcolo automatico, da verificare');
    expect(rotolo.senzaIntestazione).toBe(true);
    expect(rotolo.html).toContain('@page { size: 62mm 30mm; margin: 0; }');
    // Rotolo: una etichetta per pagina.
    expect(rotolo.html.match(/<section class="pagina">/g)).toHaveLength(3);
    expect(rotolo.html.match(/class="posto"/g)).toHaveLength(3);
  });
});
