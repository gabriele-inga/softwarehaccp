/**
 * Qualifica fornitori (F-232) su PostgreSQL reale: configurazione senza default, catalogo dei
 * criteri ed esempio disattivato, valutazioni con motivazione e regole sugli stati, documenti
 * richiesti, storico NC, avviso o blocco al ricevimento, permessi, isolamento e audit.
 */
import { createHash, randomUUID } from 'node:crypto';
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { archivio, admin } = appTest;
const PDF = Buffer.from('%PDF-1.7\nscheda tecnica di prova');

async function carica(u: Utente, t: string) {
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'scheda.pdf',
    mime: 'application/pdf',
    dimensione: PDF.length,
    sha256: createHash('sha256').update(PDF).digest('hex'),
    funzionalita: 'documenti',
    sedeId: null,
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

const oggiPiu = (giorni: number) => {
  const [a, m, g] = dataLocale(new Date()).split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, g + giorni)).toISOString().slice(0, 10);
};

interface Scheda {
  stato: string | null;
  prossimaRivalutazioneIl: string | null;
  criteri: { id: string; nome: string }[];
  documentiRichiesti: { criterioId: string; stato: string }[];
  documenti: { id: string; titolo: string }[];
  valutazioni: { stato: string; statoPrecedente: string | null; motivazione: string }[];
  nc: { id: string; codice: string }[];
  ncDallUltimaValutazione: number;
  riesameConsigliato: boolean;
  modificabile: boolean;
}

