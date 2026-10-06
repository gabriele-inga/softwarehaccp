/** Piano pulizie (F-041): voci con punti propri, controlli attesi separati, ambito e audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

// ESEMPIO – da definire dal consulente HACCP: frequenza usata solo per provare il meccanismo.
const FREQUENZA = {
  tipo: 'ricorrente',
  periodo: 'giornaliera',
  orari: ['00:00'],
  finestraMinuti: 1440,
};

interface Voce {
  id: string;
  superficie: string;
  puntoId: string;
  configurato: boolean;
  locale: string | null;
}

describe('piano pulizie', () => {
  it('ogni voce ha il suo punto e i suoi controlli attesi; più voci segnate insieme', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const cucina = (
      await chiama('POST', `${t}/sedi/${s1}/locali`, amministratore, { nome: 'Cucina' })
    ).json<{ id: string }>().id;
    const nuova = (corpo: object, u = amministratore, sede = s1) =>
      chiama('POST', `${t}/sedi/${sede}/piano-pulizie`, u, corpo);
    const res = await nuova({
      superficie: 'Piano di lavoro',
      localeId: cucina,
      prodotto: 'Detergente sgrassante',
      metodo: 'Lavare, risciacquare, sanificare',
      frequenza: FREQUENZA,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      superficie: 'Piano di lavoro',
      locale: 'Cucina',
      prodotto: 'Detergente sgrassante',
      configurato: true,
    });
    const piano = res.json<Voce>();
    const affettatrice = (
      await nuova({ superficie: 'Affettatrice', localeId: cucina, frequenza: FREQUENZA })
    ).json<Voce>();
    // Senza frequenza il punto resta da configurare (nessun valore predefinito).
    const pavimento = (await nuova({ superficie: 'Pavimento' })).json<Voce>();
    expect(pavimento.configurato).toBe(false);
    expect(new Set([piano.puntoId, affettatrice.puntoId, pavimento.puntoId]).size).toBe(3);

    const attesi = async (puntoId: string) =>
      (
        await admin<{ n: number }[]>`
          select count(*)::int as n from controllo_atteso where punto_controllo_id = ${puntoId}`
      )[0]?.n ?? 0;
    expect(await attesi(piano.puntoId)).toBeGreaterThan(0);
    expect(await attesi(affettatrice.puntoId)).toBe(await attesi(piano.puntoId));
    expect(await attesi(pavimento.puntoId)).toBe(0);

    // Il Dipendente vede il piano e segna due voci: una registrazione per voce, ciascuna sul
    // proprio controllo atteso.
    const dipendente = await membro('dipendente', [s1]);
    const voci = (await chiama('GET', `${t}/sedi/${s1}/piano-pulizie`, dipendente)).json<{
      voci: Voce[];
    }>().voci;
    expect(voci.map((v) => v.superficie)).toEqual(['Affettatrice', 'Piano di lavoro', 'Pavimento']);
    const esiti = [];
    for (const v of [piano, affettatrice]) {
      esiti.push(
        (
          await chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
            id: randomUUID(),
            puntoId: v.puntoId,
            eseguitaIl: new Date().toISOString(),
            valori: { eseguita: true },
          })
        ).json<{ controlloAttesoId: string | null }>(),
      );
    }
    expect(esiti[0]?.controlloAttesoId).toBeTruthy();
    expect(esiti[1]?.controlloAttesoId).toBeTruthy();
    expect(esiti[0]?.controlloAttesoId).not.toBe(esiti[1]?.controlloAttesoId);
    expect((await nuova({ superficie: 'x' }, dipendente)).statusCode).toBe(403);

    // Ambito: locale di un'altra sede, consulente di un'altra sede, altra azienda.
    const locale2 = (
      await chiama('POST', `${t}/sedi/${s2}/locali`, amministratore, { nome: 'Bar' })
    ).json<{ id: string }>().id;
    expect(codiceErrore(await nuova({ superficie: 'x', localeId: locale2 }))).toBe(
      'LOCALE_NON_VALIDO',
    );
    const consulente2 = await membro('consulente', [s2]);
    expect((await chiama('GET', `${t}/sedi/${s1}/piano-pulizie`, consulente2)).statusCode).toBe(
      404,
    );
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/piano-pulizie`, altra.amministratore)).statusCode,
    ).toBe(404);

    const voci2 = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log where entita_id = ${piano.id}`;
    expect(voci2).toEqual([{ azione: 'crea', entita_tipo: 'voce_piano_pulizie' }]);
  });

  it('modifica di una voce: il punto collegato segue nome e locale, con audit (F-155)', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const locale = async (sede: string, nome: string) =>
      (await chiama('POST', `${t}/sedi/${sede}/locali`, amministratore, { nome })).json<{
        id: string;
      }>().id;
    const cucina = await locale(s1, 'Cucina');
    const sala = await locale(s1, 'Sala');
    const voce = (
      await chiama('POST', `${t}/sedi/${s1}/piano-pulizie`, amministratore, {
        superficie: 'Piano di lavoro',
        localeId: cucina,
        prodotto: 'Detergente',
      })
    ).json<Voce>();
    const modifica = (corpo: object, u = amministratore, sede = s1, id = voce.id) =>
      chiama('PATCH', `${t}/sedi/${sede}/piano-pulizie/${id}`, u, corpo);

    const res = await modifica({ superficie: 'Bancone', localeId: sala, metodo: 'Lavare' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      superficie: 'Bancone',
      locale: 'Sala',
      prodotto: 'Detergente',
      metodo: 'Lavare',
      puntoId: voce.puntoId,
    });
    const punto = (
      await chiama('GET', `${t}/sedi/${s1}/punti-controllo/${voce.puntoId}`, amministratore)
    ).json<{ nome: string; localeId: string }>();
    expect(punto).toMatchObject({ nome: 'Bancone', localeId: sala });
    // Stringa vuota = campo tolto.
    expect((await modifica({ prodotto: '' })).json()).toMatchObject({ prodotto: null });

    const audit = await admin<{ entita_tipo: string; prima: unknown; dopo: unknown }[]>`
      select entita_tipo, prima, dopo from audit_log
      where azione = 'modifica' and entita_id in (${voce.id}, ${voce.puntoId}) order by id`;
    expect(audit).toEqual([
      {
        entita_tipo: 'voce_piano_pulizie',
        prima: { superficie: 'Piano di lavoro', localeId: cucina, metodo: null },
        dopo: { superficie: 'Bancone', localeId: sala, metodo: 'Lavare' },
      },
      {
        entita_tipo: 'punto_controllo',
        prima: { nome: 'Piano di lavoro', localeId: cucina },
        dopo: { nome: 'Bancone', localeId: sala },
      },
      {
        entita_tipo: 'voce_piano_pulizie',
        prima: { prodotto: 'Detergente' },
        dopo: { prodotto: null },
      },
    ]);

    // Permessi e ambito.
    const dipendente = await membro('dipendente', [s1]);
    expect((await modifica({ superficie: 'x' }, dipendente)).statusCode).toBe(403);
    const responsabile2 = await membro('responsabile_haccp', [s2]);
    expect((await modifica({ superficie: 'x' }, responsabile2)).statusCode).toBe(404);
    const bar = await locale(s2, 'Bar');
    expect(codiceErrore(await modifica({ localeId: bar }))).toBe('LOCALE_NON_VALIDO');
    // La voce esiste solo nella sua sede.
    expect((await modifica({ superficie: 'x' }, amministratore, s2)).statusCode).toBe(404);
    const altra = await azienda();
    expect(
      (
        await chiama(
          'PATCH',
          `${altra.t}/sedi/${altra.s1}/piano-pulizie/${voce.id}`,
          altra.amministratore,
          { superficie: 'x' },
        )
      ).statusCode,
    ).toBe(404);
  });

  it('F-168: pulizia e sanificazione hanno registri distinti; senza indicazione è pulizia', async () => {
    const { t, s1, amministratore } = await azienda();
    const nuova = (corpo: object) =>
      chiama('POST', `${t}/sedi/${s1}/piano-pulizie`, amministratore, {
        frequenza: FREQUENZA,
        ...corpo,
      });
    const pulizia = (await nuova({ superficie: 'Pavimento' })).json<Voce & { attivita: string }>();
    const sanificazione = (
      await nuova({ superficie: 'Taglieri', attivita: 'sanificazione', prodotto: 'Sanificante' })
    ).json<Voce & { attivita: string }>();
    expect(pulizia.attivita).toBe('pulizia');
    expect(sanificazione.attivita).toBe('sanificazione');
    expect((await nuova({ superficie: 'X', attivita: 'disinfestazione' })).statusCode).toBe(400);

    const modelli = await admin<{ punto: string; modello: string; campo: string }[]>`
      select p.id as punto, m.nome as modello, v.campi->0->>'etichetta' as campo
        from punto_controllo p
        join modello_registro m on m.id = p.modello_id
        join modello_registro_versione v on v.modello_id = m.id and v.versione = m.versione_corrente
       where p.id in (${pulizia.puntoId}, ${sanificazione.puntoId})`;
    const perPunto = Object.fromEntries(modelli.map((m) => [m.punto, [m.modello, m.campo]]));
    expect(perPunto[pulizia.puntoId]).toEqual(['Pulizia', 'Pulizia eseguita']);
    expect(perPunto[sanificazione.puntoId]).toEqual(['Sanificazione', 'Sanificazione eseguita']);

    const voci = (await chiama('GET', `${t}/sedi/${s1}/piano-pulizie`, amministratore)).json<{
      voci: { superficie: string; attivita: string }[];
    }>().voci;
    expect(voci.map((v) => `${v.superficie}:${v.attivita}`).sort()).toEqual([
      'Pavimento:pulizia',
      'Taglieri:sanificazione',
    ]);
    // La registrazione rapida usa le stesse chiavi su entrambi i registri.
    const registra = await chiama('POST', `${t}/sedi/${s1}/registrazioni`, amministratore, {
      id: randomUUID(),
      puntoId: sanificazione.puntoId,
      eseguitaIl: new Date().toISOString(),
      valori: { eseguita: true, prodotto: 'Sanificante' },
    });
    expect(registra.statusCode).toBe(201);
  });
});
