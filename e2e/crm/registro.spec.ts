/**
 * Funzione 7, il registro visto dal servizio (piano delle prove, R1, R2, R8). La pagina ha
 * prove sue.
 */
import { randomUUID } from 'node:crypto';
import { entra, esci, alloAccesso } from './aiuti.js';
import { aspettaIlCalcolo, cercaAziende } from './elenco.js';
import { FinestraCsv } from './esportazione.js';
import { expect, test } from './fixture.js';
import { registro, righeNelDatabase, statoRegistro, type RigaRegistro } from './registro.js';
import { piuGiorni, scheda } from './scheda.js';
import { giornoRoma } from './verifica/calcolo.js';

// Esporta il file: il motivo sta in `esportazione.spec.ts`.
test.use({ trace: 'off' });

const azioni = (righe: RigaRegistro[]): string[] => righe.map((r) => r.azione);

test('R1: accesso, scheda, esportazione e uscita, con operatore, ora e filtri giusti', async ({
  page,
  operatori,
  operatore,
}) => {
  const inizio = Date.now();
  await entra(page, operatori, operatore);
  await aspettaIlCalcolo(page);
  const azienda = (await cercaAziende(page, { cerca: 'osteria tuttobene' })).aziende[0];
  if (!azienda) throw new Error('azienda di esempio non trovata');
  await scheda(page, azienda.id);
  await page.reload();
  const csv = new FinestraCsv(page);
  await csv.apri();
  const file = await csv.scarica(await operatori.codice(operatore));
  await csv.chiudi();
  await esci(page);
  await alloAccesso(page);
  await entra(page, operatori, operatore);

  const mie = { operatoreId: operatore.id };
  const attese = [
    'accesso.riuscito',
    'azienda.aperta',
    'elenco.esportato',
    'accesso.uscita',
    'accesso.riuscito',
  ];
  const { righe } = await registro(page, mie);
  expect(azioni([...righe].reverse()).filter((a) => attese.includes(a))).toEqual(attese);
  for (const r of righe) {
    expect(r.operatore).toEqual({ id: operatore.id, nome: operatore.nome });
    expect(Date.parse(r.il)).toBeGreaterThan(inizio - 60_000);
    expect(Date.parse(r.il)).toBeLessThan(Date.now() + 60_000);
  }
  const di = (azione: string) => righe.find((r) => r.azione === azione);
  expect(di('azienda.aperta')?.azienda).toEqual({ id: azienda.id, nome: azienda.ragioneSociale });
  expect(di('elenco.esportato')?.dettagli.sha256).toBe(file.sha256);
  // Del testo cercato, delle sessioni e degli indirizzi email non esce niente.
  const testo = JSON.stringify(righe.map((r) => r.dettagli)).toLowerCase();
  for (const vietato of ['tuttobene', operatore.email.toLowerCase(), '"sessione"']) {
    expect(testo).not.toContain(vietato);
  }

  // Filtri per tipo, per azienda e per periodo.
  const gruppo = async (g: string) => azioni((await registro(page, { ...mie, gruppo: g })).righe);
  expect(await gruppo('esportazioni')).toEqual(['elenco.esportato']);
  expect((await gruppo('accessi')).filter((a) => attese.includes(a))).toEqual([
    'accesso.riuscito',
    'accesso.uscita',
    'accesso.riuscito',
  ]);
  expect(await gruppo('consultazioni')).toContain('azienda.aperta');
  expect(await gruppo('comandi')).toEqual([]);

  const suAzienda = await registro(page, { ...mie, aziendaId: azienda.id });
  expect(suAzienda.azienda).toEqual({ id: azienda.id, nome: azienda.ragioneSociale });
  expect(azioni(suAzienda.righe)).toEqual(['azienda.aperta']);

  // Un giorno di margine: la prova può passare la mezzanotte.
  const oggi = giornoRoma(new Date());
  const ieri = piuGiorni(oggi, -1);
  expect((await registro(page, { ...mie, dal: ieri, al: oggi })).righe.length).toBeGreaterThan(4);
  const prima = await registro(page, { ...mie, dal: piuGiorni(oggi, -9), al: piuGiorni(oggi, -2) });
  expect(prima.righe).toEqual([]);
});

