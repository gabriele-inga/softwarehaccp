/** Funzione 7, password, secondo fattore e codici di recupero (piano delle prove, R4, R5). */
import type { Page } from '@playwright/test';
import {
  alloAccesso,
  codiceSbagliato,
  entra,
  FRASI,
  modulo,
  salvaCodiciRecupero,
  tentaAccesso,
} from './aiuti.js';
import { codiceIn } from '../../apps/crm/src/server/totp.js';
import { expect, test } from './fixture.js';
import { nuovaPassword } from './operatori.js';

const SICUREZZA = '/impostazioni?parte=sicurezza';

async function cambiaPassword(
  page: Page,
  dati: { attuale: string; nuova: string; ripeti?: string; codice: string },
): Promise<void> {
  const m = modulo(page, 'Cambia password');
  await m.getByLabel('Password di adesso', { exact: true }).fill(dati.attuale);
  await m.getByLabel('Nuova password', { exact: true }).fill(dati.nuova);
  await m.getByLabel('Ripeti la nuova password', { exact: true }).fill(dati.ripeti ?? dati.nuova);
  await m.getByLabel('Codice a 6 cifre dell’app', { exact: true }).fill(dati.codice);
  await m.getByRole('button', { name: 'Cambia password' }).click();
}

test('R4: il cambio password chiede quella attuale, chiude le altre sessioni, la vecchia non vale più', async ({
  page,
  browser,
  controllo,
  operatori,
  operatore: o,
}) => {
  const altro = await browser.newContext();
  controllo.segui(altro);
  const altraPagina = await altro.newPage();
  await entra(altraPagina, operatori, o);
  await entra(page, operatori, o, SICUREZZA);
  const nuova = nuovaPassword();

  await cambiaPassword(page, { attuale: o.password, nuova: 'verdi colline ', codice: '123456' });
  await expect(page.getByText('Almeno 15 caratteri: ne manca 1.')).toBeVisible();
  await cambiaPassword(page, { attuale: o.password, nuova: o.password, codice: '123456' });
  await expect(page.getByText(/^La nuova password deve essere diversa/)).toBeVisible();

  await cambiaPassword(page, {
    attuale: nuovaPassword(),
    nuova,
    codice: await operatori.codice(o),
  });
  await expect(page.getByText(FRASI.confermaErrata)).toBeVisible();
  expect((await operatori.sessioni(o.id)).filter((s) => s.chiusa)).toHaveLength(0);

  await cambiaPassword(page, { attuale: o.password, nuova, codice: await operatori.codice(o) });
  await expect(page.getByText(/^Password cambiata\./)).toBeVisible();
  // Niente password lasciate nei campi.
  await expect(page.getByLabel('Password di adesso', { exact: true })).toHaveValue('');
  expect((await operatori.sessioni(o.id)).map((s) => s.motivo)).toEqual([
    'credenziali_cambiate',
    null,
  ]);
  await operatori.avviso(o, 'Password del CRM cambiata');

  const conVecchia = { codice: await operatori.codice(o) };
  expect(await tentaAccesso(altraPagina, o.email, o.password, conVecchia)).toBe(401);
  await entra(altraPagina, operatori, { ...o, password: nuova });
  await altro.close();
});

test('R5: rifare il secondo fattore: la vecchia app e i vecchi codici non valgono più', async ({
  page,
  browser,
  controllo,
  operatori,
  operatore: o,
}) => {
  await entra(page, operatori, o, SICUREZZA);
  await page.getByRole('button', { name: 'Collega di nuovo l’app' }).click();
  const m = modulo(page, 'Annulla');
  await m.getByLabel('Password', { exact: true }).fill(o.password);
  await m.getByLabel('Codice a 6 cifre di adesso').fill(await operatori.codice(o));
  const risposta = page.waitForResponse('**/api/profilo/secondo-fattore/prepara');
  await m.getByRole('button', { name: 'Continua' }).click();
  const { chiave } = (await (await risposta).json()) as { chiave: string };

  await expect(page.getByRole('img', { name: /^Codice QR/ })).toBeVisible();
  // Qui la chiave da scrivere a mano non si mostra: c'è solo in attivazione.
  await expect(page.getByRole('button', { name: /chiave/ })).toHaveCount(0);
  const nuovaApp = page.getByLabel('Codice a 6 cifre della nuova app');
  await nuovaApp.fill(codiceSbagliato(chiave));
  await page.getByRole('button', { name: 'Conferma la nuova app' }).click();
  await expect(page.getByText(/^Codice non valido o scaduto\./)).toBeVisible();
  await nuovaApp.fill(codiceIn(chiave, new Date()));
  await page.getByRole('button', { name: 'Conferma la nuova app' }).click();
  await expect(page.getByText(/^Nuova app collegata\./)).toBeVisible();
  const codiciRecupero = await salvaCodiciRecupero(page);
  await page.getByRole('button', { name: 'Ho finito' }).click();
  await expect(page.getByRole('list', { name: 'Codici di recupero' })).toHaveCount(0);
  await operatori.avviso(o, 'Secondo fattore del CRM cambiato');

  const altro = await browser.newContext();
  controllo.segui(altro);
  const altraPagina = await altro.newPage();
  const vecchiaApp = { codice: await operatori.codice(o) };
  expect(await tentaAccesso(altraPagina, o.email, o.password, vecchiaApp)).toBe(401);
  const vecchioCodice = { codiceRecupero: o.codiciRecupero[0] ?? '' };
  expect(await tentaAccesso(altraPagina, o.email, o.password, vecchioCodice)).toBe(401);
  await entra(altraPagina, operatori, { ...o, chiave, codiciRecupero });
  await altro.close();
});

