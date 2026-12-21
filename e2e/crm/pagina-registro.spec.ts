/** Funzione 7, la pagina `/registro` (piano delle prove, R1, R2, R8 e la verifica). */
import type { Locator, Page } from '@playwright/test';
import { dataOraRoma, entra, titolo } from './aiuti.js';
import { aspettaIlCalcolo, cercaAziende } from './elenco.js';
import { expect, test } from './fixture.js';
import { piano } from './pagina-elenco.js';
import { finoInFondo } from './pagina-lavoro.js';
import { piuGiorni, scheda } from './scheda.js';
import type { PaginaRegistro } from './registro.js';
import { giornoRoma } from './verifica/calcolo.js';

const righe = (page: Page, telefono: boolean): Locator =>
  telefono
    ? page.getByRole('list', { name: 'Righe del registro' }).locator('> li')
    : page.getByRole('table', { name: 'Righe del registro' }).locator('tbody tr');

/**
 * Fa un gesto e aspetta le righe che ne nascono: conta solo una richiesta partita dopo il gesto, mai
 * la risposta di una partita prima e ancora in arrivo.
 */
async function dopo(page: Page, gesto: () => Promise<unknown>): Promise<PaginaRegistro> {
  const partita = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/registro');
  await gesto();
  const risposta = await (await partita).response();
  expect(risposta?.status()).toBe(200);
  return (await risposta?.json()) as PaginaRegistro;
}

test('R1, R2: le mie azioni, con filtri per persona, tipo e date; niente da modificare', async ({
  page,
  operatori,
  operatore,
}, info) => {
  const telefono = info.project.name.endsWith('mobile');
  await entra(page, operatori, operatore);
  await aspettaIlCalcolo(page);
  const [azienda] = (await cercaAziende(page, { cerca: 'mensa solo lettura' })).aziende;
  if (!azienda) throw new Error('azienda di esempio non trovata');
  await scheda(page, azienda.id);

  // È la terza voce del menu, su computer e telefono.
  await page.getByRole('navigation').getByRole('link', { name: 'Registro' }).click();
  await expect(titolo(page, 'Registro')).toBeVisible();
  const elenco = righe(page, telefono);
  await expect(elenco.first()).toBeVisible();
  const mie = await dopo(page, () =>
    page.getByRole('combobox', { name: 'Chi', exact: true }).selectOption(operatore.id),
  );
  await expect(elenco).toHaveCount(mie.righe.length);
  await expect(page).toHaveURL(new RegExp(`[?&]chi=${operatore.id}`));
  expect(decodeURIComponent(page.url())).not.toContain(operatore.nome);

  const testi = (await elenco.allInnerTexts()).map(piano);
  const accesso = mie.righe.findIndex((r) => r.azione === 'accesso.riuscito');
  expect(testi[accesso]).toContain('è entrato nel crm');
  expect(testi[accesso]).toContain('riuscito');
  expect(testi[accesso]).toContain(piano(dataOraRoma(new Date(mie.righe[accesso]?.il ?? ''))));
  expect(testi.filter((t) => !t.includes(piano(operatore.nome)))).toEqual([]);
  // Ogni azione ha la sua frase.
  expect(testi.filter((t) => t.includes('altra azione'))).toEqual([]);

  const consultazioni = await dopo(page, () =>
    page
      .getByRole('combobox', { name: 'Tipo', exact: true })
      .selectOption({ label: 'Consultazioni' }),
  );
  await expect(elenco).toHaveCount(consultazioni.righe.length);
  const aperta = elenco.filter({ hasText: 'Ha aperto la scheda' });
  await expect(aperta).toHaveCount(1);
  await expect(aperta.getByRole('link', { name: azienda.ragioneSociale })).toBeVisible();
  // Del testo cercato si sa solo che c'era.
  await expect(elenco.filter({ hasText: 'con un testo cercato' })).toHaveCount(1);

  // Date: rovesciate si fermano nella pagina, giuste arrivano al servizio.
  const oggi = giornoRoma(new Date());
  const applica = page.getByRole('button', { name: 'Applica le date' });
  await page.getByLabel('Dal', { exact: true }).fill(oggi);
  await page.getByLabel('Al', { exact: true }).fill(piuGiorni(oggi, -1));
  await applica.click();
  await expect(page.getByRole('alert')).toHaveText(
    'La prima data deve venire prima della seconda.',
  );
  await page.getByLabel('Dal', { exact: true }).fill(piuGiorni(oggi, -9));
  await page.getByLabel('Al', { exact: true }).fill(piuGiorni(oggi, -2));
  expect((await dopo(page, () => applica.click())).righe).toEqual([]);
  await expect(page.getByText('Nessuna riga', { exact: true })).toBeVisible();
  // Le righe senza filtri la pagina le ha già lette da poco: può non richiederle.
  await page.getByRole('button', { name: 'Togli i filtri' }).click();
  await expect(page).toHaveURL(/\/registro$/);
  await expect(elenco.first()).toBeVisible();

  // Si può solo leggere.
  await expect(
    page.getByRole('main').getByRole('button', { name: /elimina|cancella|modifica|svuota/i }),
  ).toHaveCount(0);
});

