/**
 * E2E (F-087): flussi principali di docs/03 da capo a fondo. UF-03 dal QR (come dalla fotocamera
 * del telefono) con un valore fuori limite ⇒ NC automatica ⇒ UF-04 presa in carico, verifica di
 * efficacia e chiusura con la firma elettronica della Responsabile.
 * Gli altri flussi hanno il loro E2E: UF-05 `tardivo.spec.ts`, UF-06 `documenti.spec.ts`,
 * UF-09 `clienti.spec.ts`; tutti girano su desktop e su mobile (360×740).
 */
import type { Page } from '@playwright/test';
import { datiDemo, expect, test } from './fixture.js';

async function accedi(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Accedi' }).click();
}

test('UF-03 → UF-04: dal QR fuori limite alla NC chiusa con la firma', async ({ page, dati }) => {
  const demo = datiDemo();
  const token = await dati.qrToken('Frigo carni', demo.tenantId);

  // UF-03: il QR apre il punto; senza sessione si passa dall'accesso e si torna al form.
  await page.goto(`/qr/${token}`);
  await page.waitForURL(/\/accedi/);
  await accedi(page, 'ahmed@esempio.it', demo.password);
  await expect(page.getByRole('heading', { level: 1, name: 'Frigo carni' })).toBeVisible();
  // ESEMPIO – da definire dal consulente HACCP: 9 °C è fuori dai limiti di esempio della demo.
  await page.getByRole('button', { name: '9', exact: true }).click();
  await expect(page.getByText(/Fuori limite/).first()).toBeVisible();
  const azione = page.getByRole('group', {
    name: 'Che cosa hai fatto per sistemare? (obbligatorio)',
  });
  await expect(azione.getByText(/Verrà aperta una non conformità/)).toBeVisible();
  await azione.getByLabel('Prodotto spostato in altro frigorifero').check();
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText('È stata aperta una non conformità.')).toBeVisible();
  await page.getByRole('link', { name: 'Vedi la non conformità' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^NC-\d{4}-\d{4}$/ })).toBeVisible();
  const urlNc = page.url();
  const ncId = urlNc.split('/').pop() ?? '';

  // UF-04: la Responsabile la porta fino alla chiusura con la firma.
  await page.context().clearCookies();
  await page.goto('/accedi');
  await accedi(page, 'giulia@esempio.it', demo.password);
  await page.waitForURL(/\/t\//);
  await page.goto(urlNc);
  await expect(page.getByText('Frigo carni: valore fuori limite')).toBeVisible();
  await page.getByRole('button', { name: 'Prendi in trattamento' }).click();
  await page.getByRole('button', { name: 'Assegna a me' }).click();
  await page.getByLabel('Causa').fill('Porta del frigo rimasta aperta (esempio)');
  await page.getByLabel('Azione correttiva').fill('Chiusura della porta verificata a ogni turno');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(page.getByText('Modifiche salvate.')).toBeVisible();
  await page.getByRole('button', { name: 'Manda in verifica' }).click();
  const verifica = page.getByRole('region', { name: 'Verifica di efficacia' });
  await verifica.getByLabel('Efficace', { exact: true }).check();
  await verifica.getByRole('button', { name: 'Registra la verifica' }).click();
  await page.getByRole('button', { name: 'Chiudi la non conformità' }).click();
  await page.getByLabel(/Confermo di aver verificato/).check();
  await page.getByLabel('La tua password').fill(demo.password);
  await page.getByRole('button', { name: 'Firma', exact: true }).click();
  await expect(page.getByText('Chiusa', { exact: true }).first()).toBeVisible();

  // Nel database: NC chiusa con la firma, collegata alla registrazione fuori limite di Ahmed.
  const r = await dati.riga<{ stato: string; firmata: boolean; esito: string; autore: string }>(
    `select n.stato, n.firma_chiusura_id is not null as firmata, r.esito, u.email as autore
     from non_conformita n join registrazione r on r.id = n.registrazione_id
     join utente u on u.id = r.eseguita_da where n.id = '${ncId}'`,
  );
  expect(r).toEqual({
    stato: 'chiusa',
    firmata: true,
    esito: 'non_conforme',
    autore: 'ahmed@esempio.it',
  });
});
