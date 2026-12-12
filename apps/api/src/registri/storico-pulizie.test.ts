/**
 * F-173: storico di pulizie e sanificazioni per addetto (filtri, cursore, inserimenti tardivi,
 * correzioni), stessa vista nella modalità ispezione, ambito di sede e d'azienda.
 */
import { randomUUID } from 'node:crypto';
import type { StoricoPulizie } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

// ESEMPIO – da definire dal consulente HACCP: frequenza usata solo per provare il meccanismo.
const FREQUENZA = { tipo: 'a_evento' };

describe('storico pulizie (F-173)', () => {
  it('quando, cosa e chi; filtri per periodo, locale, addetto e attività; ambito', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const locale = async (sede: string, nome: string) =>
      (await chiama('POST', `${t}/sedi/${sede}/locali`, amministratore, { nome })).json<{
        id: string;
      }>().id;
    const cucina = await locale(s1, 'Cucina');
    const sala = await locale(s1, 'Sala');
    const bar = await locale(s2, 'Bar');
    const voce = async (sede: string, corpo: object) =>
      (
        await chiama('POST', `${t}/sedi/${sede}/piano-pulizie`, amministratore, {
          frequenza: FREQUENZA,
          ...corpo,
        })
      ).json<{ id: string; puntoId: string }>();
    const piano = await voce(s1, { superficie: 'Piano di lavoro', localeId: cucina });
    const tavoli = await voce(s1, { superficie: 'Tavoli', localeId: sala });
    const taglieri = await voce(s1, {
      superficie: 'Taglieri',
      localeId: cucina,
      attivita: 'sanificazione',
    });
    const banco = await voce(s2, { superficie: 'Banco bar', localeId: bar });

    const ahmed = await membro('dipendente', [s1], 'Ahmed');
    const giulia = await membro('responsabile_haccp', '*', 'Giulia');
    const registra = async (
      u: { id: string; cookie: string },
      sede: string,
      puntoId: string,
      il: string,
      extra: object = {},
    ) => {
      const res = await chiama('POST', `${t}/sedi/${sede}/registrazioni`, u, {
        id: randomUUID(),
        puntoId,
        eseguitaIl: il,
        valori: { eseguita: true },
        ...extra,
      });
      expect(res.statusCode).toBe(201);
      return res.json<{ id: string }>().id;
    };
    await registra(ahmed, s1, piano.puntoId, '2026-10-01T18:00:00Z');
    await registra(giulia, s1, tavoli.puntoId, '2026-10-02T18:00:00Z');
    await registra(ahmed, s1, taglieri.puntoId, '2026-10-03T18:00:00Z');
    await registra(giulia, s2, banco.puntoId, '2026-10-03T19:00:00Z');
    // Inserimento tardivo: soglia della sede (ESEMPIO – valore dimostrativo) e motivo.
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { sogliaTardivaMinuti: 60 });
    const tardiva = await registra(ahmed, s1, piano.puntoId, '2026-10-04T18:00:00Z', {
      motivoRitardo: 'Rete assente',
    });
    // Un punto di pulizia che non è una voce del piano non compare.
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'pulizia',
      })
    ).json<{ id: string }>().id;
    const fuoriPiano = await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Fuori dal piano',
      modelloId,
      limiti: {},
      frequenza: FREQUENZA,
    });
    expect(fuoriPiano.statusCode).toBe(201);
    await registra(ahmed, s1, fuoriPiano.json<{ id: string }>().id, '2026-10-04T08:00:00Z', {
      motivoRitardo: 'Rete assente',
    });

    const storico = async (u: { cookie: string; id: string }, qs = '', sede = s1) => {
      const res = await chiama('GET', `${t}/sedi/${sede}/piano-pulizie/storico${qs}`, u);
      expect(res.statusCode).toBe(200);
      return res.json<StoricoPulizie>();
    };
    // Il Dipendente legge lo storico della propria sede.
    const tutto = await storico(ahmed);
    expect(tutto.totale).toBe(4);
    expect(tutto.voci.map((v) => [v.superficie, v.attivita, v.locale, v.addetto])).toEqual([
      ['Piano di lavoro', 'pulizia', 'Cucina', 'Ahmed'],
      ['Taglieri', 'sanificazione', 'Cucina', 'Ahmed'],
      ['Tavoli', 'pulizia', 'Sala', 'Giulia'],
      ['Piano di lavoro', 'pulizia', 'Cucina', 'Ahmed'],
    ]);
    expect(tutto.voci[0]).toMatchObject({
      id: tardiva,
      tardiva: true,
      motivoRitardo: 'Rete assente',
      eseguitaIl: '2026-10-04T18:00:00.000Z',
      addettoId: ahmed.id,
    });
    expect(tutto.voci.filter((v) => v.tardiva)).toHaveLength(1);
    expect(tutto.addetti.map((a) => a.nome)).toEqual(['Ahmed', 'Giulia']);
    expect(tutto.locali.map((l) => l.nome)).toEqual(['Cucina', 'Sala']);
    // Niente della sede 2 (né il Banco bar né il locale Bar).
    expect(JSON.stringify(tutto)).not.toContain('Banco bar');
    expect(JSON.stringify(tutto)).not.toContain('"Bar"');

    // Filtri: periodo (giorni locali, estremi inclusi), locale, addetto, attività.
    const periodo = await storico(giulia, '?dal=2026-10-02&al=2026-10-03');
    expect(periodo.voci.map((v) => v.superficie)).toEqual(['Taglieri', 'Tavoli']);
    expect((await storico(giulia, `?locale=${sala}`)).voci.map((v) => v.superficie)).toEqual([
      'Tavoli',
    ]);
    const diAhmed = await storico(giulia, `?addetto=${ahmed.id}`);
    expect(diAhmed.totale).toBe(3);
    expect(diAhmed.voci.every((v) => v.addetto === 'Ahmed')).toBe(true);
    expect(
      (await storico(giulia, '?attivita=sanificazione')).voci.map((v) => v.superficie),
    ).toEqual(['Taglieri']);

    // Paginazione a cursore: due pagine da due, senza ripetizioni.
    const p1 = await storico(giulia, '?limite=2');
    expect(p1.voci).toHaveLength(2);
    expect(p1.totale).toBe(4);
    expect(p1.cursore).not.toBeNull();
    const p2 = await storico(giulia, `?limite=2&cursore=${p1.cursore ?? ''}`);
    expect(p2.voci).toHaveLength(2);
    expect(p2.cursore).toBeNull();
    expect(new Set([...p1.voci, ...p2.voci].map((v) => v.id)).size).toBe(4);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/piano-pulizie/storico?cursore=xyz`, giulia)).statusCode,
    ).toBe(400);

    // Correzione: resta una sola esecuzione, la versione corrente con chi l'ha corretta.
    const corr = await chiama('POST', `${t}/registrazioni/${tardiva}/correzioni`, amministratore, {
      id: randomUUID(),
      valori: { eseguita: true, prodotto: 'Detergente' },
      motivo: 'Prodotto mancante',
    });
    expect([200, 201]).toContain(corr.statusCode);
    const dopo = await storico(giulia);
    expect(dopo.totale).toBe(4);
    expect(dopo.voci[0]).toMatchObject({ versione: 2, tardiva: true });

    // Modalità ispezione: stessi dati per il periodo, solo della sede.
    const ispezione = (
      await chiama('GET', `${t}/sedi/${s1}/ispezione?dal=2026-10-01&al=2026-10-31`, giulia)
    ).json<{ pulizie: { voci: { superficie: string; addetto: string }[]; totale: number } }>();
    expect(ispezione.pulizie.totale).toBe(4);
    expect(ispezione.pulizie.voci.map((v) => v.superficie)).not.toContain('Banco bar');
    const ispezione2 = (
      await chiama('GET', `${t}/sedi/${s2}/ispezione?dal=2026-10-01&al=2026-10-31`, giulia)
    ).json<{ pulizie: { voci: { superficie: string }[] } }>();
    expect(ispezione2.pulizie.voci.map((v) => v.superficie)).toEqual(['Banco bar']);

    // Ambito: chi è limitato alla sede 1 non vede la sede 2, un'altra azienda non vede nulla.
    expect((await chiama('GET', `${t}/sedi/${s2}/piano-pulizie/storico`, ahmed)).statusCode).toBe(
      404,
    );
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/piano-pulizie/storico`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/piano-pulizie/storico`, altra.amministratore))
        .statusCode,
    ).toBe(404);
  });
});
