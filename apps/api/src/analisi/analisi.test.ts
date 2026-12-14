/**
 * Analisi di laboratorio (F-222): piano di campionamento motivato da un pericolo del piano HACCP,
 * criteri configurati, esiti valutati dal server, referti, NC, valutazione degli esiti "da
 * valutare", scadenze, ispezione, permessi, audit, isolamento.
 */
import { dataLocale } from '@haccp/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;
const giorno = (n: number) => dataLocale(new Date(Date.now() + n * 86_400_000));

interface Voce {
  id: string;
  stato: string;
  prossimoIl: string | null;
  ultimoEsito: string | null;
  pericoloId: string | null;
  pericoloTesto: string;
  pericoloAttuale: boolean;
  parametri: { id: string; nome: string }[];
}
interface Esito {
  id: string;
  esito: string;
  ncId: string | null;
  risultati: { parametroId: string; esito: string; manuale: boolean }[];
}

/** Piano della sede (o aziendale) con una fase e un pericolo nella bozza in uso. */
async function pianoConPericolo(t: string, u: Utente, sedeId: string | null, descrizione: string) {
  const piano = (
    await chiama('POST', `${t}/piani`, u, { titolo: `Piano ${descrizione}`, sedeId })
  ).json<{ id: string; versione: { id: string } }>();
  const v = piano.versione.id;
  const fase = (await chiama('POST', `${t}/versioni/${v}/fasi`, u, { nome: 'Preparazione' })).json<{
    id: string;
  }>().id;
  const pericolo = (
    await chiama('POST', `${t}/versioni/${v}/pericoli`, u, {
      faseId: fase,
      categoria: 'biologico',
      descrizione,
    })
  ).json<{ id: string }>().id;
  return { pianoId: piano.id, versioneId: v, pericoloId: pericolo };
}

