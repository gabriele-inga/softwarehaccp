/** Modalità ispezione (F-148): ambito di sede, sezioni secondo i permessi, periodo, audit. */
import { randomUUID } from 'node:crypto';
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('modalità ispezione', () => {
  it('vista della sede in ambito con registri, NC, DDT e lotti; avvio nell’audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    // ESEMPIO – da definire dal consulente HACCP: limiti usati solo per la prova.
    const punto = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Ricevimento merci',
        modelloId,
        limiti: { imballo_integro: { atteso: true } },
        frequenza: { tipo: 'a_evento' },
      })
    ).json<{ id: string }>().id;
    const fornitoreId = (
      await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Fornitore' })
    ).json<{ id: string }>().id;
    const reg = await chiama('POST', `${t}/sedi/${s1}/registrazioni`, amministratore, {
      id: randomUUID(),
      puntoId: punto,
      eseguitaIl: new Date().toISOString(),
      valori: {
        prodotto: 'Merce',
        imballo_integro: true,
        etichetta_presente: true,
        ddt_presente: true,
        fornitore: { id: fornitoreId, nome: '' },
      },
    });
    expect(reg.statusCode).toBe(201);
    await chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo: 'Frigo rotto' });
    await chiama('POST', `${t}/sedi/${s2}/nc`, amministratore, { titolo: 'Altra sede' });

    const auditor = await membro('auditor', [s1]);
    const res = await chiama('GET', `${t}/sedi/${s1}/ispezione`, auditor);
    expect(res.statusCode).toBe(200);
    const vista = res.json<{
      dal: string;
      al: string;
      piani: unknown[] | null;
      registri: { punto: string; numero: number; nonConformi: number }[];
      nc: { titolo: string }[];
      documenti: unknown[] | null;
      attestati: unknown[] | null;
      ddt: unknown[];
      lottiInGiacenza: number;
    }>();
    const oggi = dataLocale(new Date());
    expect(vista.al).toBe(oggi);
    const giorni = (a: string, b: string) =>
      Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) + 1;
    expect(giorni(vista.dal, vista.al)).toBe(30);
    expect(vista.registri.find((r) => r.punto === 'Ricevimento merci')).toMatchObject({
      numero: 1,
      nonConformi: 0,
    });
    expect(vista.nc.map((n) => n.titolo)).toContain('Frigo rotto');
    expect(vista.nc.map((n) => n.titolo)).not.toContain('Altra sede');
    expect(vista.piani).toEqual([]);
    expect(vista.documenti).toEqual([]);
    expect(vista.attestati).toEqual([]);
    expect(vista.lottiInGiacenza).toBe(0);
    // Nessuna dicitura di conformità garantita nella risposta.
    expect(res.body.toLowerCase()).not.toMatch(/conformit[àa] garantita|certificat/);

    // Fuori ambito: non trovato; periodo esplicito e predefinito della sede.
    expect([403, 404]).toContain(
      (await chiama('GET', `${t}/sedi/${s2}/ispezione`, auditor)).statusCode,
    );
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/ispezione?dal=2026-01-10&al=2026-01-01`, auditor))
        .statusCode,
    ).toBe(400);
    const vuoto = (
      await chiama('GET', `${t}/sedi/${s1}/ispezione?dal=2020-01-01&al=2020-01-31`, auditor)
    ).json<{ registri: unknown[]; nc: unknown[] }>();
    expect(vuoto.registri).toEqual([]);
    expect(vuoto.nc).toHaveLength(1); // le NC ancora aperte restano visibili
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { giorniIspezione: 7 });
    const sette = (await chiama('GET', `${t}/sedi/${s1}/ispezione`, auditor)).json<{
      dal: string;
      al: string;
    }>();
    expect(giorni(sette.dal, sette.al)).toBe(7);

    // Senza permesso di lettura su una funzione la sezione manca.
    const dipendente = await membro('dipendente', [s1]);
    const [md] = await admin<{ id: string }[]>`
      select id from membership where tenant_id = ${tenantId} and utente_id = ${dipendente.id}`;
    await chiama('PUT', `${t}/membri/${md?.id ?? ''}/permessi`, amministratore, {
      override: [
        { sedeId: null, funzionalita: 'documenti', livello: 'nessuno', approvazione: false },
      ],
    });
    const ridotta = (await chiama('GET', `${t}/sedi/${s1}/ispezione`, dipendente)).json<{
      documenti: unknown;
      nc: unknown;
    }>();
    expect(ridotta.documenti).toBeNull();
    expect(ridotta.nc).not.toBeNull();

    expect(
      (await chiama('POST', `${t}/sedi/${s1}/ispezione/avvio`, auditor, { dal: sette.dal }))
        .statusCode,
    ).toBe(204);
    const [voce] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log
       where tenant_id = ${tenantId} and azione = 'avvio_ispezione' and sede_id = ${s1}`;
    expect(voce?.n).toBe(1);
  });
});
