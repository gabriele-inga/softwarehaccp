/**
 * F-220: disponibilità alla manipolazione. Solo Amministratore e Responsabile (per le proprie
 * sedi); l'addetto vede il proprio stato e segnala; notifica e audit senza motivo; cancellazione
 * dei periodi chiusi; conservazione decisa dall'Amministratore.
 */
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Periodo {
  id: string;
  addettoId: string;
  motivo: string;
  dal: string;
  al: string | null;
  segnalataDaAddetto: boolean;
  daCancellare: boolean;
}
interface Disponibilita {
  impostazioni: { conservazioneGiorni: number | null };
  addetti: { addettoId: string; nome: string; inCorso: Periodo | null }[];
  storico: Periodo[];
}

// Il giorno di Europe/Rome, come la rotta (in UTC sbaglia tra mezzanotte e l'una o le due).
const oggi = () => dataLocale(new Date());
const giorniFa = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

describe('disponibilità alla manipolazione (F-220)', () => {
  it('ruoli, ambito, notifica e audit senza motivo, segnalazione e cancellazione', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1], 'Dip');
    const [uDip] = await admin<{ utente_id: string }[]>`
      select utente_id from membership where tenant_id = ${tenantId} and ruolo = 'dipendente'`;
    const addetto = async (corpo: object) =>
      (await chiama('POST', `${t}/addetti`, amministratore, corpo)).json<{ id: string }>().id;
    const mario = await addetto({ nome: 'Mario', cognome: 'Rossi', sedi: [s1] });
    const eva = await addetto({ nome: 'Eva', cognome: 'Neri', sedi: [s2] });
    const dip = await addetto({
      nome: 'Dino',
      cognome: 'Pace',
      sedi: [s1],
      utenteId: uDip?.utente_id,
    });

    const base = `${t}/personale/disponibilita`;
    const res = await chiama('POST', base, amministratore, {
      addettoId: mario,
      motivo: 'ferita_non_protetta',
      dal: giorniFa(10),
    });
    expect(res.statusCode).toBe(201);
    const periodo = res.json<Periodo>();
    expect(periodo).toMatchObject({ motivo: 'ferita_non_protetta', al: null });
    // Un solo periodo aperto; niente date future; motivi solo dall'elenco.
    expect(
      codiceErrore(
        await chiama('POST', base, amministratore, {
          addettoId: mario,
          motivo: 'altro',
          dal: oggi(),
        }),
      ),
    ).toBe('GIA_NON_DISPONIBILE');
    expect(
      (
        await chiama('POST', base, amministratore, {
          addettoId: eva,
          motivo: 'influenza',
          dal: oggi(),
        })
      ).statusCode,
    ).toBe(400);
    expect(
      codiceErrore(
        await chiama('POST', base, amministratore, {
          addettoId: eva,
          motivo: 'altro',
          dal: '2999-01-01',
        }),
      ),
    ).toBe('DATA_NEL_FUTURO');

    // Notifica al responsabile senza nome né motivo; audit senza motivo.
    const outbox = await admin<{ evento: string; titolo: string; corpo: string }[]>`
      select evento, titolo, corpo from notifica_outbox where tenant_id = ${tenantId}`;
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.evento).toBe('personale.non_disponibile');
    expect(JSON.stringify(outbox)).not.toMatch(/Mario|Rossi|ferita/);
    const voci = await admin<{ dopo: unknown }[]>`
      select dopo from audit_log where tenant_id = ${tenantId} and entita_tipo = 'idoneita_manipolazione'`;
    expect(JSON.stringify(voci)).not.toMatch(/ferita|motivo/);

    // Il Responsabile della sede 1 vede solo i suoi; Dipendente, Consulente e Auditor no.
    const responsabile = await membro('responsabile_haccp', [s1], 'Resp');
    const vista = (await chiama('GET', base, responsabile)).json<Disponibilita>();
    expect(vista.addetti.map((a) => a.nome).sort()).toEqual(['Dino Pace', 'Mario Rossi']);
    expect(vista.addetti.find((a) => a.addettoId === mario)?.inCorso?.id).toBe(periodo.id);
    for (const u of [
      dipendente,
      await membro('consulente', '*', 'C'),
      await membro('auditor', '*', 'A'),
    ])
      expect(codiceErrore(await chiama('GET', base, u))).toBe('PERMESSO_NEGATO');
    expect(
      (await chiama('POST', base, responsabile, { addettoId: eva, motivo: 'altro', dal: oggi() }))
        .statusCode,
    ).toBe(404);

    // L'addetto vede il proprio stato e segnala: avviso al responsabile.
    const mia = () => chiama('GET', `${base}/mia`, dipendente);
    expect((await mia()).json()).toEqual({ addetto: true, nonDisponibileDal: null });
    const segnala = await chiama('POST', `${base}/segnalazione`, dipendente, {});
    expect(segnala.statusCode).toBe(201);
    expect((await mia()).json()).toEqual({ addetto: true, nonDisponibileDal: oggi() });
    const dopo = (await chiama('GET', base, amministratore)).json<Disponibilita>();
    expect(dopo.addetti.find((a) => a.addettoId === dip)?.inCorso).toMatchObject({
      motivo: 'sintomi_segnalati',
      segnalataDaAddetto: true,
    });
    expect((await admin`select 1 from notifica_outbox where tenant_id = ${tenantId}`).length).toBe(
      2,
    );
    const senza = await membro('dipendente', [s1], 'Senza');
    expect(codiceErrore(await chiama('POST', `${base}/segnalazione`, senza, {}))).toBe(
      'ADDETTO_NON_COLLEGATO',
    );

    // Chiusura, conservazione e cancellazione.
    expect(codiceErrore(await chiama('DELETE', `${base}/${periodo.id}`, amministratore))).toBe(
      'PERIODO_IN_CORSO',
    );
    const chiuso = await chiama('POST', `${base}/${periodo.id}/chiudi`, responsabile, {
      al: giorniFa(5),
    });
    expect(chiuso.json<Periodo>().al).toBe(giorniFa(5));
    expect(
      codiceErrore(
        await chiama('PUT', `${base}/impostazioni`, responsabile, { conservazioneGiorni: 1 }),
      ),
    ).toBe('PERMESSO_NEGATO');
    await chiama('PUT', `${base}/impostazioni`, amministratore, { conservazioneGiorni: 3 });
    const storico = (await chiama('GET', base, amministratore)).json<Disponibilita>();
    expect(storico.impostazioni.conservazioneGiorni).toBe(3);
    expect(storico.storico).toEqual([
      expect.objectContaining({ id: periodo.id, daCancellare: true }),
    ]);
    expect((await chiama('DELETE', `${base}/${periodo.id}`, amministratore)).statusCode).toBe(204);
    expect(
      (await admin`select 1 from idoneita_manipolazione where id = ${periodo.id}`).length,
    ).toBe(0);
    const azioni = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId}
        and entita_tipo = 'idoneita_manipolazione' order by id`;
    expect(azioni.map((a) => a.azione)).toEqual(['crea', 'crea', 'modifica', 'elimina']);
  });
});
