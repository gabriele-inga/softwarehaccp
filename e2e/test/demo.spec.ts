/** E2E (F-136): dati demo caricati una sola volta e accesso con ciascun utente demo. */
import { datiDemo, expect, test } from './fixture.js';

test('i dati demo non si duplicano caricandoli due volte', async ({ dati }) => {
  expect(
    await dati.conta(
      "select count(*)::int as n from tenant where ragione_sociale = 'Trattoria da Esempio S.r.l.'",
    ),
  ).toBe(1);
  expect(
    await dati.conta(
      "select count(*)::int as n from utente where email like '%@esempio.it' and email in ('marco@esempio.it','giulia@esempio.it','rossi@esempio.it','ahmed@esempio.it')",
    ),
  ).toBe(4);
  expect(
    await dati.conta(
      "select count(*)::int as n from locale l join tenant t on t.id = l.tenant_id where t.ragione_sociale = 'Trattoria da Esempio S.r.l.'",
    ),
  ).toBe(4);
  expect(
    await dati.conta(
      'select count(*)::int as n from punto_controllo where configurato and valori_esempio',
    ),
  ).toBe(20); // temperature 4, ricevimento, pulizie 4, sanificazioni 2, infestanti 3, scadenze 2, olio, cottura, acqua, bonifica
});

for (const email of [
  'marco@esempio.it',
  'giulia@esempio.it',
  'rossi@esempio.it',
  'ahmed@esempio.it',
]) {
  test(`accesso demo: ${email}`, async ({ page }, info) => {
    const demo = datiDemo();
    const utente = demo.utenti.find((u) => u.email === email);
    if (!utente) throw new Error(`utente demo mancante: ${email}`);
    await page.goto('/accedi');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(demo.password);
    await page.getByRole('button', { name: 'Accedi' }).click();
    if (utente.dueFattori) {
      // Un codice di backup diverso per progetto: ognuno vale una sola volta.
      const codice = utente.dueFattori.codiciBackup[info.project.name === 'mobile' ? 1 : 0] ?? '';
      await page.getByLabel('Codice').fill(codice);
      await page.getByRole('button', { name: 'Verifica' }).click();
    }
    await expect(page).toHaveURL(`/t/${demo.tenantId}`);
    await expect(page.getByRole('banner')).toContainText('Trattoria da Esempio S.r.l.');
  });
}
