/**
 * E2E (F-169, UF-05): un controllo mancato si registra in ritardo da "Oggi", con l'ora in cui è
 * stato fatto e (oltre la soglia della sede) il motivo; resta marcato come inserimento tardivo.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Controllo mancato: inserimento tardivo con motivo', async ({ page, dati }, info) => {
  const demo = datiDemo();
  // Un punto per progetto: i due progetti girano sugli stessi dati demo.
  const punto = info.project.name === 'mobile' ? 'Cella verdure' : 'Frigo latticini';
  // Da 5 a 3 ore fa: oltre la soglia della sede demo (2 ore) e, a qualunque ora giri la prova e
  // anche se intanto passa la mezzanotte, mai prima di ieri: «Oggi» mostra i mancati fino a lì.
  const inizio = new Date(Math.floor((Date.now() - 5 * 3_600_000) / 60_000) * 60_000);
  // Mai all'ora in punto: potrebbe coincidere con l'inizio di un turno dei dati demo.
  if (inizio.getUTCMinutes() === 0) inizio.setUTCMinutes(1);
  const fine = new Date(inizio.getTime() + 2 * 3_600_000);
  const controlloId = await dati.controlloMancato(punto, demo.tenantId, inizio, fine);

  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  const mancati = page.getByRole('region', { name: 'Mancati' });
  // Solo il controllo creato qui: dopo la fine della sua finestra anche il controllo di oggi dei
  // dati demo risulta mancato, con lo stesso nome del link. La riga mostra data e ora d'inizio.
  const quando = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(inizio)
    .replace(',', '');
  await mancati
    .getByRole('link', { name: `Registra in ritardo ${punto}` })
    .filter({ hasText: quando })
    .click();

  await expect(page.getByRole('heading', { level: 1, name: punto })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Controllo mancato: inserimento tardivo' }),
  ).toBeVisible();
  await page.getByRole('button', { name: '3', exact: true }).click();
  await page
    .getByLabel('Motivo del ritardo (obbligatorio)')
    .fill('Registro dimenticato a fine turno');
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText('Registrazione salvata: nei limiti.')).toBeVisible();

  const r = await dati.riga<{ tardiva: boolean; motivo: string; eseguita: string; stato: string }>(
    `select r.tardiva, r.motivo_ritardo as motivo, r.eseguita_il::text as eseguita, c.stato
     from controllo_atteso c join registrazione r on r.id = c.registrazione_id
     where c.id = '${controlloId}'`,
  );
  expect(r).toMatchObject({
    tardiva: true,
    motivo: 'Registro dimenticato a fine turno',
    stato: 'eseguito',
  });
  expect(new Date(r?.eseguita ?? '').getTime()).toBe(inizio.getTime());

  // Nello storico la registrazione risulta come inserimento tardivo.
  await page.getByRole('link', { name: 'Vedi la registrazione' }).click();
  await expect(page.getByText('Inserimento tardivo').first()).toBeVisible();
  await expect(page.getByText('Registro dimenticato a fine turno')).toBeVisible();
});
