/** Verbali di visita (F-436): bozza, chiusura con NC, azioni fatte, permessi, ambito, audit log. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Verbale {
  id: string;
  stato: string;
  redattoDa: string;
  chiusoDa: string | null;
  rilievi: { id: string; testo: string; apriNc: boolean; ncId: string | null }[];
  azioni: { id: string; descrizione: string; rilievoId: string | null; fattaIl: string | null }[];
}

describe('verbali di visita', () => {
  it('bozza, chiusura con NC, azioni fatte; permessi, ambito e audit log', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const consulente = await membro('consulente', '*', 'Carla Consulente');
    const dipendente = await membro('dipendente', [s1]);
    const altraSede = await membro('responsabile_haccp', [s2]);
    const url = `${t}/sedi/${s1}/verbali`;

    const dati = {
      dataVisita: '2026-12-20',
      presenti: 'Titolare',
      puntiVerificati: 'Celle frigo, registri',
      rilievi: [
        { testo: 'Guarnizione della cella rovinata', apriNc: true },
        { testo: 'Etichette' },
      ],
      azioni: [],
    };
    expect((await chiama('POST', url, dipendente, dati)).statusCode).toBe(403);
    expect((await chiama('POST', url, altraSede, dati)).statusCode).toBe(404);
    const creato = await chiama('POST', url, consulente, dati);
    expect(creato.statusCode).toBe(201);
    const v = creato.json<Verbale>();
    expect(v.stato).toBe('bozza');
    expect(v.redattoDa).toBe('Carla Consulente');
    const [guarnizione, etichette] = v.rilievi as [Verbale['rilievi'][0], Verbale['rilievi'][0]];
    expect(guarnizione.apriNc).toBe(true);
    const base = `${url}/${v.id}`;

    // La bozza si modifica: gli id dei rilievi restano, un'azione richiama un rilievo.
    const conAzione = {
      ...dati,
      rilievi: [guarnizione, etichette],
      azioni: [
        {
          descrizione: 'Cambiare la guarnizione',
          responsabile: 'Titolare',
          scadenza: '2027-01-10',
          rilievoId: guarnizione.id,
        },
      ],
    };
    let res = await chiama('PUT', base, consulente, conAzione);
    expect(res.statusCode).toBe(200);
    const modificato = res.json<Verbale>();
    expect(modificato.rilievi.map((r) => r.id)).toEqual([guarnizione.id, etichette.id]);
    expect(modificato.azioni[0]?.rilievoId).toBe(guarnizione.id);
    expect(
      codiceErrore(
        await chiama('PUT', base, consulente, {
          ...conAzione,
          azioni: [{ ...conAzione.azioni[0], rilievoId: crypto.randomUUID() }],
        }),
      ),
    ).toBe('RILIEVO_NON_VALIDO');

    // Il dipendente legge (piano in lettura) ma non scrive; l'altra sede non vede nulla.
    expect((await chiama('GET', base, dipendente)).statusCode).toBe(200);
    expect((await chiama('PUT', base, dipendente, conAzione)).statusCode).toBe(403);
    expect((await chiama('GET', `${t}/sedi/${s2}/verbali/${v.id}`, altraSede)).statusCode).toBe(
      404,
    );
    expect((await chiama('GET', base, altraSede)).statusCode).toBe(404);

    // Chiusura: una NC per il rilievo segnato, poi il verbale non si modifica più.
    res = await chiama('POST', `${base}/chiudi`, consulente);
    expect(res.statusCode).toBe(200);
    const chiuso = res.json<Verbale>();
    expect(chiuso.stato).toBe('chiuso');
    expect(chiuso.chiusoDa).toBe('Carla Consulente');
    const ncId = chiuso.rilievi[0]?.ncId;
    expect(ncId).toBeTruthy();
    expect(chiuso.rilievi[1]?.ncId).toBeNull();
    const [nc] = await admin<{ titolo: string; sede_id: string }[]>`
      select titolo, sede_id from non_conformita where id = ${ncId ?? ''}`;
    expect(nc?.titolo).toContain('Guarnizione della cella rovinata');
    expect(nc?.sede_id).toBe(s1);
    expect(codiceErrore(await chiama('PUT', base, consulente, conAzione))).toBe('VERBALE_CHIUSO');
    expect(codiceErrore(await chiama('POST', `${base}/chiudi`, consulente))).toBe('VERBALE_CHIUSO');

    // L'azione si segna come fatta anche a verbale chiuso (e si toglie il segno).
    const azioneId = chiuso.azioni[0]?.id ?? '';
    res = await chiama('POST', `${base}/azioni/${azioneId}`, consulente, { fatta: true });
    expect(res.statusCode).toBe(200);
    expect(res.json<Verbale>().azioni[0]?.fattaIl).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    res = await chiama('POST', `${base}/azioni/${azioneId}`, amministratore, { fatta: false });
    expect(res.json<Verbale>().azioni[0]?.fattaIl).toBeNull();
    expect(
      (await chiama('POST', `${base}/azioni/${crypto.randomUUID()}`, consulente, { fatta: true }))
        .statusCode,
    ).toBe(404);

    // PDF del verbale: solo dalla sua sede; il dipendente senza export non lo chiede.
    const pdf = (u: typeof consulente, sedeId: string) =>
      chiama('POST', `${t}/export`, u, { tipo: 'verbale_visita', sedeId, verbaleId: v.id });
    expect((await pdf(consulente, s1)).statusCode).toBe(202);
    expect((await pdf(amministratore, s2)).statusCode).toBe(404);

    // Revocato il consulente, l'azienda vede ancora il verbale.
    await admin`update membership set stato = 'revocato'
      where tenant_id = ${tenantId} and utente_id = ${consulente.id}`;
    expect((await chiama('GET', base, consulente)).statusCode).toBe(404);
    const elenco = await chiama('GET', url, amministratore);
    expect(elenco.json<{ verbali: Verbale[] }>().verbali.map((x) => x.id)).toEqual([v.id]);

    const righe = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'verbale_visita' order by progressivo`;
    expect(righe.map((r) => r.azione)).toEqual([
      'crea',
      'modifica',
      'chiude',
      'modifica',
      'modifica',
    ]);
  });

  it('chiudere un verbale che apre NC chiede la scrittura delle NC', async () => {
    const { t, s1, membro } = await azienda();
    const consulente = await membro('consulente', '*');
    await appTest.admin`insert into permesso_override (tenant_id, membership_id, funzionalita, livello, approvazione)
      select tenant_id, id, 'nc', 'lettura', false from membership where utente_id = ${consulente.id}`;
    const v = (
      await chiama('POST', `${t}/sedi/${s1}/verbali`, consulente, {
        dataVisita: '2026-12-20',
        rilievi: [{ testo: 'Da trattare', apriNc: true }],
      })
    ).json<Verbale>();
    expect(
      (await chiama('POST', `${t}/sedi/${s1}/verbali/${v.id}/chiudi`, consulente)).statusCode,
    ).toBe(403);
  });
});
