/**
 * Funzione 6, il CSV subito dopo una modifica (piano delle prove, X8–X12): il file dice com'è
 * adesso, non com'era all'apertura della pagina. Una prova alla volta: il confronto è sul file intero.
 */
import type { Page } from '@playwright/test';
import { entra } from '../aiuti.js';
import { cambia, cambiaAzienda, crea } from '../due-operatori.js';
import { aspettaIlCalcolo, tutteLeAziende, type RigaElenco } from '../elenco.js';
import { COLONNE, FinestraCsv, rigaCsv } from '../esportazione.js';
import { expect } from '../fixture.js';
import { PaginaElenco } from '../pagina-elenco.js';
import { aziendaLibera, TRATTORIA, unico, ZAFFERANO } from '../pagina-lavoro.js';
import { righeNelDatabase } from '../registro.js';
import { piuGiorni, scheda } from '../scheda.js';
import { giornoRoma } from '../verifica/calcolo.js';
import { test as base } from './nuovo-cliente.js';

interface Preparate {
  /** In prova: cambia, e alla fine torna com'era. */
  zafferano: RigaElenco;
  /** Crea un'etichetta e la mette a quell'azienda; alla fine sparisce da tutte. */
  etichetta: (nome: string, aziendaId: string) => Promise<void>;
}

const test = base.extend<Preparate>({
  zafferano: async ({ page, operatori, operatore }, use) => {
    await entra(page, operatori, operatore);
    await aspettaIlCalcolo(page);
    // La pagina può essersi aperta prima del primo calcolo.
    await page.reload();
    const azienda = await aziendaLibera(page, ZAFFERANO);
    expect(azienda.stato).toBe('prova');
    const { statoCommerciale, fineProva } = (await scheda(page, azienda.id)).commerciale;
    await use(azienda);
    await commerciale(page, azienda.id, { statoCommerciale, fineProva });
  },
  etichetta: async ({ page }, use) => {
    const create: string[] = [];
    await use(async (nome, aziendaId) => {
      const { id } = await crea(page, '/api/etichette', { nome, colore: 'info' });
      create.push(id);
      await cambia(page, 'PUT', `/api/aziende/${aziendaId}/etichette`, {
        aggiungi: [id],
        togli: [],
      });
    });
    for (const id of create) await cambia(page, 'DELETE', `/api/etichette/${id}`);
  },
});

// Esporta il file: il motivo sta in `../esportazione.spec.ts`.
test.use({ trace: 'off' });
test.describe.configure({ timeout: 60_000 });

// eslint-disable-next-line no-empty-pattern -- Playwright vuole il primo parametro destrutturato
test.beforeEach(({}, info) => {
  test.skip(!info.project.name.endsWith('desktop'), 'Il file non dipende dalla larghezza');
});

const commerciale = (page: Page, id: string, dati: object): Promise<unknown> =>
  cambia(page, 'PUT', `/api/aziende/${id}/commerciale`, dati);

/** Le celle diverse tra due file con le stesse aziende: nome → colonna → valore nuovo. */
function celleCambiate(
  prima: string[][],
  dopo: string[][],
): Record<string, Record<string, string>> {
  const perNome = new Map(prima.slice(1).map((r) => [r[0] ?? '', r]));
  expect(perNome.size, 'un nome per riga').toBe(prima.length - 1);
  expect(
    dopo
      .slice(1)
      .map((r) => r[0])
      .sort(),
    'stesse aziende',
  ).toEqual([...perNome.keys()].sort());
  const cambiate: Record<string, Record<string, string>> = {};
  for (const riga of dopo.slice(1)) {
    const nome = riga[0] ?? '';
    for (const [i, colonna] of COLONNE.entries()) {
      const valore = riga[i] ?? '';
      if (valore !== perNome.get(nome)?.[i]) (cambiate[nome] ??= {})[colonna] = valore;
    }
  }
  return cambiate;
}

/** Il file che ci si aspetta, da ciò che l'elenco dà adesso. */
const comeElenco = async (page: Page): Promise<string[][]> => [
  COLONNE,
  ...(await tutteLeAziende(page)).aziende.map(rigaCsv),
];

test('X8: fine prova, rapporto ed etichetta appena cambiati sono nel file, il resto è identico', async ({
  page,
  operatori,
  operatore,
  zafferano: { id },
  etichetta,
}) => {
  const fineProva = piuGiorni(giornoRoma(new Date()), 45);
  await commerciale(page, id, { statoCommerciale: 'nuovo', fineProva: null });
  const csv = new FinestraCsv(page);
  await csv.apri();
  const prima = await csv.scarica(await operatori.codice(operatore));
  await csv.chiudi();

  await commerciale(page, id, { statoCommerciale: 'in_trattativa', fineProva });
  const nome = unico('Dopo il cambio');
  await etichetta(nome, id);

  // Stessa pagina, mai ricaricata.
  await csv.apri();
  const dopo = await csv.scarica(await operatori.codice(operatore));
  expect(celleCambiate(prima.righe, dopo.righe)).toEqual({
    [ZAFFERANO]: { fine_prova: fineProva, stato_commerciale: 'in_trattativa', etichette: nome },
  });
  expect(dopo.righe).toEqual(await comeElenco(page));
});

