/**
 * E2E (F-222): analisi di laboratorio della "Trattoria da Esempio". Elenco con gli stati dai
 * dati demo (tampone soddisfacente, carne macinata non soddisfacente con la NC, acqua non
 * programmata), scheda con il registro degli esiti; poi, su ogni progetto, una voce nuova
 * (nome diverso per progetto e tentativo) collegata a un pericolo del piano, con un criterio
 * aggiunto dagli esempi e un esito valutato dal server.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Analisi di laboratorio: stati, scheda con NC, nuova voce ed esito', async ({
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
  await page.getByRole('link', { name: 'Analisi di laboratorio' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Analisi di laboratorio' }),
  ).toBeVisible();
  // Da 1280 px l'elenco è una tabella, sul telefono righe (F-270).
  const righe = page
    .getByRole('main')
    .getByRole(info.project.name === 'mobile' ? 'listitem' : 'row');
  const tampone = righe.filter({ hasText: 'Tampone piano di lavoro gastronomia' });
  await expect(tampone).toContainText('Campionamento programmato');
  const carne = righe.filter({ hasText: 'Carne macinata preparata in sede' });
  await expect(carne).toContainText('Ultimo esito non soddisfacente');
  await expect(righe.filter({ hasText: 'Acqua di rete' })).toContainText(
    'Nessun campionamento programmato',
  );
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  // Scheda della carne: avviso, esito non soddisfacente con la sua NC.
  await carne.getByRole('link').click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Carne macinata preparata in sede' }),
  ).toBeVisible();
  await expect(page.getByText(/L’ultimo esito non è soddisfacente/)).toBeVisible();
  await expect(page.getByText('Escherichia coli: 820 ufc/g · Non soddisfacente')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vedi la non conformità' })).toBeVisible();

  // Nuova voce: pericolo del piano, parametro dagli esempi, nessuna frequenza proposta.
  await page.goBack();
  await page.getByRole('button', { name: 'Nuova voce del piano' }).click();
  const modulo = page.getByRole('form', { name: 'Nuova voce del piano' });
  const nome = `Tampone E2E ${info.project.name} ${String(info.retry + 1)}`;
  await modulo.getByLabel('Nome (es. tampone banco gastronomia)').fill(nome);
  await modulo.getByLabel('Cosa si campiona').selectOption('alimento');
  await modulo.getByLabel('Prodotto, punto o area').fill('Prodotto pronto E2E');
  await expect(modulo.getByLabel('Campionamento ogni (facoltativo)')).toHaveValue('');
  const pericolo = modulo.getByLabel('Pericolo del piano HACCP che motiva il campionamento');
  const opzione = await pericolo.locator('option').nth(1).getAttribute('value');
  await pericolo.selectOption(opzione ?? '');
  await modulo.getByText('Esempi dal Reg. (CE) 2073/2005').click();
  await modulo.getByRole('button', { name: /Aggiungi “Listeria monocytogenes”.*100/ }).click();
  await expect(modulo.getByLabel('Microrganismo o analita')).toHaveValue('Listeria monocytogenes');
  await expect(modulo.getByLabel('Limite (m)')).toHaveValue('100');
  await modulo.getByRole('button', { name: 'Aggiungi la voce' }).click();
  await page.getByRole('link', { name: new RegExp(nome) }).click();
  await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
  await expect(page.getByText('Nessun esito registrato.')).toBeVisible();

  // Esito: il server lo valuta sul criterio della voce.
  await page.getByRole('button', { name: 'Registra un esito' }).click();
  const esito = page.getByRole('form', { name: 'Registra un esito' });
  await esito.getByLabel('Laboratorio').fill('Laboratorio E2E');
  await esito.getByLabel(/^Valore \(ufc\/g\)/).fill('40');
  await expect(esito.getByText('Esito sul criterio: Soddisfacente')).toBeVisible();
  await esito.getByRole('button', { name: 'Registra l’esito' }).click();
  await expect(page.getByText('Listeria monocytogenes: 40 ufc/g · Soddisfacente')).toBeVisible();
  await expect(page.getByText('Nessun esito registrato.')).toBeHidden();
});
