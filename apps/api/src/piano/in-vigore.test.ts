/**
 * F-332: il Dipendente legge il piano «solo nella versione in vigore» (docs/08). Bozze,
 * versioni in approvazione e superate, confronto e proposte rispondono «non trovato»; l'Auditor
 * (lettura piena) vede tutto.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

interface Dettaglio {
  piano: { versione: { id: string; stato: string } | null };
  versioni: { id: string; stato: string }[];
  sezioni: { titolo: string }[];
  modificabile: boolean;
}

describe('piano: il Dipendente vede solo la versione in vigore (F-332)', () => {
  it('bozze, versioni superate, confronto e proposte: non trovato; l’in vigore sì', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);
    const auditor = await membro('auditor', [s1]);
    const nuovo = async (titolo: string) =>
      (await chiama('POST', `${t}/piani`, amministratore, { titolo })).json<{
        id: string;
        versione: { id: string };
      }>();
    const approva = async (v: string) => {
      await chiama('POST', `${t}/versioni/${v}/invia`, amministratore, {});
      const firma = (
        await chiama('POST', `${t}/firme`, amministratore, {
          entitaTipo: 'piano_versione',
          entitaId: v,
          azione: 'approva',
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
      const r = await chiama('POST', `${t}/versioni/${v}/esito`, amministratore, {
        esito: 'approvata',
        firmaId: firma,
      });
      expect(r.statusCode, r.body).toBe(200);
    };
    const revisione = async (pianoId: string) =>
      (await chiama('POST', `${t}/piani/${pianoId}/versioni`, amministratore, {})).json<{
        id: string;
      }>().id;

    // Piano A: v1 superata, v2 in vigore, v3 in bozza. Piano B: solo una bozza.
    const a = await nuovo('Piano A');
    const v1 = a.versione.id;
    await approva(v1);
    const v2 = await revisione(a.id);
    await approva(v2);
    const v3 = await revisione(a.id);
    const b = await nuovo('Piano B');

    const get = (u: Utente, url: string) => chiama('GET', `${t}${url}`, u);
    const elenco = (u: Utente) =>
      get(u, '/piani').then((r) =>
        r.json<{ piani: { id: string; versione: { id: string } | null }[] }>(),
      );

    // Elenco: solo il piano con una versione in vigore, con quella versione.
    expect((await elenco(dipendente)).piani).toEqual([
      expect.objectContaining({ id: a.id, versione: expect.objectContaining({ id: v2 }) }),
    ]);
    expect((await elenco(auditor)).piani.map((p) => p.id).sort()).toEqual([a.id, b.id].sort());

    // Dettaglio: di default l'in vigore, mai le altre versioni.
    const dettaglio = await get(dipendente, `/piani/${a.id}`);
    expect(dettaglio.statusCode, dettaglio.body).toBe(200);
    const d = dettaglio.json<Dettaglio>();
    expect(d.piano.versione).toMatchObject({ id: v2, stato: 'approvata' });
    expect(d.versioni.map((v) => v.id)).toEqual([v2]);
    expect(d.modificabile).toBe(false);
    for (const v of [v1, v3]) {
      expect(codiceErrore(await get(dipendente, `/piani/${a.id}?versione=${v}`))).toBe(
        'NON_TROVATO',
      );
      expect((await get(dipendente, `/versioni/${v}/prodotti`)).statusCode).toBe(404);
    }
    expect((await get(dipendente, `/versioni/${v2}/prodotti`)).statusCode).toBe(200);
    expect((await get(dipendente, `/piani/${b.id}`)).statusCode).toBe(404);
    const versioni = await get(dipendente, `/piani/${a.id}/versioni`);
    expect(versioni.json<{ versioni: { id: string }[] }>().versioni.map((v) => v.id)).toEqual([v2]);
    expect((await get(dipendente, `/piani/${a.id}/confronto?da=${v1}&a=${v2}`)).statusCode).toBe(
      404,
    );
    expect((await get(dipendente, `/piani/${a.id}/proposte`)).statusCode).toBe(404);

    // Riesame (F-228): nessuna proposta e solo la versione in vigore.
    const riesame = await get(dipendente, `/piani/${a.id}/riesame`);
    expect(riesame.statusCode, riesame.body).toBe(200);
    expect(riesame.json()).toMatchObject({
      proposteAperte: [],
      versioniPiano: [{ id: v2, stato: 'approvata' }],
    });

    // PDF di una bozza: non trovato prima ancora del permesso di export.
    const pdf = (versioneId: string) =>
      chiama('POST', `${t}/export`, dipendente, { tipo: 'piano', versioneId });
    expect((await pdf(v3)).statusCode).toBe(404);
    expect((await pdf(v2)).statusCode).toBe(403);

    // L'Auditor (lettura piena) vede ancora bozze, versioni passate e confronto.
    expect((await get(auditor, `/piani/${a.id}`)).json<Dettaglio>().piano.versione?.id).toBe(v3);
    expect((await get(auditor, `/piani/${a.id}?versione=${v1}`)).statusCode).toBe(200);
    expect((await get(auditor, `/piani/${a.id}/confronto?da=${v1}&a=${v2}`)).statusCode).toBe(200);
    expect((await get(auditor, `/piani/${b.id}`)).statusCode).toBe(200);
  });
});
