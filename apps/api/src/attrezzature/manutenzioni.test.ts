/** Manutenzioni (F-048): piani, interventi, prossima data, NC facoltativa, permessi, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('manutenzioni', () => {
  it('l’intervento programmato aggiorna la prossima data; esito negativo con NC; audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const a = (
      await chiama('POST', `${t}/sedi/${s1}/attrezzature`, amministratore, { nome: 'Abbattitore' })
    ).json<{ id: string }>();
    const base = `${t}/sedi/${s1}/attrezzature/${a.id}`;
    // ESEMPIO – da definire con il consulente o il manutentore: frequenza della prova.
    const piano = await chiama('POST', `${base}/piani`, amministratore, {
      descrizione: 'Pulizia condensatore',
      frequenza: { ogni: 3, unita: 'mesi' },
      prossimaIl: '2026-10-15',
    });
    expect(piano.statusCode).toBe(201);
    const pianoId = piano.json<{ id: string }>().id;

    const responsabile = await membro('responsabile_haccp', [s1]);
    // Il Responsabile registra (manutenzioni in scrittura) ma non configura i piani.
    expect(
      (
        await chiama('POST', `${base}/piani`, responsabile, {
          descrizione: 'x',
          frequenza: { ogni: 1, unita: 'mesi' },
          prossimaIl: '2026-10-15',
        })
      ).statusCode,
    ).toBe(403);
    const file = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
        nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${file}, ${tenantId}, ${s1}, 'manutenzioni', ${`t/${tenantId}/${file}`}, 'r.pdf',
        'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
    const r = await chiama('POST', `${base}/interventi`, responsabile, {
      tipo: 'programmata',
      pianoId,
      eseguitoIl: '2026-10-10',
      eseguitoDaTesto: 'Ditta Freddo Srl',
      esito: 'positivo',
      allegati: [file],
    });
    expect(r.statusCode).toBe(201);
    let scheda = (await chiama('GET', base, responsabile)).json<{
      piani: { prossimaIl: string }[];
      interventi: { esito: string; allegati: string[] }[];
    }>();
    expect(scheda.piani[0]?.prossimaIl).toBe('2027-01-10');
    expect(scheda.interventi).toMatchObject([{ esito: 'positivo', allegati: [file] }]);

    const neg = await chiama('POST', `${base}/interventi`, responsabile, {
      tipo: 'straordinaria',
      eseguitoIl: '2026-10-12',
      eseguitoDaTesto: 'Marco',
      esito: 'negativo',
      note: 'Guarnizione rotta',
      apriNc: true,
    });
    const ncId = neg.json<{ ncId: string | null }>().ncId;
    expect(ncId).toBeTruthy();
    const [nc] = await admin<{ titolo: string; descrizione: string }[]>`
      select titolo, descrizione from non_conformita where id = ${ncId ?? ''}`;
    expect(nc).toEqual({
      titolo: 'Abbattitore: intervento di manutenzione con esito negativo',
      descrizione: 'Guarnizione rotta',
    });
    scheda = (await chiama('GET', base, responsabile)).json();
    expect(scheda.piani[0]?.prossimaIl).toBe('2027-01-10');
    expect(scheda.interventi.map((i) => i.esito)).toEqual(['negativo', 'positivo']);

    const audit = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log
      where tenant_id = ${tenantId} and entita_tipo like 'manutenzione_%' order by id`;
    expect(audit).toEqual([
      { entita_tipo: 'manutenzione_piano', azione: 'crea' },
      { entita_tipo: 'manutenzione_intervento', azione: 'crea' },
      { entita_tipo: 'manutenzione_piano', azione: 'modifica' },
      { entita_tipo: 'manutenzione_intervento', azione: 'crea' },
    ]);

    // Regole: piano obbligatorio per i programmati, allegati della sede, NC solo se negativo.
    const errore = async (corpo: object) =>
      chiama('POST', `${base}/interventi`, responsabile, {
        eseguitoIl: '2026-10-12',
        eseguitoDaTesto: 'x',
        esito: 'positivo',
        ...corpo,
      });
    expect((await errore({ tipo: 'programmata' })).statusCode).toBe(400);
    expect((await errore({ tipo: 'straordinaria', apriNc: true })).statusCode).toBe(400);
    expect(codiceErrore(await errore({ tipo: 'programmata', pianoId: randomUUID() }))).toBe(
      'PIANO_NON_VALIDO',
    );
    expect(codiceErrore(await errore({ tipo: 'straordinaria', allegati: [randomUUID()] }))).toBe(
      'ALLEGATO_NON_VALIDO',
    );
    // Piano disattivato: niente interventi programmati.
    await chiama('PATCH', `${base}/piani/${pianoId}`, amministratore, { attivo: false });
    expect(codiceErrore(await errore({ tipo: 'programmata', pianoId }))).toBe('PIANO_NON_VALIDO');

    // Ambito: altra sede e altra azienda.
    const dipendente2 = await membro('dipendente', [s2]);
    expect(
      (
        await chiama('POST', `${base}/interventi`, dipendente2, {
          tipo: 'straordinaria',
          eseguitoIl: '2026-10-12',
          eseguitoDaTesto: 'x',
          esito: 'positivo',
        })
      ).statusCode,
    ).toBe(404);
    const altra = await azienda();
    expect(
      (
        await chiama(
          'POST',
          `${altra.t}/sedi/${altra.s1}/attrezzature/${a.id}/interventi`,
          altra.amministratore,
          {
            tipo: 'straordinaria',
            eseguitoIl: '2026-10-12',
            eseguitoDaTesto: 'x',
            esito: 'positivo',
          },
        )
      ).statusCode,
    ).toBe(404);
  });
});
