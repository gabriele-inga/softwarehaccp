/** Audit interni (F-098): checklist, pianificazione, esiti, NC con origine audit, report. */
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Verifica {
  id: string;
  stato: string;
  voci: { id: string; testo: string }[];
  esiti: Record<string, { esito: string; note: string | null; ncId: string | null }>;
}

describe('audit interni', () => {
  it('checklist, pianificazione, compilazione, chiusura con NC; permessi e ambito', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const consulente = await membro('consulente', '*');
    const dipendente = await membro('dipendente', [s1]);

    // Checklist di prova (ESEMPIO – da definire dal consulente HACCP).
    const checklist = await chiama('POST', `${t}/checklist-verifica`, consulente, {
      nome: 'Igiene generale',
      voci: [
        { testo: 'Pavimenti puliti', sezione: 'Locali' },
        { testo: 'Zanzariere integre', sezione: 'Locali' },
        { testo: 'Registri compilati' },
      ],
    });
    expect(checklist.statusCode).toBe(201);
    const c = checklist.json<{ id: string; voci: { id: string }[] }>();
    expect(c.voci).toHaveLength(3);
    expect(
      codiceErrore(
        await chiama('POST', `${t}/checklist-verifica`, consulente, {
          nome: 'Igiene generale',
          voci: [{ testo: 'x' }],
        }),
      ),
    ).toBe('NOME_DUPLICATO');
    expect(
      (
        await chiama('POST', `${t}/checklist-verifica`, dipendente, {
          nome: 'X',
          voci: [{ testo: 'x' }],
        })
      ).statusCode,
    ).toBe(403);

    const pianifica = (u = consulente, sede = s1) =>
      chiama('POST', `${t}/sedi/${sede}/verifiche`, u, {
        checklistId: c.id,
        pianificataIl: '2026-10-15',
        auditore: 'Anna Rossi',
      });
    expect((await pianifica(dipendente)).statusCode).toBe(403);
    const r = await pianifica();
    expect(r.statusCode).toBe(201);
    const v = r.json<Verifica>();
    expect(v.stato).toBe('pianificata');
    const [pav, zanz, reg] = v.voci.map((x) => x.id) as [string, string, string];
    const base = `${t}/sedi/${s1}/verifiche/${v.id}`;

    // La checklist cambiata dopo non tocca la verifica già pianificata.
    await chiama('PATCH', `${t}/checklist-verifica/${c.id}`, consulente, {
      voci: [{ testo: 'Altro' }],
    });
    expect((await chiama('GET', base, dipendente)).json<Verifica>().voci).toHaveLength(3);

    // Compilazione parziale, poi chiusura incompleta rifiutata.
    let res = await chiama('PUT', base, consulente, {
      esiti: { [pav]: { esito: 'conforme' } },
    });
    expect(res.json<Verifica>().esiti[pav]?.esito).toBe('conforme');
    res = await chiama('PUT', base, consulente, {
      esiti: { [zanz]: { esito: 'non_conforme', note: 'Rete strappata' } },
      completa: true,
    });
    expect(codiceErrore(res)).toBe('VERIFICA_INCOMPLETA');
    expect(
      codiceErrore(
        await chiama('PUT', base, consulente, {
          esiti: { '00000000-0000-4000-8000-000000000000': { esito: 'conforme' } },
        }),
      ),
    ).toBe('VOCE_NON_VALIDA');
    res = await chiama('PUT', base, consulente, {
      esiti: {
        [zanz]: { esito: 'non_conforme', note: 'Rete strappata' },
        [reg]: { esito: 'non_applicabile' },
      },
      completa: true,
    });
    expect(res.statusCode).toBe(200);
    const chiusa = res.json<Verifica>();
    expect(chiusa.stato).toBe('completata');
    const ncId = chiusa.esiti[zanz]?.ncId;
    expect(ncId).toBeTruthy();
    expect(chiusa.esiti[pav]?.ncId).toBeNull();
    const [nc] = await admin<{ origine: string; titolo: string; descrizione: string }[]>`
      select origine, titolo, descrizione from non_conformita where id = ${ncId ?? ''}`;
    expect(nc).toEqual({
      origine: 'audit',
      titolo: 'Audit interno «Igiene generale»: Zanzariere integre',
      descrizione: 'Rete strappata',
    });
    // Completata: non si modifica né si annulla.
    expect(
      codiceErrore(
        await chiama('PUT', base, consulente, { esiti: { [pav]: { esito: 'non_conforme' } } }),
      ),
    ).toBe('VERIFICA_CHIUSA');
    expect(codiceErrore(await chiama('POST', `${base}/annulla`, consulente))).toBe(
      'VERIFICA_CHIUSA',
    );

    // Ambito di sede ed elenco.
    expect((await chiama('GET', `${t}/sedi/${s2}/verifiche/${v.id}`, consulente)).statusCode).toBe(
      404,
    );
    expect((await chiama('GET', `${t}/sedi/${s2}/verifiche`, dipendente)).statusCode).toBe(404);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/verifiche`, dipendente)).json<{
        verifiche: unknown[];
      }>().verifiche,
    ).toHaveLength(1);

    // Annullamento di una pianificata; report PDF richiesto all'export.
    const altra = (await pianifica()).json<Verifica>();
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/verifiche/${altra.id}/annulla`, consulente)
      ).json<Verifica>().stato,
    ).toBe('annullata');
    const exp = await chiama('POST', `${t}/export`, amministratore, {
      tipo: 'verifica_interna',
      sedeId: s1,
      verificaId: v.id,
    });
    expect(exp.statusCode).toBe(202);
    expect(
      (
        await chiama('POST', `${t}/export`, amministratore, {
          tipo: 'verifica_interna',
          sedeId: s2,
          verificaId: v.id,
        })
      ).statusCode,
    ).toBe(404);

    const audit = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo in ('checklist_verifica', 'verifica_interna')
       order by progressivo`;
    expect(audit.map((a) => `${a.entita_tipo}:${a.azione}`)).toEqual([
      'checklist_verifica:crea',
      'verifica_interna:crea',
      'checklist_verifica:modifica',
      'verifica_interna:modifica',
      'verifica_interna:completa',
      'verifica_interna:crea',
      'verifica_interna:annulla',
    ]);

    // F-163: audit nel calendario (eseguito oggi, pianificato fra 5 giorni) e nell'ispezione.
    const tra = (g: number) => dataLocale(new Date(Date.now() + g * 86_400_000));
    await chiama('POST', `${t}/sedi/${s1}/verifiche`, consulente, {
      checklistId: c.id,
      pianificataIl: tra(5),
    });
    const eventi = (
      await chiama(
        'GET',
        `${t}/sedi/${s1}/calendario?dal=${tra(0)}&al=${tra(20)}&tipi=audit`,
        dipendente,
      )
    ).json<{ eventi: { giorno: string; stato: string; verificaId: string }[] }>().eventi;
    expect(eventi.map((e) => [e.giorno, e.stato])).toEqual([
      [tra(0), 'eseguito'],
      [tra(5), 'atteso'],
    ]);
    expect(eventi[0]?.verificaId).toBe(v.id);
    const ispezione = (await chiama('GET', `${t}/sedi/${s1}/ispezione`, dipendente)).json<{
      verifiche: { id: string; stato: string; nonConformi: number }[];
    }>();
    expect(ispezione.verifiche).toEqual([
      expect.objectContaining({ id: v.id, stato: 'completata', nonConformi: 1 }),
    ]);

    // Funzione Pro: con il piano base non è inclusa.
    await admin`update tenant set piano = 'base' where id = ${tenantId}`;
    expect(codiceErrore(await chiama('GET', `${t}/sedi/${s1}/verifiche`, consulente))).toBe(
      'FUNZIONE_NON_INCLUSA',
    );
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/ispezione`, dipendente)).json<{ verifiche: unknown }>()
        .verifiche,
    ).toBeNull();
  });
});
