/**
 * Template a evento (F-223): scongelamento, mantenimento a caldo/esposizione, trasporto. Nessun
 * limite precaricato, durata calcolata, temperatura facoltativa, collegamento a lotti e
 * preparazioni della stessa sede (F-142), audit log.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('template a evento (F-223)', () => {
  it('scongelamento, mantenimento e trasporto: senza limiti, durata calcolata, lotti della sede', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();

    // Un lotto ricevuto in ciascuna sede e una preparazione in s1.
    const materia = (
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Salmone' })
    ).json<{ id: string }>().id;
    const modelloRicevimento = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    const fornitore = (
      await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Ittica Srl' })
    ).json<{ id: string }>().id;
    const lottoIn = async (sedeId: string, codice: string) => {
      // ESEMPIO – valore dimostrativo: checklist usata solo per la prova.
      const punto = (
        await chiama('POST', `${t}/sedi/${sedeId}/punti-controllo`, amministratore, {
          nome: `Ricevimento ${codice}`,
          modelloId: modelloRicevimento,
          limiti: { imballo_integro: { atteso: true } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
      const reg = randomUUID();
      await chiama('POST', `${t}/sedi/${sedeId}/registrazioni`, amministratore, {
        id: reg,
        puntoId: punto,
        eseguitaIl: new Date().toISOString(),
        valori: {
          prodotto: 'Salmone',
          imballo_integro: true,
          etichetta_presente: true,
          ddt_presente: true,
          fornitore: { id: fornitore, nome: '' },
        },
      });
      const [id] = (
        await chiama('POST', `${t}/sedi/${sedeId}/registrazioni/${reg}/lotti`, amministratore, {
          righe: [{ materiaPrimaId: materia, codice }],
        })
      )
        .json<{ lotti: { id: string }[] }>()
        .lotti.map((l) => l.id);
      if (!id) throw new Error('lotto mancante');
      return id;
    };
    const lotto = await lottoIn(s1, 'S-1');
    const lottoAltrove = await lottoIn(s2, 'S-2');
    const preparazione = (
      await chiama('POST', `${t}/sedi/${s1}/preparazioni`, amministratore, {
        nome: 'Lasagne',
        preparataIl: '2026-12-10T08:00:00.000Z',
        ingredienti: [{ lottoId: lotto }],
      })
    ).json<{ id: string; lottoInterno: string }>();

    // Punti dai tre template: nessun limite precaricato.
    const punti: Record<string, string> = {};
    for (const template of ['scongelamento', 'mantenimento', 'trasporto']) {
      const [p] = (
        await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
          template,
          apparecchi: [{ nome: `Punto ${template}` }],
        })
      ).json<{ punti: { id: string; limiti: object }[] }>().punti;
      if (!p) throw new Error('punto mancante');
      expect(p.limiti).toEqual({});
      await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${p.id}`, amministratore, {
        frequenza: { tipo: 'a_evento' },
      });
      punti[template] = p.id;
    }

    const dipendente = await membro('dipendente', [s1]);
    const registra = (puntoId: string, valori: object, azioneCorrettiva?: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori,
        ...(azioneCorrettiva ? { azioneCorrettiva } : {}),
      });

    // Il form propone i lotti in giacenza e le preparazioni della sola sede del punto.
    const compilazione = (
      await chiama(
        'GET',
        `${t}/sedi/${s1}/punti-controllo/${punti['scongelamento'] ?? ''}/compilazione`,
        dipendente,
      )
    ).json<{ lotti: { id: string; origine: string; codice: string; nome: string }[] }>();
    expect(compilazione.lotti).toEqual([
      { id: lotto, origine: 'lotto', codice: 'S-1', nome: 'Salmone' },
      {
        id: preparazione.id,
        origine: 'preparazione',
        codice: preparazione.lottoInterno,
        nome: 'Lasagne',
      },
    ]);

    // Scongelamento collegato al lotto: codice e nome dall'anagrafica, durata dagli orari,
    // temperature facoltative; nessun limite ⇒ esito «senza limite» (F-274).
    const scongelamento = await registra(punti['scongelamento'] ?? '', {
      prodotto: 'Salmone',
      lotto_origine: { id: lotto, origine: 'lotto', codice: 'falso', nome: 'falso' },
      metodo: 'In frigorifero',
      inizio: '2026-12-09T18:00',
      fine: '2026-12-10T08:30',
    });
    expect(scongelamento.statusCode).toBe(201);
    expect(scongelamento.json()).toMatchObject({ esito: 'senza_limite', fuoriLimite: [] });
    const idScongelamento = scongelamento.json<{ id: string }>().id;
    const [riga] = await admin<{ valori: Record<string, unknown> }[]>`
      select valori from registrazione where id = ${idScongelamento}`;
    expect(riga?.valori).toMatchObject({
      durata: 14 * 60 + 30,
      lotto_origine: { id: lotto, origine: 'lotto', codice: 'S-1', nome: 'Salmone' },
    });
    expect(riga?.valori).not.toHaveProperty('temperatura_inizio');

    // Lotto di un'altra sede, origine sbagliata o id inesistente: rifiutati.
    const base = { prodotto: 'Salmone', inizio: '2026-12-10T08:00', fine: '2026-12-10T09:00' };
    for (const v of [
      { id: lottoAltrove, origine: 'lotto' },
      { id: lotto, origine: 'preparazione' },
      { id: randomUUID(), origine: 'lotto' },
    ]) {
      expect(
        codiceErrore(
          await registra(punti['scongelamento'] ?? '', {
            ...base,
            lotto_origine: { ...v, codice: '', nome: '' },
          }),
        ),
      ).toBe('LOTTO_NON_VALIDO');
    }
    // Fine prima dell'inizio: rifiutata.
    expect(
      (
        await registra(punti['scongelamento'] ?? '', {
          ...base,
          inizio: '2026-12-10T10:00',
          fine: '2026-12-10T09:00',
        })
      ).statusCode,
    ).toBe(400);

    // Mantenimento a caldo collegato a una preparazione; valutazione solo sui limiti impostati
    // dal consulente. ESEMPIO – valore dimostrativo: limite usato solo per la prova.
    await chiama(
      'PATCH',
      `${t}/sedi/${s1}/punti-controllo/${punti['mantenimento'] ?? ''}`,
      amministratore,
      { limiti: { durata: { max: 120 } } },
    );
    const mantenimento = await registra(
      punti['mantenimento'] ?? '',
      {
        modalita: 'Mantenimento a caldo',
        prodotto: 'Lasagne',
        lotto_origine: { id: preparazione.id, origine: 'preparazione', codice: '', nome: '' },
        inizio: '2026-12-10T12:00',
        temperatura_inizio: 70,
        fine: '2026-12-10T15:00',
      },
      'Residuo eliminato',
    );
    expect(mantenimento.json()).toMatchObject({ esito: 'non_conforme', fuoriLimite: ['durata'] });

    // Trasporto senza lotto né temperature.
    const trasporto = await registra(punti['trasporto'] ?? '', {
      prodotto: 'Teglie di lasagne',
      destinazione: 'Sede 2',
      partenza: '2026-12-10T10:00',
      arrivo: '2026-12-10T10:45',
      mezzo_pulito: true,
    });
    expect(trasporto.json()).toMatchObject({ esito: 'senza_limite' });

    // Correzione: lo stesso lotto resta com'era anche se nel frattempo è esaurito.
    // ESEMPIO – valore dimostrativo: finestra di correzione usata solo per la prova.
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { finestraCorrezioneMinuti: 60 });
    await chiama('POST', `${t}/sedi/${s1}/lotti/${lotto}/esaurito`, amministratore, {
      esaurito: true,
    });
    const correzione = await chiama(
      'POST',
      `${t}/registrazioni/${idScongelamento}/correzioni`,
      dipendente,
      {
        id: randomUUID(),
        motivo: 'Orario di fine sbagliato',
        valori: {
          prodotto: 'Salmone',
          lotto_origine: { id: lotto, origine: 'lotto', codice: '', nome: '' },
          inizio: '2026-12-09T18:00',
          fine: '2026-12-10T09:00',
        },
      },
    );
    expect(correzione.statusCode).toBe(201);
    const [corretta] = await admin<{ valori: Record<string, unknown> }[]>`
      select valori from registrazione where id = ${correzione.json<{ id: string }>().id}`;
    expect(corretta?.valori).toMatchObject({
      durata: 15 * 60,
      lotto_origine: { id: lotto, origine: 'lotto', codice: 'S-1', nome: 'Salmone' },
    });

    // Audit log di ogni registrazione e della correzione.
    const audit = await admin<{ azione: string }[]>`
      select azione from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'registrazione'
        and entita_id in (${idScongelamento}, ${correzione.json<{ id: string }>().id},
          ${mantenimento.json<{ id: string }>().id}, ${trasporto.json<{ id: string }>().id})
      order by azione`;
    expect(audit.map((a) => a.azione)).toEqual(['correggi', 'crea', 'crea', 'crea']);

    // Un dipendente di un'altra sede non vede il form (né i lotti) del punto.
    const altro = await membro('dipendente', [s2]);
    expect(
      (
        await chiama(
          'GET',
          `${t}/sedi/${s1}/punti-controllo/${punti['scongelamento'] ?? ''}/compilazione`,
          altro,
        )
      ).statusCode,
    ).toBe(404);
  });
});
