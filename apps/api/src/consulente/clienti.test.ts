/** "I miei clienti" (F-023): aziende del consulente, sintesi nell'ambito, cambio di azienda. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda, utente } = scenario(appTest);
const { admin } = appTest;

interface Cliente {
  tenantId: string;
  sedi: number;
  punti: number;
  puntiDaConfigurare: number;
  ncAperte: number;
  ncGravi: number;
  mancati: number;
  scadenze: number;
  scadute: number;
  valoriEsempio: number;
  riesami: number;
  daApprovare: number;
  attesi: number;
  ultimaRegistrazione: string | null;
  registrazioniFerme: boolean;
  ncGravePiuVecchia: string | null;
  ncPiuVecchia: string | null;
  scadutaPiuVecchia: string | null;
  stato: string;
}

describe('i miei clienti', () => {
  it('solo le aziende da consulente, sintesi nell’ambito delle proprie sedi', async () => {
    const consulente = await utente('Anna');
    const membro = async (tenantId: string, ruolo: string, sedi: string[] | '*') => {
      const id = randomUUID();
      await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${id}, ${consulente.id}, ${tenantId}, ${ruolo}, 'attivo', ${sedi === '*'})`;
      if (sedi !== '*')
        for (const s of sedi)
          await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${tenantId}, ${id}, ${s})`;
    };
    const a = await azienda();
    const b = await azienda();
    const c = await azienda();
    await membro(a.tenantId, 'consulente', [a.s1]);
    await membro(b.tenantId, 'consulente', '*');
    await membro(c.tenantId, 'dipendente', '*');
    // A: un punto da configurare nella sede 1, una NC nella sede 2 (fuori dall'ambito).
    await chiama('POST', `${a.t}/sedi/${a.s1}/punti-controllo/guidata`, a.amministratore, {
      template: 'temperatura',
      apparecchi: [{ nome: 'Frigo' }],
    });
    await chiama('POST', `${a.t}/sedi/${a.s2}/nc`, a.amministratore, {
      titolo: 'Muffa in cella',
      rilevataIl: new Date().toISOString(),
    });

    const res = await chiama('GET', '/consulente/clienti', consulente);
    expect(res.statusCode).toBe(200);
    const clienti = res.json<{ clienti: Cliente[] }>().clienti;
    expect(clienti.map((x) => x.tenantId).sort()).toEqual([a.tenantId, b.tenantId].sort());
    expect(clienti.find((x) => x.tenantId === a.tenantId)).toMatchObject({
      sedi: 1,
      punti: 1,
      puntiDaConfigurare: 1,
      ncAperte: 0,
      stato: 'da_configurare',
    });
    expect(clienti.find((x) => x.tenantId === b.tenantId)).toMatchObject({
      sedi: 2,
      punti: 0,
      stato: 'da_configurare',
    });
    expect((await chiama('GET', '/consulente/clienti', a.amministratore)).json()).toEqual({
      clienti: [],
    });
  });

  it('F-075: mancati e scadenze nell’ambito; semaforo attenzione o in ordine', async () => {
    const consulente = await utente('Bruno');
    const d = await azienda();
    const e = await azienda();
    for (const [x, sedi] of [
      [d, [d.s1]],
      [e, '*'],
    ] as const) {
      const id = randomUUID();
      await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${id}, ${consulente.id}, ${x.tenantId}, 'consulente', 'attivo', ${sedi === '*'})`;
      if (sedi !== '*')
        for (const s of sedi)
          await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${x.tenantId}, ${id}, ${s})`;
    }
    const puntoConfigurato = async (x: typeof d, sedeId: string) => {
      const modelloId = (
        await chiama('POST', `${x.t}/modelli-registro/da-template`, x.amministratore, {
          codice: 'temperatura',
        })
      ).json<{ id: string }>().id;
      // ESEMPIO – da definire dal consulente HACCP: limite usato solo per la prova.
      return (
        await chiama('POST', `${x.t}/sedi/${sedeId}/punti-controllo`, x.amministratore, {
          nome: 'Frigo',
          modelloId,
          limiti: { temperatura: { max: 4 } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
    };
    const p1 = await puntoConfigurato(d, d.s1);
    const p2 = await puntoConfigurato(d, d.s2);
    await puntoConfigurato(e, e.s1);
    const mancato = (x: typeof d, sedeId: string, punto: string) =>
      admin`insert into controllo_atteso (tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine, stato)
        values (${x.tenantId}, ${sedeId}, ${punto}, now() - interval '2 days', now() - interval '47 hours', 'mancato')`;
    await mancato(d, d.s1, p1);
    await mancato(d, d.s2, p2);
    // Attestato aziendale scaduto; manutenzione scaduta nella sede 2 (fuori ambito).
    const addetto = randomUUID();
    await admin`insert into addetto (id, tenant_id, nome, cognome) values (${addetto}, ${d.tenantId}, 'Ahmed', 'Rossi')`;
    await admin`insert into attestato_formazione (tenant_id, addetto_id, tipo, rilasciato_il, scade_il)
      values (${d.tenantId}, ${addetto}, 'Alimentarista', '2020-01-01', '2021-01-01')`;
    const attrezzatura = randomUUID();
    await admin`insert into attrezzatura (id, tenant_id, sede_id, nome) values (${attrezzatura}, ${d.tenantId}, ${d.s2}, 'Forno')`;
    await admin`insert into manutenzione_piano (tenant_id, sede_id, attrezzatura_id, descrizione, frequenza, prossima_il)
      values (${d.tenantId}, ${d.s2}, ${attrezzatura}, 'Taratura', ${admin.json({ ogni: 1, unita: 'mesi' })}, '2021-01-01')`;

    const clienti = (await chiama('GET', '/consulente/clienti', consulente)).json<{
      clienti: Cliente[];
    }>().clienti;
    expect(clienti.find((x) => x.tenantId === d.tenantId)).toMatchObject({
      punti: 1,
      mancati: 1,
      scadenze: 1,
      ncAperte: 0,
      stato: 'attenzione',
    });
    expect(clienti.find((x) => x.tenantId === e.tenantId)).toMatchObject({
      mancati: 0,
      scadenze: 0,
      stato: 'in_ordine',
    });
  });

  it('F-430: NC gravi, scadute, valori di esempio, riesami e approvazioni nell’ambito', async () => {
    const consulente = await utente('Carla');
    const f = await azienda();
    const id = randomUUID();
    await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${id}, ${consulente.id}, ${f.tenantId}, 'consulente', 'attivo', false)`;
    await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${f.tenantId}, ${id}, ${f.s1})`;
    // Una NC grave e una no nella sede 1, una grave nella sede 2 (fuori ambito).
    const gravita = randomUUID();
    await admin`insert into gravita_nc (id, tenant_id, nome, ordine, colore)
      values (${gravita}, ${f.tenantId}, 'Prova grave', 99, 'rosso')`;
    // F-434: rilevate 9, 2 e 20 giorni fa (la più vecchia è nella sede 2, fuori ambito).
    const nc = async (sedeId: string, grave: boolean, giorniFa: number) => {
      const ncId = (
        await chiama('POST', `${f.t}/sedi/${sedeId}/nc`, f.amministratore, {
          titolo: 'Prova',
          rilevataIl: new Date(Date.now() - giorniFa * 86_400_000).toISOString(),
        })
      ).json<{ id: string }>().id;
      if (grave) await admin`update non_conformita set gravita_id = ${gravita} where id = ${ncId}`;
    };
    await nc(f.s1, true, 9);
    await nc(f.s1, false, 2);
    await nc(f.s2, true, 20);
    // Punti con valori di ESEMPIO: uno per sede.
    for (const sedeId of [f.s1, f.s2])
      await chiama('POST', `${f.t}/sedi/${sedeId}/punti-controllo/guidata`, f.amministratore, {
        template: 'temperatura',
        apparecchi: [{ nome: 'Frigo' }],
      });
    await admin`update punto_controllo set valori_esempio = true where tenant_id = ${f.tenantId}`;
    // Attestato aziendale scaduto e uno nel preavviso (non ancora scaduto).
    const addetto = randomUUID();
    await admin`insert into addetto (id, tenant_id, nome, cognome) values (${addetto}, ${f.tenantId}, 'Ahmed', 'Rossi')`;
    await admin`insert into attestato_formazione (tenant_id, addetto_id, tipo, rilasciato_il, scade_il, preavviso_giorni)
      values (${f.tenantId}, ${addetto}, 'Alimentarista', '2020-01-01', '2021-01-01', null),
        (${f.tenantId}, ${addetto}, 'Allergeni', '2020-01-01', current_date + 5, 30)`;
    // Piani: aziendale con riesame scaduto e una versione in approvazione; sede 2 fuori ambito.
    const piano = async (sedeId: string | null) => {
      const pianoId = randomUUID();
      await admin`insert into piano (id, tenant_id, sede_id, titolo, riesame_prossimo_il)
        values (${pianoId}, ${f.tenantId}, ${sedeId}, 'Piano', '2021-01-01')`;
      await admin`insert into piano_versione (tenant_id, piano_id, numero, stato)
        values (${f.tenantId}, ${pianoId}, 1, 'in_approvazione')`;
    };
    await piano(null);
    await piano(f.s2);

    const clienti = (await chiama('GET', '/consulente/clienti', consulente)).json<{
      clienti: Cliente[];
    }>().clienti;
    expect(clienti).toHaveLength(1);
    expect(clienti[0]).toMatchObject({
      ncAperte: 2,
      ncGravi: 1,
      scadenze: 2,
      scadute: 1,
      valoriEsempio: 1,
      riesami: 1,
      daApprovare: 1,
      stato: 'attenzione',
      // F-434: da quando (solo nell'ambito).
      scadutaPiuVecchia: '2021-01-01',
    });
    const giorniDa = (iso: unknown) =>
      Math.round((Date.now() - Date.parse(typeof iso === 'string' ? iso : '')) / 86_400_000);
    expect(giorniDa(clienti[0]?.ncGravePiuVecchia)).toBe(9);
    expect(giorniDa(clienti[0]?.ncPiuVecchia)).toBe(2);
  });

  it('F-433: ultima registrazione nelle sedi consentite e registrazioni ferme', async () => {
    const consulente = await utente('Carla');
    const f = await azienda();
    const g = await azienda();
    const membro = async (x: typeof f, sedi: string[] | '*') => {
      const id = randomUUID();
      await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${id}, ${consulente.id}, ${x.tenantId}, 'consulente', 'attivo', ${sedi === '*'})`;
      if (sedi !== '*')
        for (const s of sedi)
          await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${x.tenantId}, ${id}, ${s})`;
    };
    await membro(f, [f.s1]);
    await membro(g, '*');
    const punto = async (x: typeof f, sedeId: string) => {
      const modelloId = (
        await chiama('POST', `${x.t}/modelli-registro/da-template`, x.amministratore, {
          codice: 'temperatura',
        })
      ).json<{ id: string }>().id;
      // ESEMPIO – da definire dal consulente HACCP: limite usato solo per la prova.
      return (
        await chiama('POST', `${x.t}/sedi/${sedeId}/punti-controllo`, x.amministratore, {
          nome: 'Frigo',
          modelloId,
          limiti: { temperatura: { max: 4 } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
    };
    const registra = async (x: typeof f, sedeId: string, puntoId: string, quando: string) => {
      const [p] = await admin<{ modello_id: string; versione: number }[]>`
        select p.modello_id, m.versione_corrente as versione from punto_controllo p
          join modello_registro m on m.id = p.modello_id where p.id = ${puntoId}`;
      await admin`insert into registrazione (id, tenant_id, sede_id, punto_controllo_id, modello_id, modello_versione, eseguita_il, eseguita_da, valori, esito)
        values (${randomUUID()}, ${x.tenantId}, ${sedeId}, ${puntoId}, ${p?.modello_id ?? ''}, ${p?.versione ?? 1},
          now() - ${quando}::interval, ${x.amministratore.id}, '{}', 'conforme')`;
    };
    const p1 = await punto(f, f.s1);
    const p2 = await punto(f, f.s2);
    // F: un controllo atteso finito ieri nella sede 1; ultima registrazione della sede 1 cinque
    // giorni fa; quella di un'ora fa è nella sede 2, fuori ambito.
    await admin`insert into controllo_atteso (tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine, stato)
      values (${f.tenantId}, ${f.s1}, ${p1}, now() - interval '26 hours', now() - interval '25 hours', 'mancato')`;
    await registra(f, f.s1, p1, '5 days');
    await registra(f, f.s2, p2, '1 hour');
    await punto(g, g.s1);

    const leggi = async (query = '') => {
      const res = await chiama('GET', `/consulente/clienti${query}`, consulente);
      expect(res.statusCode).toBe(200);
      return res.json<{ clienti: Cliente[] }>().clienti;
    };
    const conSoglia3 = await leggi();
    const cf = conSoglia3.find((x) => x.tenantId === f.tenantId);
    expect(cf).toMatchObject({
      attesi: 1,
      mancati: 1,
      registrazioniFerme: true,
      stato: 'attenzione',
    });
    const giorni = (Date.now() - Date.parse(cf?.ultimaRegistrazione ?? '')) / 86_400_000;
    expect(giorni).toBeGreaterThan(4.9);
    expect(giorni).toBeLessThan(5.1);
    // G: nessun controllo atteso ⇒ mai «ferma», anche senza registrazioni.
    expect(conSoglia3.find((x) => x.tenantId === g.tenantId)).toMatchObject({
      attesi: 0,
      ultimaRegistrazione: null,
      registrazioniFerme: false,
      stato: 'in_ordine',
    });
    // Con una soglia di 7 giorni la registrazione di 5 giorni fa basta.
    expect((await leggi('?giorniFermo=7')).find((x) => x.tenantId === f.tenantId)).toMatchObject({
      registrazioniFerme: false,
    });
    expect((await chiama('GET', '/consulente/clienti?giorniFermo=0', consulente)).statusCode).toBe(
      400,
    );
  });

  it('F-430: la sintesi di 30 aziende resta veloce', async () => {
    const consulente = await utente('Dario');
    for (let i = 0; i < 30; i++) {
      const tenantId = randomUUID();
      await admin`insert into tenant (id, ragione_sociale, piano) values (${tenantId}, ${`Cliente ${String(i)}`}, 'pro')`;
      await admin`insert into sede (tenant_id, nome) values (${tenantId}, 'S1'), (${tenantId}, 'S2')`;
      await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${consulente.id}, ${tenantId}, 'consulente', 'attivo', true)`;
    }
    await chiama('GET', '/consulente/clienti', consulente);
    const inizio = performance.now();
    const res = await chiama('GET', '/consulente/clienti', consulente);
    const durata = performance.now() - inizio;
    expect(res.json<{ clienti: Cliente[] }>().clienti).toHaveLength(30);
    // Misura del 23/12/2026 nel diario (docs/progress/2026-12-23-F-430.md); soglia larga per la CI.

    expect(durata).toBeLessThan(3000);
  });

  it('cambio di azienda senza nuovo login: nessun dato del cliente A nel cliente B', async () => {
    const consulente = await utente('Anna');
    const a = await azienda();
    const b = await azienda();
    for (const x of [a, b])
      await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${consulente.id}, ${x.tenantId}, 'consulente', 'attivo', true)`;
    await chiama('POST', `${a.t}/fornitori`, a.amministratore, { ragioneSociale: 'Solo di A' });
    const nomi = async (t: string) =>
      (await chiama('GET', `${t}/fornitori`, consulente))
        .json<{ fornitori: { ragioneSociale: string }[] }>()
        .fornitori.map((f) => f.ragioneSociale);
    expect(await nomi(a.t)).toEqual(['Solo di A']);
    expect(await nomi(b.t)).toEqual([]);
    expect(await nomi(a.t)).toEqual(['Solo di A']);
  });
});
