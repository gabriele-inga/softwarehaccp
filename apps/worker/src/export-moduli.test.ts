/** Moduli vuoti (F-165) su PostgreSQL reale: modelli di documento e fogli dei registri. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiCompilazione, datiModuloVuoto, datiRegistroVuoto } from './export-moduli.js';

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

describe('moduli vuoti', () => {
  it('modello della piattaforma e dell’azienda; foglio di un punto con locale', async () => {
    const tenantId = randomUUID();
    const sede = randomUUID();
    const utente = randomUUID();
    const modelloDoc = randomUUID();
    const modelloReg = randomUUID();
    const locale = randomUUID();
    const punto = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'Via Roma 1')`;
    await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Anna')`;
    await admin`insert into modello_documento (id, tenant_id, titolo, sezioni, creato_da)
      values (${modelloDoc}, ${tenantId}, 'Verbale', ${admin.json([
        {
          titolo: 'Dati',
          testo: null,
          campi: [{ id: 'data', etichetta: 'Data', tipo: 'data', obbligatorio: true }],
        },
      ])}, ${utente})`;
    await admin`insert into modello_registro (id, tenant_id, tipo, nome) values (${modelloReg}, ${tenantId}, 'temperatura', 'Temperature')`;
    await admin`insert into modello_registro_versione (tenant_id, modello_id, versione, campi)
      values (${tenantId}, ${modelloReg}, 1, ${admin.json([
        {
          chiave: 'temperatura',
          etichetta: 'Temperatura',
          tipo: 'numero',
          obbligatorio: true,
          unita: '°C',
        },
      ])})`;
    await admin`insert into locale (id, tenant_id, sede_id, nome) values (${locale}, ${tenantId}, ${sede}, 'Cucina')`;
    await admin`insert into punto_controllo (id, tenant_id, sede_id, modello_id, locale_id, nome)
      values (${punto}, ${tenantId}, ${sede}, ${modelloReg}, ${locale}, 'Frigo 1')`;
    const conTx = <T>(fn: Parameters<typeof withTenant<T>>[2]) =>
      withTenant(conn.db, contestoSistema(tenantId), fn);

    const esempio = await conTx((tx) => datiModuloVuoto(tx, 'scheda-tecnica-prodotto'));
    expect(esempio.titolo).toBe('Scheda tecnica di prodotto (esempio)');
    expect(esempio.valori).toBeNull();
    const proprio = await conTx((tx) => datiModuloVuoto(tx, modelloDoc));
    expect(proprio.sezioni[0]?.campi[0]?.etichetta).toBe('Data');
    await expect(conTx((tx) => datiModuloVuoto(tx, 'inesistente'))).rejects.toThrow();

    const foglio = await conTx((tx) =>
      datiRegistroVuoto(tx, {
        modelloRegistroId: modelloReg,
        puntoId: punto,
        righe: 25,
        sedeId: sede,
      }),
    );
    expect(foglio).toEqual({
      nome: 'Temperature',
      destinazione: 'Frigo 1 · Cucina',
      campi: [{ etichetta: 'Temperatura', tipo: 'numero', unita: '°C', opzioni: undefined }],
      righe: 25,
    });
    const perSede = await conTx((tx) =>
      datiRegistroVuoto(tx, {
        modelloRegistroId: modelloReg,
        puntoId: null,
        righe: 5,
        sedeId: sede,
      }),
    );
    expect(perSede.destinazione).toBe('Via Roma 1');

    // F-166: compilazione con i valori e chi l'ha compilata.
    const compilazione = randomUUID();
    await admin`insert into compilazione_documento (id, tenant_id, sede_id, modello_id, titolo, sezioni, valori, compilato_da, compilato_il)
      values (${compilazione}, ${tenantId}, ${sede}, ${modelloDoc}, 'Verbale del 6 ottobre', ${admin.json(
        [
          {
            titolo: 'Dati',
            testo: null,
            campi: [{ id: 'data', etichetta: 'Data', tipo: 'data', obbligatorio: true }],
          },
        ],
      )}, ${admin.json({ data: '2026-10-06' })}, ${utente}, '2026-10-06T10:00:00Z')`;
    expect(await conTx((tx) => datiCompilazione(tx, compilazione))).toMatchObject({
      titolo: 'Verbale del 6 ottobre',
      valori: { data: '2026-10-06' },
      compilatoDa: 'Anna',
      compilatoIl: '2026-10-06T10:00:00.000Z',
    });
  });
});