test('R5: senza la vecchia app si comincia con un codice di recupero, e arriva l’avviso', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await entra(page, operatori, o, SICUREZZA);
  await page.getByRole('button', { name: 'Collega di nuovo l’app' }).click();
  await page.getByRole('button', { name: /Usa un codice di recupero$/ }).click();
  const m = modulo(page, 'Annulla');
  await m.getByLabel('Password', { exact: true }).fill(o.password);
  await m.getByLabel('Codice di recupero', { exact: true }).fill(o.codiciRecupero[0] ?? '');
  await m.getByRole('button', { name: 'Continua' }).click();
  await expect(page.getByRole('img', { name: /^Codice QR/ })).toBeVisible();
  await operatori.avviso(o, 'Usato un codice di recupero del CRM');

  // Se ci si ferma qui resta valida la vecchia app.
  await page.getByRole('button', { name: 'Annulla' }).click();
  await entra(page, operatori, o);
});

test('R5: rigenerati i codici di recupero, i vecchi non valgono più e i nuovi sì', async ({
  page,
  browser,
  controllo,
  operatori,
  operatore: o,
}) => {
  const altro = await browser.newContext();
  controllo.segui(altro);
  await entra(await altro.newPage(), operatori, o);
  await entra(page, operatori, o, '/impostazioni?parte=sessioni');
  const sessioni = page.getByRole('list', { name: 'Sessioni attive' }).getByRole('listitem');
  await expect(sessioni).toHaveCount(2);
  await page.getByRole('button', { name: 'Password e secondo fattore', exact: true }).click();
  await page.getByRole('button', { name: 'Crea nuovi codici' }).click();
  const m = modulo(page, 'Crea i nuovi codici');
  await m.getByLabel('Password', { exact: true }).fill(o.password);
  await m.getByLabel('Codice a 6 cifre dell’app').fill(await operatori.codice(o));
  await m.getByRole('button', { name: 'Crea i nuovi codici' }).click();
  const nuovi = await salvaCodiciRecupero(page);
  expect(nuovi.filter((c) => o.codiciRecupero.includes(c))).toEqual([]);
  await operatori.avviso(o, 'Codici di recupero del CRM rigenerati');
  // Le altre sessioni sono state chiuse e l'elenco, già visto poco fa, lo sa (P-005).
  await page.getByRole('button', { name: 'Sessioni attive', exact: true }).click();
  await expect(sessioni).toHaveCount(1);
  await altro.close();

  const vecchio = { codiceRecupero: o.codiciRecupero[0] ?? '' };
  expect(await tentaAccesso(page, o.email, o.password, vecchio)).toBe(401);
  const nuovo = { codiceRecupero: nuovi[0] ?? '' };
  expect(await tentaAccesso(page, o.email, o.password, nuovo)).toBe(204);
});

test('Alla quinta conferma sbagliata si torna all’accesso', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await entra(page, operatori, o, SICUREZZA);
  for (let i = 1; i <= 5; i++) {
    const risposta = page.waitForResponse('**/api/profilo/password');
    await cambiaPassword(page, {
      attuale: nuovaPassword(),
      nuova: nuovaPassword(),
      codice: '000000',
    });
    expect((await risposta).status()).toBe(403);
    if (i < 5) {
      // La pagina svuota i campi dopo ogni rifiuto: prima di riscrivere si aspetta.
      await expect(page.getByLabel('Password di adesso', { exact: true })).toHaveValue('');
      await expect(page.getByText(FRASI.confermaErrata)).toBeVisible();
    }
  }
  await alloAccesso(page);
  await expect(page.getByText(FRASI.scaduta)).toBeVisible();
  expect((await operatori.sessioni(o.id)).map((s) => s.motivo)).toEqual(['conferme_fallite']);
});
