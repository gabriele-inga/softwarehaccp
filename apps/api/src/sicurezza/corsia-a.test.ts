/**
 * F-211: test di regressione dei finding della revisione di sicurezza dei moduli della corsia A
 * (docs/security/threat-corsia-a.md). Gli altri finding hanno il test nel modulo:
 * `lotti/food-cost.test.ts` (costi), `testi/testi.test.ts` (testo non approvato),
 * `apps/worker/src/export-pacchetto.test.ts` (file infetti), `apps/worker/src/pdf-sicurezza.test.ts`.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { LIMITI_EMERGENZE, CORPO_AVVISO_EMERGENZA } from '../emergenze/rotte.js';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('sicurezza dei moduli della corsia A (F-211)', () => {
  it('stati dei lotti: «rilasciato» alla creazione e uscita da «richiamato» solo con le approvazioni', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const ricetta = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${ricetta}, ${tenantId}, 'Sugo', 'prodotto')`;
    const dipendente = await membro('dipendente', [s1]);
    const nuovo = (u: typeof dipendente, codice: string, stato?: string) =>
      chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, u, {
        ricettaId: ricetta,
        prodottoIl: '2026-12-12',
        quantita: 5,
        unita: 'kg',
        codice,
        ...(stato ? { stato } : {}),
      });
    // Il dipendente crea lotti aperti, non già rilasciati (serve l'approvazione).
    expect((await nuovo(dipendente, 'L-1')).statusCode).toBe(201);
    expect((await nuovo(dipendente, 'L-2', 'rilasciato')).statusCode).toBe(403);
    const lotto = (await nuovo(amministratore, 'L-3', 'rilasciato')).json<{ id: string }>().id;

    // Responsabile con l'approvazione della produzione ma non dei richiami.
    const responsabile = await membro('responsabile_haccp', [s1]);
    await admin`insert into permesso_override (tenant_id, membership_id, funzionalita, livello, approvazione)
      select tenant_id, id, 'richiami', 'scrittura', false from membership
      where utente_id = ${responsabile.id}`;
    const stato = (u: typeof dipendente, s: string) =>
      chiama('PUT', `${t}/sedi/${s1}/lotti-produzione/${lotto}/stato`, u, { stato: s });
    expect((await stato(responsabile, 'bloccato')).statusCode).toBe(200);
    expect((await stato(responsabile, 'richiamato')).statusCode).toBe(403);
    expect((await stato(amministratore, 'richiamato')).statusCode).toBe(200);
    // Annullare un richiamo è una decisione del richiamo, non della produzione.
    expect((await stato(responsabile, 'rilasciato')).statusCode).toBe(403);
    const [l] = await admin<
      { stato: string }[]
    >`select stato from lotto_produzione where id = ${lotto}`;
    expect(l?.stato).toBe('richiamato');
  });

  it('costo effettivo di lotti consumati a più livelli: ogni lotto si calcola una volta', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const ricetta = randomUUID();
    const materia = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${ricetta}, ${tenantId}, 'Base', 'semilavorato')`;
    await admin`insert into materia_prima (id, tenant_id, nome, unita) values (${materia}, ${tenantId}, 'Farina', 'kg')`;
    const ricevuto = randomUUID();
    await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, ricevuto_il, creato_da)
      values (${ricevuto}, ${tenantId}, ${s1}, ${materia}, 'FAR-1', 1000, 'kg', now(), ${amministratore.id})`;
    await chiama('PUT', `${t}/sedi/${s1}/lotti/${ricevuto}/costo`, amministratore, {
      costoUnitario: 1,
      unita: 'kg',
    });
    // 10 livelli di 3 lotti; ognuno consuma tutti e tre i lotti del livello sotto (3^10 percorsi).
    let sotto: { consumi: object[] } = { consumi: [{ lottoId: ricevuto, quantita: 3 }] };
    let cima = '';
    for (let livello = 0; livello < 10; livello++) {
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        const res = await chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
          ricettaId: ricetta,
          prodottoIl: '2026-12-12',
          quantita: 100,
          unita: 'kg',
          codice: `L${String(livello)}-${String(i)}`,
          consumi: sotto.consumi,
        });
        expect(res.statusCode, res.body).toBe(201);
        ids.push(res.json<{ id: string }>().id);
      }
      sotto = { consumi: ids.map((id) => ({ lottoProduzioneId: id, quantita: 1 })) };
      cima = ids[0] ?? '';
    }
    const inizio = Date.now();
    const res = await chiama('GET', `${t}/sedi/${s1}/lotti-produzione/${cima}`, amministratore);
    expect(res.statusCode).toBe(200);
    expect(res.json<{ costoEffettivo: number | null }>().costoEffettivo).not.toBeNull();
    // Senza memoria sarebbero ~180.000 query: con la memoria pochi istanti.
    expect(Date.now() - inizio).toBeLessThan(10_000);
  }, 60_000);

  it('emergenze: limite alle attivazioni, avviso senza il motivo, timeline limitata', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const tipoId = (
      await chiama('POST', `${t}/emergenze/tipi`, amministratore, {
        nome: 'Guasto del freddo',
        descrizione: null,
        passi: [{ testo: 'Chiama il tecnico', responsabile: null }],
        contatti: null,
        gravitaId: null,
        ruoliAvviso: ['responsabile_haccp'],
        tracciabilita: false,
        attivo: true,
      })
    ).json<{ id: string }>().id;
    const dipendente = await membro('dipendente', [s1]);
    const attiva = () =>
      chiama('POST', `${t}/sedi/${s1}/emergenze`, dipendente, {
        tipoId,
        motivo: 'Mario Rossi (cliente) con sintomi dopo il pranzo',
        conferma: true,
      });
    const massimo = LIMITI_EMERGENZE.attivazioni.massimo;
    let prima = '';
    for (let i = 0; i < massimo; i++) {
      const r = await attiva();
      expect(r.statusCode).toBe(201);
      prima ||= r.json<{ id: string }>().id;
    }
    const oltre = await attiva();
    expect(oltre.statusCode).toBe(429);
    expect(codiceErrore(oltre)).toBe('TROPPI_TENTATIVI');
    const [conteggi] = await admin<{ emergenze: number; nc: number; avvisi: number }[]>`
      select (select count(*)::int from emergenza where tenant_id = ${tenantId}) as emergenze,
             (select count(*)::int from non_conformita where tenant_id = ${tenantId}) as nc,
             (select count(*)::int from notifica_outbox where tenant_id = ${tenantId}
                and evento = 'emergenza.attivata') as avvisi`;
    expect(conteggi).toEqual({ emergenze: massimo, nc: massimo, avvisi: massimo });
    // Il motivo (qui un dato sulla salute) non finisce nel testo dell'avviso.
    const avvisi = await admin<{ corpo: string | null }[]>`
      select corpo from notifica_outbox where tenant_id = ${tenantId} and evento = 'emergenza.attivata'`;
    for (const a of avvisi) expect(a.corpo).toBe(CORPO_AVVISO_EMERGENZA);

    // Timeline piena: nessuna voce in più.
    await admin`insert into emergenza_evento (tenant_id, sede_id, emergenza_id, utente_id, tipo, testo)
      select ${tenantId}, ${s1}, ${prima}, ${dipendente.id}, 'nota', 'nota ' || g
      from generate_series(1, ${LIMITI_EMERGENZE.eventiPerEmergenza}) g`;
    const nota = await chiama('POST', `${t}/sedi/${s1}/emergenze/${prima}/eventi`, dipendente, {
      tipo: 'nota',
      testo: 'ancora una',
    });
    expect(nota.statusCode).toBe(409);
    expect(codiceErrore(nota)).toBe('TROPPI_EVENTI');
  });
});
