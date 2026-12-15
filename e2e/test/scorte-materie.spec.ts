/** E2E (F-241): durata delle materie prime e scorta minima della sede con l'elenco "sotto scorta". */
import { datiDemo, expect, test } from './fixture.js';

test('Materie prime: durata e scorta minima della sede', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  // Una materia diversa per progetto: desktop e mobile condividono il database.
  const materia = info.project.name === 'mobile' ? 'Olio extravergine (demo)' : 'Pomodori (demo)';

  // Durata: dati demo sulla mozzarella; si imposta e si toglie su un'altra materia.
  await page.goto(`/t/${demo.tenantId}/impostazioni/materie-prime`);
  await expect(page.getByRole('heading', { level: 1, name: 'Materie prime' })).toBeVisible();
  const mozzarella = page.getByRole('listitem').filter({ hasText: 'Mozzarella (demo)' });
  await expect(mozzarella.getByText(/durata 7 giorni/)).toBeVisible();
  const riga = page.getByRole('listitem').filter({ hasText: materia });
  await page.getByRole('button', { name: `Modifica la durata di ${materia}` }).click();
  // ESEMPIO – valore dimostrativo: la durata la decide l'azienda.
  await page.getByLabel(`Durata in giorni di ${materia}`).fill('3');
  await page.getByRole('button', { name: 'Salva la durata' }).click();
  await expect(riga.getByText(/durata 3 giorni/)).toBeVisible();
  await page.getByRole('button', { name: `Modifica la durata di ${materia}` }).click();
  await page.getByLabel(`Durata in giorni di ${materia}`).fill('');
  await page.getByRole('button', { name: 'Salva la durata' }).click();
  await expect(riga.getByText(/durata 3 giorni/)).toHaveCount(0);

  // Scorta minima: la mozzarella demo è sotto il minimo.
  await page.goto(`/t/${demo.tenantId}/lotti`);
  await expect(page.getByRole('heading', { name: 'Scorta minima' })).toBeVisible();
  const scorte = page.getByRole('list', { name: 'Scorta minima' });
  const voceMozzarella = scorte.getByRole('listitem').filter({ hasText: 'Mozzarella (demo)' });
  await expect(voceMozzarella.getByText('Sotto scorta')).toBeVisible();
  await expect(voceMozzarella.getByText(/minimo 10 kg/)).toBeVisible();

  // Nuovo minimo senza lotti in giacenza: sotto scorta; poi si toglie. F-270: il modulo si apre
  // nel pannello laterale.
  await page.getByRole('button', { name: 'Imposta un minimo' }).click();
  await page.getByRole('combobox', { name: 'Materia prima' }).selectOption({ label: materia });
  // ESEMPIO – valore dimostrativo: il minimo lo decide l'azienda.
  await page.getByLabel('Minimo', { exact: true }).fill('3');
  await page.getByLabel('Unità del minimo (es. kg)').fill('kg');
  await page.getByRole('button', { name: 'Salva il minimo' }).click();
  await expect(page.getByText('Minimo salvato.')).toBeVisible();
  const voce = scorte.getByRole('listitem').filter({ hasText: materia });
  await expect(voce.getByText('Giacenza 0 kg · minimo 3 kg')).toBeVisible();
  await page.getByLabel('Mostra solo le materie sotto scorta').check();
  await expect(voce.getByText('Sotto scorta')).toBeVisible();
  await page.getByRole('button', { name: `Togli il minimo di ${materia}` }).click();
  await expect(voce).toHaveCount(0);
});
