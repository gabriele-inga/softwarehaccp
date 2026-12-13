/**
 * F-248: le funzionalità dei moduli di produzione (`produzione`, `spedizioni`, `richiami`,
 * `food_cost`, `report`) sono verificate lato server indipendentemente da `registri` e
 * `anagrafica`: un override le toglie o le concede senza toccare il resto. I default replicano
 * i permessi precedenti (test di matrice in packages/shared).
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('permessi dei moduli di produzione', () => {
  it('override per funzionalità, verificati dal backend', async () => {
    const { t, tenantId, s1, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1], 'Magazziniere');
    const [m] = await admin<{ id: string }[]>`
      select id from membership where utente_id = ${dipendente.id} and tenant_id = ${tenantId}`;
    const override = async (funzionalita: string, livello: string, approvazione = false) => {
      await admin`insert into permesso_override (tenant_id, membership_id, funzionalita, livello, approvazione)
        values (${tenantId}, ${m?.id ?? ''}, ${funzionalita}, ${livello}, ${approvazione})
        on conflict do nothing`;
    };
    const stato = async (metodo: 'GET' | 'POST', url: string, corpo?: object) =>
      (await chiama(metodo, `${t}${url}`, dipendente, corpo)).statusCode;

    // Default del Dipendente: come prima di F-248.
    expect(await stato('GET', `/sedi/${s1}/lotti-produzione`)).toBe(200);
    expect(await stato('GET', `/sedi/${s1}/spedizioni`)).toBe(200);
    expect(await stato('GET', `/sedi/${s1}/richiami`)).toBe(200);
    expect(await stato('GET', `/sedi/${s1}/cruscotto-produzione`)).toBe(200);
    expect(await stato('GET', `/food-cost`)).toBe(403);

    // Profilo "Magazzino" ridotto: niente produzione né report, food cost in lettura.
    await override('produzione', 'nessuno');
    await override('report', 'nessuno');
    await override('food_cost', 'lettura');
    expect(await stato('GET', `/sedi/${s1}/lotti-produzione`)).toBe(403);
    expect(
      await stato('POST', `/sedi/${s1}/lotti-produzione`, {
        ricettaId: randomUUID(),
        prodottoIl: '2026-12-12',
        quantita: 1,
        unita: 'kg',
        codice: 'X-1',
        consumi: [],
      }),
    ).toBe(403);
    expect(await stato('GET', `/sedi/${s1}/cruscotto-produzione`)).toBe(403);
    expect(
      await stato('GET', `/sedi/${s1}/statistiche?tipo=produzione&dal=2026-12-01&al=2026-12-31`),
    ).toBe(403);
    expect(await stato('GET', `/food-cost`)).toBe(200);
    // Le altre funzionalità non cambiano: registri e spedizioni restano.
    expect(await stato('GET', `/sedi/${s1}/spedizioni`)).toBe(200);
    expect(await stato('GET', `/sedi/${s1}/lotti`)).toBe(200);

    // Richiami tolti: niente registro né albero di tracciabilità.
    await override('richiami', 'nessuno');
    expect(await stato('GET', `/sedi/${s1}/richiami`)).toBe(403);
    // Spedizioni tolte.
    await override('spedizioni', 'nessuno');
    expect(await stato('GET', `/sedi/${s1}/spedizioni`)).toBe(403);
  });
});