test('X9: stato e piano appena cambiati sono nel file, senza aspettare un nuovo calcolo', async ({
  page,
  operatori,
  operatore,
  collega,
  nuovoCliente,
}) => {
  const c = await nuovoCliente({ stato: 'attivo', piano: 'base' });
  await page.goto('/');
  const { calcolatoIl } = await tutteLeAziende(page);
  const csv = new FinestraCsv(page);
  await csv.apri();
  const prima = await csv.scarica(await operatori.codice(operatore));
  await csv.chiudi();

  await cambiaAzienda(collega, operatori, c, 'piano', {
    causale: 'cambio_piano',
    pianoAttuale: 'base',
    piano: 'pro',
  });
  await cambiaAzienda(collega, operatori, c, 'stato', {
    causale: 'sospensione',
    statoAttuale: 'attivo',
    nuovoStato: 'sospeso',
  });

  await csv.apri();
  const dopo = await csv.scarica(await operatori.codice(operatore));
  // Un'azienda sospesa non si valuta più: l'indicatore cambia insieme allo stato.
  expect(celleCambiate(prima.righe, dopo.righe)).toEqual({
    [c.nome]: { stato: 'sospeso', piano: 'pro', indicatore: 'non_valutato' },
  });
  expect(dopo.righe).toEqual(await comeElenco(page));
  expect((await tutteLeAziende(page)).calcolatoIl, 'nessun calcolo nel mezzo').toBe(calcolatoIl);
});

test('X10, X12: il collega cambia a finestra aperta: il file ha il suo valore, e chi esce dalla vista non c’è', async ({
  page,
  operatori,
  operatore,
  collega,
  zafferano: { id },
}, info) => {
  const oggi = giornoRoma(new Date());
  const fineProva = (giorni: number) =>
    commerciale(collega.page, id, { fineProva: piuGiorni(oggi, giorni) });
  await fineProva(3);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await clienti.dopo(() => page.reload());
  const vista = await clienti.scegliVista('in_scadenza');
  const altre = vista.aziende.filter((a) => a.id !== id).map(rigaCsv);
  expect(altre, 'c’era anche Zafferano').toHaveLength(vista.totale - 1);
  const csv = new FinestraCsv(page);

  const scaricaDopo = async (giorni: number) => {
    await csv.apri();
    await fineProva(giorni);
    const file = await csv.scarica(await operatori.codice(operatore));
    await csv.chiudi();
    // Il registro racconta proprio quel file, non l'elenco che si vedeva.
    const [riga] = (await righeNelDatabase(operatore.id)).filter(
      (r) => r.azione === 'elenco.esportato',
    );
    expect(riga?.dettagli).toMatchObject({
      filtri: { vista: 'in_scadenza' },
      righe: file.righe.length - 1,
      sha256: file.sha256,
    });
    const [sua, resto] = [true, false].map((e) =>
      file.righe.slice(1).filter((r) => (r[0] === ZAFFERANO) === e),
    );
    expect(resto, 'le altre aziende della vista').toEqual(altre);
    return sua?.map((r) => r[COLONNE.indexOf('fine_prova')]);
  };

  expect(await scaricaDopo(5)).toEqual([piuGiorni(oggi, 5)]);
  expect(await scaricaDopo(30)).toEqual([]);
});

test('X11: etichette con punto e virgola, virgolette o una formula restano al loro posto', async ({
  page,
  operatori,
  operatore,
  zafferano,
  etichetta,
}) => {
  const [formula, difficile] = [unico('=SOMMA(1;2)'), unico('Fiera; "Verona"')];
  await etichetta(formula, zafferano.id);
  await etichetta(difficile, (await aziendaLibera(page, TRATTORIA)).id);
  const csv = new FinestraCsv(page);
  await csv.apri();
  const { righe } = await csv.scarica(await operatori.codice(operatore));

  expect(righe.filter((r) => r.length !== COLONNE.length)).toEqual([]);
  const etichetteDi = (nome: string) =>
    righe.find((r) => r[0] === nome)?.[COLONNE.indexOf('etichette')];
  // Con l'apostrofo davanti un foglio di calcolo la legge come testo.
  expect(etichetteDi(ZAFFERANO)).toBe(`'${formula}`);
  expect(etichetteDi(TRATTORIA)).toContain(difficile);
  expect(righe).toEqual(await comeElenco(page));
});