describe('qualifica fornitori', () => {
  it('configurazione vuota, criteri, esempio disattivato, valutazioni con motivazione e audit', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    // Senza configurazione: qualifica spenta, nessun valore predefinito.
    let res = await chiama('GET', `${t}/qualifica-fornitori`, amministratore);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      configurazione: {
        attiva: false,
        tipiFornitore: [],
        conRiserva: true,
        azioneRicevimento: 'avviso',
        sogliaNcRiesame: null,
        rivalutazioneIntervallo: null,
        preavvisoRivalutazioneGiorni: null,
      },
      criteri: [],
    });
    const fornitoreId = (
      await chiama('POST', `${t}/fornitori`, amministratore, {
        ragioneSociale: 'Caseificio Alpi',
        tipo: 'Produttore',
        numeroRiconoscimento: 'IT 01 234 CE',
        numeroVerificatoIl: '2026-12-01',
        numeroVerificatoDove: 'Elenchi del Ministero della Salute',
        origineAnimale: true,
        trasporto: 'vettore',
        temperaturaControllata: true,
      })
    ).json<{ id: string; statoQualifica: string | null }>();
    expect(fornitoreId.statoQualifica).toBeNull();
    const f = fornitoreId.id;
    expect((await chiama('GET', `${t}/fornitori/${f}`, amministratore)).json()).toMatchObject({
      tipo: 'Produttore',
      numeroRiconoscimento: 'IT 01 234 CE',
      origineAnimale: true,
      trasporto: 'vettore',
      acquistoOccasionale: false,
    });
    // Con la qualifica spenta non si valuta.
    const valuta = (u: Utente, corpo: object) =>
      chiama('POST', `${t}/fornitori/${f}/valutazioni`, u, corpo);
    expect(
      codiceErrore(await valuta(amministratore, { stato: 'qualificato', motivazione: 'Ok' })),
    ).toBe('QUALIFICA_NON_ATTIVA');

    // Modello di esempio: criteri disattivati e tipi di esempio, idempotente.
    res = await chiama('POST', `${t}/qualifica-fornitori/criteri/esempio`, amministratore);
    expect(res.json<{ creati: number }>().creati).toBeGreaterThan(0);
    expect(
      (await chiama('POST', `${t}/qualifica-fornitori/criteri/esempio`, amministratore)).json(),
    ).toEqual({ creati: 0 });
    const impostazioni = (await chiama('GET', `${t}/qualifica-fornitori`, amministratore)).json<{
      configurazione: { tipiFornitore: string[]; attiva: boolean };
      criteri: { attivo: boolean; esempio: boolean; obbligatorio: boolean; fonte: string }[];
    }>();
    expect(impostazioni.configurazione.attiva).toBe(false);
    expect(impostazioni.configurazione.tipiFornitore).toContain('Produttore');
    expect(impostazioni.criteri.every((c) => !c.attivo && c.esempio && !c.obbligatorio)).toBe(true);

    // Attivazione e criteri dell'azienda (il punteggio vuole la scala; il documento la categoria).
    res = await chiama('PATCH', `${t}/qualifica-fornitori`, amministratore, {
      attiva: true,
      // ESEMPIO – soglia e intervallo usati solo per provare il meccanismo.
      sogliaNcRiesame: 1,
      rivalutazioneIntervallo: { ogni: 12, unita: 'mesi' },
    });
    expect(res.statusCode).toBe(200);
    const crea = (corpo: object) =>
      chiama('POST', `${t}/qualifica-fornitori/criteri`, amministratore, corpo);
    expect((await crea({ nome: 'Voto', tipoRisposta: 'punteggio' })).statusCode).toBe(400);
    expect((await crea({ nome: 'Scheda', tipoRisposta: 'documento' })).statusCode).toBe(400);
    const numero = (
      await crea({ nome: 'Numero verificato', tipoRisposta: 'si_no', obbligatorio: true })
    ).json<{ id: string }>().id;
    const voto = (
      await crea({ nome: 'Affidabilità', tipoRisposta: 'punteggio', punteggioMax: 5 })
    ).json<{ id: string }>().id;
    const categoria = (
      await chiama('POST', `${t}/categorie-documento`, amministratore, {
        nome: 'Schede tecniche fornitori',
      })
    ).json<{ id: string }>().id;
    const scheda = (
      await crea({
        nome: 'Scheda tecnica',
        tipoRisposta: 'documento',
        categoriaDocumentoId: categoria,
        obbligatorio: true,
      })
    ).json<{ id: string }>().id;
    // Solo per i trasportatori: non si applica al caseificio.
    await crea({
      nome: 'Mezzi refrigerati',
      tipoRisposta: 'si_no',
      tipiFornitore: ['Trasportatore'],
    });

    const leggiScheda = async (u: Utente = amministratore) =>
      (await chiama('GET', `${t}/fornitori/${f}/qualifica`, u)).json<Scheda>();
    let s = await leggiScheda();
    expect(s.stato).toBe('da_valutare');
    expect(s.criteri.map((c) => c.nome)).toEqual([
      'Numero verificato',
      'Affidabilità',
      'Scheda tecnica',
    ]);
    expect(s.documentiRichiesti).toEqual([
      expect.objectContaining({ criterioId: scheda, stato: 'mancante' }),
    ]);

    // Motivazione obbligatoria; "qualificato" vuole i criteri obbligatori soddisfatti.
    expect(
      (await valuta(amministratore, { stato: 'qualificato', motivazione: ' ' })).statusCode,
    ).toBe(400);
    res = await valuta(amministratore, {
      stato: 'qualificato',
      motivazione: 'Prima valutazione',
      esiti: [{ criterioId: numero, valore: 'si' }],
    });
    expect(codiceErrore(res)).toBe('CRITERI_OBBLIGATORI');
    expect(
      codiceErrore(
        await valuta(amministratore, {
          stato: 'qualificato_con_riserva',
          motivazione: 'x',
          esiti: [{ criterioId: voto, valore: 9 }],
        }),
      ),
    ).toBe('VALUTAZIONE_NON_VALIDA');
    // Con riserva si può scegliere anche senza la scheda tecnica, con la motivazione.
    res = await valuta(amministratore, {
      stato: 'qualificato_con_riserva',
      motivazione: 'Manca la scheda tecnica, richiesta al fornitore',
      esiti: [
        { criterioId: numero, valore: 'si' },
        { criterioId: voto, valore: 4 },
      ],
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      statoPrecedente: 'da_valutare',
      stato: 'qualificato_con_riserva',
      prossimaRivalutazioneIl: expect.any(String),
    });

    // Caricata la scheda tecnica del fornitore, "qualificato" è ammesso.
    const fileId = await carica(amministratore, t);
    res = await chiama('POST', `${t}/documenti`, amministratore, {
      titolo: 'Scheda tecnica mozzarella',
      categoriaId: categoria,
      sedeId: null,
      fileId,
      fornitoreId: f,
      scadenza: oggiPiu(200),
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ fornitore: { id: f, nome: 'Caseificio Alpi' } });
    expect(
      (await chiama('GET', `${t}/documenti?fornitore=${f}`, amministratore))
        .json<{ documenti: { titolo: string }[] }>()
        .documenti.map((d) => d.titolo),
    ).toEqual(['Scheda tecnica mozzarella']);
    res = await valuta(amministratore, {
      stato: 'qualificato',
      motivazione: 'Documentazione completa',
      esiti: [{ criterioId: numero, valore: 'si' }],
      prossimaRivalutazioneIl: oggiPiu(30),
    });
    expect(res.statusCode).toBe(201);
    s = await leggiScheda();
    expect(s).toMatchObject({
      stato: 'qualificato',
      prossimaRivalutazioneIl: oggiPiu(30),
      documentiRichiesti: [{ criterioId: scheda, stato: 'presente' }],
      documenti: [{ titolo: 'Scheda tecnica mozzarella' }],
    });
    expect(s.valutazioni.map((v) => [v.statoPrecedente, v.stato])).toEqual([
      ['qualificato_con_riserva', 'qualificato'],
      ['da_valutare', 'qualificato_con_riserva'],
    ]);

    // Lo stato non cambia con la modifica dell'anagrafica.
    await chiama('PATCH', `${t}/fornitori/${f}`, amministratore, { statoQualifica: 'sospeso' });
    expect((await leggiScheda()).stato).toBe('qualificato');

    // «Con riserva» disattivabile.
    await chiama('PATCH', `${t}/qualifica-fornitori`, amministratore, { conRiserva: false });
    expect(
      codiceErrore(
        await valuta(amministratore, { stato: 'qualificato_con_riserva', motivazione: 'x' }),
      ),
    ).toBe('VALUTAZIONE_NON_VALIDA');

    // Permessi: l'Auditor legge e non valuta; il Dipendente non vede; la Consulente valuta.
    const auditor = await membro('auditor', '*');
    expect((await leggiScheda(auditor)).modificabile).toBe(false);
    expect((await valuta(auditor, { stato: 'sospeso', motivazione: 'x' })).statusCode).toBe(403);
    expect(
      (await chiama('PATCH', `${t}/qualifica-fornitori`, auditor, { attiva: false })).statusCode,
    ).toBe(403);
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', `${t}/fornitori/${f}/qualifica`, dipendente)).statusCode).toBe(403);
    expect((await chiama('GET', `${t}/qualifica-fornitori`, dipendente)).statusCode).toBe(403);
    const consulente = await membro('consulente', '*');
    expect(
      (await valuta(consulente, { stato: 'sospeso', motivazione: 'NC ripetute' })).statusCode,
    ).toBe(201);

    // Isolamento: un'altra azienda non vede né valuta.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/fornitori/${f}/qualifica`, altra.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${altra.t}/fornitori/${f}/valutazioni`, altra.amministratore, {
          stato: 'qualificato',
          motivazione: 'x',
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${altra.t}/qualifica-fornitori`, altra.amministratore)).json<{
        criteri: unknown[];
      }>().criteri,
    ).toEqual([]);
    expect(
      (
        await chiama(
          'PATCH',
          `${altra.t}/qualifica-fornitori/criteri/${numero}`,
          altra.amministratore,
          {
            attivo: false,
          },
        )
      ).statusCode,
    ).toBe(404);

    // Audit: configurazione, criteri e valutazioni con la motivazione.
    const voci = await admin<{ azione: string; motivo: string | null }[]>`
      select azione, motivo from audit_log
      where entita_tipo = 'fornitore' and entita_id = ${f} and azione = 'valuta'
      order by progressivo`;
    expect(voci.map((v) => v.motivo)).toEqual([
      'Manca la scheda tecnica, richiesta al fornitore',
      'Documentazione completa',
      'NC ripetute',
    ]);
    const [conf] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log
      where entita_tipo = 'qualifica_fornitori_config' and entita_id = ${t.split('/').pop() ?? ''}`;
    expect(conf?.n).toBeGreaterThanOrEqual(2);
    // Le valutazioni sono immutabili (solo SELECT e INSERT per app_user).
    const [grant] = await admin<{ n: number }[]>`
      select count(*)::int as n from information_schema.role_table_grants
      where table_name = 'valutazione_fornitore' and grantee = 'app_user'
        and privilege_type in ('UPDATE', 'DELETE')`;
    expect(grant?.n).toBe(0);
  });

  it('ricevimento: stato del fornitore, avviso di default, blocco motivabile e storico NC', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const nuovo = async (ragioneSociale: string) =>
      (await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale })).json<{
        id: string;
      }>().id;
    const sospeso = await nuovo('Ortofrutta Sospesa');
    const buono = await nuovo('Panificio Buono');
    await chiama('PATCH', `${t}/qualifica-fornitori`, amministratore, { attiva: true });
    await chiama('POST', `${t}/fornitori/${sospeso}/valutazioni`, amministratore, {
      stato: 'sospeso',
      motivazione: 'Merce non idonea più volte',
    });
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    const puntoId = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Ricevimento',
        modelloId,
        // ESEMPIO – da definire dal consulente HACCP: valori usati solo per la prova.
        limiti: { imballo_integro: { atteso: true } },
        frequenza: { tipo: 'a_evento' },
        apreNcAuto: true,
      })
    ).json<{ id: string }>().id;
    const dipendente = await membro('dipendente', [s1]);
    const compilazione = (
      await chiama('GET', `${t}/sedi/${s1}/punti-controllo/${puntoId}/compilazione`, dipendente)
    ).json<{
      fornitori: { id: string; statoQualifica: string; azioneQualifica: string | null }[];
    }>();
    expect(compilazione.fornitori.find((x) => x.id === sospeso)).toMatchObject({
      statoQualifica: 'sospeso',
      azioneQualifica: 'avviso',
    });
    expect(compilazione.fornitori.find((x) => x.id === buono)).toMatchObject({
      statoQualifica: 'da_valutare',
      azioneQualifica: null,
    });

    const registra = (fornitore: object, imballo = true) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori: {
          fornitore,
          prodotto: 'Insalata',
          imballo_integro: imballo,
          etichetta_presente: true,
          ddt_presente: true,
        },
        ...(imballo ? {} : { azioneCorrettiva: 'Respinto' }),
      });
    // Avviso (default): si registra e lo stato resta come fotografia.
    let res = await registra({ id: sospeso, nome: '' }, false);
    expect(res.statusCode).toBe(201);
    const ncId = res.json<{ ncId: string | null }>().ncId;
    expect(ncId).toBeTruthy();
    const [riga] = await admin<{ valori: { fornitore: unknown } }[]>`
      select valori from registrazione where id = ${res.json<{ id: string }>().id}`;
    expect(riga?.valori.fornitore).toEqual({
      id: sospeso,
      nome: 'Ortofrutta Sospesa',
      statoQualifica: 'sospeso',
    });

    // Blocco configurato: senza motivazione no, con motivazione sì.
    await chiama('PATCH', `${t}/qualifica-fornitori`, amministratore, {
      azioneRicevimento: 'blocco',
      // ESEMPIO – soglia usata solo per provare il meccanismo.
      sogliaNcRiesame: 1,
    });
    expect(codiceErrore(await registra({ id: sospeso, nome: '' }))).toBe('FORNITORE_DA_MOTIVARE');
    res = await registra({ id: sospeso, nome: '', motivoQualifica: 'Unico fornitore disponibile' });
    expect(res.statusCode).toBe(201);
    expect((await registra({ id: buono, nome: '' })).statusCode).toBe(201);

    // Storico NC del fornitore e riesame proposto oltre la soglia configurata.
    const scheda = (
      await chiama('GET', `${t}/fornitori/${sospeso}/qualifica`, amministratore)
    ).json<Scheda>();
    expect(scheda.nc.map((n) => n.id)).toEqual([ncId]);
    expect(scheda.ncDallUltimaValutazione).toBe(1);
    expect(scheda.riesameConsigliato).toBe(true);
    expect(
      (await chiama('GET', `${t}/fornitori/${buono}/qualifica`, amministratore)).json<Scheda>().nc,
    ).toEqual([]);
    // La nuova valutazione fotografa le NC del periodo e azzera il conteggio.
    res = await chiama('POST', `${t}/fornitori/${sospeso}/valutazioni`, amministratore, {
      stato: 'non_qualificato',
      motivazione: 'Riesame dopo la NC al ricevimento',
    });
    expect(res.json()).toMatchObject({ ncPeriodo: 1, prossimaRivalutazioneIl: null });
    expect(
      (await chiama('GET', `${t}/fornitori/${sospeso}/qualifica`, amministratore)).json<Scheda>()
        .ncDallUltimaValutazione,
    ).toBe(0);

    // Qualifica spenta: nessun avviso né blocco.
    await chiama('PATCH', `${t}/qualifica-fornitori`, amministratore, { attiva: false });
    expect((await registra({ id: sospeso, nome: '' })).statusCode).toBe(201);
  });
});
