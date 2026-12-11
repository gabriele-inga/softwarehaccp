/**
 * F-225: anagrafica dei prodotti di pulizia, scheda allegata, collegamento alle voci del piano e
 * prodotto nello storico per addetto. Permessi, ambito dell'azienda e audit.
 */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin, archivio } = appTest;

async function caricaScheda(
  t: string,
  u: Parameters<typeof chiama>[2],
  opzioni: { funzionalita?: string; sedeId?: string | null } = {},
) {
  const contenuto = Buffer.from('%PDF-1.7\nscheda tecnica di prova');
  const avvio = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'scheda.pdf',
    mime: 'application/pdf',
    dimensione: contenuto.length,
    sha256: createHash('sha256').update(contenuto).digest('hex'),
    funzionalita: opzioni.funzionalita ?? 'registri',
    sedeId: opzioni.sedeId ?? null,
  });
  expect(avvio.statusCode).toBe(201);
  const { fileId, url, headers } = avvio.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, contenuto);
  expect((await chiama('POST', `${t}/file/${fileId}/conferma`, u)).statusCode).toBe(200);
  return fileId;
}

interface Prodotto {
  id: string;
  nome: string;
  attivo: boolean;
  schedaFileId: string | null;
}

describe('prodotti di pulizia (F-225)', () => {
  it('anagrafica: creazione, nome unico, scheda, modifica, disattivazione e audit', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const scheda = await caricaScheda(t, amministratore);
    // ESEMPIO – valore dimostrativo: dosaggio e tempo di contatto vengono dalla scheda tecnica.
    const nuovo = (corpo: object, u = amministratore) =>
      chiama('POST', `${t}/prodotti-pulizia`, u, corpo);
    const res = await nuovo({
      nome: 'Sgrassante alcalino',
      tipo: 'detergente',
      dosaggio: '20 ml per litro',
      tempoContattoMinuti: 5,
      risciacquo: true,
      schedaFileId: scheda,
    });
    expect(res.statusCode).toBe(201);
    const p = res.json<Prodotto>();
    expect(p).toMatchObject({
      nome: 'Sgrassante alcalino',
      tipo: 'detergente',
      dosaggio: '20 ml per litro',
      tempoContattoMinuti: 5,
      risciacquo: true,
      schedaFileId: scheda,
      attivo: true,
    });
    // Senza dosaggio né tempi: nessun valore predefinito.
    const sanificante = (
      await nuovo({ nome: 'Sanificante', tipo: 'sanificante' })
    ).json<Prodotto>();
    expect(sanificante).toMatchObject({
      dosaggio: null,
      tempoContattoMinuti: null,
      risciacquo: null,
    });
    expect(codiceErrore(await nuovo({ nome: 'Sanificante', tipo: 'detergente' }))).toBe(
      'NOME_DUPLICATO',
    );
    expect(
      (await nuovo({ nome: 'x', tipo: 'detergente', tempoContattoMinuti: 2000 })).statusCode,
    ).toBe(400);
    // Scheda: solo un file caricato dei registri, aziendale.
    const documento = await caricaScheda(t, amministratore, { funzionalita: 'documenti' });
    expect(
      codiceErrore(await nuovo({ nome: 'y', tipo: 'detergente', schedaFileId: documento })),
    ).toBe('FILE_NON_VALIDO');
    const diSede = await caricaScheda(t, amministratore, { sedeId: s1 });
    expect(codiceErrore(await nuovo({ nome: 'y', tipo: 'detergente', schedaFileId: diSede }))).toBe(
      'FILE_NON_VALIDO',
    );

    // Il Dipendente legge l'anagrafica e la scheda, non la modifica.
    const dipendente = await membro('dipendente', [s1]);
    const elenco = await chiama('GET', `${t}/prodotti-pulizia`, dipendente);
    expect(elenco.json<{ prodotti: Prodotto[] }>().prodotti.map((x) => x.nome)).toEqual([
      'Sanificante',
      'Sgrassante alcalino',
    ]);
    expect((await chiama('GET', `${t}/file/${scheda}/download`, dipendente)).statusCode).toBe(200);
    expect((await nuovo({ nome: 'z', tipo: 'detergente' }, dipendente)).statusCode).toBe(403);
    expect(
      (await chiama('PATCH', `${t}/prodotti-pulizia/${p.id}`, dipendente, { attivo: false }))
        .statusCode,
    ).toBe(403);

    const modifica = (corpo: object, id = p.id) =>
      chiama('PATCH', `${t}/prodotti-pulizia/${id}`, amministratore, corpo);
    expect(codiceErrore(await modifica({ nome: 'Sanificante' }))).toBe('NOME_DUPLICATO');
    const cambiato = await modifica({ dosaggio: '30 ml per litro', attivo: false });
    expect(cambiato.json()).toMatchObject({ dosaggio: '30 ml per litro', attivo: false });
    expect((await modifica({ attivo: true }, randomUUID())).statusCode).toBe(404);

    // Altra azienda: non vede né modifica.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/prodotti-pulizia`, altra.amministratore)).json(),
    ).toEqual({ prodotti: [] });
    expect(
      (
        await chiama('PATCH', `${altra.t}/prodotti-pulizia/${p.id}`, altra.amministratore, {
          attivo: true,
        })
      ).statusCode,
    ).toBe(404);

    const voci = await admin<{ azione: string; prima: unknown; dopo: unknown }[]>`
      select azione, prima, dopo from audit_log
      where entita_tipo = 'prodotto_pulizia' and entita_id = ${p.id} order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica']);
    expect(voci[1]).toMatchObject({
      prima: { dosaggio: '20 ml per litro', attivo: true },
      dopo: { dosaggio: '30 ml per litro', attivo: false },
    });
  });

  it('voce del piano con prodotto e verifica; prodotto nello storico per addetto', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const prodotto = (
      await chiama('POST', `${t}/prodotti-pulizia`, amministratore, {
        nome: 'Detergente neutro',
        tipo: 'detergente',
        dosaggio: '10 ml per litro', // ESEMPIO – valore dimostrativo
      })
    ).json<Prodotto>();
    const res = await chiama('POST', `${t}/sedi/${s1}/piano-pulizie`, amministratore, {
      superficie: 'Tagliere',
      prodottoId: prodotto.id,
      verifica: 'Controllo visivo',
      // ESEMPIO – valore dimostrativo: frequenza solo per poter registrare.
      frequenza: {
        tipo: 'ricorrente',
        periodo: 'giornaliera',
        orari: ['00:00'],
        finestraMinuti: 1440,
      },
    });
    expect(res.statusCode).toBe(201);
    const voce = res.json<{ id: string; puntoId: string }>();
    expect(res.json()).toMatchObject({
      prodotto: null,
      prodottoId: prodotto.id,
      prodottoAnagrafica: { nome: 'Detergente neutro', dosaggio: '10 ml per litro' },
      verifica: 'Controllo visivo',
    });

    // Un prodotto di un'altra azienda o disattivato non si collega.
    const altra = await azienda();
    const estraneo = (
      await chiama('POST', `${altra.t}/prodotti-pulizia`, altra.amministratore, {
        nome: 'Altro',
        tipo: 'sanificante',
      })
    ).json<Prodotto>();
    const modifica = (corpo: object) =>
      chiama('PATCH', `${t}/sedi/${s1}/piano-pulizie/${voce.id}`, amministratore, corpo);
    expect(codiceErrore(await modifica({ prodottoId: estraneo.id }))).toBe('PRODOTTO_NON_VALIDO');
    await chiama('PATCH', `${t}/prodotti-pulizia/${prodotto.id}`, amministratore, {
      attivo: false,
    });
    // Un prodotto disattivato resta sulla voce che già lo usa; un altro non si può scegliere.
    expect((await modifica({ verifica: 'Tampone' })).json()).toMatchObject({
      prodottoId: prodotto.id,
      verifica: 'Tampone',
    });
    const disattivo = (
      await chiama('POST', `${t}/prodotti-pulizia`, amministratore, {
        nome: 'Vecchio',
        tipo: 'detergente',
      })
    ).json<Prodotto>();
    await chiama('PATCH', `${t}/prodotti-pulizia/${disattivo.id}`, amministratore, {
      attivo: false,
    });
    expect(codiceErrore(await modifica({ prodottoId: disattivo.id }))).toBe('PRODOTTO_NON_VALIDO');

    const dipendente = await membro('dipendente', [s1]);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
          id: randomUUID(),
          puntoId: voce.puntoId,
          eseguitaIl: new Date().toISOString(),
          valori: { eseguita: true },
        })
      ).statusCode,
    ).toBe(201);
    const storico = await chiama('GET', `${t}/sedi/${s1}/piano-pulizie/storico`, amministratore);
    expect(storico.json<{ voci: unknown[] }>().voci).toEqual([
      expect.objectContaining({ superficie: 'Tagliere', prodotto: 'Detergente neutro' }),
    ]);

    const audit = await admin<{ azione: string; dopo: Record<string, unknown> }[]>`
      select azione, dopo from audit_log
      where entita_tipo = 'voce_piano_pulizie' and entita_id = ${voce.id} order by progressivo`;
    expect(audit[0]?.dopo).toMatchObject({ prodottoId: prodotto.id, verifica: 'Controllo visivo' });
    expect(audit[1]?.dopo).toEqual({ verifica: 'Tampone' });
  });
});
