/**
 * Giacenze etichettate (F-146): la stampa dell'etichetta interna apre la giacenza con la sua
 * scadenza, stato di scadenza sul giorno di Roma con l'anticipo dell'azienda (nessun default),
 * «consumata/eliminata» dal Dipendente con audit, ristampa che non riapre, nuova stampa che
 * riapre, ambito di sede.
 */
import { randomUUID } from 'node:crypto';
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

const giorno = (delta: number) => dataLocale(new Date(Date.now() + delta * 86_400_000));

async function preparazione(tenantId: string, sedeId: string, creatoDa: string, nome: string) {
  const id = randomUUID();
  await admin`
    insert into preparazione (id, tenant_id, sede_id, nome, lotto_interno, preparata_il, creato_da)
    values (${id}, ${tenantId}, ${sedeId}, ${nome}, ${`L-${id.slice(0, 6)}`},
            now() - interval '1 day', ${creatoDa})`;
  return id;
}

interface Elenco {
  preavvisoGiorni: number | null;
  giacenze: { id: string; nome: string; stato: string; statoScadenza: string }[];
}

describe('giacenze etichettate (F-146)', () => {
  it('stampa, stato di scadenza, anticipo, consumata/eliminata e riapertura', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);
    const stampa = (prep: string, body: Record<string, unknown>) =>
      chiama('POST', `${t}/sedi/${s1}/preparazioni/${prep}/etichette-interne`, dipendente, {
        copie: 1,
        ...body,
      });
    const scaduto = await preparazione(tenantId, s1, amministratore.id, 'Brodo');
    const domani = await preparazione(tenantId, s1, amministratore.id, 'Ragù');
    const aMano = await preparazione(tenantId, s1, amministratore.id, 'Pesto');
    const prima = await stampa(scaduto, { scadenza: giorno(-1) });
    expect(prima.statusCode, prima.body).toBe(201);
    await stampa(domani, { scadenza: giorno(1) });
    await stampa(aMano, { scadenza: null });

    const url = `${t}/sedi/${s1}/giacenze`;
    const elenco = async (q = '') => {
      const r = await chiama('GET', `${url}${q}`, dipendente);
      expect(r.statusCode, r.body).toBe(200);
      return r.json<Elenco>();
    };
    // Nessun anticipo predefinito: «in scadenza» non compare finché l'azienda non lo sceglie.
    expect(await elenco()).toMatchObject({
      preavvisoGiorni: null,
      giacenze: [
        { nome: 'Brodo', stato: 'in_giacenza', statoScadenza: 'scaduto' },
        { nome: 'Ragù', statoScadenza: 'valido' },
        { nome: 'Pesto', statoScadenza: 'nessuna' },
      ],
    });

    const urlImp = `${t}/giacenze/impostazioni`;
    expect((await chiama('PUT', urlImp, dipendente, { preavvisoGiorni: 1 })).statusCode).toBe(403);
    // ESEMPIO – valore dimostrativo: un giorno di anticipo, scelto dall'azienda.
    const imp = await chiama('PUT', urlImp, amministratore, { preavvisoGiorni: 1 });
    expect(imp.statusCode, imp.body).toBe(200);
    expect((await chiama('GET', urlImp, amministratore)).json()).toEqual({ preavvisoGiorni: 1 });
    expect((await elenco()).giacenze.map((g) => g.statoScadenza)).toEqual([
      'scaduto',
      'in_scadenza',
      'nessuna',
    ]);

    // Un tocco: eliminata dal Dipendente, con audit; una seconda volta è un conflitto.
    const id = (await elenco()).giacenze[0]?.id ?? '';
    const esito = await chiama('POST', `${url}/${id}/esito`, dipendente, { esito: 'eliminata' });
    expect(esito.statusCode, esito.body).toBe(200);
    expect(esito.json()).toMatchObject({
      stato: 'eliminata',
      statoScadenza: 'nessuna',
      chiusaDa: expect.any(String) as unknown,
    });
    const ancora = await chiama('POST', `${url}/${id}/esito`, dipendente, { esito: 'consumata' });
    expect(ancora.statusCode).toBe(409);
    expect((await elenco()).giacenze.map((g) => g.nome)).toEqual(['Ragù', 'Pesto']);
    expect((await elenco('?stato=chiuse')).giacenze).toMatchObject([
      { nome: 'Brodo', stato: 'eliminata' },
    ]);

    // La ristampa non riapre (stesse etichette); una nuova stampa sì, con la nuova scadenza.
    const registro = await chiama('GET', `${t}/sedi/${s1}/etichette-interne`, dipendente);
    const etichetta =
      registro
        .json<{ etichette: { id: string; preparazioneId: string }[] }>()
        .etichette.find((e) => e.preparazioneId === scaduto)?.id ?? '';
    const ristampa = await chiama(
      'POST',
      `${t}/sedi/${s1}/etichette-interne/${etichetta}/ristampa`,
      dipendente,
      { copie: 1 },
    );
    expect(ristampa.statusCode, ristampa.body).toBe(201);
    expect((await elenco()).giacenze.map((g) => g.nome)).toEqual(['Ragù', 'Pesto']);
    await stampa(scaduto, { scadenza: giorno(5) });
    expect((await elenco()).giacenze).toMatchObject([
      { nome: 'Ragù' },
      { nome: 'Brodo', stato: 'in_giacenza', statoScadenza: 'valido' },
      { nome: 'Pesto' },
    ]);

    // Ambito di sede: il Dipendente di S1 non vede S2 né chiude passando da S2.
    expect((await chiama('GET', `${t}/sedi/${s2}/giacenze`, dipendente)).statusCode).toBe(404);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s2}/giacenze/${id}/esito`, amministratore, {
          esito: 'consumata',
        })
      ).statusCode,
    ).toBe(404);

    const voci = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log
       where tenant_id = ${tenantId}
         and entita_tipo in ('giacenza_etichettata', 'impostazioni_giacenze') order by id`;
    expect(voci).toEqual([
      { entita_tipo: 'giacenza_etichettata', azione: 'registra' },
      { entita_tipo: 'giacenza_etichettata', azione: 'registra' },
      { entita_tipo: 'giacenza_etichettata', azione: 'registra' },
      { entita_tipo: 'impostazioni_giacenze', azione: 'modifica' },
      { entita_tipo: 'giacenza_etichettata', azione: 'stato' },
      { entita_tipo: 'giacenza_etichettata', azione: 'registra' },
    ]);
  });
});
