/** Funzione 1, attivazione da collegamento monouso (piano delle prove, A1–A3). */
import type { Page } from '@playwright/test';
import { codiceIn } from '../../apps/crm/src/server/totp.js';
import {
  alloAccesso,
  codiceSbagliato,
  entra,
  FRASI,
  salvaCodiciRecupero,
  scriviCodice,
  scriviPassword,
  tentaAccesso,
  titolo,
} from './aiuti.js';
import { expect, test } from './fixture.js';
import { nuovaPassword, nuovoToken } from './operatori.js';

/** Apre il collegamento come se fosse in una scheda nuova. */
async function apri(page: Page, token: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`/attiva#${token}`);
}

async function scegliPassword(page: Page, password: string, ripeti = password): Promise<void> {
  await page.getByLabel('Nuova password', { exact: true }).fill(password);
  await page.getByLabel('Ripeti la password', { exact: true }).fill(ripeti);
  await page.getByRole('button', { name: 'Continua' }).click();
}

/** Legge la chiave da scrivere a mano, che compare solo dopo un clic. */
async function leggiChiave(page: Page): Promise<string> {
  await expect(titolo(page, 'Collega l’app di autenticazione')).toBeVisible();
  await expect(page.getByRole('img', { name: /^Codice QR/ })).toBeVisible();
  const chiave = page.getByLabel('Chiave da scrivere a mano', { exact: true });
  await expect(chiave).toHaveCount(0);
  await page.getByRole('button', { name: /Mostra la chiave da scrivere a mano/ }).click();
  return ((await chiave.textContent()) ?? '').replace(/\s/g, '');
}

async function confermaApp(page: Page, codice: string): Promise<void> {
  await page.getByLabel('Codice a 6 cifre che vedi nell’app').fill(codice);
  await page.getByRole('button', { name: 'Continua' }).click();
}

test('A1: dal collegamento all’elenco, con password di 15 caratteri, QR e codici di recupero', async ({
  page,
  operatori,
}) => {
  const o = await operatori.invita();
  await apri(page, o.token);
  await expect(titolo(page, 'Attiva il tuo account')).toBeVisible();
  await expect(page.getByText(`Ciao ${o.nome}.`)).toBeVisible();
  // Il token sparisce subito dall'indirizzo e dalla cronologia.
  await expect(page).toHaveURL(/\/attiva$/);

  const password = 'verdi colline 7';
  expect(password).toHaveLength(15);
  await scegliPassword(page, password);
  const chiave = await leggiChiave(page);

  // Un codice sbagliato non chiude il passo: si riprova.
  await confermaApp(page, codiceSbagliato(chiave));
  await expect(page.getByText(/^Codice non valido o scaduto\./)).toBeVisible();
  await confermaApp(page, codiceIn(chiave, new Date()));

  await expect(titolo(page, 'Salva i codici di recupero')).toBeVisible();
  // Senza la spunta non si va avanti.
  await expect(page.getByRole('button', { name: 'Vai ad accedere' })).toBeDisabled();
  const [codice = ''] = await salvaCodiciRecupero(page);
  await page.getByRole('link', { name: 'Vai ad accedere' }).click();
  await expect(page.getByText(/^Account pronto\./)).toBeVisible();

  // I codici si vedono una volta sola, nemmeno con «Indietro».
  await page.goBack();
  await expect(titolo(page, FRASI.collegamentoNonValido)).toBeVisible();
  await expect(page.getByText(codice)).toHaveCount(0);

  await page.getByRole('link', { name: 'Vai alla pagina di accesso' }).click();
  await scriviPassword(page, o.email, password);
  expect(await scriviCodice(page, await operatori.codice({ id: o.id, chiave }))).toBe(204);
  await expect(titolo(page, 'Clienti')).toBeVisible();
  await operatori.avviso(o, 'Account del CRM attivato');
});

test('A2: collegamento usato, scaduto, inventato o copiato a metà: stesso rifiuto, senza il perché', async ({
  page,
  operatori,
}) => {
  const usato = await operatori.invita();
  await apri(page, usato.token);
  await scegliPassword(page, nuovaPassword());
  await confermaApp(page, codiceIn(await leggiChiave(page), new Date()));
  await expect(titolo(page, 'Salva i codici di recupero')).toBeVisible();

  const scaduto = await operatori.invita();
  await operatori.scadeIlCollegamento(scaduto.id);

  const testi = new Set<string>();
  for (const token of [usato.token, scaduto.token, nuovoToken(), scaduto.token.slice(0, 20), '']) {
    await apri(page, token);
    await expect(titolo(page, FRASI.collegamentoNonValido)).toBeVisible();
    testi.add(await page.getByRole('main').innerText());
  }
  expect([...testi]).toHaveLength(1);
});

