/**
 * Funzione 8, email di avviso (piano delle prove, M1–M5). Il servizio spedisce al massimo 5 avvisi
 * di blocco all'ora in tutto: qui se ne fa scattare uno solo per progetto. Le altre prove non
 * devono bloccare account.
 */
import {
  codiceSbagliato,
  dataOraRoma,
  scriviCodice,
  scriviCodiceRecupero,
  scriviPassword,
  tentaAccesso,
  titolo,
} from './aiuti.js';
import { TITOLARI } from './ambiente.js';
import { expect, test } from './fixture.js';

test('M1, M4, M5: un accesso riuscito avvisa i due titolari, uno fallito no; nessun segreto nel testo', async ({
  page,
  operatori,
  operatore: o,
  rete,
}) => {
  await page.goto('/accedi');
  await scriviPassword(page, o.email, o.password);
  expect(await scriviCodice(page, codiceSbagliato(o.chiave))).toBe(401);
  const prima = Date.now();
  const codice = await operatori.codice(o);
  expect(await scriviCodice(page, codice)).toBe(204);
  const email = await operatori.avviso(o, 'Nuovo accesso al CRM');
  const dopo = Date.now();

  expect([...email.a].sort()).toEqual([...TITOLARI].sort());
  expect(email.testo).toContain(`Chi: ${o.nome}`);
  // Quando, con l'ora di Roma: uno dei minuti passati durante l'accesso.
  const ore = new Set<string>();
  for (let t = prima; t < dopo + 60_000; t += 60_000) {
    ore.add(dataOraRoma(new Date(Math.min(t, dopo))).slice(-5));
  }
  const ora = /^Quando: \d{2}\/\d{2}\/\d{2}, (\d{2}:\d{2}) \(ora di Roma\)$/m.exec(
    email.testo,
  )?.[1];
  expect([...ore]).toContain(ora);

  // Da dove si scrive solo se l'indirizzo non è locale (docs/12-crm.md §6.8): qui lo è sempre.
  // Il caso non locale lo prova il servizio.
  expect(email.testo).not.toContain('Da dove');
  expect(email.testo).not.toContain(rete.indirizzo);
  expect(email.testo).not.toMatch(/\b127\.|::1/);

  // Dell'accesso fallito, che è venuto prima, nessuna email.
  await operatori.avviso(o, 'Account del CRM attivato');
  expect(
    operatori
      .avvisi(o)
      .map((e) => e.oggetto)
      .sort(),
  ).toEqual(['Account del CRM attivato', 'Nuovo accesso al CRM']);
  for (const { oggetto, testo } of operatori.avvisi(o)) {
    const tutto = `${oggetto}\n${testo}`;
    expect(tutto).not.toMatch(/https?:|www\.|localhost|<[a-z]/i);
    for (const segreto of [o.email, o.password, o.chiave, codice, ...o.codiciRecupero]) {
      expect(tutto).not.toContain(segreto);
    }
  }
});

test('M2: cinque errori bloccano l’account per 15 minuti, con una sola email', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await page.goto('/accedi');
  await scriviPassword(page, o.email, o.password);
  for (let i = 0; i < 5; i++) {
    expect(await scriviCodice(page, codiceSbagliato(o.chiave))).toBe(401);
  }
  const chiaveBlocco = (await page.context().cookies())
    .find((c) => c.name === '__Host-crm_sfida')
    ?.value.split('.')[1];

  // Bloccato anche con i dati giusti; la pagina dice a che ora si può riprovare.
  expect(await scriviCodice(page, await operatori.codice(o))).toBe(429);
  await expect(titolo(page, 'Accesso bloccato')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(/puoi riprovare alle \d{2}:\d{2}\.$/);
  await page.getByRole('button', { name: 'Ricomincia da email e password' }).click();
  await scriviPassword(page, o.email, o.password);
  await expect(titolo(page, 'Accesso bloccato')).toBeVisible();

  const email = await operatori.avviso(o, 'Accesso al CRM bloccato per troppi tentativi');
  expect([...email.a].sort()).toEqual([...TITOLARI].sort());

  await operatori.passaIlBlocco(chiaveBlocco ?? '');
  const buono = { codice: await operatori.codice(o) };
  expect(await tentaAccesso(page, o.email, o.password, buono)).toBe(204);
  await operatori.avviso(o, 'Nuovo accesso al CRM');
  expect(operatori.avvisi(o).filter((e) => e.oggetto.includes('bloccato'))).toHaveLength(1);
});

test('M3: l’accesso con un codice di recupero ha un avviso suo', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await page.goto('/accedi');
  await scriviPassword(page, o.email, o.password);
  await page.getByRole('button', { name: /Usa un codice di recupero$/ }).click();
  expect(await scriviCodiceRecupero(page, o.codiciRecupero[0] ?? '')).toBe(204);
  await operatori.avviso(o, 'Nuovo accesso al CRM');
  const email = await operatori.avviso(o, 'Usato un codice di recupero del CRM');
  expect([...email.a].sort()).toEqual([...TITOLARI].sort());
});
