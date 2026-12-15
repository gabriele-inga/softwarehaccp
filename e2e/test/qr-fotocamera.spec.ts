/**
 * E2E (F-170) da smartphone: il QR sul frigorifero (`/qr/<token>`) aperto con la fotocamera del
 * telefono porta, dopo l'accesso, alla compilazione del punto; se c'è un controllo mancato la
 * pagina propone l'inserimento tardivo (F-169) con l'ora in cui doveva essere fatto. Le etichette
 * già stampate (`/q/<token>`) aprono lo stesso punto.
 */
import { mezzanotteDemo } from '@haccp/demo/dati/base';
import { datiDemo, expect, test } from './fixture.js';

test('QR dalla fotocamera: accesso, controllo mancato e inserimento tardivo', async ({
  page,
  dati,
}, info) => {
  test.skip(info.project.name !== 'mobile', 'Flusso da smartphone (progetto mobile 360×740)');
  const demo = datiDemo();
  const punto = 'Congelatore 1';
  // Un controllo di ieri (fuso dell'app): la pagina propone i mancati di oggi e di ieri, quindi
  // subito dopo mezzanotte non si va oltre la mezzanotte di ieri (F-257).
  const istante = Math.max(Date.now() - 27 * 3_600_000, mezzanotteDemo(-1).getTime());
  const inizio = new Date(Math.floor(istante / 60_000) * 60_000);
  const fine = new Date(inizio.getTime() + 2 * 3_600_000);
  const controlloId = await dati.controlloMancato(punto, demo.tenantId, inizio, fine);
  const token = await dati.qrToken(punto, demo.tenantId);

  // Indirizzo del QR stampato sull'etichetta, aperto senza sessione dal browser del telefono.
  await page.goto(`/qr/${token}`);
  await page.waitForURL(/\/accedi/);
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: punto })).toBeVisible();
  await expect(page).toHaveURL(/\/compila\//);

  // Il controllo mancato con l'ora in cui doveva essere fatto (fuso dell'app, Europe/Rome).
  const ora = (d: Date) =>
    new Intl.DateTimeFormat('it-IT', {
      timeZone: 'Europe/Rome',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  const giorno = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(inizio);
  const tardivo = page.getByRole('link', {
    name: `Registra in ritardo il controllo del ${giorno}, ${ora(inizio)}–${ora(fine)}`,
  });
  await expect(tardivo).toBeVisible();
  const altezza = (await tardivo.boundingBox())?.height ?? 0;
  expect(altezza).toBeGreaterThanOrEqual(44);
  await tardivo.click();
  await expect(
    page.getByRole('heading', { name: 'Controllo mancato: inserimento tardivo' }),
  ).toBeVisible();
  // ESEMPIO – valore dimostrativo: -20 °C sta nei limiti di esempio della demo (max -18).
  await page.getByRole('button', { name: '2', exact: true }).click();
  await page.getByRole('button', { name: '0', exact: true }).click();
  await page.getByRole('button', { name: 'Cambia segno' }).click();
  await page.getByLabel('Motivo del ritardo (obbligatorio)').fill('Etichetta letta a fine turno');
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText('Registrazione salvata: nei limiti.')).toBeVisible();

  const r = await dati.riga<{ tardiva: boolean; eseguita: string; stato: string }>(
    `select r.tardiva, r.eseguita_il::text as eseguita, c.stato
     from controllo_atteso c join registrazione r on r.id = c.registrazione_id
     where c.id = '${controlloId}'`,
  );
  expect(r).toMatchObject({ tardiva: true, stato: 'eseguito' });
  expect(new Date(r?.eseguita ?? '').getTime()).toBe(inizio.getTime());

  // Le etichette già stampate (`/q/<token>`) aprono lo stesso punto, senza più il mancato.
  await page.goto(`/q/${token}`);
  await expect(page.getByRole('heading', { level: 1, name: punto })).toBeVisible();
  await expect(page).toHaveURL(/\/compila\//);
  // Il controllo creato qui non è più proposto (quello di oggi dei dati demo può esserlo, se la sua
  // finestra è già finita).
  await expect(tardivo).toHaveCount(0);

  // Un codice che non è di un punto accessibile non apre nulla.
  await page.goto(`/qr/${'x'.repeat(32)}`);
  await expect(page.getByText(/non corrisponde a un punto che puoi compilare/)).toBeVisible();
});
