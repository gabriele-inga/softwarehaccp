/**
 * Preparazione al controllo (F-229): ambito di sede, permesso del cruscotto, voci secondo i
 * permessi di area, stati calcolati dai dati e nessuna dicitura di conformità.
 */
import { VOCI_AUTOVALUTAZIONE } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Voce {
  id: string;
  stato: string;
  motivo: string;
  valori: Record<string, number | string>;
}
const voci = (res: { json: <T>() => T }) =>
  Object.fromEntries(res.json<{ voci: Voce[] }>().voci.map((v) => [v.id, v]));

describe('preparazione al controllo', () => {
  it('voci calcolate dai dati della sede, ambito e permessi', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    // Dati della sede 1: una NC aperta senza azione correttiva, un fornitore, una voce del
    // piano pulizie senza prodotto, un punto di temperatura.
    await chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo: 'Frigo rotto' });
    await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Fornitore' });
    const voce = await chiama('POST', `${t}/sedi/${s1}/piano-pulizie`, amministratore, {
      superficie: 'Banco',
    });
    expect(voce.statusCode).toBe(201);
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    const punto = await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Frigo 1',
      modelloId,
      // ESEMPIO – valore dimostrativo: limiti usati solo per la prova.
      limiti: { temperatura: { min: 0, max: 4 } },
      frequenza: { tipo: 'a_evento' },
    });
    expect(punto.statusCode).toBe(201);
    // La sede 2 ha una NC sua: non deve contare nella sede 1.
    await chiama('POST', `${t}/sedi/${s2}/nc`, amministratore, { titolo: 'Altra sede' });

    const auditor = await membro('auditor', [s1]);
    const res = await chiama('GET', `${t}/sedi/${s1}/preparazione-controllo`, auditor);
    expect(res.statusCode).toBe(200);
    const corpo = res.json<{ dal: string; al: string; voci: Voce[] }>();
    expect(corpo.voci.map((v) => v.id)).toEqual([...VOCI_AUTOVALUTAZIONE]);
    const v = voci(res);
    expect(v['nc_registrate']).toMatchObject({ stato: 'da_guardare', valori: { count: 1 } });
    expect(v['azioni_correttive']).toMatchObject({ stato: 'da_guardare', valori: { count: 1 } });
    expect(v['fornitori']).toMatchObject({ stato: 'dati_presenti', valori: { count: 1 } });
    expect(v['detergenti']).toMatchObject({ stato: 'da_guardare', motivo: 'detergenti_mancanti' });
    expect(v['piano_pulizia']?.stato).toBe('dati_presenti');
    expect(v['registro_temperature']?.motivo).toBe('temperature_eseguite');
    expect(v['piano_infestanti']?.stato).toBe('da_guardare');
    expect(v['piano_aggiornato']).toMatchObject({ stato: 'da_guardare', motivo: 'piano_assente' });
    expect(v['dati_impresa']).toMatchObject({ stato: 'da_guardare', motivo: 'scia_assente' });
    expect(v['manuale_coerente']).toMatchObject({
      stato: 'da_guardare',
      motivo: 'manuale_assente',
    });
    // Il punto di temperatura appena creato ha limiti: nessun punto incompleto, ma il piano manca.
    expect(v['limiti_monitoraggi']?.stato).toBe('da_guardare');
    // Ciò che non si calcola resta da verificare a mano; nessuno strumento di misura ("se previsti").
    for (const id of ['strumenti_misura', 'allergeni', 'procedure_conosciute', 'planimetria'])
      expect(v[id]?.stato, id).toBe('a_mano');
    expect(v['strumenti_misura']?.motivo).toBe('strumenti_assenti');
    // Nessun piano: anche il riesame va guardato.
    expect(v['riesame_piano']).toMatchObject({ stato: 'da_guardare', motivo: 'piano_assente' });
    // Stati neutri: nessuna dicitura di conformità nella risposta.
    expect(res.body.toLowerCase()).not.toMatch(/conform|a_norma|a norma|superat|certificat/);

    // Fuori ambito: la sede 2 non si legge; il dipendente non ha il cruscotto.
    expect([403, 404]).toContain(
      (await chiama('GET', `${t}/sedi/${s2}/preparazione-controllo`, auditor)).statusCode,
    );
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/preparazione-controllo`, dipendente)).statusCode,
    ).toBe(403);
    // Periodo non valido.
    expect(
      (
        await chiama(
          'GET',
          `${t}/sedi/${s1}/preparazione-controllo?dal=2026-01-10&al=2026-01-01`,
          auditor,
        )
      ).statusCode,
    ).toBe(400);

    // Senza lettura di un'area le sue voci sono "non visibili", le altre restano.
    const responsabile = await membro('responsabile_haccp', [s1]);
    const [m] = await admin<{ id: string }[]>`
      select id from membership where tenant_id = ${tenantId} and utente_id = ${responsabile.id}`;
    const override = await chiama('PUT', `${t}/membri/${m?.id ?? ''}/permessi`, amministratore, {
      override: [
        { sedeId: null, funzionalita: 'nc', livello: 'nessuno', approvazione: false },
        { sedeId: null, funzionalita: 'documenti', livello: 'nessuno', approvazione: false },
      ],
    });
    expect(override.statusCode).toBeLessThan(300);
    const ridotta = voci(
      await chiama('GET', `${t}/sedi/${s1}/preparazione-controllo`, responsabile),
    );
    for (const id of [
      'nc_registrate',
      'azioni_correttive',
      'manuale_coerente',
      'documentazione_aggiornata',
    ])
      expect(ridotta[id], id).toMatchObject({ stato: 'non_visibile', motivo: 'non_visibile' });
    expect(ridotta['detergenti']?.stato).toBe('da_guardare');
  });

  it('strumenti di misura (F-221) e riesame del piano (F-228) della sede', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const giorno = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const auditor = await membro('auditor', [s1]);
    const leggi = async () =>
      voci(await chiama('GET', `${t}/sedi/${s1}/preparazione-controllo`, auditor));

    // ESEMPIO – valori dimostrativi: date, preavviso e tolleranza solo per la prova.
    const strumento = (sedeId: string, nome: string, extra: Record<string, unknown>) =>
      chiama('POST', `${t}/sedi/${sedeId}/strumenti`, amministratore, {
        nome,
        tipo: 'termometro',
        ...extra,
      });
    expect(
      (await strumento(s1, 'Termometro', { prossimaVerificaIl: giorno(200) })).statusCode,
    ).toBe(201);
    // La sede 2 ha uno strumento scaduto: non conta nella sede 1.
    await strumento(s2, 'Scaduto altrove', { prossimaVerificaIl: giorno(-5) });
    expect((await leggi())['strumenti_misura']).toMatchObject({
      stato: 'dati_presenti',
      motivo: 'strumenti_presenti',
      valori: { count: 1 },
    });
    await strumento(s1, 'Sonda', { prossimaVerificaIl: giorno(10), preavvisoGiorni: 30 });
    expect((await leggi())['strumenti_misura']).toMatchObject({
      stato: 'da_guardare',
      motivo: 'strumenti_in_scadenza',
      valori: { count: 1 },
    });
    await strumento(s1, 'Vecchio', { prossimaVerificaIl: giorno(-1) });
    expect((await leggi())['strumenti_misura']).toMatchObject({
      stato: 'da_guardare',
      motivo: 'strumenti_da_guardare',
      valori: { fuori: 0, scaduti: 1, inScadenza: 1 },
    });

    // Riesame: piano senza data programmata ⇒ a mano (nessun intervallo predefinito).
    const piano = (
      await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano S1', sedeId: s1 })
    ).json<{ id: string }>();
    expect((await leggi())['riesame_piano']).toMatchObject({
      stato: 'a_mano',
      motivo: 'riesame_non_programmato',
      valori: { count: 1, pianoId: piano.id },
    });
    const consulente = await membro('consulente', '*');
    const conf = await chiama(
      'PATCH',
      `${t}/piani/${piano.id}/riesame/configurazione`,
      consulente,
      {
        prossimoIl: giorno(-2),
      },
    );
    expect(conf.statusCode).toBe(200);
    expect((await leggi())['riesame_piano']).toMatchObject({
      stato: 'da_guardare',
      motivo: 'riesame_scaduto',
      valori: { count: 1, pianoId: piano.id },
    });
    await chiama('PATCH', `${t}/piani/${piano.id}/riesame/configurazione`, consulente, {
      prossimoIl: giorno(10),
      preavvisoGiorni: 30,
    });
    expect((await leggi())['riesame_piano']).toMatchObject({
      stato: 'da_guardare',
      motivo: 'riesame_in_scadenza',
      valori: { data: giorno(10) },
    });
    // Un piano aziendale in più: niente `pianoId` (il collegamento va all'elenco dei piani).
    await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Aziendale', sedeId: null });
    expect((await leggi())['riesame_piano']?.valori).not.toHaveProperty('pianoId');

    // Senza lettura di manutenzioni e configurazione registri gli strumenti non sono visibili;
    // senza il piano il riesame non è visibile.
    const ridotto = await membro('responsabile_haccp', [s1]);
    const [m] = await admin<{ id: string }[]>`
      select id from membership where utente_id = ${ridotto.id}`;
    const override = await chiama('PUT', `${t}/membri/${m?.id ?? ''}/permessi`, amministratore, {
      override: ['manutenzioni', 'config_registri', 'piano'].map((funzionalita) => ({
        sedeId: null,
        funzionalita,
        livello: 'nessuno',
        approvazione: false,
      })),
    });
    expect(override.statusCode).toBeLessThan(300);
    const r = voci(await chiama('GET', `${t}/sedi/${s1}/preparazione-controllo`, ridotto));
    expect(r['strumenti_misura']?.stato).toBe('non_visibile');
    expect(r['riesame_piano']?.stato).toBe('non_visibile');
  });

  it('sede di un’altra azienda: non trovata', async () => {
    const a = await azienda();
    const b = await azienda();
    const res = await chiama('GET', `${a.t}/sedi/${b.s1}/preparazione-controllo`, a.amministratore);
    expect([403, 404]).toContain(res.statusCode);
  });
});
