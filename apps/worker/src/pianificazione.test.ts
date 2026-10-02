/** Job di pianificazione (F-029) su PostgreSQL reale: mancati, orizzonte, isolamento tenant. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { jobNotifiche, NOME_NOTIFICHE_TENANT } from './notifiche.js';
import {
  jobControlliMancati,
  jobPianificazione,
  NOME_MANCATI_TENANT,
  NOME_PIANIFICAZIONE_TENANT,
} from './pianificazione.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
const A = randomUUID();
const B = randomUUID();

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

// Frequenza di prova: valori qualsiasi, non indicazioni HACCP.
const FREQUENZA = {
  tipo: 'ricorrente',
  periodo: 'giornaliera',
  orari: ['08:00', '16:00'],
  finestraMinuti: 60,
};

async function puntoConfigurato(
  tenantId: string,
  { configurato = true, sede = randomUUID(), nuovoTenant = true } = {},
): Promise<string> {
  const modello = randomUUID();
  const punto = randomUUID();
  if (nuovoTenant) {
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'S')`;
  }
  await admin`insert into modello_registro (id, tenant_id, tipo, nome) values (${modello}, ${tenantId}, 'temperatura', 'M')`;
  await admin`insert into modello_registro_versione (tenant_id, modello_id, versione, campi) values (${tenantId}, ${modello}, 1, '[]')`;
  await admin`insert into punto_controllo (id, tenant_id, sede_id, modello_id, nome, frequenza, configurato)
    values (${punto}, ${tenantId}, ${sede}, ${modello}, ${configurato ? 'P' : 'Bozza'}, ${admin.json(FREQUENZA)}, ${configurato})`;
  return punto;
}

function esegui(adesso: Date, tenantId: string, soloMancati = false) {
  const perTenant = (
    soloMancati ? jobControlliMancati(() => adesso) : jobPianificazione(() => adesso)
  ).find(
    (j) => j.nome === (soloMancati ? NOME_MANCATI_TENANT : NOME_PIANIFICAZIONE_TENANT),
  ) as DefinizioneJob<{
    tenantId: string;
  }>;
  const righe: unknown[] = [];
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: (_l, _m, dati) => righe.push(dati),
    accoda: () => Promise.resolve(null),
  };
  return perTenant.esegui({ tenantId }, ctx).then(() => righe);
}

const stati = async (punto: string) =>
  admin<{ stato: string; n: number }[]>`
    select stato, count(*)::int as n from controllo_atteso where punto_controllo_id = ${punto} group by stato order by stato`;

describe('job di pianificazione', () => {
  it('genera l’orizzonte, chiude i mancati con audit di sistema, solo nel proprio tenant', async () => {
    const puntoA = await puntoConfigurato(A);
    const puntoB = await puntoConfigurato(B);
    const lunedi = new Date('2026-01-12T05:00:00Z');
    await esegui(lunedi, A);
    expect(await stati(puntoA)).toEqual([{ stato: 'atteso', n: 14 }]);
    expect(await stati(puntoB)).toEqual([]);
    // Idempotente.
    await esegui(lunedi, A);
    expect(await stati(puntoA)).toEqual([{ stato: 'atteso', n: 14 }]);

    // Il giorno dopo alle 10: chiuse le finestre di lunedì 08:00, 16:00 e martedì 08:00;
    // l'orizzonte avanza di un giorno e aggiunge le 3 finestre fino a martedì prossimo alle 10.
    const log = await esegui(new Date('2026-01-13T10:00:00Z'), A);
    expect(log).toEqual([expect.objectContaining({ tenantId: A, mancati: 3 })]);
    expect(await stati(puntoA)).toEqual([
      { stato: 'atteso', n: 14 },
      { stato: 'mancato', n: 3 },
    ]);
    const [voce] = await admin<{ attore: string; azione: string; dopo: unknown }[]>`
      select attore, azione, dopo from audit_log where tenant_id = ${A} and azione = 'segna_mancati'`;
    expect(voce).toEqual({ attore: 'sistema', azione: 'segna_mancati', dopo: { mancati: 3 } });
  });

  it('F-068: i mancati generano una notifica per sede, solo per punti configurati', async () => {
    const T = randomUUID();
    const sede = randomUUID();
    await puntoConfigurato(T, { sede });
    // Un punto non configurato con controlli attesi residui non genera avvisi.
    const bozza = await puntoConfigurato(T, { sede, nuovoTenant: false, configurato: false });
    await admin`insert into controllo_atteso (tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine)
      values (${T}, ${sede}, ${bozza}, '2026-01-12T07:00:00Z', '2026-01-12T08:00:00Z')`;
    const utente = randomUUID();
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${utente}, ${T}, 'responsabile_haccp', 'attivo', true)`;
    await esegui(new Date('2026-01-12T05:00:00Z'), T);
    // Il job ogni 5 minuti chiude i mancati senza attendere la pianificazione oraria.
    await esegui(new Date('2026-01-13T10:00:00Z'), T, true);
    const smista = jobNotifiche().find((j) => j.nome === NOME_NOTIFICHE_TENANT) as DefinizioneJob<{
      tenantId: string;
    }>;
    await smista.esegui(
      { tenantId: T },
      {
        id: randomUUID(),
        ripetizione: 0,
        db: conn.db,
        log: () => undefined,
        accoda: () => Promise.resolve(null),
      },
    );
    const notifiche = await admin<
      { utente_id: string; titolo: string; corpo: string; link: string }[]
    >`
      select utente_id, titolo, corpo, link from notifica where tenant_id = ${T} and evento = 'controllo.mancato'`;
    expect(notifiche).toEqual([
      {
        utente_id: utente,
        titolo: '3 controlli non effettuati: S',
        corpo: 'P (3)',
        link: `/t/${T}/oggi`,
      },
    ]);
    // Nessun nuovo mancato ⇒ nessun nuovo avviso.
    await esegui(new Date('2026-01-13T10:05:00Z'), T, true);
    await esegui(new Date('2026-01-13T10:30:00Z'), T);
    const [n] = await admin<{ n: number }[]>`
      select count(*)::int as n from notifica_outbox where tenant_id = ${T}`;
    expect(n?.n).toBe(1);
  });

  it('F-161: in scadenza solo con una regola con anticipo, una volta per finestra', async () => {
    const T = randomUUID();
    const sede = randomUUID();
    const punto = await puntoConfigurato(T, { sede });
    await esegui(new Date('2026-01-12T05:00:00Z'), T);
    const outbox = async () =>
      (
        await admin<{ titolo: string }[]>`
          select titolo from notifica_outbox where tenant_id = ${T} and evento = 'controllo.in_scadenza' order by creata_il`
      ).map((r) => r.titolo);
    // Finestra 08:00 ora di Roma = 07:00Z (fine 08:00Z, valori di prova): senza regola nessun avviso.
    await esegui(new Date('2026-01-12T07:40:00Z'), T, true);
    expect(await outbox()).toEqual([]);
    // Regola aziendale con 30 minuti di anticipo (valore di prova).
    await admin`insert into regola_notifica (tenant_id, evento, ruoli, anticipo_minuti)
      values (${T}, 'controllo.in_scadenza', '{dipendente}', 30)`;
    await esegui(new Date('2026-01-12T07:20:00Z'), T, true);
    expect(await outbox()).toEqual([]);
    await esegui(new Date('2026-01-12T07:35:00Z'), T, true);
    await esegui(new Date('2026-01-12T07:40:00Z'), T, true);
    expect(await outbox()).toEqual(['Controllo da fare: S']);
    const [c] = await admin<{ avvisato_in_scadenza: boolean }[]>`
      select avvisato_in_scadenza from controllo_atteso
      where punto_controllo_id = ${punto} and finestra_inizio = '2026-01-12T07:00:00Z'`;
    expect(c?.avvisato_in_scadenza).toBe(true);
    // Regola della sede disattivata: prevale e spegne gli avvisi.
    await admin`insert into regola_notifica (tenant_id, sede_id, evento, anticipo_minuti, attiva)
      values (${T}, ${sede}, 'controllo.in_scadenza', 30, false)`;
    await esegui(new Date('2026-01-12T15:40:00Z'), T, true);
    expect(await outbox()).toEqual(['Controllo da fare: S']);
  });
});