test('A2: un collegamento nuovo incollato nella stessa scheda di quello scaduto si apre', async ({
  page,
  operatori,
}) => {
  const o = await operatori.invita();
  await operatori.scadeIlCollegamento(o.id);
  await apri(page, o.token);
  await expect(titolo(page, FRASI.collegamentoNonValido)).toBeVisible();
  // Come chi incolla il nuovo indirizzo nella barra: cambia solo la parte dopo «#».
  await page.goto(`/attiva#${await operatori.collegamento(o.id, 'attivazione')}`);
  await expect(titolo(page, 'Attiva il tuo account')).toBeVisible();
  await expect(page).toHaveURL(/\/attiva$/);
  // Nemmeno con «Indietro» e «Avanti» un token torna nell'indirizzo.
  await page.goBack();
  await expect(page).toHaveURL(/\/attiva$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/attiva$/);
});

test('A3: 14 caratteri no, password comune no, frase con spazi e accenti sì', async ({
  page,
  operatori,
}) => {
  const o = await operatori.invita();
  await apri(page, o.token);
  await scegliPassword(page, 'verdi colline ');
  await expect(page.getByText('Almeno 15 caratteri: ne manca 1.')).toBeVisible();

  await scegliPassword(page, 'verdi colline 7', 'verdi colline 8');
  await expect(page.getByText('Le due password non sono uguali.')).toBeVisible();

  await scegliPassword(page, 'a'.repeat(20));
  await expect(page.getByText(/^Questa password non va bene/)).toBeVisible();

  const frase = 'Così è più lunga, però la ricordo già';
  await scegliPassword(page, frase);
  const chiave = await leggiChiave(page);
  await confermaApp(page, codiceIn(chiave, new Date()));
  const codiciRecupero = await salvaCodiciRecupero(page);
  await entra(page, operatori, { ...o, password: frase, chiave, codiciRecupero });
});

test('Password: un’emoji vale un carattere, per la pagina e per il servizio (P-006)', async ({
  page,
  operatori,
}) => {
  await apri(page, (await operatori.invita()).token);
  await scegliPassword(page, 'verdi colline🌿');
  await expect(page.getByText('Almeno 15 caratteri: ne manca 1.')).toBeVisible();
  await scegliPassword(page, 'verdi colline🌿7');
  await expect(titolo(page, 'Collega l’app di autenticazione')).toBeVisible();
});

test('Password azzerata dal server: se ne sceglie una nuova con il codice dell’app di prima', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await apri(page, await operatori.azzeraPassword(o));
  await expect(titolo(page, 'Scegli una nuova password')).toBeVisible();
  const password = nuovaPassword();
  await page.getByLabel('Codice a 6 cifre dell’app').fill(await operatori.codice(o));
  await scegliPassword(page, password);
  await expect(titolo(page, 'Password cambiata')).toBeVisible();
  await page.getByRole('link', { name: 'Vai ad accedere' }).click();
  await alloAccesso(page);

  await operatori.avviso(o, 'Password del CRM cambiata');
  const vecchia = { codice: await operatori.codice(o) };
  expect(await tentaAccesso(page, o.email, o.password, vecchia)).toBe(401);
  await entra(page, operatori, { ...o, password });
});

test('Secondo fattore azzerato dal server: con la password si collega un’altra app', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await apri(page, await operatori.azzeraSecondoFattore(o));
  await expect(titolo(page, 'Collega una nuova app')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(o.password);
  await page.getByRole('button', { name: 'Continua' }).click();
  const chiave = await leggiChiave(page);
  expect(chiave).not.toBe(o.chiave);
  await confermaApp(page, codiceIn(chiave, new Date()));
  const codiciRecupero = await salvaCodiciRecupero(page);

  await operatori.avviso(o, 'Secondo fattore del CRM cambiato');
  await entra(page, operatori, { ...o, chiave, codiciRecupero });
});
