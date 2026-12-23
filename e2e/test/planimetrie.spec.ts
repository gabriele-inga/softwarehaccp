/**
 * E2E (F-226): planimetrie dei locali della "Trattoria da Esempio". La cucina dei dati demo ha
 * attrezzature, un punto, una nota e quattro frecce di flusso sulla planimetria della sede; la
 * pagina sta nello schermo dello smartphone. Solo sul desktop (i due progetti girano in
 * parallelo sugli stessi dati) si disegna la planimetria della sala con i tocchi e la si
 * ritrova nella modalità ispezione.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Planimetrie: pianta con flussi, disegno con i tocchi e modalità ispezione', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Planimetrie e flussi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Planimetrie e flussi' })).toBeVisible();
  const cucina = page.getByRole('img', { name: 'Pianta di Cucina' });
  await expect(cucina).toBeVisible();
  await expect(cucina.getByTestId('marcatore-planimetria')).toHaveCount(5);
  await expect(cucina.getByTestId('freccia-flusso')).toHaveCount(4);
  await expect(
    page.getByText('Materie prime: Dal ricevimento ai frigoriferi').first(),
  ).toBeVisible();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  if (info.project.name !== 'desktop') return;

  // Sala: una nota e una freccia dei rifiuti disegnate con i tocchi, poi salvate.
  await page.getByLabel('Locale', { exact: true }).selectOption({ label: 'Sala' });
  await expect(page.getByRole('heading', { name: 'Sala' })).toBeVisible();
  await page.getByLabel('Cosa aggiungere').selectOption('nota');
  const nota = `Uscita di sicurezza ${String(info.retry + 1)}`;
  await page.getByLabel('Testo della nota').fill(nota);
  await page.getByRole('button', { name: 'Posiziona sulla pianta' }).click();
  const pianta = page.getByRole('img', { name: 'Pianta di Sala: tocca per posizionare' });
  await pianta.click({ position: { x: 40, y: 40 } });
  const voceNota = new RegExp(`\\d+\\. ${nota}`);
  await expect(page.getByText(voceNota).first()).toBeVisible();
  await page.getByLabel('Tipo di flusso').selectOption('rifiuti');
  await page.getByRole('button', { name: 'Disegna la freccia' }).click();
  await pianta.click({ position: { x: 60, y: 120 } });
  await pianta.click({ position: { x: 200, y: 120 } });
  await page.getByRole('button', { name: 'Fine della freccia' }).click();
  await page.getByRole('button', { name: 'Salva la planimetria' }).click();
  await expect(page.getByText('Planimetria salvata.')).toBeVisible();

  // Modalità ispezione: le planimetrie dei locali con la legenda.
  // Su telefono l’ispezione non è nella barra in alto: si passa dal menu (su desktop è uguale).
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Mostra i registri a un ispettore' }).first().click();
  const sezione = page.getByRole('region', { name: 'Planimetrie e flussi' });
  await expect(sezione).toBeVisible();
  await expect(sezione.getByRole('img', { name: 'Pianta di Cucina' })).toBeVisible();
  await expect(sezione.getByRole('img', { name: 'Pianta di Sala' })).toBeVisible();
  await expect(sezione.getByText(voceNota).first()).toBeVisible();
});
