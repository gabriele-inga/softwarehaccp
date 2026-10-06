/** Report avanzati (F-099): confronto tra sedi e periodi, isolamento dei dati aggregati. */
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Report {
  dal: string;
  al: string;
  confrontoDal: string;
  confrontoAl: string;
  sedi: { sedeId: string; periodo: { ncAperte: number }; confronto: { ncAperte: number } }[];
  totale: { periodo: { ncAperte: number } };
}

describe('report di confronto', () => {
  it('solo le sedi leggibili, periodo precedente predefinito, CSV e PDF; isolamento', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const altra = await azienda();
    const oggi = dataLocale(new Date());
    const ieri = dataLocale(new Date(Date.now() - 86_400_000));
    const nc = (sede: string, tenant: string, quando: Date) =>
      admin`insert into non_conformita (tenant_id, sede_id, codice, origine, titolo, rilevata_il, rilevata_da)
        values (${tenant}, ${sede}, ${`NC-${crypto.randomUUID()}`}, 'manuale', 'x', ${quando}, ${amministratore.id})`;
    await nc(s1, tenantId, new Date(Date.now() - 3_600_000));
    await nc(s1, tenantId, new Date(Date.now() - 3 * 86_400_000));
    await nc(s2, tenantId, new Date(Date.now() - 3_600_000));
    await nc(altra.s1, altra.tenantId, new Date(Date.now() - 3_600_000));

    const q = `dal=${ieri}&al=${oggi}`;
    const r = (await chiama('GET', `${t}/report/confronto?${q}`, amministratore)).json<Report>();
    expect(r.sedi.map((s) => s.sedeId).sort()).toEqual([s1, s2].sort());
    expect(r.totale.periodo.ncAperte).toBe(2);
    const precedente = dataLocale(new Date(Date.now() - 2 * 86_400_000));
    expect([r.confrontoDal, r.confrontoAl]).toEqual([
      dataLocale(new Date(Date.now() - 3 * 86_400_000)),
      precedente,
    ]);
    expect(r.sedi.find((s) => s.sedeId === s1)?.confronto.ncAperte).toBe(1);

    // Responsabile di una sola sede: solo quella; Dipendente senza cruscotto: 403.
    const responsabile = await membro('responsabile_haccp', [s1]);
    const suo = (await chiama('GET', `${t}/report/confronto?${q}`, responsabile)).json<Report>();
    expect(suo.sedi.map((s) => s.sedeId)).toEqual([s1]);
    expect(suo.totale.periodo.ncAperte).toBe(1);
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', `${t}/report/confronto?${q}`, dipendente)).statusCode).toBe(403);

    const csv = await chiama('GET', `${t}/report/confronto.csv?${q}`, responsabile);
    expect(csv.headers['content-type']).toContain('text/csv');
    const righe = csv.body.replace(String.fromCharCode(0xfeff), '').trim().split('\r\n');
    expect(righe[0]).toContain('Indice di completamento (%)');
    expect(righe).toHaveLength(5); // intestazione, sede × 2 periodi, totale × 2 periodi

    const pdf = await chiama('POST', `${t}/export`, responsabile, {
      tipo: 'report_confronto',
      dal: ieri,
      al: oggi,
    });
    expect(pdf.statusCode).toBe(202);
    const [job] = await admin<{ parametri: { sedi: string[] } }[]>`
      select parametri from export_job where id = ${pdf.json<{ id: string }>().id}`;
    expect(job?.parametri.sedi).toEqual([s1]);
    expect(
      (
        await chiama('POST', `${t}/export`, responsabile, {
          tipo: 'report_confronto',
          dal: oggi,
          al: ieri,
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (await chiama('GET', `${t}/report/confronto?dal=${oggi}&al=${ieri}`, amministratore))
        .statusCode,
    ).toBe(400);

    await admin`update tenant set piano = 'base' where id = ${tenantId}`;
    expect(codiceErrore(await chiama('GET', `${t}/report/confronto?${q}`, amministratore))).toBe(
      'FUNZIONE_NON_INCLUSA',
    );
  });
});
