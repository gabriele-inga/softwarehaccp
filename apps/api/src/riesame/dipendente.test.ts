/**
 * F-258: il Dipendente legge il registro dei riesami «solo nella versione in vigore» (docs/08,
 * stessa regola di F-332): niente riesami in bozza, nessuna proposta, come versione del piano
 * solo quella in vigore; un piano senza versione in vigore non esiste. Responsabile HACCP,
 * Consulente e Auditor vedono tutto.
 */
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const giorno = (n: number) => dataLocale(new Date(Date.now() + n * 86_400_000));

interface RiesameLetto {
  id: string;
  stato: string;
  pianoVersione: { id: string; numero: number } | null;
  proposte: { id: string }[];
  propostaId: string | null;
}
interface Registro {
  riesami: RiesameLetto[];
  proposteAperte: unknown[];
  versioniPiano: { id: string }[];
}

describe('riesame: il Dipendente vede solo la versione in vigore (F-258)', () => {
  it('niente bozze, proposte o versioni superate; piano senza versione in vigore: non trovato', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);
    const responsabile = await membro('responsabile_haccp', [s1]);
    const consulente = await membro('consulente', '*');
    const auditor = await membro('auditor', [s1]);

    const firma = async (entitaTipo: string, entitaId: string, azione: string) =>
      (
        await chiama('POST', `${t}/firme`, amministratore, {
          entitaTipo,
          entitaId,
          azione,
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
    const approva = async (v: string) => {
      await chiama('POST', `${t}/versioni/${v}/invia`, amministratore, {});
      const r = await chiama('POST', `${t}/versioni/${v}/esito`, amministratore, {
        esito: 'approvata',
        firmaId: await firma('piano_versione', v, 'approva'),
      });
      expect(r.statusCode, r.body).toBe(200);
    };
    const riesame = async (dati: Record<string, unknown>, firmato: boolean) => {
      const creato = await chiama('POST', `${base}/riesami`, amministratore, {
        eseguitoDaTesto: 'Responsabile HACCP',
        ...dati,
      });
      expect(creato.statusCode, creato.body).toBe(201);
      const { id } = creato.json<{ id: string }>();
      if (firmato) {
        const r = await chiama('POST', `${t}/riesami/${id}/conferma`, amministratore, {
          firmaId: await firma('riesame_piano', id, 'conferma'),
        });
        expect(r.statusCode, r.body).toBe(200);
      }
      return id;
    };

    // Piano A: v1 approvata e poi superata da v2.
    const a = (
      await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano A', sedeId: s1 })
    ).json<{ id: string; versione: { id: string } }>();
    const base = `${t}/piani/${a.id}`;
    const v1 = a.versione.id;
    await approva(v1);

    // R1 firmato sulla v1, con una proposta (F-152) valutata.
    await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Latteria' });
    const registroAdmin = await chiama('GET', `${base}/riesame`, amministratore);
    const [proposta] = registroAdmin.json<{ proposteAperte: { id: string }[] }>().proposteAperte;
    expect(proposta).toBeDefined();
    const r1 = await riesame(
      {
        eseguitoIl: giorno(-3),
        esito: 'nessuna_modifica',
        pianoVersioneId: v1,
        proposte: [proposta?.id],
      },
      true,
    );

    const v2 = (await chiama('POST', `${base}/versioni`, amministratore, {})).json<{ id: string }>()
      .id;
    await approva(v2);

    // R2 firmato sulla v2 con modifiche (nasce una proposta), R3 in bozza.
    const r2 = await riesame(
      {
        eseguitoIl: giorno(-2),
        esito: 'modifiche_necessarie',
        modifiche: 'Aggiornare il diagramma di flusso',
        pianoVersioneId: v2,
      },
      true,
    );
    const r3 = await riesame(
      { eseguitoIl: giorno(-1), esito: 'nessuna_modifica', pianoVersioneId: v2 },
      false,
    );

    const registro = async (u: Utente) => {
      const r = await chiama('GET', `${base}/riesame`, u);
      expect(r.statusCode, r.body).toBe(200);
      return r.json<Registro>();
    };
    const trova = (reg: Registro, id: string) => reg.riesami.find((x) => x.id === id);

    // Dipendente: niente bozza, nessuna proposta, la v1 superata non compare.
    const perDipendente = await registro(dipendente);
    expect(perDipendente.riesami.map((x) => x.id).sort()).toEqual([r1, r2].sort());
    expect(trova(perDipendente, r1)).toMatchObject({ pianoVersione: null, proposte: [] });
    expect(trova(perDipendente, r2)).toMatchObject({
      pianoVersione: { id: v2 },
      proposte: [],
      propostaId: null,
    });
    expect(perDipendente).toMatchObject({ proposteAperte: [], versioniPiano: [{ id: v2 }] });

    // Gli altri ruoli con la lettura vedono tutto.
    for (const u of [responsabile, consulente, auditor]) {
      const tutto = await registro(u);
      expect(tutto.riesami.map((x) => x.id).sort()).toEqual([r1, r2, r3].sort());
      expect(trova(tutto, r1)).toMatchObject({
        pianoVersione: { id: v1 },
        proposte: [{ id: proposta?.id }],
      });
      expect(trova(tutto, r2)?.propostaId).toEqual(expect.any(String));
      expect(trova(tutto, r3)?.stato).toBe('bozza');
    }

    // Piano B senza versione in vigore: per il Dipendente non esiste.
    const b = (
      await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano B', sedeId: s1 })
    ).json<{ id: string }>();
    expect(codiceErrore(await chiama('GET', `${t}/piani/${b.id}/riesame`, dipendente))).toBe(
      'NON_TROVATO',
    );
    expect((await chiama('GET', `${t}/piani/${b.id}/riesame`, auditor)).statusCode).toBe(200);
  });
});
