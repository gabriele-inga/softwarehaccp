/** NC (F-054): commenti, allegati, filtri dell'elenco; isolamento di sede. */
import { createHash } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { archivio } = appTest;
const PDF = Buffer.from('%PDF-1.7\nverbale di prova');

async function carica(u: Utente, t: string, sedeId: string, funzionalita = 'nc') {
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'verbale.pdf',
    mime: 'application/pdf',
    dimensione: PDF.length,
    sha256: createHash('sha256').update(PDF).digest('hex'),
    funzionalita,
    sedeId,
  });
  const { fileId, url, headers } = res.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, PDF);
  expect((await chiama('POST', `${t}/file/${fileId}/conferma`, u)).statusCode).toBe(200);
  return fileId;
}

interface Dettaglio {
  eventi: { tipo: string; dati: Record<string, unknown> }[];
}

describe('commenti, allegati e filtri delle NC', () => {
  it('commento e allegato nello storico; file di altre sedi rifiutati; niente dopo la chiusura', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);
    const altraSede = await membro('dipendente', [s2]);
    const nc = (
      await chiama('POST', `${t}/sedi/${s1}/nc`, dipendente, { titolo: 'Frigo rotto' })
    ).json<{ id: string }>();

    let res = await chiama('POST', `${t}/nc/${nc.id}/commenti`, dipendente, {
      testo: 'Chiamato il tecnico',
    });
    expect(res.statusCode).toBe(200);
    const fileId = await carica(dipendente, t, s1);
    res = await chiama('POST', `${t}/nc/${nc.id}/allegati`, dipendente, { fileId });
    expect(res.json<Dettaglio>().eventi.map((e) => [e.tipo, e.dati])).toEqual([
      ['creata', expect.any(Object)],
      ['commento', { testo: 'Chiamato il tecnico' }],
      ['allegato', { fileId, nome: 'verbale.pdf', mime: 'application/pdf' }],
    ]);

    const fileS2 = await carica(amministratore, t, s2);
    expect(
      codiceErrore(
        await chiama('POST', `${t}/nc/${nc.id}/allegati`, dipendente, { fileId: fileS2 }),
      ),
    ).toBe('FILE_NON_VALIDO');
    const fileRegistri = await carica(dipendente, t, s1, 'registri');
    expect(
      codiceErrore(
        await chiama('POST', `${t}/nc/${nc.id}/allegati`, dipendente, { fileId: fileRegistri }),
      ),
    ).toBe('FILE_NON_VALIDO');
    expect(
      (await chiama('POST', `${t}/nc/${nc.id}/commenti`, altraSede, { testo: 'x' })).statusCode,
    ).toBe(404);

    await chiama('POST', `${t}/nc/${nc.id}/transizioni`, amministratore, { a: 'annullata' });
    expect(
      codiceErrore(
        await chiama('POST', `${t}/nc/${nc.id}/commenti`, amministratore, { testo: 'x' }),
      ),
    ).toBe('NC_CHIUSA');
  });

  it('filtri: stato, gravità, periodo', async () => {
    const { t, s1, amministratore } = await azienda();
    const [minore, maggiore] = (
      await chiama('PUT', `${t}/gravita-nc`, amministratore, {
        gravita: [
          { nome: 'Minore', colore: 'giallo' },
          { nome: 'Maggiore', colore: 'rosso' },
        ],
      })
    ).json<{ gravita: { id: string }[] }>().gravita;
    const apri = (titolo: string, gravitaId: string | undefined, rilevataIl: string) =>
      chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo, gravitaId, rilevataIl });
    await apri('A', minore?.id, '2026-01-10T10:00:00Z');
    await apri('B', maggiore?.id, '2026-02-10T10:00:00Z');
    const c = (await apri('C', maggiore?.id, '2026-03-10T10:00:00Z')).json<{ id: string }>();
    await chiama('POST', `${t}/nc/${c.id}/transizioni`, amministratore, { a: 'annullata' });
    const titoli = async (q: string) =>
      (await chiama('GET', `${t}/sedi/${s1}/nc${q}`, amministratore))
        .json<{ nc: { titolo: string }[] }>()
        .nc.map((n) => n.titolo);
    expect(await titoli('')).toEqual(['C', 'B', 'A']);
    expect(await titoli('?stato=attive')).toEqual(['B', 'A']);
    expect(await titoli(`?gravita=${maggiore?.id ?? ''}`)).toEqual(['C', 'B']);
    expect(await titoli('?dal=2026-02-01&al=2026-02-28')).toEqual(['B']);
    expect(await titoli('?al=2026-01-10')).toEqual(['A']);
  });
});
