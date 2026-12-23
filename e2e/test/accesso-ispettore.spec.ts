/**
 * E2E (F-172): il Responsabile HACCP genera dalla modalità ispezione il link con QR per l'organo
 * di controllo; il link si apre senza account (contesto nuovo, anche a misura di smartphone) in
 * sola lettura con le sole sezioni scelte (anche le pulizie di F-173), scarica un file con il token; revocato non si apre
 * più. Un link per volta per sede: il desktop usa la sede demo, il mobile un'azienda tutta sua.
 */
import type { Browser, Page } from '@playwright/test';
import { datiDemo, expect, test } from './fixture.js';

async function accedi(page: Page, email: string, password: string) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** Apre il link in un contesto senza cookie né sessione. */
async function apriSenzaAccount(browser: Browser, url: string, mobile: boolean) {
  const contesto = await browser.newContext(
    mobile ? { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true } : {},
  );
  await contesto.addInitScript(() => {
    localStorage.setItem('haccp.cookie.visto', '1');
  });
  const pagina = await contesto.newPage();
  await pagina.goto(url);
  return { contesto, pagina };
}

test('Link per l’organo di controllo: generazione, vista senza account, revoca', async ({
  page,
  browser,
  dati,
}, info) => {
  // Tre contesti del browser in sequenza: sotto carico i 30 s predefiniti non bastano.
  test.setTimeout(120_000);
  const desktop = info.project.name === 'desktop';
  if (desktop) {
    await accedi(page, 'giulia@esempio.it', datiDemo().password);
  } else {
    const responsabile = await dati.utente('Giulia');
    await dati.azienda([{ utente: responsabile, ruolo: 'responsabile_haccp' }]);
    await accedi(page, responsabile.email, responsabile.password);
  }

  // Su telefono l’ispezione non è nella barra in alto: si passa dal menu (su desktop è uguale).
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Mostra i registri a un ispettore' }).first().click();
  await page.getByText('Link per l’organo di controllo (QR)').click();
  // Selezione minima proposta: niente dati personali.
  await expect(page.getByRole('checkbox', { name: /Impresa, titolare e SCIA/ })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: /Registri del periodo/ })).toBeChecked();
  // F-173: le pulizie riportano i nomi degli addetti ⇒ non proposte, si scelgono a mano.
  await expect(page.getByRole('checkbox', { name: /Pulizie e sanificazioni/ })).not.toBeChecked();
  await page.getByRole('checkbox', { name: /Pulizie e sanificazioni/ }).check();
  await page.getByRole('checkbox', { name: /Documenti validi/ }).check();
  await page.getByRole('checkbox', { name: /Pacchetto PDF/ }).check();
  await page.getByRole('button', { name: /Genera/ }).click();
  await expect(page.getByText(/Link generato/)).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'QR del link per l’organo di controllo' }),
  ).toBeVisible();
  const url = await page.getByTestId('link-ispettore').inputValue();
  expect(url).toMatch(/\/ispettore#[A-Za-z0-9_-]{43}$/);
  await expect(page.getByTestId('link-attivo')).toContainText('Link attivo fino al');

  // Senza account: vista in sola lettura, solo le sezioni scelte, su desktop e smartphone.
  for (const mobile of [false, true]) {
    const { contesto, pagina } = await apriSenzaAccount(browser, url, mobile);
    await expect(
      pagina.getByRole('heading', { level: 1, name: 'Consultazione in sola lettura' }),
    ).toBeVisible();
    await expect(pagina.getByText(/Vista in sola lettura messa a disposizione/)).toBeVisible();
    await expect(pagina.getByRole('heading', { name: 'Registri del periodo' })).toBeVisible();
    await expect(pagina.getByRole('heading', { name: 'Documenti validi' })).toBeVisible();
    await expect(pagina.getByRole('heading', { name: 'Pulizie e sanificazioni' })).toBeVisible();
    await expect(pagina.getByRole('heading', { name: 'Impresa e sede' })).toHaveCount(0);
    await expect(
      pagina.getByRole('heading', { name: 'Pacchetto PDF per l’ispezione' }),
    ).toBeVisible();
    // Gli E2E girano senza worker: il pacchetto resta in preparazione.
    await expect(pagina.getByText(/Il pacchetto è in preparazione/)).toBeVisible();
    await expect(pagina.getByRole('button', { name: 'Accedi' })).toHaveCount(0);
    expect(await pagina.locator('body').innerText()).not.toMatch(/garantit|certificat|a norma/i);
    if (desktop && !mobile) {
      // Un documento della sede si apre nel visualizzatore con il token, senza sessione
      // (F-237); si scarica solo con "Scarica".
      const scaricati: string[] = [];
      pagina.on('download', (d) => scaricati.push(d.suggestedFilename()));
      const risposta = pagina.waitForResponse((r) => r.url().includes('/api/v1/ispettore/file/'));
      await pagina
        .getByRole('button', { name: /^Apri / })
        .first()
        .click();
      expect((await risposta).status()).toBe(200);
      const finestra = pagina.getByRole('dialog');
      await expect(finestra).toBeVisible();
      await expect(finestra.getByRole('button', { name: 'Scarica' })).toBeEnabled();
      expect(scaricati).toEqual([]);
      const download = pagina.waitForEvent('download');
      await finestra.getByRole('button', { name: 'Scarica' }).click();
      expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
      await finestra.getByRole('button', { name: 'Chiudi' }).click();
      await expect(finestra).toHaveCount(0);
    }
    if (mobile) {
      const larghezza = await pagina.evaluate(() => document.documentElement.scrollWidth);
      expect(larghezza).toBeLessThanOrEqual(360);
    }
    await contesto.close();
  }

  // Revoca: il link non si apre più.
  await page.getByRole('button', { name: 'Revoca il link' }).click();
  await expect(page.getByText('Link revocato: non si apre più.')).toBeVisible();
  const { contesto, pagina } = await apriSenzaAccount(browser, url, !desktop);
  await expect(pagina.getByText(/Link non valido, scaduto o revocato/)).toBeVisible();
  await contesto.close();
});
