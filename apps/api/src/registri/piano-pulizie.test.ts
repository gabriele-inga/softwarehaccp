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
});
