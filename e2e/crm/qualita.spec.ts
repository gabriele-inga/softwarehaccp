/**
 * Qualità delle pagine già fatte: axe nei due temi, controlli da 48 px e niente scorrimento
 * orizzontale sul telefono, accesso da sola tastiera (piano delle prove, Q1, Q2, E8). Errori in
 * console, richieste fallite o verso l'esterno (Q5, Q6) li controlla `fixture.ts` in ogni prova.
 */
import type { Page } from '@playwright/test';
import {
  bersagliPiccoli,
  entra,
  scriviPassword,
  senzaScorrimentoOrizzontale,
  titolo,
  violazioniAxe,
} from './aiuti.js';
import { aspettaIlCalcolo } from './elenco.js';
import { expect, test } from './fixture.js';
import { PaginaElenco } from './pagina-elenco.js';
import { nuovaPassword } from './operatori.js';

/** Percorre le pagine e chiama `controlla` su ognuna, con il suo nome. */
type Giro = (controlla: (nome: string) => Promise<void>) => Promise<void>;

async function giroAccesso(
  page: Page,
  email: string,
  token: string,
  controlla: Parameters<Giro>[0],
): Promise<void> {
  await page.goto('/accedi');
  await expect(titolo(page, 'Entra nel CRM')).toBeVisible();
  await controlla('accesso, password');
  await scriviPassword(page, email, nuovaPassword());
  await expect(titolo(page, 'Codice di verifica')).toBeVisible();
  await controlla('accesso, codice');
  await page.getByRole('button', { name: /Usa un codice di recupero$/ }).click();
  await expect(titolo(page, 'Codice di recupero')).toBeVisible();
  await controlla('accesso, recupero');

  await page.goto(`/attiva#${token}`);
  await expect(titolo(page, 'Attiva il tuo account')).toBeVisible();
  await controlla('attivazione, password');
  const password = nuovaPassword();
  await page.getByLabel('Nuova password', { exact: true }).fill(password);
  await page.getByLabel('Ripeti la password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Continua' }).click();
  await page.getByRole('button', { name: /Mostra la chiave da scrivere a mano/ }).click();
  await controlla('attivazione, app');
}

async function giroImpostazioni(page: Page, controlla: Parameters<Giro>[0]): Promise<void> {
  for (const parte of ['account', 'sicurezza', 'sessioni', 'registro']) {
    await page.goto(`/impostazioni?parte=${parte}`);
    await expect(titolo(page, 'Impostazioni')).toBeVisible();
    if (parte === 'sessioni') {
      await expect(page.getByText('Questa sessione', { exact: true })).toBeVisible();
    }
    await controlla(`impostazioni, ${parte}`);
    if (parte === 'sicurezza') {
      await page.getByRole('button', { name: 'Collega di nuovo l’app' }).click();
      await controlla('impostazioni, conferma del secondo fattore');
    }
  }
}

for (const [schema, tema] of [
  ['light', 'chiaro'],
  ['dark', 'scuro'],
] as const) {
  test.describe(`tema ${tema}`, () => {
    test.use({ colorScheme: schema });

    test('Q1: axe su accesso, attivazione, elenco e impostazioni', async ({
      page,
      operatori,
      operatoreDiProcesso,
    }, info) => {
      const problemi: Record<string, string[]> = {};
      const controlla = async (nome: string) => {
        const v = await violazioniAxe(page);
        if (v.length > 0) problemi[nome] = v;
      };
      const invitato = await operatori.invita();
      await giroAccesso(page, invitato.email, invitato.token, controlla);
      await expect(page.locator('html')).toHaveAttribute('data-tema', tema);
      await entra(page, operatori, operatoreDiProcesso);
      await aspettaIlCalcolo(page);
      const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
      await clienti.dopo(() => page.reload());
      await controlla('elenco');
      await clienti.apriFiltri();
      await controlla('elenco, filtri');
      await clienti.chiudiFiltri();
      await giroImpostazioni(page, controlla);
      expect(problemi).toEqual({});
    });
  });
}

test('Telefono: controlli da 48 px e nessuno scorrimento orizzontale', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  test.skip(!info.project.name.endsWith('mobile'), 'Vale solo per il telefono');
  const problemi: Record<string, string[]> = {};
  const controlla = async (nome: string) => {
    await senzaScorrimentoOrizzontale(page);
    const piccoli = await bersagliPiccoli(page);
    if (piccoli.length > 0) problemi[nome] = piccoli;
  };
  const invitato = await operatori.invita();
  await giroAccesso(page, invitato.email, invitato.token, controlla);
  await entra(page, operatori, operatoreDiProcesso);
  await giroImpostazioni(page, controlla);
  expect(problemi).toEqual({});
});

test('Q2: si entra con la sola tastiera', async ({ page, operatori, operatore: o }) => {
  await page.goto('/accedi');
  const email = page.getByLabel('Email', { exact: true });
  await expect(email).toBeVisible();
  for (let i = 0; i < 5 && !(await email.evaluate((e) => e === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(email).toBeFocused();
  await page.keyboard.type(o.email);
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await page.keyboard.type(o.password);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Codice a 6 cifre', { exact: true })).toBeFocused();
  await page.keyboard.type(await operatori.codice(o));
  await page.keyboard.press('Enter');
  await expect(titolo(page, 'Clienti')).toBeVisible();
});
