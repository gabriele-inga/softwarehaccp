/** E2E (F-136): dati demo caricati una sola volta e accesso con ciascun utente demo. */
import { mezzanotteDemo } from '@haccp/demo/dati/base';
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
  ).toBe(24); // temperature 4, ricevimento, pulizie 4, sanificazioni 2, infestanti 3, scadenze 2, olio, cottura, acqua, bonifica, rifiuti (F-224), scongelamento, mantenimento, trasporto (F-223)
  expect(
    await dati.conta(
      "select count(*)::int as n from addetto where (nome, cognome) in (('Marco','Bianchi'),('Giulia','Verdi'),('Ahmed','Karim'),('Sara','Neri'),('Luca','Gallo'))",
    ),
  ).toBe(5);
  // F-086: un mese di registrazioni con dei fuori limite, NC aperte e chiuse, piano approvato.
  expect(
    await dati.conta(
      "select count(distinct (eseguita_il at time zone 'Europe/Rome')::date)::int as n from registrazione where eseguita_il < now() - interval '25 days'",
    ),
  ).toBeGreaterThanOrEqual(5);
  expect(
    await dati.conta(
      "select count(*)::int as n from registrazione where esito = 'non_conforme' and eseguita_il < now() - interval '10 days'",
    ),
  ).toBe(2);
  // Le altre prove girano sugli stessi dati e aggiungono una finestra registrata in ritardo
  // (`tardivo.spec.ts`): si contano solo quelle della demo, che non ha inserimenti tardivi.
  const inizioOggi = mezzanotteDemo().toISOString();
  expect(
    await dati.conta(
      `select count(*)::int as n from controllo_atteso c left join registrazione r on r.id = c.registrazione_id where c.finestra_fine < '${inizioOggi}' and r.tardiva is not true`,
    ),
  ).toBe(240); // F-268: 4 punti, 2 turni, 30 giorni.
  expect(
    await dati.conta(
      `select count(*)::int as n from controllo_atteso c join registrazione r on r.id = c.registrazione_id where c.stato = 'eseguito' and not r.tardiva and r.eseguita_il >= c.finestra_inizio and r.eseguita_il < c.finestra_fine and c.finestra_fine < '${inizioOggi}'`,
    ),
  ).toBe(232); // 8 saltati: indice intorno al 97%.
  expect(
    await dati.conta("select count(*)::int as n from non_conformita where stato = 'chiusa'"),
  ).toBeGreaterThanOrEqual(1);
  expect(
    await dati.conta("select count(*)::int as n from non_conformita where stato <> 'chiusa'"),
  ).toBeGreaterThanOrEqual(1);
  expect(
    await dati.conta("select count(*)::int as n from piano_versione where stato = 'approvata'"),
  ).toBeGreaterThanOrEqual(1);
});

for (const email of [
  'marco@esempio.it',
  'giulia@esempio.it',
  'rossi@esempio.it',
  'ahmed@esempio.it',
]) {
  test(`accesso demo: ${email}`, async ({ page }) => {
    const demo = datiDemo();
    const utente = demo.utenti.find((u) => u.email === email);
    if (!utente) throw new Error(`utente demo mancante: ${email}`);
    await page.goto('/accedi');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(demo.password);
    // F-235: tutti gli utenti demo entrano con la sola password.
    await page.getByRole('button', { name: 'Accedi' }).click();
    await expect(page).toHaveURL(`/t/${demo.tenantId}`);
    await expect(page.getByTestId('azienda-attiva')).toContainText('Trattoria da Esempio S.r.l.');
  });
}
