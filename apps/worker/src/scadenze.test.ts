/** Scadenze (F-157, F-070) su PostgreSQL reale: un avviso per soglia e per data di scadenza. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { jobScadenze, NOME_SCADENZE_TENANT } from './scadenze.js';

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

async function esegui(tenantId: string, adesso: Date) {
  const job = jobScadenze(() => adesso).find(
    (j) => j.nome === NOME_SCADENZE_TENANT,
  ) as DefinizioneJob<{ tenantId: string }>;
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: () => undefined,
    accoda: () => Promise.resolve(null),
  };
  await job.esegui({ tenantId }, ctx);
}

describe('scadenze', () => {
  it('notifica i piani scaduti una sola volta per scadenza; non i futuri né i disattivati', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    const attrezzatura = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    await admin`insert into attrezzatura (id, tenant_id, sede_id, nome)
      values (${attrezzatura}, ${tenantId}, ${sedeId}, 'Frigo')`;
    const piano = async (prossima: string, attivo = true) => {
      const id = randomUUID();
      await admin`insert into manutenzione_piano (id, tenant_id, sede_id, attrezzatura_id,
          descrizione, frequenza, prossima_il, attivo)
        values (${id}, ${tenantId}, ${sedeId}, ${attrezzatura}, 'Pulizia',
          ${admin.json({ ogni: 1, unita: 'mesi' })}, ${prossima}, ${attivo})`;
      return id;
    };
    const scaduto = await piano('2026-09-30');
    await piano('2026-10-05');
    await piano('2026-09-01', false);
    const notifiche = async () =>
      admin<{ chiave: string; titolo: string }[]>`
        select chiave, titolo from notifica_outbox where tenant_id = ${tenantId} order by chiave`;

    const ora = new Date('2026-10-02T10:00:00Z');
    await esegui(tenantId, ora);
    await esegui(tenantId, ora);
    expect(await notifiche()).toEqual([
      { chiave: `manut:${scaduto}:2026-09-30:scaduto`, titolo: 'Manutenzione scaduta: Frigo' },
    ]);
    // Un intervento sposta la scadenza: alla nuova scadenza passata si notifica di nuovo.
    await admin`update manutenzione_piano set prossima_il = '2026-10-01' where id = ${scaduto}`;
    await esegui(tenantId, ora);
    expect((await notifiche()).map((n) => n.chiave)).toEqual([
      `manut:${scaduto}:2026-09-30:scaduto`,
      `manut:${scaduto}:2026-10-01:scaduto`,
    ]);
  });

  it('anticipo dalla regola di notifica (F-067): avviso "in scadenza" prima della data', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    const attrezzatura = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    await admin`insert into attrezzatura (id, tenant_id, sede_id, nome)
      values (${attrezzatura}, ${tenantId}, ${sedeId}, 'Forno')`;
    const id = randomUUID();
    await admin`insert into manutenzione_piano (id, tenant_id, sede_id, attrezzatura_id,
        descrizione, frequenza, prossima_il)
      values (${id}, ${tenantId}, ${sedeId}, ${attrezzatura}, 'Taratura',
        ${admin.json({ ogni: 1, unita: 'mesi' })}, '2026-10-05')`;
    const ora = new Date('2026-10-02T10:00:00Z');
    await esegui(tenantId, ora);
    expect((await admin`select 1 from notifica_outbox where tenant_id = ${tenantId}`).length).toBe(
      0,
    );
    // ESEMPIO – anticipo di 7 giorni scelto solo per la prova.
    await admin`insert into regola_notifica (tenant_id, evento, ruoli, anticipo_minuti)
      values (${tenantId}, 'manutenzione.scaduta', '{admin}', ${7 * 1440})`;
    await esegui(tenantId, ora);
    const righe = await admin<{ titolo: string }[]>`
      select titolo from notifica_outbox where tenant_id = ${tenantId}`;
    expect(righe.map((r) => r.titolo)).toEqual(['Manutenzione in scadenza: Forno']);
  });

  it('F-221: verifiche degli strumenti nel preavviso e scadute; non i disattivati', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    const strumento = async (
      nome: string,
      prossima: string | null,
      preavviso: number | null,
      attivo = true,
    ) => {
      const id = randomUUID();
      await admin`insert into strumento_misura (id, tenant_id, sede_id, nome, tipo,
          prossima_verifica_il, preavviso_giorni, attivo)
        values (${id}, ${tenantId}, ${sedeId}, ${nome}, 'termometro', ${prossima}, ${preavviso},
          ${attivo})`;
      return id;
    };
    const scaduto = await strumento('Sonda 1', '2026-09-30', null);
    // ESEMPIO – valore dimostrativo: preavviso di 10 giorni solo per la prova.
    const vicino = await strumento('Sonda 2', '2026-10-08', 10);
    await strumento('Sonda 3', '2026-12-31', 10);
    await strumento('Sonda 4', null, null);
    await strumento('Sonda 5', '2026-09-01', null, false);
    await esegui(tenantId, new Date('2026-10-02T10:00:00Z'));
    await esegui(tenantId, new Date('2026-10-02T11:00:00Z'));
    const righe = await admin<{ chiave: string; titolo: string; link: string; evento: string }[]>`
      select chiave, titolo, link, evento from notifica_outbox where tenant_id = ${tenantId}
      order by titolo`;
    expect(righe).toEqual([
      {
        chiave: `strum:${vicino}:2026-10-08:in_scadenza`,
        titolo: 'Verifica dello strumento in scadenza: Sonda 2',
        link: `/t/${tenantId}/strumenti/${sedeId}/${vicino}`,
        evento: 'strumento.verifica_scaduta',
      },
      {
        chiave: `strum:${scaduto}:2026-09-30:scaduto`,
        titolo: 'Verifica dello strumento scaduta: Sonda 1',
        link: `/t/${tenantId}/strumenti/${sedeId}/${scaduto}`,
        evento: 'strumento.verifica_scaduta',
      },
    ]);
  });

  it('F-228: riesame del piano nel preavviso e scaduto; nulla senza data configurata', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    const piano = async (
      titolo: string,
      sede: string | null,
      prossimo: string | null,
      preavviso: number | null,
    ) => {
      const id = randomUUID();
      await admin`insert into piano (id, tenant_id, sede_id, titolo, riesame_prossimo_il,
          riesame_preavviso_giorni)
        values (${id}, ${tenantId}, ${sede}, ${titolo}, ${prossimo}, ${preavviso})`;
      return id;
    };
    const scaduto = await piano('Piano aziendale', null, '2026-09-30', null);
    // ESEMPIO – valore dimostrativo: preavviso di 30 giorni solo per la prova.
    const vicino = await piano('Piano S', sedeId, '2026-10-20', 30);
    await piano('Piano lontano', sedeId, '2027-06-01', 30);
    await piano('Piano senza riesame', sedeId, null, null);
    await esegui(tenantId, new Date('2026-10-02T10:00:00Z'));
    await esegui(tenantId, new Date('2026-10-02T11:00:00Z'));
    const righe = await admin<{ chiave: string; titolo: string; link: string; evento: string }[]>`
      select chiave, titolo, link, evento from notifica_outbox where tenant_id = ${tenantId}
      order by titolo`;
    expect(righe).toEqual([
      {
        chiave: `riesame:${vicino}:2026-10-20:in_scadenza`,
        titolo: 'Riesame del piano in scadenza: Piano S',
        link: `/t/${tenantId}/piano/${vicino}/riesame`,
        evento: 'piano.riesame_scaduto',
      },
      {
        chiave: `riesame:${scaduto}:2026-09-30:scaduto`,
        titolo: 'Riesame del piano scaduto: Piano aziendale',
        link: `/t/${tenantId}/piano/${scaduto}/riesame`,
        evento: 'piano.riesame_scaduto',
      },
    ]);
  });

  it('F-222: campionamenti nel preavviso e scaduti; non le voci disattivate o senza data', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    const voce = async (
      nome: string,
      prossimo: string | null,
      preavviso: number | null,
      attiva = true,
    ) => {
      const id = randomUUID();
      await admin`insert into voce_campionamento (id, tenant_id, sede_id, nome, matrice, oggetto,
          pericolo_testo, prossimo_il, preavviso_giorni, attiva)
        values (${id}, ${tenantId}, ${sedeId}, ${nome}, 'superficie', 'Banco', 'Listeria',
          ${prossimo}, ${preavviso}, ${attiva})`;
      return id;
    };
    const scaduta = await voce('Tampone banco', '2026-09-30', null);
    // ESEMPIO – valore dimostrativo: preavviso di 10 giorni solo per la prova.
    const vicina = await voce('Acqua rubinetto', '2026-10-08', 10);
    await voce('Gelato', '2026-12-31', 10);
    await voce('Senza data', null, null);
    await voce('Disattivata', '2026-09-01', null, false);
    await esegui(tenantId, new Date('2026-10-02T10:00:00Z'));
    await esegui(tenantId, new Date('2026-10-02T11:00:00Z'));
    const righe = await admin<{ chiave: string; titolo: string; link: string; evento: string }[]>`
      select chiave, titolo, link, evento from notifica_outbox where tenant_id = ${tenantId}
      order by titolo`;
    expect(righe).toEqual([
      {
        chiave: `camp:${vicina}:2026-10-08:in_scadenza`,
        titolo: 'Campionamento in scadenza: Acqua rubinetto',
        link: `/t/${tenantId}/analisi/${sedeId}/${vicina}`,
        evento: 'analisi.campionamento_scaduto',
      },
      {
        chiave: `camp:${scaduta}:2026-09-30:scaduto`,
        titolo: 'Campionamento scaduto: Tampone banco',
        link: `/t/${tenantId}/analisi/${sedeId}/${scaduta}`,
        evento: 'analisi.campionamento_scaduto',
      },
    ]);
  });

  it('F-232: rivalutazione dei fornitori solo con la qualifica attiva; preavviso configurato', async () => {
    const tenantId = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    const fornitore = async (nome: string, prossima: string | null, attivo = true) => {
      const id = randomUUID();
      await admin`insert into fornitore (id, tenant_id, ragione_sociale, prossima_rivalutazione_il,
          attivo, stato_qualifica)
        values (${id}, ${tenantId}, ${nome}, ${prossima}, ${attivo}, 'qualificato')`;
      return id;
    };
    const scaduto = await fornitore('Caseificio', '2026-09-30');
    const vicino = await fornitore('Panificio', '2026-10-20');
    await fornitore('Lontano', '2027-06-01');
    await fornitore('Senza data', null);
    await fornitore('Disattivato', '2026-09-01', false);
    const righe = () =>
      admin<{ chiave: string; titolo: string; link: string; evento: string }[]>`
        select chiave, titolo, link, evento from notifica_outbox where tenant_id = ${tenantId}
        order by titolo`;
    // Senza configurazione (qualifica spenta) nessun avviso.
    await esegui(tenantId, new Date('2026-10-02T10:00:00Z'));
    expect(await righe()).toEqual([]);
    // ESEMPIO – preavviso di 30 giorni solo per la prova.
    await admin`insert into qualifica_fornitori_config (tenant_id, attiva, preavviso_rivalutazione_giorni)
      values (${tenantId}, true, 30)`;
    await esegui(tenantId, new Date('2026-10-02T10:00:00Z'));
    await esegui(tenantId, new Date('2026-10-02T11:00:00Z'));
    expect(await righe()).toEqual([
      {
        chiave: `fornitore:${vicino}:2026-10-20:in_scadenza`,
        titolo: 'Rivalutazione del fornitore in scadenza: Panificio',
        link: `/t/${tenantId}/fornitori/${vicino}`,
        evento: 'fornitore.rivalutazione_scaduta',
      },
      {
        chiave: `fornitore:${scaduto}:2026-09-30:scaduto`,
        titolo: 'Rivalutazione del fornitore scaduta: Caseificio',
        link: `/t/${tenantId}/fornitori/${scaduto}`,
        evento: 'fornitore.rivalutazione_scaduta',
      },
    ]);
  });

  it('F-070: documenti e attestati, in scadenza e poi scaduti, una volta per soglia', async () => {
    const tenantId = randomUUID();
    const sedeId = randomUUID();
    const utente = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sedeId}, ${tenantId}, 'S')`;
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    // ESEMPIO – preavvisi scelti solo per la prova.
    const conPreavviso = randomUUID();
    const senzaPreavviso = randomUUID();
    await admin`insert into categoria_documento (id, tenant_id, nome, preavviso_scadenza_giorni)
      values (${conPreavviso}, ${tenantId}, 'Contratti', 10), (${senzaPreavviso}, ${tenantId}, 'Altro', null)`;
    const documento = async (
      titolo: string,
      categoria: string,
      scadenza: string,
      stato = 'attivo',
    ) => {
      const id = randomUUID();
      await admin`insert into documento (id, tenant_id, sede_id, categoria_id, titolo, scadenza, stato, creato_da)
        values (${id}, ${tenantId}, ${sedeId}, ${categoria}, ${titolo}, ${scadenza}, ${stato}, ${utente})`;
      return id;
    };
    const contratto = await documento('Contratto pest control', conPreavviso, '2026-10-08');
    await documento('Verbale', senzaPreavviso, '2026-10-08');
    await documento('Archiviato', conPreavviso, '2026-09-01', 'archiviato');
    const addetto = randomUUID();
    await admin`insert into addetto (id, tenant_id, nome, cognome) values (${addetto}, ${tenantId}, 'Ahmed', 'Rossi')`;
    const attestato = randomUUID();
    await admin`insert into attestato_formazione (id, tenant_id, addetto_id, tipo, rilasciato_il, scade_il)
      values (${attestato}, ${tenantId}, ${addetto}, 'Alimentarista', '2024-01-01', '2026-09-30')`;
    const outbox = async () =>
      (
        await admin<{ evento: string; titolo: string; sede_id: string | null }[]>`
          select evento, titolo, sede_id from notifica_outbox where tenant_id = ${tenantId} order by creata_il, titolo`
      ).map((r) => `${r.evento}|${r.titolo}`);

    // 2 ottobre: contratto nel preavviso di 10 giorni; attestato già scaduto; verbale senza
    // preavviso (nessun avviso finché non scade).
    await esegui(tenantId, new Date('2026-10-02T10:00:00Z'));
    await esegui(tenantId, new Date('2026-10-03T10:00:00Z'));
    expect((await outbox()).sort()).toEqual([
      'documento.in_scadenza|Documento in scadenza: Contratto pest control',
      'formazione.scaduta|Attestato scaduto: Alimentarista — Ahmed Rossi',
    ]);
    // Dopo la scadenza: un avviso "scaduto" per ciascun documento, una volta sola.
    await esegui(tenantId, new Date('2026-10-09T10:00:00Z'));
    await esegui(tenantId, new Date('2026-10-10T10:00:00Z'));
    expect((await outbox()).filter((o) => o.startsWith('documento.scaduto')).sort()).toEqual([
      'documento.scaduto|Documento scaduto: Contratto pest control',
      'documento.scaduto|Documento scaduto: Verbale',
    ]);
    // Rinnovo: nuova data ⇒ gli avvisi ripartono.
    await admin`update documento set scadenza = '2026-10-15' where id = ${contratto}`;
    await esegui(tenantId, new Date('2026-10-10T11:00:00Z'));
    expect((await outbox()).filter((o) => o.includes('Contratto'))).toHaveLength(3);
    const [n] = await admin<{ n: number }[]>`
      select count(*)::int as n from scadenza_avvisata where tenant_id = ${tenantId}`;
    expect(n?.n).toBe(5);
  });

  it('F-070: anticipo della regola per i documenti senza preavviso; isolamento tenant', async () => {
    const tenantId = randomUUID();
    const altro = randomUUID();
    const utente = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T'), (${altro}, 'A')`;
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    const categoria = randomUUID();
    await admin`insert into categoria_documento (id, tenant_id, nome) values (${categoria}, ${tenantId}, 'Altro')`;
    await admin`insert into documento (tenant_id, categoria_id, titolo, scadenza, creato_da)
      values (${tenantId}, ${categoria}, 'Autorizzazione', '2026-10-20', ${utente})`;
    // ESEMPIO – anticipo di 30 giorni scelto solo per la prova.
    await admin`insert into regola_notifica (tenant_id, evento, ruoli, anticipo_minuti)
      values (${tenantId}, 'documento.in_scadenza', '{admin}', ${30 * 1440})`;
    await esegui(altro, new Date('2026-10-02T10:00:00Z'));
    expect((await admin`select 1 from notifica_outbox where tenant_id = ${tenantId}`).length).toBe(
      0,
    );
    await esegui(tenantId, new Date('2026-10-02T10:00:00Z'));
    const righe = await admin<{ titolo: string; sede_id: string | null; link: string }[]>`
      select titolo, sede_id, link from notifica_outbox where tenant_id = ${tenantId}`;
    expect(righe).toEqual([
      {
        titolo: 'Documento in scadenza: Autorizzazione',
        sede_id: null,
        link: expect.stringMatching(new RegExp(`^/t/${tenantId}/documenti/`)) as string,
      },
    ]);
  });
});
