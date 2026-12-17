/**
 * Etichetta di prodotto (F-304): etichetta vuota, compilazione, anteprima composta, QUID,
 * validazioni, audit, PDF; permessi e isolamento.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Etichetta {
  salvata: boolean;
  dati: Record<string, unknown>;
  righe: { id: string; nome: string; tipo: string }[];
  anteprima: {
    denominazione: string;
    ingredienti: { testo: string; evidenza: boolean }[];
    data: { dicitura: string; valore: string } | null;
    lotto: string | null;
    mancanze: string[];
  };
}

const DATI = {
  denominazione: 'Torta della casa',
  quantitaNetta: 500,
  unitaQuantita: 'g',
  tipoData: 'scadenza',
  giorniDurata: 3,
  conservazione: 'Conservare tra 0 e 4 °C.',
  istruzioniUso: null,
  operatore: 'Pasticceria Esempio, via Roma 1',
  stabilimentoOmesso: true,
  origine: null,
  quid: [] as string[],
  mostraNutrizione: false,
  mostraTracce: true,
};

describe('etichetta di prodotto (F-304)', () => {
  it('vuota, compilata, anteprima con lotto e data, QUID, audit, PDF', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const materia = async (nome: string, scheda: object) => {
      const id = (await chiama('POST', `${t}/materie-prime`, amministratore, { nome })).json<{
        id: string;
      }>().id;
      await chiama('PUT', `${t}/materie-prime/${id}/scheda`, amministratore, scheda);
      return id;
    };
    const ricetta = async (corpo: object, righe: object[]) => {
      const id = (await chiama('POST', `${t}/ricette`, amministratore, corpo)).json<{
        id: string;
      }>().id;
      await chiama('PUT', `${t}/ricette/${id}/composizione`, amministratore, { righe });
      return id;
    };
    const latte = await materia('Latte intero', { allergeni: ['latte'], tracce: [] });
    const farina = await materia('Farina', { allergeni: ['glutine'], tracce: ['soia'] });
    const crema = await ricetta({ nome: 'Crema', tipo: 'semilavorato' }, [
      { materiaPrimaId: latte, quantita: 500, unita: 'g' },
    ]);
    const torta = await ricetta({ nome: 'Torta' }, [
      { materiaPrimaId: farina, quantita: 200, unita: 'g' },
      { sottoRicettaId: crema, quantita: 300, unita: 'g' },
    ]);

    const vuota = await chiama('GET', `${t}/ricette/${torta}/etichetta`, amministratore);
    expect(vuota.statusCode, vuota.body).toBe(200);
    const v = vuota.json<Etichetta>();
    expect(v.salvata).toBe(false);
    expect(v.dati).toMatchObject({ tipoData: null, giorniDurata: null, quid: [] });
    expect(v.righe.map((r) => [r.nome, r.tipo])).toEqual([
      ['Farina', 'materia'],
      ['Crema', 'semilavorato'],
    ]);
    expect(v.anteprima.denominazione).toBe('Torta');
    expect(v.anteprima.mancanze).toEqual([
      'denominazione',
      'quantita_netta',
      'data',
      'operatore',
      'stabilimento',
      'nutrizione',
    ]);

    const salva = await chiama('PUT', `${t}/ricette/${torta}/etichetta`, amministratore, {
      ...DATI,
      quid: [crema],
    });
    expect(salva.statusCode, salva.body).toBe(200);
    expect(salva.json<Etichetta>().salvata).toBe(true);

    const a = (
      await chiama(
        'GET',
        `${t}/ricette/${torta}/etichetta?lotto=T1&dataProduzione=2026-12-10`,
        amministratore,
      )
    ).json<Etichetta>();
    expect(a.anteprima.mancanze).toEqual([]);
    expect(a.anteprima.lotto).toBe('L T1');
    expect(a.anteprima.data).toEqual({ dicitura: 'Da consumare entro il', valore: '13/12/2026' });
    expect(
      a.anteprima.ingredienti.map((s) => (s.evidenza ? `*${s.testo}*` : s.testo)).join(''),
    ).toBe('Crema 60% (*Latte* intero), Farina (*glutine*)');

    // F-305: formato minimo («Contiene») e peso variabile con prezzo, dall'anteprima.
    const minima = (
      await chiama('GET', `${t}/ricette/${torta}/etichetta?formato=minima`, amministratore)
    ).json<Etichetta & { anteprima: { contiene: string | null } }>();
    expect(minima.anteprima).toMatchObject({
      ingredienti: [],
      contiene: 'Contiene: glutine, latte.',
    });
    const pv = (
      await chiama(
        'GET',
        `${t}/ricette/${torta}/etichetta?formato=peso_variabile&pesoNettoG=437&prezzoKg=12.35`,
        amministratore,
      )
    ).json<{ anteprima: { quantitaNetta: string; prezzo: unknown } }>();
    expect(pv.anteprima).toMatchObject({
      quantitaNetta: '437 g',
      prezzo: { perKg: '€ 12,35/kg', totale: '€ 5,40' },
    });
    expect(
      (await chiama('GET', `${t}/ricette/${torta}/etichetta?formato=altro`, amministratore))
        .statusCode,
    ).toBe(400);

    // Validazioni: quantità senza unità, data senza giorni, QUID estraneo, semilavorato.
    const put = (id: string, corpo: object) =>
      chiama('PUT', `${t}/ricette/${id}/etichetta`, amministratore, corpo);
    expect(codiceErrore(await put(torta, { ...DATI, unitaQuantita: null }))).toBe(
      'QUANTITA_INCOMPLETA',
    );
    expect(codiceErrore(await put(torta, { ...DATI, giorniDurata: null }))).toBe('DATA_INCOMPLETA');
    expect(codiceErrore(await put(torta, { ...DATI, quid: [latte] }))).toBe('QUID_NON_VALIDO');
    expect(codiceErrore(await put(crema, DATI))).toBe('NON_PRODOTTO');

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'etichetta_prodotto'
       order by progressivo`;
    expect(voci.map((x) => x.azione)).toEqual(['crea']);

    const pdf = await chiama('POST', `${t}/export`, amministratore, {
      tipo: 'etichetta_prodotto',
      ricettaId: torta,
      lotto: 'T1',
      dataProduzione: '2026-12-10',
    });
    expect(pdf.statusCode, pdf.body).toBe(202);
    expect(pdf.json()).toMatchObject({ tipo: 'etichetta_prodotto', sedeId: null });
    const sfuso = await chiama('POST', `${t}/export`, amministratore, {
      tipo: 'etichetta_prodotto',
      ricettaId: torta,
      formato: 'sfuso',
      prezzoKg: 18,
    });
    expect(sfuso.statusCode, sfuso.body).toBe(202);
    const [job] = await admin<{ parametri: unknown }[]>`
      select parametri from export_job where id = ${sfuso.json<{ id: string }>().id}`;
    expect(job?.parametri).toMatchObject({ formato: 'sfuso', prezzoKg: 18, pesoNettoG: null });
    expect(
      codiceErrore(
        await chiama('POST', `${t}/export`, amministratore, { tipo: 'etichetta_prodotto' }),
      ),
    ).toBe('VALIDAZIONE');
    expect(
      codiceErrore(
        await chiama('POST', `${t}/export`, amministratore, {
          tipo: 'etichetta_prodotto',
          ricettaId: crema,
        }),
      ),
    ).toBe('NON_PRODOTTO');

    // F-306: GTIN con cifra di controllo, codici nell'anteprima e nell'export.
    expect(codiceErrore(await put(torta, { ...DATI, gtin: '9520123456789' }))).toBe('VALIDAZIONE');
    const conGtin = await put(torta, { ...DATI, gtin: ' 9520123456788 ' });
    expect(conGtin.statusCode, conGtin.body).toBe(200);
    expect(conGtin.json<Etichetta>().dati).toMatchObject({ gtin: '9520123456788' });
    const codice = async (q: string) =>
      (
        await chiama(
          'GET',
          `${t}/ricette/${torta}/etichetta?lotto=T1&dataProduzione=2026-12-10&${q}`,
          amministratore,
        )
      ).json<{ anteprima: { codice: unknown; mancanze: string[] } }>().anteprima;
    expect((await codice('codice=gs1_128')).codice).toEqual({
      tipo: 'gs1_128',
      valore: '(01)09520123456788(17)261213(10)T1',
      testo: '(01)09520123456788(17)261213(10)T1',
    });
    expect((await codice('codice=digital_link')).codice).toMatchObject({
      valore: 'https://id.gs1.org/01/09520123456788/10/T1?17=261213',
    });
    expect((await codice('codice=ean13')).codice).toMatchObject({ valore: '9520123456788' });
    // Senza GTIN il codice non c'è e lo si dice (stringa vuota = GTIN tolto).
    await put(torta, { ...DATI, gtin: '' });
    const senza = await codice('codice=ean13');
    expect(senza.codice).toBeNull();
    expect(senza.mancanze).toContain('gtin');
    const conCodice = await chiama('POST', `${t}/export`, amministratore, {
      tipo: 'etichetta_prodotto',
      ricettaId: torta,
      codice: 'digital_link',
    });
    expect(conCodice.statusCode, conCodice.body).toBe(202);
    const [jobCodice] = await admin<{ parametri: unknown }[]>`
      select parametri from export_job where id = ${conCodice.json<{ id: string }>().id}`;
    expect(jobCodice?.parametri).toMatchObject({ codice: 'digital_link' });
  });

  it('permessi e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const dipendente = await a.membro('dipendente', [a.s1]);
    const responsabile = await a.membro('responsabile_haccp', '*');
    const pane = (await chiama('POST', `${a.t}/ricette`, a.amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    const segreta = (
      await chiama('POST', `${b.t}/ricette`, b.amministratore, { nome: 'Segreta' })
    ).json<{ id: string }>().id;
    expect((await chiama('GET', `${a.t}/ricette/${pane}/etichetta`, dipendente)).statusCode).toBe(
      200,
    );
    expect(
      (await chiama('PUT', `${a.t}/ricette/${pane}/etichetta`, dipendente, DATI)).statusCode,
    ).toBe(403);
    expect(
      (await chiama('PUT', `${a.t}/ricette/${pane}/etichetta`, responsabile, DATI)).statusCode,
    ).toBe(200);
    expect(
      (await chiama('GET', `${a.t}/ricette/${segreta}/etichetta`, a.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('PUT', `${a.t}/ricette/${segreta}/etichetta`, a.amministratore, DATI))
        .statusCode,
    ).toBe(404);
    expect(
      codiceErrore(
        await chiama('POST', `${a.t}/export`, a.amministratore, {
          tipo: 'etichetta_prodotto',
          ricettaId: segreta,
        }),
      ),
    ).toBe('NON_TROVATO');
  });

  it('dati comuni (F-335): proposte dalle sedi, stabilimento, marchio, 100 ml e audit', async () => {
    const a = await azienda();
    const pane = (await chiama('POST', `${a.t}/ricette`, a.amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    const url = `${a.t}/ricette/${pane}/etichetta`;
    await admin`update sede set indirizzo = 'Via dei Mulini 2', cap = '37100', comune = 'Verona',
      provincia = 'VR' where id = ${a.s1}`;
    await admin`insert into scia_sede (tenant_id, sede_id, riconoscimento_numero, aggiornato_da)
      values (${a.tenantId}, ${a.s1}, 'X 0000', (select id from utente limit 1))`;
    interface Comuni {
      proposte: { stabilimenti: string[]; riconoscimenti: string[] };
      anteprima: { stabilimento: string | null; marchio: unknown; mancanze: string[] };
      dati: Record<string, unknown>;
    }
    // Le proposte servono a chi compila: un dipendente vede l'etichetta ma non i dati delle sedi.
    const proposte = {
      stabilimenti: ['Via dei Mulini 2, 37100 Verona (VR)'],
      riconoscimenti: ['X 0000'],
    };
    expect((await chiama('GET', url, a.amministratore)).json<Comuni>().proposte).toEqual(proposte);
    const dipendente = await a.membro('dipendente', [a.s1]);
    expect((await chiama('GET', url, dipendente)).json<Comuni>().proposte).toEqual({
      stabilimenti: [],
      riconoscimenti: [],
    });

    const dati = {
      ...DATI,
      stabilimentoOmesso: false,
      stabilimento: proposte.stabilimenti[0],
      marchioPaese: 'IT',
      marchioNumero: ' X 0000 ',
      mostraNutrizione: true,
      nutrizionePer: '100ml',
      densitaGMl: null,
    };
    const salvata = await chiama('PUT', url, a.amministratore, dati);
    expect(salvata.statusCode, salvata.body).toBe(200);
    expect(salvata.json<Comuni>()).toMatchObject({
      proposte,
      anteprima: {
        stabilimento: 'Via dei Mulini 2, 37100 Verona (VR)',
        marchio: { paese: 'IT', numero: 'X 0000' },
      },
    });
    expect(salvata.json<Comuni>().anteprima.mancanze).toContain('densita');

    // Un'app non aggiornata non manda i campi nuovi: restano quelli salvati.
    const vecchia = await chiama('PUT', url, a.amministratore, {
      ...DATI,
      stabilimentoOmesso: undefined,
    });
    expect(vecchia.json<Comuni>().dati).toMatchObject({
      stabilimento: 'Via dei Mulini 2, 37100 Verona (VR)',
      marchioPaese: 'IT',
      marchioNumero: 'X 0000',
      nutrizionePer: '100ml',
    });

    for (const errato of [{ marchioNumero: '' }, { marchioPaese: null }])
      expect(codiceErrore(await chiama('PUT', url, a.amministratore, { ...dati, ...errato }))).toBe(
        'MARCHIO_INCOMPLETO',
      );
    for (const errato of [{ marchioPaese: 'XX' }, { densitaGMl: 0 }, { nutrizionePer: 'porzione' }])
      expect(codiceErrore(await chiama('PUT', url, a.amministratore, { ...dati, ...errato }))).toBe(
        'VALIDAZIONE',
      );

    const voci = await admin<{ azione: string; dopo: Record<string, unknown> }[]>`
      select azione, dopo from audit_log
       where tenant_id = ${a.tenantId} and entita_tipo = 'etichetta_prodotto'
       order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica']);
    expect(voci[0]?.dopo).toMatchObject({ marchioNumero: 'X 0000', nutrizionePer: '100ml' });
  });

  it('Regno Unito e Svizzera (F-337): dati, anteprima, lingue ammesse e audit', async () => {
    const a = await azienda();
    const pane = (await chiama('POST', `${a.t}/ricette`, a.amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    const url = `${a.t}/ricette/${pane}/etichetta`;
    interface Vendita {
      dati: Record<string, unknown>;
      anteprima: Record<string, unknown> & { mancanze: string[] };
    }
    const anteprima = async (q: string) => {
      const r = await chiama('GET', `${url}?${q}`, a.amministratore);
      expect(r.statusCode, r.body).toBe(200);
      return r.json<Vendita>().anteprima;
    };
    expect((await chiama('PUT', url, a.amministratore, DATI)).statusCode).toBe(200);
    expect((await anteprima('mercato=uk&lingua=en')).mancanze).toContain('importatore_uk');
    expect((await anteprima('mercato=ch')).mancanze).toEqual(
      expect.arrayContaining(['paese_produzione', 'contaminazioni']),
    );

    const vendita = {
      importatoreUk: 'Esempio Ltd, London',
      paeseProduzione: 'IT',
      origineIngredienti: 'latte: Italia',
      contaminazioni: ['soia', 'sesamo'],
    };
    const salvata = await chiama('PUT', url, a.amministratore, { ...DATI, ...vendita });
    expect(salvata.statusCode, salvata.body).toBe(200);
    expect(salvata.json<Vendita>().dati).toMatchObject(vendita);
    expect(await anteprima('mercato=uk&lingua=en')).toMatchObject({
      mercato: 'uk',
      importatore: { voce: 'Imported by:', testo: 'Esempio Ltd, London' },
      produzione: null,
    });
    const ch = await anteprima('mercato=ch&lingua=de');
    expect(ch).toMatchObject({
      produzione: { voce: 'Produktionsland:', testo: 'Italien' },
      importatore: null,
    });
    expect(ch.tracce).toMatch(/^Kann .*enthalten/);
    expect(await anteprima('')).toMatchObject({
      mercato: 'ue',
      importatore: null,
      produzione: null,
      tracce: null,
    });

    // Un'app non aggiornata non manda i campi nuovi: restano quelli salvati.
    expect((await chiama('PUT', url, a.amministratore, DATI)).json<Vendita>().dati).toMatchObject(
      vendita,
    );
    for (const errato of [{ paeseProduzione: 'ZZ' }, { contaminazioni: ['acqua'] }])
      expect(codiceErrore(await chiama('PUT', url, a.amministratore, { ...DATI, ...errato }))).toBe(
        'VALIDAZIONE',
      );

    // Lingua e modello devono andare bene per il paese, anche chiedendo il PDF.
    const pdf = (x: object) =>
      chiama('POST', `${a.t}/export`, a.amministratore, {
        tipo: 'etichetta_prodotto',
        ricettaId: pane,
        ...x,
      });
    expect(codiceErrore(await chiama('GET', `${url}?mercato=uk`, a.amministratore))).toBe(
      'LINGUA_NON_AMMESSA',
    );
    expect(codiceErrore(await pdf({ mercato: 'ch', lingua: 'es' }))).toBe('LINGUA_NON_AMMESSA');
    expect(codiceErrore(await pdf({ mercato: 'ch', formato: 'sfuso' }))).toBe(
      'FORMATO_NON_AMMESSO',
    );
    expect((await chiama('GET', `${url}?mercato=us`, a.amministratore)).statusCode).toBe(400);
    const richiesta = await pdf({ mercato: 'ch', lingua: 'fr' });
    expect(richiesta.statusCode, richiesta.body).toBe(202);
    const [job] = await admin<{ parametri: Record<string, unknown> }[]>`
      select parametri from export_job where id = ${richiesta.json<{ id: string }>().id}`;
    expect(job?.parametri).toMatchObject({ mercato: 'ch', lingua: 'fr' });

    const voci = await admin<{ dopo: Record<string, unknown> }[]>`
      select dopo from audit_log
       where tenant_id = ${a.tenantId} and entita_tipo = 'etichetta_prodotto'
       order by progressivo`;
    expect(voci[1]?.dopo).toMatchObject(vendita);
  });

  it('pagina pubblica (F-309): attivazione, campi pubblici, QR, rigenerazione, disattivazione', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const farina = (
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Farina' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${t}/materie-prime/${farina}/scheda`, amministratore, {
      allergeni: ['glutine'],
      tracce: [],
      costoAcquisto: 1.2,
      costoUnita: 'kg',
    });
    const pane = (await chiama('POST', `${t}/ricette`, amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    await chiama('PUT', `${t}/ricette/${pane}/composizione`, amministratore, {
      righe: [{ materiaPrimaId: farina, quantita: 500, unita: 'g' }],
    });
    const pubblica = (attiva: boolean) =>
      chiama('POST', `${t}/ricette/${pane}/etichetta/pubblica`, amministratore, { attiva });
    // Prima va salvata l'etichetta.
    expect(codiceErrore(await pubblica(true))).toBe('ETICHETTA_NON_SALVATA');
    await chiama('PUT', `${t}/ricette/${pane}/etichetta`, amministratore, DATI);
    const attivata = await pubblica(true);
    expect(attivata.statusCode, attivata.body).toBe(200);
    const token = attivata.json<{ pubblica: { token: string } }>().pubblica.token;
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    // Lettura senza sessione: solo campi dell'etichetta, nessun dato interno.
    const leggi = (tk: string) => appTest.app.inject({ method: 'GET', url: `/api/v1/e?t=${tk}` });
    const r = await leggi(token);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['set-cookie']).toBeUndefined();
    const e = r.json<Record<string, unknown>>();
    expect(Object.keys(e).sort()).toEqual(
      [
        'conservazione',
        'contiene',
        'denominazione',
        'ingredienti',
        'istruzioniUso',
        'nutrizione',
        'operatore',
        'origine',
        'quantitaNetta',
        'stabilimento',
        'tracce',
      ].sort(),
    );
    expect(e).toMatchObject({
      denominazione: 'Torta della casa',
      contiene: 'Contiene: glutine.',
      quantitaNetta: '500 g',
    });
    for (const interno of [pane, farina, tenantId, '1.2', 'lotto'])
      expect(r.body).not.toContain(interno);

    const qr = await chiama('GET', `${t}/ricette/${pane}/etichetta/qr.svg`, amministratore);
    expect(qr.statusCode).toBe(200);
    expect(qr.headers['content-type']).toContain('image/svg+xml');
    expect(qr.body).toContain('<svg');

    // Rigenerato: il vecchio link non risponde più; disattivato: nessun link.
    const nuovo = (await pubblica(true)).json<{ pubblica: { token: string } }>().pubblica.token;
    expect(nuovo).not.toBe(token);
    expect((await leggi(token)).statusCode).toBe(404);
    expect((await leggi(nuovo)).statusCode).toBe(200);
    expect((await pubblica(false)).json<{ pubblica: unknown }>().pubblica).toBeNull();
    expect((await leggi(nuovo)).statusCode).toBe(404);
    expect((await leggi('x')).statusCode).toBe(400);
    expect(
      (await chiama('GET', `${t}/ricette/${pane}/etichetta/qr.svg`, amministratore)).statusCode,
    ).toBe(404);

    const voci = await admin<{ dopo: { paginaPubblica?: boolean; linkRigenerato?: boolean } }[]>`
      select dopo from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'etichetta_prodotto'
       order by progressivo`;
    expect(voci.slice(1).map((v) => [v.dopo.paginaPubblica, v.dopo.linkRigenerato])).toEqual([
      [true, undefined],
      // L'audit conserva solo i campi cambiati: lo stato resta attivo, cambia il link.
      [undefined, true],
      [false, undefined],
    ]);
    expect(JSON.stringify(voci)).not.toContain(nuovo);
  });

  it('pagina pubblica: permessi', async () => {
    const a = await azienda();
    const b = await azienda();
    const dipendente = await a.membro('dipendente', [a.s1]);
    const pane = (await chiama('POST', `${a.t}/ricette`, a.amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    await chiama('PUT', `${a.t}/ricette/${pane}/etichetta`, a.amministratore, DATI);
    const url = `/ricette/${pane}/etichetta/pubblica`;
    expect((await chiama('POST', `${a.t}${url}`, dipendente, { attiva: true })).statusCode).toBe(
      403,
    );
    expect(
      (await chiama('POST', `${b.t}${url}`, b.amministratore, { attiva: true })).statusCode,
    ).toBe(404);
  });
});