test('R1: «Mostra le righe più vecchie» fino in fondo', async ({
  page,
  operatori,
  operatore,
}, info) => {
  await entra(page, operatori, operatore);
  await aspettaIlCalcolo(page);
  for (let n = 1; n <= 60; n++) await cercaAziende(page, { perPagina: n });
  const elenco = righe(page, info.project.name.endsWith('mobile'));
  let pezzo = await dopo(page, () => page.goto(`/registro?chi=${operatore.id}`));
  const viste = [...pezzo.righe];
  const altre = page.getByRole('button', { name: 'Mostra le righe più vecchie' });
  while (pezzo.altre) {
    await expect(elenco).toHaveCount(viste.length);
    pezzo = await dopo(page, () => altre.click());
    viste.push(...pezzo.righe);
  }
  expect(viste.length).toBeGreaterThan(60);
  await expect(elenco).toHaveCount(viste.length);
  await expect(altre).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2 }).getByText(/righe$/)).toHaveText(
    `${String(viste.length)} righe`,
  );
  expect(new Set(viste.map((r) => r.progressivo)).size).toBe(viste.length);

  // Lo stesso con la sola tastiera: in fondo il focus non si perde.
  await page.reload();
  await finoInFondo(page, 'Mostra le righe più vecchie');
});

test('R8: i comandi sul server si leggono in italiano', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await page.goto('/registro?gruppo=comandi');
  const elenco = righe(page, info.project.name.endsWith('mobile'));
  await expect(elenco.filter({ hasText: 'Operatore creato' }).first()).toBeVisible();
  const testi = await elenco.allInnerTexts();
  expect(testi.filter((t) => !t.includes('Comando sul server'))).toEqual([]);
});

test('Il vecchio indirizzo porta alla pagina nuova; i filtri inventati spariscono', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  await page.goto('/impostazioni?parte=registro');
  await expect(titolo(page, 'Registro')).toBeVisible();
  await expect(page).toHaveURL(/\/registro$/);
  const tutte = await dopo(page, () =>
    page.goto('/registro?gruppo=inventato&chi=%3Cb%3E&dal=2026-02-30&al=2026-03-01&azienda=x'),
  );
  expect(tutte.righe.length).toBeGreaterThan(0);
  await expect(page.getByRole('combobox', { name: 'Tipo', exact: true })).toHaveValue('');
});

test('Verifica: il registro è integro; subito dopo chiede di aspettare', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  // Una al minuto in tutto: due prove insieme si darebbero fastidio.
  test.skip(!info.project.name.endsWith('desktop'), 'Una sola volta, su computer');
  await entra(page, operatori, operatoreDiProcesso);
  // La copia di controllo nasce con il primo giro del servizio, dopo il calcolo.
  await aspettaIlCalcolo(page);
  await page.goto('/registro');
  const avvia = page.getByRole('button', { name: 'Verifica adesso' });
  await avvia.click();
  await expect(
    page.getByText(/^Il registro è integro\. Controllate [\d.]+ righe: la copia torna\.$/),
  ).toBeVisible();
  await avvia.click();
  await expect(page.getByText(/^Il registro è stato verificato da poco\./)).toBeVisible();
});