test('R1: si scorre tutto senza righe saltate o ripetute, anche se intanto ne arrivano', async ({
  page,
  operatori,
  operatore,
}) => {
  await entra(page, operatori, operatore);
  await aspettaIlCalcolo(page);
  // Ricerche tutte diverse: le uguali entro 5 minuti lasciano una riga sola.
  for (let n = 1; n <= 100; n++) await cercaAziende(page, { perPagina: n });
  const allInizio = await righeNelDatabase(operatore.id);
  expect(allInizio.length).toBeGreaterThan(100);

  const viste: number[] = [];
  let pagina = await registro(page, { operatoreId: operatore.id });
  for (let giri = 1; ; giri++) {
    viste.push(...pagina.righe.map((r) => r.progressivo));
    if (!pagina.altre) break;
    expect(giri).toBeLessThan(10);
    expect(pagina.righe).toHaveLength(50);
    // Tra una pagina e l'altra arrivano righe nuove dello stesso operatore.
    await cercaAziende(page, { pagina: giri + 1 });
    pagina = await registro(page, { operatoreId: operatore.id, primaDi: viste.at(-1) ?? 0 });
  }
  expect(viste).toEqual([...viste].sort((a, b) => b - a));
  expect(new Set(viste).size).toBe(viste.length);
  const cera = new Set(allInizio.map((r) => r.progressivo));
  expect(viste.filter((p) => cera.has(p))).toEqual(allInizio.map((r) => r.progressivo));
});

test('R2: dal servizio il registro si legge e basta', async ({ page, operatori, operatore }) => {
  await entra(page, operatori, operatore);
  const prima = (await registro(page, { operatoreId: operatore.id })).righe;
  const ultima = String(prima[0]?.progressivo);
  for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    for (const percorso of ['/api/registro', `/api/registro/${ultima}`]) {
      const stato = await page.evaluate(
        async ([m, p]) =>
          (
            await fetch(p, {
              method: m,
              headers: { 'content-type': 'application/json', 'x-requested-with': 'crm' },
              body: '{}',
            })
          ).status,
        [metodo, percorso] as const,
      );
      expect([404, 405], `${metodo} ${percorso}: ${String(stato)}`).toContain(stato);
    }
  }
  const dopo = (await registro(page, { operatoreId: operatore.id })).righe;
  expect(dopo.slice(-prima.length)).toEqual(prima);
});

test('R8: i comandi sul server si vedono nel registro', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  // `e2e/server.ts` crea gli operatori con il comando di produzione.
  const { righe } = await registro(page, { gruppo: 'comandi' });
  expect(azioni(righe)).toContain('comando.operatore_creato');
  expect([...new Set(righe.map((r) => r.attore))]).toEqual(['comando']);
});

test('Filtri scritti male: rifiutati', async ({ page, operatori, operatoreDiProcesso }) => {
  await entra(page, operatori, operatoreDiProcesso);
  const sbagliati: Record<string, string | number>[] = [
    { primaDi: 0 },
    { primaDi: -1 },
    { gruppo: 'inventato' },
    { operatoreId: 'non-un-id' },
    { dal: '2026-03-02', al: '2026-03-01' },
    { dal: '2025-01-01', al: '2026-12-31' },
    { pagina: 2 },
  ];
  for (const filtri of sbagliati) {
    expect(await statoRegistro(page, filtri), JSON.stringify(filtri)).toBe(400);
  }
  // Un operatore che non esiste non è un errore: nessuna riga.
  expect((await registro(page, { operatoreId: randomUUID() })).righe).toEqual([]);
});
