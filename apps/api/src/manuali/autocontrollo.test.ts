/**
 * Manuale di autocontrollo (F-210): bozza per tipologia con i testi di partenza, composizione con
 * i dati della sola sede, voci "da completare", generazione del PDF come nuova versione del
 * manuale HACCP (F-174) con una sola bozza alla volta, permessi, ambito di sede, tenant e audit.
 */
import { randomUUID } from 'node:crypto';
import { DISCLAIMER_EXPORT, escapa } from '@haccp/pdf-templates';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin, exportAccodati } = appTest;

interface Capitolo {
  chiave: string;
  testo: string;
  daCompletare: string[];
  procedure: { codice: string; stato: string; proceduraId: string | null }[];
}
interface Manuale {
  bozza: { id: string; tipologia: string; aggiornatoDa: string; generatoIl: string | null } | null;
  capitoli: Capitolo[];
  dati: { locali: string[]; procedure: { titolo: string }[] } | null;
  manuale: { documentoId: string; versioneInAttesa: number | null } | null;
  ultimaGenerazione: { exportId: string; stato: string } | null;
  puoGenerare: boolean;
}

describe('manuale di autocontrollo per tipologia di attività', () => {
  it('bozza, composizione, generazione come versione del manuale, permessi e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const url = (s: string) => `${t}/sedi/${s}/manuale-autocontrollo`;
    const leggi = async (u = amministratore, s = s1) =>
      (await chiama('GET', url(s), u)).json<Manuale>();
    const capitolo = (m: Manuale, k: string) => m.capitoli.find((c) => c.chiave === k);

    // Dati della sede (e di un'altra sede, che non deve comparire).
    await chiama('POST', `${t}/sedi/${s1}/locali`, amministratore, { nome: 'Cucina' });
    await chiama('POST', `${t}/sedi/${s2}/locali`, amministratore, { nome: 'Locale S2' });
    const proc = await chiama('POST', `${t}/procedure`, amministratore, {
      modelloCodice: 'pulizia-sanificazione',
      sedeId: s1,
    });
    expect(proc.statusCode).toBe(201);

    // Nessuna bozza: niente capitoli.
    expect(await leggi()).toMatchObject({ bozza: null, capitoli: [], dati: null, manuale: null });

    // Creazione con la tipologia: testi di partenza e procedure proposte.
    let res = await chiama('PUT', url(s1), amministratore, { tipologia: 'negozio' });
    expect(res.statusCode).toBe(200);
    let m = res.json<Manuale>();
    expect(m.bozza).toMatchObject({ tipologia: 'negozio', generatoIl: null });
    expect(capitolo(m, 'prodotti')?.testo).toContain('ingredienti');
    expect(capitolo(m, 'temperature')?.procedure.map((p) => p.codice)).not.toContain('cottura');
    expect(capitolo(m, 'pulizia')?.procedure[0]).toMatchObject({
      codice: 'pulizia-sanificazione',
      stato: 'bozza',
      proceduraId: proc.json<{ id: string }>().id,
    });
    expect(capitolo(m, 'temperature')?.daCompletare).toContain('Valori segnati «da definire»');
    expect(capitolo(m, 'diagramma_flusso')?.daCompletare).toContain('Piano HACCP approvato');
    expect(m.dati?.locali).toEqual(['Cucina']);
    const id = m.bozza?.id ?? '';

    // Modifica di un capitolo e cambio di tipologia (cottura tra le procedure proposte).
    res = await chiama('PUT', url(s1), amministratore, {
      tipologia: 'ristorante',
      capitoli: { prodotti: 'Primi piatti e dolci della casa.' },
    });
    m = res.json<Manuale>();
    expect(capitolo(m, 'prodotti')).toMatchObject({ testo: 'Primi piatti e dolci della casa.' });
    expect(capitolo(m, 'temperature')?.procedure.map((p) => p.codice)).toContain('cottura');
    // Salvare senza cambiare nulla non scrive nell'audit.
    await chiama('PUT', url(s1), amministratore, { tipologia: 'ristorante' });
    // Capitolo inesistente o tipologia sconosciuta: 400.
    expect(
      (await chiama('PUT', url(s1), amministratore, { tipologia: 'bar', capitoli: { boh: 'x' } }))
        .statusCode,
    ).toBe(400);
    expect(
      (await chiama('PUT', url(s1), amministratore, { tipologia: 'pizzeria' })).statusCode,
    ).toBe(400);

    const log = await admin<{ azione: string; prima: unknown; dopo: Record<string, unknown> }[]>`
      select azione, prima, dopo from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'manuale_autocontrollo' and entita_id = ${id}
       order by id`;
    expect(log.map((l) => l.azione)).toEqual(['crea', 'modifica']);
    expect(log[1]).toMatchObject({
      prima: { tipologia: 'negozio', capitoli: { prodotti: expect.any(String) as string } },
      dopo: { tipologia: 'ristorante', capitoli: { prodotti: 'Primi piatti e dolci della casa.' } },
    });

    // Generazione: prepara il manuale HACCP della sede e accoda il PDF.
    res = await chiama('POST', `${url(s1)}/genera`, amministratore);
    expect(res.statusCode).toBe(202);
    const { exportId, documentoId } = res.json<{ exportId: string; documentoId: string }>();
    expect(exportAccodati).toContainEqual({ tenantId, exportId });
    const [e] = await admin<
      { tipo: string; sede_id: string; parametri: Record<string, unknown> }[]
    >`
      select tipo, sede_id, parametri from export_job where id = ${exportId}`;
    expect(e).toMatchObject({
      tipo: 'manuale_autocontrollo',
      sede_id: s1,
      parametri: {
        manualeId: id,
        documentoId,
        tipologia: 'ristorante',
        capitoli: expect.objectContaining({
          prodotti: 'Primi piatti e dolci della casa.',
        }) as object,
      },
    });
    m = await leggi();
    expect(m.manuale).toEqual({ documentoId, versioneInAttesa: null });
    expect(m.ultimaGenerazione).toEqual({ exportId, stato: 'in_coda' });
    expect(m.bozza?.generatoIl).not.toBeNull();
    const manualeHaccp = (
      await chiama('GET', `${t}/sedi/${s1}/manuale-haccp`, amministratore)
    ).json<{
      dettaglio: { documento: { id: string } } | null;
    }>();
    expect(manualeHaccp.dettaglio?.documento.id).toBe(documentoId);
    const [gen] = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId}
       and entita_tipo = 'manuale_autocontrollo' and azione = 'export'`;
    expect(gen?.azione).toBe('export');
    // L'esportazione non si chiede direttamente.
    expect(
      codiceErrore(
        await chiama('POST', `${t}/export`, amministratore, {
          tipo: 'manuale_autocontrollo',
          sedeId: s1,
        }),
      ),
    ).toBe('TIPO_NON_RICHIEDIBILE');

    // Con una versione del manuale in attesa di approvazione non se ne genera un'altra (409).
    const fileId = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da)
      values (${fileId}, ${tenantId}, ${s1}, 'documenti', ${`t/${tenantId}/${fileId}`}, 'manuale.pdf', 'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id})`;
    await admin`insert into documento_versione (tenant_id, sede_id, documento_id, numero, file_id, caricata_da, stato)
      values (${tenantId}, ${s1}, ${documentoId}, 1, ${fileId}, ${amministratore.id}, 'bozza')`;
    expect((await leggi()).manuale).toEqual({ documentoId, versioneInAttesa: 1 });
    expect(codiceErrore(await chiama('POST', `${url(s1)}/genera`, amministratore))).toBe(
      'VERSIONE_IN_APPROVAZIONE',
    );

    // Senza bozza non si genera.
    expect(codiceErrore(await chiama('POST', `${url(s2)}/genera`, amministratore))).toBe(
      'NON_TROVATO',
    );

    // Permessi: il consulente compone (documenti in scrittura); chi legge soltanto no.
    const consulente = await membro('consulente', '*');
    expect((await chiama('GET', url(s1), consulente)).statusCode).toBe(200);
    expect(
      (await chiama('PUT', url(s2), consulente, { tipologia: 'bar' })).json<Manuale>().bozza,
    ).toMatchObject({ tipologia: 'bar' });
    // L'esportazione è personale: il consulente non vede quella dell'amministratore.
    expect((await leggi(consulente)).ultimaGenerazione).toBeNull();
    for (const ruolo of ['dipendente', 'auditor']) {
      const u = await membro(ruolo, '*');
      expect(codiceErrore(await chiama('GET', url(s1), u)), ruolo).toBe('PERMESSO_NEGATO');
      expect(codiceErrore(await chiama('PUT', url(s1), u, { tipologia: 'bar' })), ruolo).toBe(
        'PERMESSO_NEGATO',
      );
      expect(codiceErrore(await chiama('POST', `${url(s1)}/genera`, u)), ruolo).toBe(
        'PERMESSO_NEGATO',
      );
    }

    // Ambito di sede e altra azienda.
    const limitato = await membro('responsabile_haccp', [s1]);
    expect((await chiama('GET', url(s1), limitato)).statusCode).toBe(200);
    expect((await chiama('GET', url(s2), limitato)).statusCode).toBe(404);
    expect((await chiama('PUT', url(s2), limitato, { tipologia: 'bar' })).statusCode).toBe(404);
    const altra = await azienda();
    expect(codiceErrore(await chiama('GET', url(s1), altra.amministratore))).toBe('NON_TROVATO');
    expect(
      codiceErrore(
        await chiama('GET', `${altra.t}/sedi/${s1}/manuale-autocontrollo`, altra.amministratore),
      ),
    ).toBe('NON_TROVATO');
  });

  it('anteprima HTML prima di generare: stesso contenuto, escape, CSP, permessi e ambito', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const url = (s: string) => `${t}/sedi/${s}/manuale-autocontrollo`;
    const anteprima = (u = amministratore, s = s1) => chiama('GET', `${url(s)}/anteprima`, u);

    // Senza bozza non c'è anteprima.
    expect(codiceErrore(await anteprima())).toBe('NON_TROVATO');
    const ostile = '<script>alert(1)</script><img src=x onerror="alert(2)">';
    await chiama('PUT', url(s1), amministratore, {
      tipologia: 'ristorante',
      capitoli: { prodotti: `Primi piatti ${ostile}` },
    });

    const res = await anteprima();
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['content-security-policy']).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['cache-control']).toBe('no-store');
    const html = res.body;
    expect(html).toMatch(/^<!doctype html>/);
    expect(html).toContain('<h1>Manuale di autocontrollo</h1>');
    expect(html).toContain('Tipologia di attività: Ristorante');
    expect(html).toContain('Descrizione dei prodotti');
    expect(html).toContain('Primi piatti &lt;script&gt;alert(1)&lt;/script&gt;&lt;img');
    expect(html.toLowerCase()).not.toContain('<script');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain(escapa(DISCLAIMER_EXPORT));
    expect(html).toContain('Anteprima del');
    // Solo la sede chiesta: il testo salvato per un'altra sede non compare.
    await chiama('PUT', url(s2), amministratore, {
      tipologia: 'bar',
      capitoli: { prodotti: 'Solo nella sede S2' },
    });
    expect((await anteprima()).body).not.toContain('Solo nella sede S2');
    // Le altre risposte dell'api mantengono la CSP generale.
    expect((await chiama('GET', url(s1), amministratore)).headers['content-security-policy']).toBe(
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    // Una lettura: nessuna esportazione accodata.
    expect(
      (await chiama('GET', url(s1), amministratore)).json<Manuale>().ultimaGenerazione,
    ).toBeNull();

    // Permessi: come la bozza (documenti in scrittura).
    expect((await anteprima(await membro('consulente', '*'))).statusCode).toBe(200);
    for (const ruolo of ['dipendente', 'auditor']) {
      expect(codiceErrore(await anteprima(await membro(ruolo, '*'))), ruolo).toBe(
        'PERMESSO_NEGATO',
      );
    }
    // Ambito di sede e altra azienda.
    const limitato = await membro('responsabile_haccp', [s1]);
    expect((await anteprima(limitato)).statusCode).toBe(200);
    expect(codiceErrore(await anteprima(limitato, s2))).toBe('NON_TROVATO');
    const altra = await azienda();
    expect(codiceErrore(await anteprima(altra.amministratore))).toBe('NON_TROVATO');
    expect(
      codiceErrore(
        await chiama(
          'GET',
          `${altra.t}/sedi/${s1}/manuale-autocontrollo/anteprima`,
          altra.amministratore,
        ),
      ),
    ).toBe('NON_TROVATO');
  });

  it('capitolo dei prodotti con le schede prodotto (F-322); altre aziende escluse', async () => {
    const a = await azienda();
    const b = await azienda();
    const url = `${a.t}/sedi/${a.s1}/manuale-autocontrollo`;
    await chiama('PUT', url, a.amministratore, { tipologia: 'ristorante' });
    const leggi = async () =>
      (await chiama('GET', url, a.amministratore)).json<{
        capitoli: Capitolo[];
        dati: { prodotti: { nome: string; contiene: string[]; campi: object }[] };
      }>();
    let m = await leggi();
    expect(m.dati.prodotti).toEqual([]);
    expect(m.capitoli.find((c) => c.chiave === 'prodotti')?.daCompletare).toContain(
      'Prodotti finiti (ricette di tipo «prodotto»)',
    );

    const farina = (
      await chiama('POST', `${a.t}/materie-prime`, a.amministratore, { nome: 'Farina' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${a.t}/materie-prime/${farina}/scheda`, a.amministratore, {
      allergeni: ['glutine'],
      tracce: [],
    });
    const pane = (await chiama('POST', `${a.t}/ricette`, a.amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    await chiama('PUT', `${a.t}/ricette/${pane}/composizione`, a.amministratore, {
      righe: [{ materiaPrimaId: farina, quantita: 1, unita: 'kg' }],
    });
    await chiama('POST', `${a.t}/ricette`, a.amministratore, {
      nome: 'Impasto',
      tipo: 'semilavorato',
    });
    await chiama('POST', `${b.t}/ricette`, b.amministratore, { nome: 'Pane di B' });

    m = await leggi();
    expect(m.dati.prodotti).toHaveLength(1);
    expect(m.dati.prodotti[0]).toMatchObject({
      nome: 'Pane',
      contiene: ['Cereali contenenti glutine'],
      campi: { usoPrevisto: null },
    });
    expect(m.capitoli.find((c) => c.chiave === 'prodotti')?.daCompletare).toContain(
      'Schede prodotto da compilare (1)',
    );

    const scheda = await chiama('PUT', `${a.t}/ricette/${pane}/scheda-prodotto`, a.amministratore, {
      usoPrevisto: 'Consumo dopo la cottura',
    });
    expect(scheda.statusCode, scheda.body).toBe(200);
    m = await leggi();
    expect(m.dati.prodotti[0]?.campi).toMatchObject({ usoPrevisto: 'Consumo dopo la cottura' });
    expect(m.capitoli.find((c) => c.chiave === 'prodotti')?.daCompletare).not.toContain(
      'Schede prodotto da compilare (1)',
    );
  });
});
