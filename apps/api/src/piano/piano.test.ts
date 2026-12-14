/** Piano HACCP (F-060): piani, sezioni, modifiche solo in bozza, ambito di sede, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Dettaglio {
  piano: { id: string; versione: { id: string; numero: number; stato: string } };
  sezioni: { id: string; titolo: string; contenuto: string }[];
  modificabile: boolean;
}

describe('piano HACCP', () => {
  it('nuovo piano con sezioni di partenza vuote; modifica, aggiunta, ordine, eliminazione', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const res = await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano HACCP' });
    expect(res.statusCode).toBe(201);
    const pianoId = res.json<{ id: string }>().id;
    const dettaglio = async () =>
      (await chiama('GET', `${t}/piani/${pianoId}`, amministratore)).json<Dettaglio>();
    let d = await dettaglio();
    expect(d.piano.versione).toMatchObject({ numero: 1, stato: 'bozza' });
    expect(d.modificabile).toBe(true);
    expect(d.sezioni.length).toBeGreaterThan(0);
    // Sezioni di partenza senza contenuto (nessun testo normativo precompilato).
    expect(d.sezioni.every((s) => s.contenuto === '')).toBe(true);

    const v = d.piano.versione.id;
    const [prima, seconda] = d.sezioni;
    const mod = await chiama(
      'PATCH',
      `${t}/versioni/${v}/sezioni/${prima?.id ?? ''}`,
      amministratore,
      {
        contenuto: '## Attività\n<script>x</script>Trattoria con **cucina**',
      },
    );
    expect(mod.json()).toMatchObject({ contenuto: '## Attività\nxTrattoria con **cucina**' });
    const nuova = await chiama('POST', `${t}/versioni/${v}/sezioni`, amministratore, {
      titolo: 'Allergeni',
    });
    expect(nuova.statusCode).toBe(201);
    const nuovaId = nuova.json<{ id: string }>().id;
    await chiama('DELETE', `${t}/versioni/${v}/sezioni/${seconda?.id ?? ''}`, amministratore);
    d = await dettaglio();
    expect(d.sezioni.some((s) => s.id === seconda?.id)).toBe(false);
    expect(d.sezioni.at(-1)?.titolo).toBe('Allergeni');
    const ordine = [nuovaId, ...d.sezioni.filter((s) => s.id !== nuovaId).map((s) => s.id)];
    const riordino = await chiama('PUT', `${t}/versioni/${v}/sezioni/ordine`, amministratore, {
      ordine,
    });
    expect(riordino.json<{ sezioni: { id: string }[] }>().sezioni.map((s) => s.id)).toEqual(ordine);
    expect(
      codiceErrore(
        await chiama('PUT', `${t}/versioni/${v}/sezioni/ordine`, amministratore, {
          ordine: ordine.slice(1),
        }),
      ),
    ).toBe('ORDINE_NON_VALIDO');

    // Fuori dalla bozza nulla è modificabile.
    await admin`update piano_versione set stato = 'in_approvazione' where id = ${v}`;
    expect(
      codiceErrore(
        await chiama('PATCH', `${t}/versioni/${v}/sezioni/${nuovaId}`, amministratore, {
          titolo: 'x',
        }),
      ),
    ).toBe('VERSIONE_NON_MODIFICABILE');
    expect(
      codiceErrore(
        await chiama('POST', `${t}/versioni/${v}/sezioni`, amministratore, { titolo: 'x' }),
      ),
    ).toBe('VERSIONE_NON_MODIFICABILE');
    expect((await dettaglio()).modificabile).toBe(false);

    const audit = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log
      where tenant_id = ${tenantId} and entita_tipo like 'piano%' order by id`;
    expect(audit).toEqual([
      { entita_tipo: 'piano', azione: 'crea' },
      { entita_tipo: 'piano_sezione', azione: 'modifica' },
      { entita_tipo: 'piano_sezione', azione: 'crea' },
      { entita_tipo: 'piano_sezione', azione: 'elimina' },
      { entita_tipo: 'piano_versione', azione: 'modifica' },
    ]);
  });

  it('permessi e ambito: piani aziendali e di sede, Dipendente in sola lettura, altra azienda', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const crea = async (titolo: string, sedeId: string | null) =>
      (await chiama('POST', `${t}/piani`, amministratore, { titolo, sedeId })).json<{
        id: string;
      }>().id;
    await crea('Aziendale', null);
    await crea('Sede 1', s1);
    const sede2 = await crea('Sede 2', s2);
    const consulente = await membro('consulente', [s1]);
    const titoli = (await chiama('GET', `${t}/piani`, consulente))
      .json<{ piani: { titolo: string }[] }>()
      .piani.map((p) => p.titolo);
    expect(titoli.sort()).toEqual(['Aziendale', 'Sede 1']);
    expect((await chiama('GET', `${t}/piani/${sede2}`, consulente)).statusCode).toBe(404);

    const dipendente = await membro('dipendente', [s1]);
    // Il Dipendente legge il piano (lettura) ma non lo modifica. F-332: solo la versione in
    // vigore, e qui sono tutti in bozza: nessun piano visibile.
    const elenco = await chiama('GET', `${t}/piani`, dipendente);
    expect(elenco.statusCode).toBe(200);
    expect(elenco.json<{ piani: unknown[] }>().piani).toEqual([]);
    const [p] = (await chiama('GET', `${t}/piani`, consulente)).json<{
      piani: { id: string; versione: { id: string } }[];
    }>().piani;
    expect((await chiama('GET', `${t}/piani/${p?.id ?? ''}`, dipendente)).statusCode).toBe(404);
    expect(
      (
        await chiama('POST', `${t}/versioni/${p?.versione.id ?? ''}/sezioni`, dipendente, {
          titolo: 'x',
        })
      ).statusCode,
    ).toBe(403);
    expect((await chiama('POST', `${t}/piani`, dipendente, { titolo: 'x' })).statusCode).toBe(403);

    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/piani/${sede2}`, altra.amministratore)).statusCode,
    ).toBe(404);
  });
});
