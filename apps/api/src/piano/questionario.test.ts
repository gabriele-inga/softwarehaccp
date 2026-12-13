/** Piano guidato da questionario (F-153): fasi, sezioni vuote compilate, bozza, permessi, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Dettaglio {
  sezioni: { id: string; chiave: string; contenuto: string }[];
  fasi: { id: string; nome: string; precedenti: string[] }[];
}

describe('questionario del piano', () => {
  it('prepara fasi e sezioni vuote senza sovrascrivere, solo in bozza e con permesso', async () => {
    const { t, tenantId, amministratore, membro } = await azienda();
    const piano = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano' })).json<{
      id: string;
      versione: { id: string };
    }>();
    const v = piano.versione.id;
    const dettaglio = async () =>
      (await chiama('GET', `${t}/piani/${piano.id}`, amministratore)).json<Dettaglio>();

    // Una sezione già scritta resta com'è.
    const attivita = (await dettaglio()).sezioni.find((s) => s.chiave === 'attivita');
    await chiama('PATCH', `${t}/versioni/${v}/sezioni/${attivita?.id ?? ''}`, amministratore, {
      contenuto: 'Testo del consulente',
    });

    const risposte = {
      tipologia: 'gastronomia',
      fasi: ['cottura', 'ricevimento', 'somministrazione'],
      attrezzature: ['friggitrice'],
      prodotti: 'Primi piatti',
    };
    const dipendente = await membro('dipendente', '*');
    expect(
      (await chiama('POST', `${t}/versioni/${v}/questionario`, dipendente, risposte)).statusCode,
    ).toBe(403);
    expect(
      (
        await chiama('POST', `${t}/versioni/${v}/questionario`, amministratore, {
          ...risposte,
          fasi: [],
        })
      ).statusCode,
    ).toBe(400);

    const r = await chiama('POST', `${t}/versioni/${v}/questionario`, amministratore, risposte);
    expect(r.statusCode).toBe(201);
    expect(r.json()).toEqual({
      fasi: 3,
      sezioniCompilate: ['prodotti', 'prerequisiti', 'processo', 'registrazioni'],
      sezioniSaltate: ['attivita'],
    });
    const d = await dettaglio();
    expect(d.fasi.map((f) => f.nome)).toEqual([
      'Ricevimento delle merci',
      'Cottura',
      'Somministrazione',
    ]);
    expect(d.fasi[1]?.precedenti).toEqual([d.fasi[0]?.id]);
    expect(d.sezioni.find((s) => s.chiave === 'attivita')?.contenuto).toBe('Testo del consulente');
    expect(d.sezioni.find((s) => s.chiave === 'prodotti')?.contenuto).toContain('Primi piatti');
    expect(d.sezioni.find((s) => s.chiave === 'pericoli')?.contenuto).toBe('');

    // Una seconda volta no: la bozza ha già le fasi.
    expect(
      codiceErrore(
        await chiama('POST', `${t}/versioni/${v}/questionario`, amministratore, risposte),
      ),
    ).toBe('FASI_GIA_PRESENTI');

    const audit = await admin<{ entita_tipo: string; n: number }[]>`
      select entita_tipo, count(*)::int as n from audit_log
      where tenant_id = ${tenantId} and dopo->>'origine' = 'questionario'
      group by entita_tipo order by entita_tipo`;
    expect(audit).toEqual([
      { entita_tipo: 'fase_processo', n: 3 },
      { entita_tipo: 'piano_sezione', n: 4 },
    ]);

    // Versione approvata: non si tocca.
    const altro = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Altro' })).json<{
      versione: { id: string };
    }>();
    await admin`update piano_versione set stato = 'approvata' where id = ${altro.versione.id}`;
    expect(
      codiceErrore(
        await chiama(
          'POST',
          `${t}/versioni/${altro.versione.id}/questionario`,
          amministratore,
          risposte,
        ),
      ),
    ).toBe('VERSIONE_NON_MODIFICABILE');
  });
});
