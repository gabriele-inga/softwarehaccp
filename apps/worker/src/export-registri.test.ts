/** Dati del PDF dei registri (F-077) su PostgreSQL reale: correzioni insieme all'originale. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import { pdfRegistri } from '@haccp/pdf-templates';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiRegistri, testoValore } from './export-registri.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('dati del PDF dei registri', () => {
  it('periodo della sede, versioni della catena insieme, autore e segnalazioni', async () => {
    const tenantId = randomUUID();
    const sede = randomUUID();
    const altraSede = randomUUID();
    const utente = randomUUID();
    const modello = randomUUID();
    const punto = randomUUID();
    const puntoAltra = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'S'), (${altraSede}, ${tenantId}, 'S2')`;
    await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Ahmed')`;
    await admin`insert into modello_registro (id, tenant_id, tipo, nome) values (${modello}, ${tenantId}, 'temperatura', 'Temperature')`;
    await admin`insert into modello_registro_versione (tenant_id, modello_id, versione, campi)
      values (${tenantId}, ${modello}, 1, ${admin.json([
        {
          chiave: 'temperatura',
          etichetta: 'Temperatura',
          tipo: 'numero',
          unita: '°C',
          obbligatorio: true,
        },
      ])})`;
    await admin`insert into punto_controllo (id, tenant_id, sede_id, modello_id, nome)
      values (${punto}, ${tenantId}, ${sede}, ${modello}, 'Frigo carni'), (${puntoAltra}, ${tenantId}, ${altraSede}, ${modello}, 'Frigo altrove')`;
    const reg = async (o: {
      punto?: string;
      sedeId?: string;
      il: string;
      t: number;
      versione?: number;
      sostituisce?: string;
      motivo?: string;
      tardiva?: boolean;
    }) => {
      const id = randomUUID();
      const fuori = o.t > 4;
      await admin`insert into registrazione (id, tenant_id, sede_id, punto_controllo_id, modello_id, modello_versione,
          eseguita_il, eseguita_da, valori, esito, campi_fuori_limite, azione_correttiva, tardiva, versione, sostituisce_id, motivo_correzione)
        values (${id}, ${tenantId}, ${o.sedeId ?? sede}, ${o.punto ?? punto}, ${modello}, 1, ${o.il}, ${utente},
          ${admin.json({ temperatura: o.t })}, ${fuori ? 'non_conforme' : 'conforme'}, ${fuori ? ['temperatura'] : []},
          ${fuori ? 'Spostato' : null}, ${o.tardiva ?? false}, ${o.versione ?? 1}, ${o.sostituisce ?? null}, ${o.motivo ?? null})`;
      return id;
    };
    const originale = await reg({ il: '2026-10-01T06:00:00Z', t: 3 });
    await reg({
      il: '2026-10-01T06:00:00Z',
      t: 9,
      versione: 2,
      sostituisce: originale,
      motivo: 'Lettura sbagliata',
    });
    await reg({ il: '2026-10-02T21:30:00Z', t: 2, tardiva: true }); // 23:30 a Roma: nel periodo
    await reg({ il: '2026-10-02T22:30:00Z', t: 2 }); // 00:30 del 3/10 a Roma: fuori
    await reg({ il: '2026-10-01T06:00:00Z', t: 2, punto: puntoAltra, sedeId: altraSede });

    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiRegistri(tx, sede, '2026-10-01', '2026-10-02'),
    );
    expect(d.registri).toHaveLength(1);
    expect(d.registri[0]?.nome).toBe('Temperature');
    const p = d.registri[0]?.punti ?? [];
    expect(p.map((x) => x.nome)).toEqual(['Frigo carni']);
    const [catena, singola] = p[0]?.controlli ?? [];
    expect(catena?.map((v) => [v.versione, v.corrente, v.esito])).toEqual([
      [1, false, 'conforme'],
      [2, true, 'non_conforme'],
    ]);
    expect(catena?.[1]).toMatchObject({
      autore: 'Ahmed',
      motivoCorrezione: 'Lettura sbagliata',
      azioneCorrettiva: 'Spostato',
      valori: [{ etichetta: 'Temperatura', valore: '9 °C', fuoriLimite: true }],
    });
    expect(singola).toHaveLength(1);
    expect(singola?.[0]?.tardiva).toBe(true);
    const html = pdfRegistri({ azienda: 'T' }, d, new Date()).html;
    expect(html).toContain('Versione 1 (sostituita)');
    expect(html).not.toContain('Frigo altrove');
  });

  it('F-173: pulizie e sanificazioni del piano per addetto, solo della sede e del periodo', async () => {
    const tenantId = randomUUID();
    const sede = randomUUID();
    const altraSede = randomUUID();
    const cucina = randomUUID();
    const ahmed = randomUUID();
    const giulia = randomUUID();
    const modello = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'S'), (${altraSede}, ${tenantId}, 'S2')`;
    await admin`insert into locale (id, tenant_id, sede_id, nome) values (${cucina}, ${tenantId}, ${sede}, 'Cucina')`;
    await admin`insert into utente (id, email, nome, cognome) values
      (${ahmed}, ${`${ahmed}@esempio.test`}, 'Ahmed', 'Karim'),
      (${giulia}, ${`${giulia}@esempio.test`}, 'Giulia', null)`;
    await admin`insert into modello_registro (id, tenant_id, tipo, nome) values (${modello}, ${tenantId}, 'pulizia', 'Pulizia')`;
    await admin`insert into modello_registro_versione (tenant_id, modello_id, versione, campi)
      values (${tenantId}, ${modello}, 1, ${admin.json([
        { chiave: 'eseguita', etichetta: 'Eseguita', tipo: 'si_no', obbligatorio: true },
      ])})`;
    const voce = async (sedeId: string, superficie: string, attivita: string) => {
      const punto = randomUUID();
      await admin`insert into punto_controllo (id, tenant_id, sede_id, modello_id, nome, locale_id)
        values (${punto}, ${tenantId}, ${sedeId}, ${modello}, ${superficie}, ${sedeId === sede ? cucina : null})`;
      await admin`insert into voce_piano_pulizie (tenant_id, sede_id, locale_id, attivita, superficie, punto_controllo_id)
        values (${tenantId}, ${sedeId}, ${sedeId === sede ? cucina : null}, ${attivita}, ${superficie}, ${punto})`;
      return punto;
    };
    const piano = await voce(sede, 'Piano di lavoro', 'pulizia');
    const taglieri = await voce(sede, 'Taglieri', 'sanificazione');
    const banco = await voce(altraSede, 'Banco bar', 'pulizia');
    const reg = async (sedeId: string, punto: string, il: string, chi: string, tardiva = false) => {
      await admin`insert into registrazione (id, tenant_id, sede_id, punto_controllo_id, modello_id, modello_versione,
          eseguita_il, eseguita_da, valori, esito, tardiva, motivo_ritardo)
        values (${randomUUID()}, ${tenantId}, ${sedeId}, ${punto}, ${modello}, 1, ${il}, ${chi},
          ${admin.json({ eseguita: true })}, 'conforme', ${tardiva}, ${tardiva ? 'Rete assente' : null})`;
    };
    await reg(sede, piano, '2026-10-02T18:00:00Z', giulia);
    await reg(sede, piano, '2026-10-01T18:00:00Z', ahmed, true);
    await reg(sede, taglieri, '2026-10-01T19:00:00Z', ahmed);
    await reg(sede, piano, '2026-10-05T18:00:00Z', ahmed); // fuori periodo
    await reg(altraSede, banco, '2026-10-01T18:00:00Z', ahmed); // altra sede

    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiRegistri(tx, sede, '2026-10-01', '2026-10-02'),
    );
    expect(d.pulizie?.map((g) => [g.addetto, g.esecuzioni.map((e) => e.superficie)])).toEqual([
      ['Ahmed Karim', ['Piano di lavoro', 'Taglieri']],
      ['Giulia', ['Piano di lavoro']],
    ]);
    expect(d.pulizie?.[0]?.esecuzioni[0]).toMatchObject({
      attivita: 'pulizia',
      locale: 'Cucina',
      tardiva: true,
      motivoRitardo: 'Rete assente',
      corretta: false,
    });
    expect(d.pulizie?.[0]?.esecuzioni[1]?.attivita).toBe('sanificazione');
    const html = pdfRegistri({ azienda: 'T' }, d, new Date()).html;
    expect(html).toContain('Pulizie e sanificazioni per addetto');
    expect(html).toContain('Inserita in ritardo: Rete assente');
    expect(html).not.toContain('Banco bar');
  });

  it('valori leggibili per tipo di campo', () => {
    const base = { chiave: 'x', etichetta: 'X', obbligatorio: false };
    expect(testoValore({ ...base, tipo: 'numero', unita: '°C' }, 3.5)).toBe('3,5 °C');
    expect(testoValore({ ...base, tipo: 'si_no' }, false)).toBe('no');
    expect(testoValore({ ...base, tipo: 'durata', da: 'a', a: 'b' }, 95)).toBe('1 h 35 min');
    expect(testoValore({ ...base, tipo: 'data' }, '2026-10-02')).toBe('02/10/2026');
    expect(testoValore({ ...base, tipo: 'foto' }, ['a', 'b'])).toBe('2 foto nell’app');
    expect(testoValore({ ...base, tipo: 'testo' }, '')).toBeNull();
  });
});
