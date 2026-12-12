/**
 * Cultura della sicurezza alimentare (F-233): riepilogo per punto senza giudizi, evidenze con
 * questionario facoltativo spento di default, comunicazioni con presa visione facoltativa,
 * segnalazioni del personale trasformabili in NC, sezione del piano, permessi, sede, tenant,
 * audit.
 */
import { randomUUID } from 'node:crypto';
import { CHIAVE_SEZIONE_CULTURA, PUNTI_SEZIONE_CULTURA } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;
const oggi = () => new Date().toISOString().slice(0, 10);

interface Pagina {
  riepilogo: {
    chiave: string;
    evidenze: number;
    ultimaEvidenzaIl: string | null;
    indicatori: { chiave: string; valore: unknown }[];
  }[];
  evidenze: { id: string; tipo: string; medie: unknown }[];
  comunicazioni: {
    id: string;
    titolo: string;
    lettaIl: string | null;
    letture: { nome: string }[];
  }[];
  segnalazioni: { id: string; stato: string; mia: boolean; ncId: string | null }[];
  impostazioni: { questionarioAttivo: boolean };
  piani: { id: string; conSezione: boolean; bozzaId: string | null }[];
  gestione: boolean;
  segnala: boolean;
}

describe('cultura della sicurezza alimentare', () => {
  it('evidenze, comunicazioni, segnalazioni, sezione del piano, permessi e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const base = `${t}/sedi/${s1}/cultura`;
    const pagina = async (u = amministratore) => (await chiama('GET', base, u)).json<Pagina>();
    const dipendente = await membro('dipendente', [s1]);
    const responsabile = await membro('responsabile_haccp', [s1]);
    const auditor = await membro('auditor', [s1]);

    // Pagina vuota: nessuna evidenza, questionario spento, nessun giudizio.
    const vuota = await pagina();
    expect(vuota.impostazioni).toEqual({ questionarioAttivo: false });
    expect(vuota.riepilogo.map((p) => p.chiave)).toEqual(
      PUNTI_SEZIONE_CULTURA.map((p) => p.chiave),
    );
    expect(vuota.riepilogo.every((p) => p.evidenze === 0)).toBe(true);
    expect(JSON.stringify(vuota)).not.toMatch(/conform|certificat|a norma|adeguat/i);
    expect(vuota.gestione).toBe(true);
    expect((await pagina(dipendente)).gestione).toBe(false);
    expect((await pagina(dipendente)).segnala).toBe(true);
    expect((await pagina(auditor)).segnala).toBe(false);

    // Evidenze: piano in scrittura (Dipendente e Auditor no).
    const evidenza = {
      data: oggi(),
      componente: 'comunicazione',
      tipo: 'Riunione o briefing sulla sicurezza alimentare',
      descrizione: 'Briefing di inizio turno sulle allergie',
      partecipanti: 'Marco, Sara',
    };
    expect((await chiama('POST', `${base}/evidenze`, dipendente, evidenza)).statusCode).toBe(403);
    expect((await chiama('POST', `${base}/evidenze`, auditor, evidenza)).statusCode).toBe(403);
    expect(
      codiceErrore(
        await chiama('POST', `${base}/evidenze`, amministratore, {
          ...evidenza,
          data: '2999-01-01',
        }),
      ),
    ).toBe('DATA_NEL_FUTURO');
    const creata = await chiama('POST', `${base}/evidenze`, responsabile, evidenza);
    expect(creata.statusCode).toBe(201);
    const ev = creata.json<{ id: string }>();
    // Il questionario è spento: le medie non si registrano.
    // ESEMPIO – valori dimostrativi per la prova, nessuna soglia.
    const questionario = {
      ...evidenza,
      componente: 'consapevolezza',
      tipo: 'Questionario o indagine sul personale',
      medie: { impegno: 4.2, comunicazione: 3.5 },
    };
    expect(
      codiceErrore(await chiama('POST', `${base}/evidenze`, amministratore, questionario)),
    ).toBe('QUESTIONARIO_NON_ATTIVO');
    expect(
      (await chiama('PUT', `${base}/impostazioni`, dipendente, { questionarioAttivo: true }))
        .statusCode,
    ).toBe(403);
    expect(
      (
        await chiama('PUT', `${base}/impostazioni`, amministratore, { questionarioAttivo: true })
      ).json(),
    ).toEqual({ questionarioAttivo: true });
    expect(
      (await chiama('POST', `${base}/evidenze`, amministratore, questionario)).statusCode,
    ).toBe(201);
    expect(
      codiceErrore(
        await chiama('POST', `${base}/evidenze`, amministratore, {
          ...questionario,
          medie: { impegno: 7 },
        }),
      ),
    ).toBe('VALIDAZIONE');

    // Allegati: solo file del piano della stessa sede.
    const fileAltraSede = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
        nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${fileAltraSede}, ${tenantId}, ${s2}, 'piano', ${`t/${tenantId}/${fileAltraSede}`},
        'x.pdf', 'application/pdf', 10, ${'c'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
    expect(
      codiceErrore(
        await chiama('PATCH', `${base}/evidenze/${ev.id}`, amministratore, {
          allegati: [fileAltraSede],
        }),
      ),
    ).toBe('ALLEGATO_NON_VALIDO');
    const modificata = await chiama('PATCH', `${base}/evidenze/${ev.id}`, amministratore, {
      descrizione: 'Briefing sugli allergeni',
    });
    expect(modificata.json()).toMatchObject({ descrizione: 'Briefing sugli allergeni' });
    // L'evidenza di S1 non esiste in S2.
    expect(
      (
        await chiama('PATCH', `${t}/sedi/${s2}/cultura/evidenze/${ev.id}`, amministratore, {
          descrizione: 'x',
        })
      ).statusCode,
    ).toBe(404);

    const conEvidenze = await pagina();
    const comunicazione = conEvidenze.riepilogo.find((p) => p.chiave === 'comunicazione');
    expect(comunicazione).toMatchObject({ evidenze: 1, ultimaEvidenzaIl: oggi() });
    expect(conEvidenze.riepilogo.find((p) => p.chiave === 'consapevolezza')?.evidenze).toBe(1);

    // Eliminazione logica: sparisce dalla pagina, resta nell'audit.
    expect((await chiama('DELETE', `${base}/evidenze/${ev.id}`, dipendente)).statusCode).toBe(403);
    expect((await chiama('DELETE', `${base}/evidenze/${ev.id}`, amministratore)).statusCode).toBe(
      204,
    );
    expect((await pagina()).evidenze.map((e) => e.id)).not.toContain(ev.id);

    // Comunicazioni: una a tutti con presa visione, una solo ai responsabili senza.
    const aTutti = await chiama('POST', `${base}/comunicazioni`, amministratore, {
      titolo: 'Nuova procedura di lavaggio mani',
      testo: 'Da oggi si usa il nuovo dispenser.',
      presaVisione: true,
      notifica: true,
    });
    expect(aTutti.statusCode).toBe(201);
    const c1 = aTutti.json<{ id: string }>();
    const soloResp = (
      await chiama('POST', `${base}/comunicazioni`, amministratore, {
        titolo: 'Riunione responsabili',
        testo: 'Giovedì alle 15.',
        destinatariRuoli: ['responsabile_haccp'],
      })
    ).json<{ id: string }>();
    expect(
      (await chiama('POST', `${base}/comunicazioni`, dipendente, { titolo: 'x', testo: 'y' }))
        .statusCode,
    ).toBe(403);
    // Il dipendente vede solo quella per tutti e conferma la presa visione.
    expect((await pagina(dipendente)).comunicazioni.map((c) => c.id)).toEqual([c1.id]);
    expect(
      (await chiama('POST', `${base}/comunicazioni/${soloResp.id}/presa-visione`, dipendente))
        .statusCode,
    ).toBe(404);
    expect(
      codiceErrore(
        await chiama('POST', `${base}/comunicazioni/${soloResp.id}/presa-visione`, responsabile),
      ),
    ).toBe('PRESA_VISIONE_NON_RICHIESTA');
    const letta = await chiama('POST', `${base}/comunicazioni/${c1.id}/presa-visione`, dipendente);
    expect(letta.statusCode).toBe(200);
    expect(letta.json<{ lettaIl: string | null; letture: unknown[] }>()).toMatchObject({
      letture: [],
    });
    expect(letta.json<{ lettaIl: string | null }>().lettaIl).not.toBeNull();
    // Idempotente.
    expect(
      (await chiama('POST', `${base}/comunicazioni/${c1.id}/presa-visione`, dipendente)).statusCode,
    ).toBe(200);
    const vistaGestione = (await pagina()).comunicazioni.find((c) => c.id === c1.id);
    expect(vistaGestione?.letture).toHaveLength(1);
    // Notifica chiesta: accodata per i destinatari.
    const outbox = await admin<{ evento: string }[]>`
      select evento from notifica_outbox where tenant_id = ${tenantId} and chiave = ${`comunicazione:${c1.id}`}`;
    expect(outbox).toEqual([{ evento: 'cultura.comunicazione' }]);
    const senzaNotifica = await admin`
      select 1 from notifica_outbox where chiave = ${`comunicazione:${soloResp.id}`}`;
    expect(senzaNotifica).toHaveLength(0);

    // Segnalazioni: il dipendente segnala e vede solo le proprie; l'auditor non segnala.
    expect((await chiama('POST', `${base}/segnalazioni`, auditor, { testo: 'x' })).statusCode).toBe(
      403,
    );
    const s = (
      await chiama('POST', `${base}/segnalazioni`, dipendente, {
        testo: 'La cella frigo 2 non chiude bene',
      })
    ).json<{ id: string; stato: string; mia: boolean }>();
    expect(s).toMatchObject({ stato: 'aperta', mia: true });
    const altra = (
      await chiama('POST', `${base}/segnalazioni`, responsabile, { testo: 'Manca il sapone' })
    ).json<{ id: string }>();
    expect((await pagina(dipendente)).segnalazioni.map((x) => x.id)).toEqual([s.id]);
    expect((await pagina()).segnalazioni).toHaveLength(2);
    expect(
      (await chiama('POST', `${base}/segnalazioni/${s.id}/gestione`, dipendente, { azione: 'nc' }))
        .statusCode,
    ).toBe(403);
    const inNc = await chiama('POST', `${base}/segnalazioni/${s.id}/gestione`, responsabile, {
      azione: 'nc',
      titolo: 'Cella frigo 2: chiusura difettosa',
    });
    expect(inNc.statusCode).toBe(200);
    const { ncId } = inNc.json<{ ncId: string; stato: string }>();
    expect(inNc.json()).toMatchObject({ stato: 'nc' });
    const nc = (await chiama('GET', `${t}/nc/${ncId}`, amministratore)).json<{
      nc: { titolo: string; origine: string };
    }>();
    expect(nc.nc).toMatchObject({
      titolo: 'Cella frigo 2: chiusura difettosa',
      origine: 'manuale',
    });
    expect(
      codiceErrore(
        await chiama('POST', `${base}/segnalazioni/${s.id}/gestione`, responsabile, {
          azione: 'gestita',
        }),
      ),
    ).toBe('SEGNALAZIONE_GESTITA');
    expect(
      (
        await chiama('POST', `${base}/segnalazioni/${altra.id}/gestione`, amministratore, {
          azione: 'gestita',
          nota: 'Ricaricato il dispenser',
        })
      ).json(),
    ).toMatchObject({ stato: 'gestita', notaGestione: 'Ricaricato il dispenser' });
    const ind = (await pagina()).riepilogo.find((p) => p.chiave === 'comunicazione')?.indicatori;
    expect(ind).toEqual([
      { chiave: 'comunicazioni', valore: 2 },
      { chiave: 'segnalazioni', valore: 2 },
      { chiave: 'segnalazioniNc', valore: 1 },
    ]);

    // Sezione del piano: titoli dei punti, una sola per bozza, permessi del piano.
    const piano = (
      await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano S1', sedeId: s1 })
    ).json<{ id: string; versione: { id: string } }>();
    const url = `${t}/versioni/${piano.versione.id}/sezione-cultura`;
    expect((await chiama('POST', url, dipendente)).statusCode).toBe(403);
    const sezione = await chiama('POST', url, amministratore);
    expect(sezione.statusCode).toBe(201);
    expect(sezione.json()).toMatchObject({
      chiave: CHIAVE_SEZIONE_CULTURA,
      titolo: 'Cultura della sicurezza alimentare',
    });
    const contenuto = sezione.json<{ contenuto: string }>().contenuto;
    for (const p of PUNTI_SEZIONE_CULTURA) expect(contenuto).toContain(p.titolo);
    expect(codiceErrore(await chiama('POST', url, amministratore))).toBe('SEZIONE_PRESENTE');
    expect((await pagina()).piani).toEqual([
      { id: piano.id, titolo: 'Piano S1', conSezione: true, bozzaId: piano.versione.id },
    ]);

    // Audit di ogni scrittura.
    const voci = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log
      where tenant_id = ${tenantId}
        and entita_tipo in ('evidenza_cultura', 'comunicazione_personale', 'presa_visione_comunicazione',
          'segnalazione_personale', 'cultura_impostazioni', 'piano_sezione')
      order by progressivo`;
    expect(voci).toEqual(
      expect.arrayContaining([
        { azione: 'crea', entita_tipo: 'evidenza_cultura' },
        { azione: 'modifica', entita_tipo: 'evidenza_cultura' },
        { azione: 'elimina', entita_tipo: 'evidenza_cultura' },
        { azione: 'modifica', entita_tipo: 'cultura_impostazioni' },
        { azione: 'crea', entita_tipo: 'comunicazione_personale' },
        { azione: 'crea', entita_tipo: 'presa_visione_comunicazione' },
        { azione: 'crea', entita_tipo: 'segnalazione_personale' },
        { azione: 'modifica', entita_tipo: 'segnalazione_personale' },
        { azione: 'crea', entita_tipo: 'piano_sezione' },
      ]),
    );
    expect(voci.filter((v) => v.entita_tipo === 'presa_visione_comunicazione')).toHaveLength(1);
  });

  it('sede fuori ambito e altro tenant', async () => {
    const a = await azienda();
    const b = await azienda();
    const limitato = await a.membro('responsabile_haccp', [a.s1]);
    const ev = (
      await chiama('POST', `${a.t}/sedi/${a.s2}/cultura/evidenze`, a.amministratore, {
        data: oggi(),
        componente: 'risorse',
        tipo: 'Investimento',
        descrizione: 'Nuovo lavamani',
      })
    ).json<{ id: string }>();
    expect((await chiama('GET', `${a.t}/sedi/${a.s2}/cultura`, limitato)).statusCode).toBe(404);
    expect(
      (await chiama('DELETE', `${a.t}/sedi/${a.s2}/cultura/evidenze/${ev.id}`, limitato))
        .statusCode,
    ).toBe(404);
    expect((await chiama('GET', `${b.t}/sedi/${a.s2}/cultura`, b.amministratore)).statusCode).toBe(
      404,
    );
    expect(
      (await chiama('DELETE', `${b.t}/sedi/${b.s1}/cultura/evidenze/${ev.id}`, b.amministratore))
        .statusCode,
    ).toBe(404);
    // Il riepilogo di S1 non conta le evidenze di S2.
    const s1 = (
      await chiama('GET', `${a.t}/sedi/${a.s1}/cultura`, a.amministratore)
    ).json<Pagina>();
    expect(s1.riepilogo.find((p) => p.chiave === 'risorse')?.evidenze).toBe(0);
  });
});
