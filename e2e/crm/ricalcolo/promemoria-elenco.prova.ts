/**
 * F-357: sotto il nome dell'azienda c'è la scadenza del promemoria aperto più vicino, di chiunque
 * sia. Una prova alla volta: altrove le prove in parallelo creano promemoria sulla stessa azienda.
 */
import type { Page } from '@playwright/test';
import { entra } from '../aiuti.js';
import { cambia, creaPromemoria, test as base } from '../due-operatori.js';
import { aspettaIlCalcolo, tutteLeAziende } from '../elenco.js';
import { expect } from '../fixture.js';
import { data, PaginaElenco, piano } from '../pagina-elenco.js';
import {
  aziendaLibera,
  chiama,
  pannello,
  riga,
  salva,
  unico,
  ZAFFERANO,
} from '../pagina-lavoro.js';
import { piuGiorni } from '../scheda.js';
import { giornoRoma } from '../verifica/calcolo.js';
import { conAdmin } from './ricalcolo.js';

interface Aperto {
  id: string;
  versione: number;
}
async function togliGliAperti(page: Page, aziendaId: string): Promise<void> {
  const r = await chiama(page, 'GET', `/api/promemoria?aziendaId=${aziendaId}`);
  expect(r.stato).toBe(200);
  for (const { id, versione } of (r.corpo as { promemoria: Aperto[] }).promemoria) {
    await cambia(page, 'PUT', `/api/promemoria/${id}`, { stato: 'annullato', versione });
  }
}

const test = base.extend<{ id: string; clienti: PaginaElenco }>({
  /** Un'azienda senza promemoria aperti, prima e dopo. */
  id: async ({ page, operatori, operatore }, use) => {
    await entra(page, operatori, operatore);
    await aspettaIlCalcolo(page);
    const { id } = await aziendaLibera(page, ZAFFERANO);
    await togliGliAperti(page, id);
    await use(id);
    await togliGliAperti(page, id);
  },
  clienti: async ({ page }, use, info) => {
    await use(new PaginaElenco(page, info.project.name.endsWith('mobile')));
  },
});

test('Per ogni azienda è la scadenza più vicina fra i promemoria aperti nel database', async ({
  page,
  id,
  operatore,
  collega,
}) => {
  const oggi = giornoRoma(new Date());
  const crea = (chi: string, giorni: number) =>
    creaPromemoria(page, id, { chi, titolo: unico('Fra'), scadenza: piuGiorni(oggi, giorni) });
  await crea(operatore.id, 12);
  await crea(collega.operatore.id, 5);
  // Il più vicino di tutti è chiuso: non conta.
  const chiuso = await crea(operatore.id, 1);
  await cambia(page, 'POST', `/api/promemoria/${chiuso.id}/completa`);

  const attesi = await conAdmin(async (sql) => {
    const righe = await sql<{ azienda_id: string; scadenza: string }[]>`
      select azienda_id, scadenza::text from crm.promemoria where stato = 'aperto'`;
    const minimi = new Map<string, string>();
    for (const r of righe) {
      const prima = minimi.get(r.azienda_id);
      if (prima === undefined || r.scadenza < prima) minimi.set(r.azienda_id, r.scadenza);
    }
    return minimi;
  });
  const { aziende } = await tutteLeAziende(page);
  expect(Object.fromEntries(aziende.map((a) => [a.id, a.prossimoPromemoria]))).toEqual(
    Object.fromEntries(aziende.map((a) => [a.id, attesi.get(a.id) ?? null])),
  );
  expect(attesi.get(id)).toBe(piuGiorni(oggi, 5));
  expect(aziende.filter((a) => a.prossimoPromemoria !== null).length).toBeGreaterThan(1);
});

