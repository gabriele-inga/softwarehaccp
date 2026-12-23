/**
 * E2E (F-229): la Responsabile apre dal cruscotto la preparazione al controllo della sede demo:
 * voci della checklist con stati neutri e motivo, link alla pagina su cui agire, nessuna
 * dicitura di conformità; tra la preparazione e l'ispezione si passa dal menu (F-270: niente
 * collegamenti doppi nel contenuto).
 */
import { datiDemo, expect, test } from './fixture.js';

const STATI = ['Dati presenti', 'Da guardare', 'Da verificare a mano', 'Non visibile'];

test('Preparazione al controllo: voci dai dati, link e stati neutri', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Cruscotto' })).toBeVisible();

  await page
    .getByRole('main')
    .getByRole('link', { name: /Preparazione al controllo/ })
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preparazione al controllo' }),
  ).toBeVisible();
  await expect(page.getByText(/Non è una valutazione di conformità/)).toBeVisible();

  // Le voci della checklist, nell'ordine, ognuna con uno stato neutro.
  const voci = page.locator('li[data-voce]');
  await expect(voci).toHaveCount(27);
  await expect(voci.first().getByRole('heading')).toHaveText('Piano HACCP aggiornato');
  for (const titolo of [
    'Registro temperature aggiornato, se previsto',
    'Piano pulizia aggiornato',
    'Personale formato',
    'Non conformità registrate',
    'Documentazione aggiornata',
  ])
    await expect(page.getByRole('heading', { name: titolo })).toBeVisible();
  // F-270: lo stato sta accanto al titolo; «Dati presenti» è solo per chi ascolta la pagina.
  for (const v of await voci.all()) {
    const stato = await v.getByRole('heading').locator('+ *').textContent();
    expect(STATI).toContain(stato?.trim());
  }
  // Dai dati demo: almeno una NC aperta ⇒ "Da guardare" con il motivo.
  const nc = page.locator('li[data-voce="nc_registrate"]');
  await expect(nc).toHaveAttribute('data-stato', 'da_guardare');
  await expect(nc.getByText(/non conformità ancora apert/)).toBeVisible();
  // Strumenti di misura (F-221): la demo ha una sonda in scadenza e un termometro fuori
  // tolleranza ⇒ "Da guardare" (lo spec degli strumenti aggiunge solo una sonda entro tolleranza).
  const strumenti = page.locator('li[data-voce="strumenti_misura"]');
  await expect(strumenti).toHaveAttribute('data-stato', 'da_guardare');
  await expect(
    strumenti.getByText(/Strumenti fuori tolleranza all’ultima verifica: 1/),
  ).toBeVisible();
  // Riesame del piano (F-228): nella demo il prossimo è nel preavviso ⇒ "Da guardare". Lo spec
  // del riesame (desktop, in parallelo sugli stessi dati) può averne appena firmato uno nuovo:
  // allora il prossimo è tra un anno e la voce non è più da guardare.
  const riesame = page.locator('li[data-voce="riesame_piano"]');
  await expect(riesame).toHaveAttribute('data-stato', /^(da_guardare|dati_presenti|a_mano)$/);
  if ((await riesame.getAttribute('data-stato')) === 'da_guardare')
    await expect(riesame.getByText(/Il riesame periodico di 1 piano è in scadenza/)).toBeVisible();
  await expect(
    riesame.getByRole('link', { name: 'Apri: Riesame periodico del piano HACCP' }),
  ).toBeVisible();
  // Mai diciture di conformità come stato.
  const testo = await page.locator('main').innerText();
  expect(testo).not.toMatch(/\bconforme\b|\ba norma\b|superat|certificat|garantit/i);

  // Il link della voce porta alla pagina su cui agire.
  await nc.getByRole('link', { name: 'Apri: Non conformità registrate' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Non conformità' })).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preparazione al controllo' }),
  ).toBeVisible();

  // Il link degli strumenti apre la pagina degli strumenti di misura.
  await strumenti
    .getByRole('link', { name: 'Apri: Strumenti di misura verificati secondo necessità' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Strumenti di misura' })).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preparazione al controllo' }),
  ).toBeVisible();

  // L'ispezione è una voce del menu: nel contenuto non ci sono collegamenti che la ripetono.
  await expect(
    page.getByRole('main').getByRole('link', { name: /modalità ispezione/ }),
  ).toHaveCount(0);
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Mostra i registri a un ispettore' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ispezione in corso' })).toBeVisible();
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Preparazione al controllo', exact: true }).first().click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preparazione al controllo' }),
  ).toBeVisible();

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
