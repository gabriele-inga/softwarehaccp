/** F-436: un verbale di visita chiuso non si modifica più, tranne le azioni segnate come fatte. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;

beforeAll(() => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
});
afterAll(async () => {
  await admin.end({ timeout: 5 });
});

describe('verbale_visita', () => {
  it('chiuso: si cambia solo fattaIl delle azioni', async () => {
    const tenant = randomUUID();
    const sede = randomUUID();
    const utente = randomUUID();
    const verbale = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenant}, 'Verbali srl')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenant}, 'Cucina')`;
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    const azioni = [{ id: 'a1', descrizione: 'Pulire la cappa', scadenza: '2027-01-10' }];
    await admin`insert into verbale_visita (id, tenant_id, sede_id, data_visita, rilievi, azioni, redatto_da)
      values (${verbale}, ${tenant}, ${sede}, '2026-12-23', ${admin.json([{ id: 'r1', testo: 'Cappa sporca' }])},
        ${admin.json(azioni)}, ${utente})`;
    // In bozza si modifica tutto.
    await admin`update verbale_visita set presenti = 'Titolare' where id = ${verbale}`;
    // Chiusura: servono data e autore.
    await expect(
      admin`update verbale_visita set stato = 'chiuso' where id = ${verbale}`,
    ).rejects.toThrow(/verbale_visita_chiusura/);
    await admin`update verbale_visita set stato = 'chiuso', chiuso_il = now(), chiuso_da = ${utente}
      where id = ${verbale}`;
    // Da chiuso: l'azione si segna come fatta (e si toglie il segno), il resto no.
    await admin`update verbale_visita
      set azioni = ${admin.json([{ ...azioni[0], fattaIl: '2027-01-05' }])} where id = ${verbale}`;
    await admin`update verbale_visita set azioni = ${admin.json(azioni)} where id = ${verbale}`;
    const vietate = [
      admin`update verbale_visita set presenti = 'Altri' where id = ${verbale}`,
      admin`update verbale_visita set stato = 'bozza', chiuso_il = null, chiuso_da = null where id = ${verbale}`,
      admin`update verbale_visita set rilievi = '[]' where id = ${verbale}`,
      admin`update verbale_visita
        set azioni = ${admin.json([{ ...azioni[0], scadenza: '2027-02-01' }])} where id = ${verbale}`,
      admin`update verbale_visita set azioni = '[]' where id = ${verbale}`,
    ];
    for (const v of vietate) await expect(v).rejects.toThrow(/il verbale chiuso non si modifica/);
  });
});