describe('analisi di laboratorio', () => {
  it('piano di campionamento, esiti valutati, referti, NC, valutazione, scadenze e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const { pericoloId, versioneId } = await pianoConPericolo(
      t,
      amministratore,
      s1,
      'Listeria monocytogenes',
    );
    const altrove = await pianoConPericolo(t, amministratore, s2, 'Salmonella S2');

    // Pericoli collegabili: piano della sede (e aziendali), non quelli di altre sedi.
    const pericoli = (
      await chiama('GET', `${t}/sedi/${s1}/analisi/pericoli`, amministratore)
    ).json<{ pericoli: { id: string; fase: string }[] }>().pericoli;
    expect(pericoli).toEqual([expect.objectContaining({ id: pericoloId, fase: 'Preparazione' })]);

    const dati = {
      nome: 'Tampone piano di lavoro',
      matrice: 'superficie',
      oggetto: 'Banco gastronomia',
      pericoloId,
      motivazione: 'Alimenti pronti affettati sul banco',
      laboratorio: 'Laboratorio Analisi Srl',
      // ESEMPIO – valore dimostrativo: criteri, intervallo e date solo per la prova.
      parametri: [
        { nome: 'Listeria monocytogenes', criterio: { tipo: 'assenza', quantita: 'su 100 cm²' } },
        {
          nome: 'Carica batterica',
          criterio: { tipo: 'limite', limite: 50, limiteMassimo: 500, unita: 'ufc/cm²' },
        },
        { nome: 'Enterobatteri' },
      ],
      intervallo: { ogni: 3, unita: 'mesi' },
      prossimoIl: giorno(-2),
    };
    // Responsabile (piano S) configura; dipendente no; pericolo di un'altra sede rifiutato.
    const responsabile = await membro('responsabile_haccp', [s1]);
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('POST', `${t}/sedi/${s1}/analisi`, dipendente, dati)).statusCode).toBe(
      403,
    );
    expect(
      codiceErrore(
        await chiama('POST', `${t}/sedi/${s1}/analisi`, responsabile, {
          ...dati,
          pericoloId: altrove.pericoloId,
        }),
      ),
    ).toBe('PERICOLO_NON_VALIDO');
    expect(
      (await chiama('POST', `${t}/sedi/${s1}/analisi`, responsabile, { ...dati, parametri: [] }))
        .statusCode,
    ).toBe(400);
    const creata = await chiama('POST', `${t}/sedi/${s1}/analisi`, responsabile, dati);
    expect(creata.statusCode).toBe(201);
    const voce = creata.json<Voce>();
    expect(voce).toMatchObject({
      stato: 'scaduto',
      pericoloId,
      pericoloTesto: 'Listeria monocytogenes · Preparazione',
      pericoloAttuale: true,
      ultimoEsito: null,
    });
    const [listeria, carica, entero] = voce.parametri.map((p) => p.id);
    if (!listeria || !carica || !entero) throw new Error('parametri');
    const base = `${t}/sedi/${s1}/analisi/${voce.id}`;

    // Scaduta ⇒ nelle scadenze unificate e nel cruscotto, non nel calendario.
    const scadenze = (await chiama('GET', `${t}/scadenze?sede=${s1}`, responsabile)).json<{
      scadenze: { tipo: string; id: string; stato: string }[];
    }>().scadenze;
    expect(scadenze.filter((s) => s.tipo === 'analisi')).toEqual([
      expect.objectContaining({ id: voce.id, stato: 'scaduto' }),
    ]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/dashboard`, amministratore)).json<{
        inScadenza: number;
      }>().inScadenza,
    ).toBe(1);

    // Esito soddisfacente con referto (file dei registri della sede): prossima = data + 3 mesi.
    const file = randomUUID();
    await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
        nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
      values (${file}, ${tenantId}, ${s1}, 'registri', ${`t/${tenantId}/${file}`}, 'r.pdf',
        'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
    const ok = await chiama('POST', `${base}/esiti`, dipendente, {
      campionatoIl: '2026-10-10',
      laboratorio: 'Laboratorio Analisi Srl',
      numeroReferto: 'R-100',
      refertoIl: '2026-10-14',
      referti: [file],
      risultati: [
        { parametroId: listeria, rilevato: false, esito: 'non_soddisfacente' },
        { parametroId: carica, valore: 10, minoreDi: true, testo: '< 10 ufc/cm²' },
        { parametroId: entero, valore: 5, esito: 'soddisfacente' },
      ],
    });
    expect(ok.statusCode).toBe(201);
    expect(ok.json<Esito>()).toMatchObject({
      esito: 'soddisfacente',
      referti: [file],
      ncId: null,
      risultati: [
        { parametroId: listeria, esito: 'soddisfacente', manuale: false },
        { parametroId: carica, esito: 'soddisfacente', manuale: false },
        { parametroId: entero, esito: 'soddisfacente', manuale: true },
      ],
    });
    let scheda = (await chiama('GET', base, dipendente)).json<Voce & { esiti: Esito[] }>();
    expect(scheda).toMatchObject({
      prossimoIl: '2027-01-10',
      ultimoEsito: 'soddisfacente',
      stato: 'in_corso',
    });

    // Non soddisfacente (carica oltre M) con NC collegata.
    const fuori = await chiama('POST', `${base}/esiti`, responsabile, {
      campionatoIl: '2026-11-02',
      laboratorio: 'Laboratorio Analisi Srl',
      numeroReferto: 'R-200',
      risultati: [
        { parametroId: listeria, rilevato: false },
        { parametroId: carica, valore: 800 },
      ],
      apriNc: true,
    });
    expect(fuori.statusCode).toBe(201);
    const esitoFuori = fuori.json<Esito>();
    expect(esitoFuori.esito).toBe('non_soddisfacente');
    const [nc] = await admin<{ titolo: string; descrizione: string; sede_id: string }[]>`
      select titolo, descrizione, sede_id from non_conformita where id = ${esitoFuori.ncId ?? ''}`;
    expect(nc).toEqual({
      titolo: 'Tampone piano di lavoro: esito di laboratorio non soddisfacente',
      descrizione:
        'Campionamento del 02/11/2026 (Banco gastronomia) — referto n. R-200 — Carica batterica: 800 ufc/cm² (criterio m 50, M 500 ufc/cm²)',
      sede_id: s1,
    });
    scheda = (await chiama('GET', base, dipendente)).json();
    expect(scheda).toMatchObject({ stato: 'non_soddisfacente', prossimoIl: '2027-02-02' });
    expect(scheda.esiti.map((e) => e.esito)).toEqual(['non_soddisfacente', 'soddisfacente']);
    expect(
      codiceErrore(await chiama('POST', `${base}/esiti/${esitoFuori.id}/nc`, responsabile)),
    ).toBe('NC_GIA_APERTA');

    // Esito "da valutare" (criterio mancante): lo completa chi ha il piano in scrittura.
    const daValutare = (
      await chiama('POST', `${base}/esiti`, dipendente, {
        campionatoIl: '2026-11-20',
        laboratorio: 'Laboratorio Analisi Srl',
        risultati: [
          { parametroId: listeria, rilevato: false },
          { parametroId: entero, valore: 300 },
        ],
      })
    ).json<Esito>();
    expect(daValutare.esito).toBe('da_valutare');
    expect((await chiama('GET', base, dipendente)).json<Voce>().stato).toBe('da_valutare');
    const valuta = (corpo: object, u = responsabile) =>
      chiama('POST', `${base}/esiti/${daValutare.id}/valutazione`, u, corpo);
    expect(
      (await valuta({ risultati: [{ parametroId: entero, esito: 'soddisfacente' }] }, dipendente))
        .statusCode,
    ).toBe(403);
    expect(
      codiceErrore(
        await valuta({ risultati: [{ parametroId: listeria, esito: 'soddisfacente' }] }),
      ),
    ).toBe('VALUTAZIONE_INCOMPLETA');
    expect(
      codiceErrore(
        await valuta({
          risultati: [{ parametroId: entero, esito: 'soddisfacente' }],
          apriNc: true,
        }),
      ),
    ).toBe('NC_NON_PREVISTA');
    const valutato = await valuta({
      risultati: [{ parametroId: entero, esito: 'non_soddisfacente' }],
    });
    expect(valutato.json<Esito>()).toMatchObject({ esito: 'non_soddisfacente', ncId: null });
    expect(
      codiceErrore(await valuta({ risultati: [{ parametroId: entero, esito: 'soddisfacente' }] })),
    ).toBe('ESITO_GIA_VALUTATO');
    expect((await chiama('GET', base, dipendente)).json<Voce>().ultimoEsito).toBe(
      'non_soddisfacente',
    );
    // NC dalla scheda per l'esito valutato non soddisfacente.
    const ncScheda = await chiama('POST', `${base}/esiti/${daValutare.id}/nc`, responsabile);
    expect(ncScheda.statusCode).toBe(201);
    expect(
      codiceErrore(await chiama('POST', `${base}/esiti/${ok.json<Esito>().id}/nc`, responsabile)),
    ).toBe('NC_NON_PREVISTA');

    // Un esito più vecchio non cambia il riepilogo.
    await chiama('POST', `${base}/esiti`, dipendente, {
      campionatoIl: '2026-09-01',
      laboratorio: 'Lab',
      risultati: [{ parametroId: listeria, rilevato: false }],
    });
    expect((await chiama('GET', base, dipendente)).json<Voce>().ultimoEsito).toBe(
      'non_soddisfacente',
    );

    // Regole sugli esiti.
    const errore = (corpo: object) =>
      chiama('POST', `${base}/esiti`, dipendente, {
        campionatoIl: '2026-11-25',
        laboratorio: 'Lab',
        risultati: [{ parametroId: listeria, rilevato: false }],
        ...corpo,
      });
    expect(codiceErrore(await errore({ campionatoIl: giorno(3) }))).toBe('DATA_NEL_FUTURO');
    expect(
      codiceErrore(await errore({ risultati: [{ parametroId: randomUUID(), valore: 1 }] })),
    ).toBe('PARAMETRO_NON_VALIDO');
    expect(codiceErrore(await errore({ referti: [randomUUID()] }))).toBe('ALLEGATO_NON_VALIDO');
    expect(codiceErrore(await errore({ apriNc: true }))).toBe('NC_NON_PREVISTA');

    // Modifica: i parametri esistenti conservano l'id; pericolo eliminato dalla bozza ⇒ resta il
    // testo, il collegamento si azzera e va ricollegato.
    const mod = await chiama('PATCH', base, responsabile, {
      parametri: [{ id: listeria, nome: 'Listeria monocytogenes' }, { nome: 'Lieviti' }],
      preavvisoGiorni: 15,
    });
    expect(mod.statusCode).toBe(200);
    const modificata = mod.json<Voce>();
    expect(modificata.parametri.map((p) => p.nome)).toEqual(['Listeria monocytogenes', 'Lieviti']);
    expect(modificata.parametri[0]?.id).toBe(listeria);
    expect(
      (await chiama('DELETE', `${t}/versioni/${versioneId}/pericoli/${pericoloId}`, amministratore))
        .statusCode,
    ).toBe(204);
    const senzaPericolo = (await chiama('GET', base, responsabile)).json<Voce>();
    expect(senzaPericolo).toMatchObject({
      pericoloId: null,
      pericoloTesto: 'Listeria monocytogenes · Preparazione',
      pericoloAttuale: false,
    });
    // Disattivata: niente nuovi esiti, niente scadenze.
    await chiama('PATCH', base, responsabile, { attiva: false });
    expect(codiceErrore(await errore({}))).toBe('VOCE_DISATTIVATA');

    // Ispezione: esiti del periodo con i referti.
    const ispezione = (
      await chiama('GET', `${t}/sedi/${s1}/ispezione?dal=2026-10-01&al=2026-11-30`, amministratore)
    ).json<{ analisi: { numeroReferto: string | null; esito: string; referti: string[] }[] }>();
    expect(ispezione.analisi.map((a) => a.esito)).toEqual([
      'non_soddisfacente',
      'non_soddisfacente',
      'soddisfacente',
    ]);
    expect(ispezione.analisi[2]).toMatchObject({ numeroReferto: 'R-100', referti: [file] });

    const audit = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log
      where tenant_id = ${tenantId} and entita_tipo in ('voce_campionamento', 'esito_analisi')
      order by progressivo`;
    expect(audit.filter((a) => a.entita_tipo === 'esito_analisi').map((a) => a.azione)).toEqual([
      'crea',
      'crea',
      'crea',
      'modifica',
      'modifica',
      'crea',
    ]);
    expect(audit[0]).toEqual({ entita_tipo: 'voce_campionamento', azione: 'crea' });

    // Ambito: altra sede, altra azienda; l'auditor legge ma non registra.
    const dipendente2 = await membro('dipendente', [s2]);
    expect((await chiama('GET', base, dipendente2)).statusCode).toBe(404);
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${altra.s1}/analisi/${voce.id}`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    const auditor = await membro('auditor', [s1]);
    expect((await chiama('GET', base, auditor)).statusCode).toBe(200);
    expect(
      (
        await chiama('POST', `${base}/esiti`, auditor, {
          campionatoIl: '2026-11-03',
          laboratorio: 'x',
          risultati: [{ parametroId: listeria, rilevato: false }],
        })
      ).statusCode,
    ).toBe(403);
  });

  it('preparazione al controllo e link dell’organo di controllo con la sezione analisi', async () => {
    const { t, s1, amministratore } = await azienda();
    const prep = async () =>
      (await chiama('GET', `${t}/sedi/${s1}/preparazione-controllo`, amministratore)).json<{
        voci: { id: string; stato: string; motivo: string }[];
      }>().voci;
    expect((await prep()).find((v) => v.id === 'analisi_microbiologiche')).toMatchObject({
      stato: 'a_mano',
      motivo: 'analisi_assenti',
    });
    // Pericolo di un piano aziendale (senza sede): collegabile da ogni sede.
    const { pericoloId } = await pianoConPericolo(t, amministratore, null, 'Salmonella');
    const voce = (
      await chiama('POST', `${t}/sedi/${s1}/analisi`, amministratore, {
        nome: 'Acqua di rete',
        matrice: 'acqua',
        oggetto: 'Rubinetto cucina',
        pericoloId,
        parametri: [{ nome: 'E. coli' }],
      })
    ).json<Voce>();
    expect(voce.stato).toBe('non_programmato');
    expect((await prep()).find((v) => v.id === 'analisi_microbiologiche')).toMatchObject({
      stato: 'a_mano',
      motivo: 'analisi_senza_esiti',
    });
    const parametro = voce.parametri[0]?.id ?? '';
    await chiama('POST', `${t}/sedi/${s1}/analisi/${voce.id}/esiti`, amministratore, {
      campionatoIl: giorno(-1),
      laboratorio: 'Lab',
      risultati: [{ parametroId: parametro, esito: 'soddisfacente', testo: '0 ufc/100 ml' }],
    });
    expect((await prep()).find((v) => v.id === 'analisi_microbiologiche')).toMatchObject({
      stato: 'dati_presenti',
      motivo: 'analisi_presenti',
    });

    // Link dell'organo di controllo con la sola sezione analisi.
    const link = await chiama('POST', `${t}/sedi/${s1}/accesso-ispettore`, amministratore, {
      sezioni: ['analisi'],
      durataOre: 2,
    });
    expect(link.statusCode).toBe(201);
    const token = link.json<{ url: string }>().url.split('#')[1] ?? '';
    const vista = await appTest.app.inject({
      method: 'GET',
      url: '/api/v1/ispettore',
      headers: { 'x-accesso-ispettore': token },
    });
    expect(vista.statusCode).toBe(200);
    expect(vista.json<{ analisi: { voce: string }[]; nc: unknown }>()).toMatchObject({
      analisi: [{ voce: 'Acqua di rete' }],
      nc: null,
    });
  });
});
