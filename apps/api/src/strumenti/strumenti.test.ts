/**
 * Strumenti di misura (F-221): anagrafica, verifiche con esito sulla tolleranza configurata,
 * prossima data, certificati, NC, scadenze, strumento nelle registrazioni, permessi, audit.
 */
import { dataLocale } from '@haccp/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;
const giorno = (n: number) => dataLocale(new Date(Date.now() + n * 86_400_000));

interface Strumento {
  id: string;
  stato: string;
  prossimaVerificaIl: string | null;
  ultimoEsito: string | null;
  attrezzatura: string | null;
}

describe('strumenti di misura', () => {
  it('anagrafica, verifiche con esito calcolato, prossima data, NC, certificati, audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const frigo = (
      await chiama('POST', `${t}/sedi/${s1}/attrezzature`, amministratore, { nome: 'Frigo 1' })
    ).json<{ id: string }>();
    const altraSede = (
      await chiama('POST', `${t}/sedi/${s2}/attrezzature`, amministratore, { nome: 'Frigo S2' })
    ).json<{ id: string }>();

    // Il Responsabile registra le verifiche ma non configura l'anagrafica.
    const responsabile = await membro('responsabile_haccp', [s1]);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/strumenti`, responsabile, {
          nome: 'x',
          tipo: 'sonda',
        })
      ).statusCode,
    ).toBe(403);
    expect(
      codiceErrore(
        await chiama('POST', `${t}/sedi/${s1}/strumenti`, amministratore, {
          nome: 'x',
          tipo: 'sonda',
          attrezzaturaId: altraSede.id,
        }),
      ),
    ).toBe('ATTREZZATURA_NON_VALIDA');

    // ESEMPIO – valore dimostrativo: tolleranza, intervallo e date solo per la prova.
    const creato = await chiama('POST', `${t}/sedi/${s1}/strumenti`, amministratore, {
      nome: 'Sonda a infissione',
      tipo: 'sonda',
      attrezzaturaId: frigo.id,
      unitaMisura: '°C',
      tolleranza: 0.5,
      intervallo: { ogni: 12, unita: 'mesi' },
      prossimaVerificaIl: giorno(-3),
    });
    expect(creato.statusCode).toBe(201);
    const s = creato.json<Strumento>();
    expect(s).toMatchObject({ stato: 'scaduto', attrezzatura: 'Frigo 1', ultimoEsito: null });
    const base = `${t}/sedi/${s1}/strumenti/${s.id}`;

    // Scaduto ⇒ nelle scadenze della sede e nel cruscotto.
    const scadenze = (await chiama('GET', `${t}/scadenze?sede=${s1}`, amministratore)).json<{
      scadenze: { tipo: string; id: string; stato: string; titolo: string }[];
    }>().scadenze;
    expect(scadenze.filter((x) => x.tipo === 'strumento')).toEqual([
      expect.objectContaining({ id: s.id, stato: 'scaduto', titolo: 'Sonda a infissione' }),
    ]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/dashboard`, amministratore)).json<{
        inScadenza: number;
      }>().inScadenza,
    ).toBe(1);

    // Verifica entro tolleranza: esito calcolato (|0,3| ≤ 0,5), prossima = data + intervallo.
    const file = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
        nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${file}, ${tenantId}, ${s1}, 'manutenzioni', ${`t/${tenantId}/${file}`}, 'c.pdf',
        'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
    const ok = await chiama('POST', `${base}/verifiche`, responsabile, {
      tipo: 'taratura',
      eseguitaIl: '2026-10-10',
      eseguitaDaTesto: 'Laboratorio Metro Srl',
      valoreRiferimento: 0,
      valoreLetto: 0.3,
      esito: 'fuori_tolleranza',
      certificati: [file],
    });
    expect(ok.statusCode).toBe(201);
    expect(ok.json()).toMatchObject({
      esito: 'entro_tolleranza',
      scostamento: 0.3,
      tolleranza: 0.5,
      certificati: [file],
      ncId: null,
    });
    let scheda = (await chiama('GET', base, responsabile)).json<
      Strumento & { verifiche: { esito: string }[] }
    >();
    expect(scheda).toMatchObject({
      prossimaVerificaIl: '2027-10-10',
      ultimoEsito: 'entro_tolleranza',
      stato: 'in_corso',
    });

    // NC dalla scheda solo per strumenti scaduti o fuori tolleranza.
    expect(codiceErrore(await chiama('POST', `${base}/nc`, amministratore))).toBe(
      'STRUMENTO_IN_CORSO',
    );

    // Fuori tolleranza con NC collegata.
    const fuori = await chiama('POST', `${base}/verifiche`, responsabile, {
      tipo: 'verifica',
      eseguitaIl: '2026-11-02',
      eseguitaDaTesto: 'Marco',
      valoreRiferimento: 0,
      valoreLetto: -0.8,
      note: 'Confronto con termometro di riferimento',
      apriNc: true,
    });
    expect(fuori.statusCode).toBe(201);
    const ncId = fuori.json<{ ncId: string | null; esito: string }>().ncId;
    expect(fuori.json<{ esito: string }>().esito).toBe('fuori_tolleranza');
    const [nc] = await admin<{ titolo: string; descrizione: string; sede_id: string }[]>`
      select titolo, descrizione, sede_id from non_conformita where id = ${ncId ?? ''}`;
    expect(nc).toEqual({
      titolo: 'Sonda a infissione: strumento fuori tolleranza',
      descrizione:
        'Scostamento -0.8 °C (tolleranza ±0.5) — Confronto con termometro di riferimento',
      sede_id: s1,
    });
    scheda = (await chiama('GET', base, responsabile)).json();
    expect(scheda).toMatchObject({ stato: 'fuori_tolleranza', prossimaVerificaIl: '2027-11-02' });
    expect(scheda.verifiche.map((v) => v.esito)).toEqual(['fuori_tolleranza', 'entro_tolleranza']);
    const ncScheda = await chiama('POST', `${base}/nc`, responsabile);
    expect(ncScheda.statusCode).toBe(201);

    // Una verifica più vecchia non cambia il riepilogo.
    await chiama('POST', `${base}/verifiche`, responsabile, {
      tipo: 'verifica',
      eseguitaIl: '2026-09-01',
      eseguitaDaTesto: 'Marco',
      esito: 'entro_tolleranza',
    });
    scheda = (await chiama('GET', base, responsabile)).json();
    expect(scheda.ultimoEsito).toBe('fuori_tolleranza');

    // Regole.
    const errore = async (corpo: object) =>
      chiama('POST', `${base}/verifiche`, responsabile, {
        tipo: 'verifica',
        eseguitaIl: '2026-11-03',
        eseguitaDaTesto: 'x',
        ...corpo,
      });
    expect(codiceErrore(await errore({}))).toBe('ESITO_OBBLIGATORIO');
    expect((await errore({ valoreLetto: 1 })).statusCode).toBe(400);
    expect(
      codiceErrore(await errore({ valoreRiferimento: 0, valoreLetto: 0.1, apriNc: true })),
    ).toBe('NC_NON_PREVISTA');
    expect(
      codiceErrore(await errore({ esito: 'entro_tolleranza', certificati: [randomUUID()] })),
    ).toBe('ALLEGATO_NON_VALIDO');
    expect(codiceErrore(await errore({ esito: 'entro_tolleranza', eseguitaIl: giorno(5) }))).toBe(
      'DATA_NEL_FUTURO',
    );

    // Senza tolleranza configurata l'esito si indica a mano anche con i valori.
    const senza = (
      await chiama('POST', `${t}/sedi/${s1}/strumenti`, amministratore, {
        nome: 'Bilancia',
        tipo: 'bilancia',
      })
    ).json<Strumento>();
    expect(senza.stato).toBe('non_programmato');
    expect(
      codiceErrore(
        await chiama('POST', `${t}/sedi/${s1}/strumenti/${senza.id}/verifiche`, responsabile, {
          tipo: 'verifica',
          eseguitaIl: '2026-11-03',
          eseguitaDaTesto: 'x',
          valoreRiferimento: 1000,
          valoreLetto: 1001,
        }),
      ),
    ).toBe('ESITO_OBBLIGATORIO');

    // Modifica e disattivazione con audit; elenco per attrezzatura.
    const mod = await chiama('PATCH', base, amministratore, { tolleranza: 0.3, codice: 'SN-1' });
    expect(mod.json()).toMatchObject({ tolleranza: 0.3, codice: 'SN-1' });
    const perAttrezzatura = (
      await chiama('GET', `${t}/sedi/${s1}/strumenti?attrezzatura=${frigo.id}`, responsabile)
    ).json<{ strumenti: { id: string }[] }>().strumenti;
    expect(perAttrezzatura.map((x) => x.id)).toEqual([s.id]);

    const audit = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log
      where tenant_id = ${tenantId} and entita_tipo in ('strumento_misura', 'verifica_strumento')
      order by progressivo`;
    expect(audit).toEqual([
      { entita_tipo: 'strumento_misura', azione: 'crea' },
      { entita_tipo: 'verifica_strumento', azione: 'crea' },
      { entita_tipo: 'strumento_misura', azione: 'modifica' },
      { entita_tipo: 'verifica_strumento', azione: 'crea' },
      { entita_tipo: 'strumento_misura', azione: 'modifica' },
      { entita_tipo: 'verifica_strumento', azione: 'crea' },
      { entita_tipo: 'strumento_misura', azione: 'crea' },
      { entita_tipo: 'strumento_misura', azione: 'modifica' },
    ]);

    // Ambito: altra sede e altra azienda.
    const dipendente2 = await membro('dipendente', [s2]);
    expect((await chiama('GET', base, dipendente2)).statusCode).toBe(404);
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${altra.s1}/strumenti/${s.id}`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    const auditor = await membro('auditor', [s1]);
    expect((await chiama('GET', base, auditor)).statusCode).toBe(200);
    expect(
      (
        await chiama('POST', `${base}/verifiche`, auditor, {
          tipo: 'verifica',
          eseguitaIl: '2026-11-03',
          eseguitaDaTesto: 'x',
          esito: 'entro_tolleranza',
        })
      ).statusCode,
    ).toBe(403);
  });

  it('strumento usato nelle registrazioni: compilazione, obbligo, versioni, storico, hash', async () => {
    const { t, s1, s2, amministratore } = await azienda();
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    const punto = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Frigo latticini',
        modelloId,
        // ESEMPIO – da definire dal consulente HACCP: limite solo per la prova.
        limiti: { temperatura: { max: 4 } },
        frequenza: { tipo: 'a_evento' },
      })
    ).json<{ id: string; strumentoObbligatorio: boolean }>();
    expect(punto.strumentoObbligatorio).toBe(false);
    const strumento = (
      await chiama('POST', `${t}/sedi/${s1}/strumenti`, amministratore, {
        nome: 'Termometro T1',
        tipo: 'termometro',
        prossimaVerificaIl: giorno(-1),
      })
    ).json<Strumento>();
    const altrove = (
      await chiama('POST', `${t}/sedi/${s2}/strumenti`, amministratore, {
        nome: 'Termometro S2',
        tipo: 'termometro',
      })
    ).json<Strumento>();

    const compilazione = (
      await chiama(
        'GET',
        `${t}/sedi/${s1}/punti-controllo/${punto.id}/compilazione`,
        amministratore,
      )
    ).json<{ strumenti: { id: string; stato: string }[]; strumentoObbligatorio: boolean }>();
    expect(compilazione.strumenti).toEqual([
      { id: strumento.id, nome: 'Termometro T1', stato: 'scaduto' },
    ]);
    expect(compilazione.strumentoObbligatorio).toBe(false);

    const registra = (corpo: object) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, amministratore, {
        id: randomUUID(),
        puntoId: punto.id,
        eseguitaIl: new Date().toISOString(),
        valori: { temperatura: 3 },
        ...corpo,
      });
    expect(codiceErrore(await registra({ strumentoId: altrove.id }))).toBe('STRUMENTO_NON_VALIDO');
    // Facoltativo finché il punto non lo richiede.
    expect((await registra({})).statusCode).toBe(201);
    const con = await registra({ strumentoId: strumento.id });
    expect(con.statusCode).toBe(201);
    const regId = con.json<{ id: string }>().id;
    const [hash] = await admin<{ ok: boolean; strumento: string }[]>`
      select hash = encode(sha256(convert_to(registrazione_contenuto(r), 'UTF8')), 'hex') as ok,
             registrazione_contenuto(r)::jsonb ->> 'strumento_id' as strumento
      from registrazione r where id = ${regId}`;
    expect(hash).toEqual({ ok: true, strumento: strumento.id });

    const versioni = (
      await chiama('GET', `${t}/registrazioni/${regId}/versioni`, amministratore)
    ).json<{ versioni: { strumento: { nome: string } | null }[] }>().versioni;
    expect(versioni[0]?.strumento).toEqual({ id: strumento.id, nome: 'Termometro T1' });
    const storico = (
      await chiama('GET', `${t}/sedi/${s1}/registrazioni?punto=${punto.id}`, amministratore)
    ).json<{ voci: { id: string; strumento: string | null }[] }>().voci;
    expect(storico.find((v) => v.id === regId)?.strumento).toBe('Termometro T1');
    expect(storico.filter((v) => v.id !== regId).map((v) => v.strumento)).toEqual([null]);

    // La correzione mantiene lo strumento se non indicato.
    const corr = await chiama('POST', `${t}/registrazioni/${regId}/correzioni`, amministratore, {
      id: randomUUID(),
      valori: { temperatura: 3.5 },
      motivo: 'Errore di battitura',
    });
    expect(corr.statusCode).toBe(201);
    const [riga] = await admin<{ strumento_id: string | null }[]>`
      select strumento_id from registrazione where id = ${corr.json<{ id: string }>().id}`;
    expect(riga?.strumento_id).toBe(strumento.id);

    // Punto che richiede lo strumento.
    const mod = await chiama(
      'PATCH',
      `${t}/sedi/${s1}/punti-controllo/${punto.id}`,
      amministratore,
      {
        strumentoObbligatorio: true,
      },
    );
    expect(mod.json<{ strumentoObbligatorio: boolean }>().strumentoObbligatorio).toBe(true);
    expect(codiceErrore(await registra({}))).toBe('STRUMENTO_OBBLIGATORIO');
    // Strumento disattivato: non più selezionabile.
    await chiama('PATCH', `${t}/sedi/${s1}/strumenti/${strumento.id}`, amministratore, {
      attivo: false,
    });
    expect(codiceErrore(await registra({ strumentoId: strumento.id }))).toBe(
      'STRUMENTO_NON_VALIDO',
    );
  });
});
