/** Proposte di aggiornamento del piano (F-152): nascono dalle modifiche, il piano in vigore resta. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Proposta {
  id: string;
  evento: string;
  descrizione: string;
  sezioni: string[];
}

describe('proposte di aggiornamento del piano', () => {
  it('un nuovo punto genera la proposta; si prepara la revisione e il piano in vigore resta', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const crea = async (titolo: string, sedeId: string | null) =>
      (await chiama('POST', `${t}/piani`, amministratore, { titolo, sedeId })).json<{
        id: string;
        versione: { id: string };
      }>();
    const aziendale = await crea('Aziendale', null);
    const sede2 = await crea('Sede 2', s2);

    // Approvo la v1 del piano aziendale (è quella in vigore).
    const v1 = aziendale.versione.id;
    await chiama('POST', `${t}/versioni/${v1}/invia`, amministratore, {});
    const firma = async (u: Utente) =>
      (
        await chiama('POST', `${t}/firme`, u, {
          entitaTipo: 'piano_versione',
          entitaId: v1,
          azione: 'approva',
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
    await chiama('POST', `${t}/versioni/${v1}/esito`, amministratore, {
      esito: 'approvata',
      firmaId: await firma(amministratore),
    });
    const [prima] = await admin<{ hash_snapshot: string }[]>`
      select hash_snapshot from piano_versione where id = ${v1}`;

    // Un nuovo punto di controllo nella sede 1: proposta per il piano aziendale, non per la sede 2.
    await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
      template: 'temperatura',
      apparecchi: [{ nome: 'Frigo nuovo' }],
    });
    const proposte = async (pianoId: string) =>
      (await chiama('GET', `${t}/piani/${pianoId}/proposte`, amministratore)).json<{
        proposte: Proposta[];
      }>().proposte;
    const aperte = await proposte(aziendale.id);
    expect(aperte).toMatchObject([
      {
        evento: 'punto_controllo',
        descrizione: 'Nuovo punto di controllo: Frigo nuovo',
        sezioni: ['punti_critici', 'registrazioni'],
      },
    ]);
    expect(await proposte(sede2.id)).toEqual([]);
    // Un fornitore (aziendale) riguarda tutti i piani.
    await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Latteria' });
    expect((await proposte(sede2.id)).map((p) => p.evento)).toEqual(['fornitore']);

    // Il Dipendente non prepara revisioni (F-332: per lui le proposte non esistono).
    const dipendente = await membro('dipendente', '*');
    expect(
      (
        await chiama('POST', `${t}/piani/${aziendale.id}/proposte/prepara`, dipendente, {
          proposte: [aperte[0]?.id],
        })
      ).statusCode,
    ).toBe(404);

    // Preparazione: nasce la v2 in bozza, copia della v1, con le note; il piano in vigore resta.
    const r = await chiama('POST', `${t}/piani/${aziendale.id}/proposte/prepara`, amministratore, {
      proposte: [aperte[0]?.id],
    });
    expect(r.json()).toMatchObject({
      numero: 2,
      stato: 'bozza',
      noteRevisione: 'Aggiornamenti proposti:\n- Nuovo punto di controllo: Frigo nuovo',
    });
    const [dopo] = await admin<{ stato: string; hash_snapshot: string }[]>`
      select stato, hash_snapshot from piano_versione where id = ${v1}`;
    expect(dopo).toEqual({ stato: 'approvata', hash_snapshot: prima?.hash_snapshot });
    expect((await proposte(aziendale.id)).map((p) => p.evento)).toEqual(['fornitore']);
    expect(
      codiceErrore(
        await chiama('POST', `${t}/piani/${aziendale.id}/proposte/prepara`, amministratore, {
          proposte: [aperte[0]?.id],
        }),
      ),
    ).toBe('PROPOSTA_NON_VALIDA');

    // Una seconda proposta va nella stessa bozza; un'altra si ignora.
    const [fornitore] = await proposte(aziendale.id);
    const r2 = await chiama('POST', `${t}/piani/${aziendale.id}/proposte/prepara`, amministratore, {
      proposte: [fornitore?.id],
    });
    expect(r2.json()).toMatchObject({ numero: 2 });
    const [altra] = await proposte(sede2.id);
    expect(
      (await chiama('POST', `${t}/proposte/${altra?.id ?? ''}/ignora`, amministratore)).statusCode,
    ).toBe(200);
    expect(await proposte(sede2.id)).toEqual([]);
    expect(
      codiceErrore(await chiama('POST', `${t}/proposte/${altra?.id ?? ''}/ignora`, amministratore)),
    ).toBe('PROPOSTA_GESTITA');
  });
});