test('Scaduto, oggi, domani, più avanti: l’elenco cambia dopo ogni gesto', async ({
  page,
  id,
  clienti,
  collega,
}) => {
  test.setTimeout(90_000);
  // Senza il segnale delle novità (F-358): entro 7 secondi rimetterebbe a posto da solo un elenco
  // che dopo un gesto è rimasto vecchio, e la prova passerebbe per caso.
  await page.route(/\/api\/novita\?/, async (rotta) => {
    const numero = Number(new URL(rotta.request().url()).searchParams.get('dopo'));
    await rotta.fulfill({ json: { numero, tutto: false, parti: [] } });
  });
  const oggi = giornoRoma(new Date());
  const fra = (giorni: number) => piuGiorni(oggi, giorni);
  const mio = unico('Richiamare');
  /** Dalla scheda all'elenco e ritorno senza ricaricare: la pagina deve accorgersene da sé. */
  const nellElenco = async (frase: string | null) => {
    await page.getByRole('link', { name: 'Torna ai clienti' }).click();
    const sua = clienti.riga(ZAFFERANO);
    await expect(sua).toBeVisible();
    if (frase === null) await expect(sua).not.toContainText('Promemoria');
    else await expect.poll(async () => piano(await sua.innerText())).toContain(piano(frase));
    await sua.getByRole('link', { name: ZAFFERANO }).click();
    await expect(page.getByRole('button', { name: 'Nuovo promemoria' })).toBeVisible();
  };
  const sposta = async (giorni: number) => {
    await page.getByRole('button', { name: `Modifica: ${mio}`, exact: true }).click();
    const modulo = pannello(page, 'Modifica il promemoria');
    await modulo.getByLabel('Quando').fill(fra(giorni));
    await salva(modulo);
  };

  await clienti.dopo(() => page.goto('/'));
  await clienti.riga(ZAFFERANO).getByRole('link', { name: ZAFFERANO }).click();
  await nellElenco(null);

  await test.step('creato: di partenza è per domani', async () => {
    await page.getByRole('button', { name: 'Nuovo promemoria' }).click();
    const nuovo = pannello(page, 'Nuovo promemoria');
    await nuovo.getByLabel('Che cosa c’è da fare').fill(mio);
    await salva(nuovo);
    await nellElenco('Promemoria per domani');
  });
  for (const [giorni, frase] of [
    [0, 'Promemoria per oggi'],
    [-1, `Promemoria scaduto da 1 giorno (${data(fra(-1))})`],
    [-3, `Promemoria scaduto da 3 giorni (${data(fra(-3))})`],
    [2, `Promemoria per il ${data(fra(2))}`],
    [20, `Promemoria per il ${data(fra(20))}`],
  ] as const) {
    await test.step(`spostato: ${frase}`, async () => {
      await sposta(giorni);
      await nellElenco(frase);
    });
  }

  const suo = unico('Del collega');
  await test.step('quello del collega è più vicino: vale il suo', async () => {
    await creaPromemoria(collega.page, id, {
      chi: collega.operatore.id,
      titolo: suo,
      scadenza: fra(10),
    });
    await page.reload();
    await nellElenco(`Promemoria per il ${data(fra(10))}`);
  });
  await test.step('segnato come fatto: torna il mio', async () => {
    await page.getByRole('button', { name: `Segna come fatto: ${suo}` }).click();
    await salva(pannello(page, 'Promemoria fatto'), 'Segna come fatto');
    await expect(riga(page, 'Promemoria', suo)).toHaveCount(0);
    await nellElenco(`Promemoria per il ${data(fra(20))}`);
  });
  await test.step('riaperto: di nuovo il suo', async () => {
    await page.getByRole('navigation').getByRole('link', { name: 'Promemoria' }).click();
    await page
      .getByRole('group', { name: 'Quali promemoria' })
      .getByRole('button', { name: 'Fatti' })
      .click();
    await page.getByRole('button', { name: `Riapri: ${suo}` }).click();
    await expect(riga(page, 'Fatti negli ultimi 30 giorni', suo)).toHaveCount(0);
    await page.getByRole('navigation').getByRole('link', { name: 'Clienti' }).click();
    await expect(clienti.riga(ZAFFERANO)).toContainText(`Promemoria per il ${data(fra(10))}`);
    await clienti.riga(ZAFFERANO).getByRole('link', { name: ZAFFERANO }).click();
  });
  await test.step('tolti tutti e due: non resta niente', async () => {
    for (const titolo of [suo, mio]) {
      await page.getByRole('button', { name: `Modifica: ${titolo}`, exact: true }).click();
      await pannello(page, 'Modifica il promemoria')
        .getByRole('button', { name: 'Togli il promemoria' })
        .click();
      await salva(pannello(page, 'Togliere il promemoria?'), 'Togli');
      await expect(riga(page, 'Promemoria', titolo)).toHaveCount(0);
    }
    await nellElenco(null);
  });
});
