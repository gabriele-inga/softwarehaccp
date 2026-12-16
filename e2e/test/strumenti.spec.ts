/**
 * E2E (F-221): strumenti di misura della "Trattoria da Esempio". Elenco con gli stati dai dati
 * demo (sonda in scadenza, termometro fuori tolleranza con la NC), scheda con le verifiche;
 * solo sul desktop (i due progetti girano in parallelo sugli stessi dati) un nuovo strumento con
 * una verifica e la scelta dello strumento nella compilazione.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Strumenti di misura: stati, scheda, nuova verifica e strumento nella compilazione', async ({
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
  await page.getByRole('link', { name: 'Strumenti di misura' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Strumenti di misura' })).toBeVisible();
  // Da 1280 px l'elenco è una tabella, sul telefono righe (F-270).
  const righe = page
    .getByRole('main')
    .getByRole(info.project.name === 'mobile' ? 'listitem' : 'row');
  const sonda = righe.filter({ hasText: 'Sonda a infissione 1' });
  await expect(sonda).toContainText('Verifica in scadenza');
  const termometro = righe.filter({ hasText: 'Termometro frigo latticini' });
  await expect(termometro).toContainText('Fuori tolleranza');
  await expect(righe.filter({ hasText: 'Bilancia cucina' })).toContainText(
    'Nessuna verifica programmata',
  );
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  // Scheda del termometro: avviso, verifica fuori tolleranza con la sua NC.
  await termometro.getByRole('link').click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Termometro frigo latticini' }),
  ).toBeVisible();
  await expect(page.getByText(/L’ultima verifica è fuori tolleranza/)).toBeVisible();
  await expect(page.getByText('Fuori tolleranza · scostamento 1,8 °C')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vedi la non conformità' }).first()).toBeVisible();

  if (info.project.name !== 'desktop') return;

  // Nuovo strumento con tolleranza e intervallo, poi una verifica entro tolleranza.
  await page.goBack();
  await page.getByRole('button', { name: 'Nuovo strumento' }).click();
  const modulo = page.getByRole('form', { name: 'Nuovo strumento' });
  // Nome diverso a ogni tentativo: in un nuovo tentativo lo strumento del precedente esiste già.
  const nome = `Sonda E2E ${String(info.repeatEachIndex + 1)}.${String(info.retry + 1)}`;
  await modulo.getByLabel('Nome (es. sonda a infissione 1)').fill(nome);
  await modulo.getByLabel('Tipo').selectOption('sonda');
  await modulo.getByLabel('Unità di misura (es. °C, g)').fill('°C');
  // ESEMPIO – valore dimostrativo.
  await modulo.getByLabel('Tolleranza ammessa (±, facoltativa)').fill('0,5');
  await modulo.getByLabel('Verifica ogni (facoltativo)').fill('6');
  await modulo.getByRole('button', { name: 'Aggiungi lo strumento' }).click();
  await page.getByRole('link', { name: new RegExp(`${nome}\\b`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
  // Il modulo si apre nel pannello laterale (F-270).
  await page.getByRole('button', { name: 'Nuova verifica' }).click();
  const verifica = page.getByRole('form', { name: 'Registra una taratura o verifica' });
  await verifica.getByLabel('Eseguita da (laboratorio, ditta o persona)').fill('Marco');
  await verifica.getByLabel('Valore di riferimento (facoltativo)').fill('0');
  await verifica.getByLabel('Valore letto dallo strumento (facoltativo)').fill('0,3');
  await expect(verifica.getByText(/Entro tolleranza \(calcolato sulla tolleranza\)/)).toBeVisible();
  await verifica.getByRole('button', { name: 'Registra la verifica' }).click();
  await expect(page.getByText('Entro tolleranza · scostamento 0,3 °C')).toBeVisible();
  await expect(page.getByText('Verifica in corso di validità').first()).toBeVisible();

  // Compilazione di un controllo di temperatura: si può indicare lo strumento usato.
  const percorso = await page.evaluate(async (t) => {
    const leggi = async <T>(u: string) => (await (await fetch(`/api/v1/t/${t}${u}`)).json()) as T;
    const { sedi } = await leggi<{ sedi: { id: string }[] }>('/sedi');
    const sede = sedi[0]?.id ?? '';
    const { punti } = await leggi<{ punti: { id: string; nome: string }[] }>(
      `/sedi/${sede}/punti-controllo`,
    );
    return `/t/${t}/compila/${punti.find((p) => p.nome === 'Congelatore 1')?.id ?? ''}`;
  }, demo.tenantId);
  await page.goto(percorso);
  await expect(page.getByRole('heading', { level: 1, name: 'Congelatore 1' })).toBeVisible();
  const scelta = page.getByLabel(/Strumento di misura usato/);
  await expect(scelta).toBeVisible();
  await scelta.selectOption({ label: nome });
});
