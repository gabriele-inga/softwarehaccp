/** Funzione 1, accesso in due passi (piano delle prove, A4–A10). */
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import {
  alloAccesso,
  codiceSbagliato,
  entra,
  esci,
  FRASI,
  scriviCodice,
  scriviCodiceRecupero,
  scriviPassword,
  titolo,
} from './aiuti.js';
import { expect, test } from './fixture.js';
import { nuovaPassword } from './operatori.js';

/** Un solo avviso, con la frase uguale per tutti (il simbolo che la precede è decorativo). */
async function rifiutato(page: Page): Promise<void> {
  const avviso = page.getByRole('alert');
  await expect(avviso).toHaveCount(1);
  await expect(avviso.getByText(FRASI.nonRiuscito)).toBeVisible();
}

test('A4: email, password e codice giusti portano all’elenco', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await page.goto('/accedi');
  await scriviPassword(page, o.email, o.password);
  await expect(titolo(page, 'Codice di verifica')).toBeVisible();
  expect(await scriviCodice(page, await operatori.codice(o))).toBe(204);
  await expect(titolo(page, 'Clienti')).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect.poll(() => operatori.registro(o.id)).toContain('accesso.riuscito');
});

test('A5: password sbagliata ed email che non esiste danno le stesse identiche pagine', async ({
  page,
  operatori,
  operatore: o,
}) => {
  const viste: string[][] = [];
  for (const email of [o.email, `nessuno.${randomUUID().slice(0, 8)}@example.test`]) {
    await page.goto('/accedi');
    await scriviPassword(page, email, nuovaPassword());
    await expect(titolo(page, 'Codice di verifica')).toBeVisible();
    const primo = await page.getByRole('main').innerText();
    // Il codice è giusto: a essere sbagliato è solo il primo passo, e la pagina non lo dice.
    expect(await scriviCodice(page, await operatori.codice(o))).toBe(401);
    await rifiutato(page);
    viste.push([primo, await page.getByRole('main').innerText()]);
  }
  expect(viste[1]).toEqual(viste[0]);
});

test('A6: un codice sbagliato non entra; quello giusto vale una volta sola', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await page.goto('/accedi');
  await scriviPassword(page, o.email, o.password);
  expect(await scriviCodice(page, codiceSbagliato(o.chiave))).toBe(401);
  await rifiutato(page);

  const codice = await operatori.codice(o);
  expect(await scriviCodice(page, codice)).toBe(204);
  await expect(titolo(page, 'Clienti')).toBeVisible();
  await esci(page);
  await scriviPassword(page, o.email, o.password);
  expect(await scriviCodice(page, codice)).toBe(401);
  await rifiutato(page);
});

test('A7: con un codice di recupero si entra, ma una volta sola', async ({
  page,
  operatore: o,
}) => {
  const [codice = ''] = o.codiciRecupero;
  await page.goto('/accedi');
  await scriviPassword(page, o.email, o.password);
  await page.getByRole('button', { name: /Usa un codice di recupero$/ }).click();
  await expect(titolo(page, 'Codice di recupero')).toBeVisible();
  // Scritto a mano: minuscole e spazi al posto dei trattini.
  expect(await scriviCodiceRecupero(page, codice.toLowerCase().replaceAll('-', ' '))).toBe(204);
  await expect(titolo(page, 'Clienti')).toBeVisible();
  // P-002: quanti ne restano si legge subito e nelle impostazioni.
  const avviso = page.getByText(/^Sei entrato con un codice di recupero: te ne restano 9\./);
  await expect(avviso).toBeVisible();
  await page.goto('/impostazioni?parte=sicurezza');
  await expect(page.getByText('Ti restano 9 codici da usare.')).toBeVisible();
  await expect(avviso).toHaveCount(0);

  await esci(page);
  await scriviPassword(page, o.email, o.password);
  await page.getByRole('button', { name: /Usa un codice di recupero$/ }).click();
  expect(await scriviCodiceRecupero(page, codice)).toBe(401);
  await expect(page.getByText(FRASI.nonRiuscito)).toBeVisible();
});

test('A8: senza sessione ogni pagina interna porta all’accesso', async ({ page, rete }) => {
  for (const percorso of ['/', '/promemoria', '/impostazioni?parte=sessioni']) {
    await page.goto(percorso);
    await alloAccesso(page);
    await expect(page).toHaveURL(/\/accedi/);
    // Chi non era dentro non ha nessuna sessione «chiusa».
    await expect(page.getByText(FRASI.scaduta)).toHaveCount(0);
  }
  // Dal servizio non è uscito nessun dato: solo rifiuti.
  const dati = rete.risposte.filter((r) => r.percorso.startsWith('/api/'));
  expect(dati.length).toBeGreaterThan(0);
  expect(dati.filter((r) => r.stato !== 401)).toEqual([]);
});

test('A8: dopo l’accesso si torna alla pagina chiesta', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await page.goto('/promemoria');
  await scriviPassword(page, o.email, o.password);
  expect(await scriviCodice(page, await operatori.codice(o))).toBe(204);
  await expect(titolo(page, 'Promemoria')).toBeVisible();
});

test('A9: nessun modo di iscriversi', async ({ page }) => {
  await page.goto('/accedi');
  await expect(page.getByText(/^Qui non ci si può iscrivere/)).toBeVisible();
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
  for (const percorso of ['/registrati', '/iscriviti', '/registrazione']) {
    await page.goto(percorso);
    await expect(titolo(page, 'Pagina non trovata')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
  }
});

test('A10: dopo «Esci» il tasto Indietro non mostra niente', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await entra(page, operatori, o);
  const alto = page.getByRole('banner');
  await alto.getByRole('link', { name: new RegExp(`${o.nome}|Il mio account`) }).click();
  await expect(page.getByRole('definition').getByText(o.nome)).toBeVisible();
  await esci(page);
  await expect(page.getByText('Sei uscito dal CRM.')).toBeVisible();

  await page.goBack();
  await alloAccesso(page);
  await expect(page.getByText(o.nome)).toHaveCount(0);
  expect(await operatori.registro(o.id)).toContain('accesso.uscita');
});
