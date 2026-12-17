/**
 * Stampa delle etichette di prodotto su fogli e rotoli (F-307): controllo delle misure, posti già
 * usati, registro, ristampa con la traccia nell'audit, permessi e isolamento.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

// ESEMPIO – valore dimostrativo: A4 con 4 etichette 105 × 148,5 mm (entra il formato completo).
const a4x4 = {
  nome: 'A4 4 etichette',
  tipo: 'foglio',
  paginaLarghezzaMm: 210,
  paginaAltezzaMm: 297,
  etichettaLarghezzaMm: 105,
  etichettaAltezzaMm: 148.5,
  colonne: 2,
  righe: 2,
  margineAltoMm: 0,
  margineSinistroMm: 0,
  spazioColonneMm: 0,
  spazioRigheMm: 0,
};
// ESEMPIO – valore dimostrativo: rotolo 62 × 29 mm (non entra nessun formato di etichetta).
const rotolo = {
  ...a4x4,
  nome: 'Rotolo 62x29',
  tipo: 'rotolo',
  paginaLarghezzaMm: 62,
  paginaAltezzaMm: 29,
  etichettaLarghezzaMm: 62,
  etichettaAltezzaMm: 29,
  colonne: 1,
  righe: 1,
};

async function prodotto(tenantId: string, nome = 'Pane') {
  const id = randomUUID();
  await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${id}, ${tenantId}, ${nome}, 'prodotto')`;
  return id;
}

interface Esito {
  stampa: { id: string; ristampaDi: string | null; exportId: string; copie: number };
  export: { id: string; stato: string };
}

describe('stampa delle etichette di prodotto (F-307)', () => {
  it('stampa sul foglio, registro, ristampa con audit; misure e posti controllati', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const pane = await prodotto(tenantId);
    const foglio = (await chiama('POST', `${t}/etichette/formati`, amministratore, a4x4)).json<{
      id: string;
    }>().id;
    const piccolo = (await chiama('POST', `${t}/etichette/formati`, amministratore, rotolo)).json<{
      id: string;
    }>().id;
    const url = `${t}/ricette/${pane}/etichetta/stampe`;

    const r = await chiama('POST', url, amministratore, {
      formatoStampaId: foglio,
      copie: 5,
      salta: 1,
      lotto: 'P1',
    });
    expect(r.statusCode, r.body).toBe(202);
    const prima = r.json<Esito>();
    expect(prima.stampa).toMatchObject({ copie: 5, ristampaDi: null, exportId: prima.export.id });
    expect(prima.export).toMatchObject({ stato: 'in_coda' });
    // Parametri del worker: dati dell'etichetta e misure del foglio al momento della stampa.
    const [job] = await admin<{ tipo: string; parametri: Record<string, unknown> }[]>`
      select tipo, parametri from export_job where id = ${prima.export.id}`;
    expect(job?.tipo).toBe('etichetta_prodotto');
    expect(job?.parametri).toMatchObject({
      ricettaId: pane,
      lotto: 'P1',
      formato: 'completo',
      foglio: { id: foglio, colonne: 2, righe: 2, copie: 5, salta: 1 },
    });

    // L'etichetta completa (105 × 148 mm) non entra nel rotolo 62 × 29: niente stampa.
    const nonEntra = await chiama('POST', url, amministratore, {
      formatoStampaId: piccolo,
      copie: 1,
    });
    expect(nonEntra.statusCode).toBe(422);
    expect(codiceErrore(nonEntra)).toBe('ETICHETTA_NON_ENTRA');
    // Posti già usati oltre quelli del foglio.
    const salta = await chiama('POST', url, amministratore, {
      formatoStampaId: foglio,
      copie: 1,
      salta: 4,
    });
    expect(salta.statusCode).toBe(422);

    // Ristampa della ristampa: punta sempre alla prima stampa, stessi dati dell'etichetta.
    const r1 = await chiama('POST', `${url}/${prima.stampa.id}/ristampa`, amministratore, {
      copie: 2,
    });
    expect(r1.statusCode, r1.body).toBe(202);
    const ristampa = r1.json<Esito>();
    expect(ristampa.stampa).toMatchObject({ copie: 2, ristampaDi: prima.stampa.id });
    const r2 = await chiama('POST', `${url}/${ristampa.stampa.id}/ristampa`, amministratore, {
      copie: 1,
    });
    expect(r2.json<Esito>().stampa.ristampaDi).toBe(prima.stampa.id);
    const [job2] = await admin<{ parametri: Record<string, unknown> }[]>`
      select parametri from export_job where id = ${r2.json<Esito>().export.id}`;
    expect(job2?.parametri).toMatchObject({ lotto: 'P1', foglio: { copie: 1, salta: 0 } });

    // Formato disattivato: la ristampa chiede un altro formato.
    await chiama('PATCH', `${t}/etichette/formati/${foglio}`, amministratore, { attivo: false });
    const disattivato = await chiama('POST', `${url}/${prima.stampa.id}/ristampa`, amministratore, {
      copie: 1,
    });
    expect(codiceErrore(disattivato)).toBe('FORMATO_NON_VALIDO');

    const registro = await chiama('GET', url, amministratore);
    expect(registro.statusCode, registro.body).toBe(200);
    const stampe = registro.json<{
      stampe: { copie: number; ristampaDi: string | null; formatoStampa: { nome: string } }[];
    }>().stampe;
    expect(stampe.map((s) => [s.copie, s.ristampaDi !== null])).toEqual([
      [1, true],
      [2, true],
      [5, false],
    ]);
    expect(stampe[0]?.formatoStampa.nome).toBe('A4 4 etichette');

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'stampa_etichetta_prodotto' order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'ristampa', 'ristampa']);
  });

  it('F-336: i modelli che si adattano prendono il posto del rotolo; se non basta si rifiuta', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const pane = await prodotto(tenantId);
    await admin`insert into etichetta_prodotto
      (tenant_id, ricetta_id, denominazione, tipo_data, giorni_durata, operatore, conservazione, istruzioni_uso, mostra_nutrizione)
      values (${tenantId}, ${pane}, 'Pane con semi', 'scadenza', 3, 'Forno Esempio, via dei Mulini 12, Città di Esempio',
              ${'Conservare in luogo fresco e asciutto. '.repeat(6)}, ${'Scaldare in forno. '.repeat(10)}, false)`;
    const formato = (await chiama('POST', `${t}/etichette/formati`, amministratore, rotolo)).json<{
      id: string;
    }>().id;
    const url = `${t}/ricette/${pane}/etichetta/stampe`;
    const stampa = (x: object) =>
      chiama('POST', url, amministratore, {
        formatoStampaId: formato,
        copie: 2,
        lotto: 'P1',
        dataProduzione: '2026-12-17',
        ...x,
      });
    // F-337: il paese di vendita resta nel registro e nei parametri del PDF.
    expect(codiceErrore(await stampa({ formato: 'lotto_data', mercato: 'uk' }))).toBe(
      'LINGUA_NON_AMMESSA',
    );
    const inglese = await stampa({ formato: 'lotto_data', mercato: 'uk', lingua: 'en' });
    expect(inglese.statusCode, inglese.body).toBe(202);
    expect(inglese.json<{ stampa: object }>().stampa).toMatchObject({
      mercato: 'uk',
      lingua: 'en',
    });
    const data = await stampa({ formato: 'lotto_data' });
    expect(data.statusCode, data.body).toBe(202);
    const [job] = await admin<{ parametri: Record<string, unknown> }[]>`
      select parametri from export_job where id = ${data.json<Esito>().export.id}`;
    expect(job?.parametri).toMatchObject({
      formato: 'lotto_data',
      mercato: 'ue',
      confezionePiccola: false,
      foglio: { etichettaLarghezzaMm: 62, etichettaAltezzaMm: 29 },
    });
    const completa = await stampa({ formato: 'su_misura' });
    expect(completa.statusCode).toBe(422);
    expect(codiceErrore(completa)).toBe('ETICHETTA_NON_ENTRA');
    expect(
      completa.json<{ errore: { dettagli: { blocchi: string[] } } }>().errore.dettagli.blocchi,
    ).toContain('operatore');

    // PDF singolo: misure scritte a mano, stesso controllo; gli altri formati si allungano.
    const pdf = (x: object) =>
      chiama('POST', `${t}/export`, amministratore, {
        tipo: 'etichetta_prodotto',
        ricettaId: pane,
        lotto: 'P1',
        ...x,
      });
    const grande = await pdf({ formato: 'su_misura', larghezzaMm: 100, altezzaMm: 150 });
    expect(grande.statusCode, grande.body).toBe(202);
    const [job2] = await admin<{ parametri: Record<string, unknown> }[]>`
      select parametri from export_job where id = ${grande.json<{ id: string }>().id}`;
    expect(job2?.parametri).toMatchObject({ larghezzaMm: 100, altezzaMm: 150 });
    expect(codiceErrore(await pdf({ formato: 'su_misura', larghezzaMm: 40, altezzaMm: 25 }))).toBe(
      'ETICHETTA_NON_ENTRA',
    );
    expect((await pdf({ formato: 'su_misura', larghezzaMm: 5 })).statusCode).toBe(400);
    // Senza i valori delle materie prime il modello dei soli valori è un riquadro bianco.
    expect(codiceErrore(await pdf({ formato: 'nutrizione' }))).toBe('ETICHETTA_VUOTA');
    expect(codiceErrore(await stampa({ formato: 'nutrizione' }))).toBe('ETICHETTA_VUOTA');
    expect((await pdf({ formato: 'piccola' })).statusCode).toBe(202);
  });

  it('permessi e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const pane = await prodotto(a.tenantId);
    const foglio = (await chiama('POST', `${a.t}/etichette/formati`, a.amministratore, a4x4)).json<{
      id: string;
    }>().id;
    const url = `${a.t}/ricette/${pane}/etichetta/stampe`;
    const prima = (
      await chiama('POST', url, a.amministratore, { formatoStampaId: foglio, copie: 1 })
    ).json<Esito>();
    // Il Dipendente non esporta (export: nessuno).
    const dipendente = await a.membro('dipendente', [a.s1]);
    expect(
      (await chiama('POST', url, dipendente, { formatoStampaId: foglio, copie: 1 })).statusCode,
    ).toBe(403);
    expect(
      (await chiama('POST', `${url}/${prima.stampa.id}/ristampa`, dipendente, { copie: 1 }))
        .statusCode,
    ).toBe(403);
    // Semilavorato: niente etichetta.
    const semi = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${semi}, ${a.tenantId}, 'Sugo', 'semilavorato')`;
    expect(
      codiceErrore(
        await chiama('POST', `${a.t}/ricette/${semi}/etichetta/stampe`, a.amministratore, {
          formatoStampaId: foglio,
          copie: 1,
        }),
      ),
    ).toBe('NON_PRODOTTO');
    // Stampa di un altro prodotto: non trovata.
    const altro = await prodotto(a.tenantId, 'Focaccia');
    expect(
      (
        await chiama(
          'POST',
          `${a.t}/ricette/${altro}/etichetta/stampe/${prima.stampa.id}/ristampa`,
          a.amministratore,
          { copie: 1 },
        )
      ).statusCode,
    ).toBe(404);
    // Altra azienda: né il prodotto, né la stampa, né il formato.
    const paneB = await prodotto(b.tenantId);
    const formatoB = (
      await chiama('POST', `${b.t}/etichette/formati`, b.amministratore, a4x4)
    ).json<{ id: string }>().id;
    expect((await chiama('GET', url.replace(a.t, b.t), b.amministratore)).statusCode).toBe(404);
    expect(
      (
        await chiama(
          'POST',
          `${b.t}/ricette/${paneB}/etichetta/stampe/${prima.stampa.id}/ristampa`,
          b.amministratore,
          { copie: 1 },
        )
      ).statusCode,
    ).toBe(404);
    expect(
      codiceErrore(
        await chiama('POST', url, a.amministratore, { formatoStampaId: formatoB, copie: 1 }),
      ),
    ).toBe('FORMATO_NON_VALIDO');
    expect(
      (await chiama('GET', `${b.t}/ricette/${paneB}/etichetta/stampe`, b.amministratore)).json<{
        stampe: unknown[];
      }>().stampe,
    ).toEqual([]);
  });
});
