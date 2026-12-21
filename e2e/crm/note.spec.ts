/** Funzione 4, le note nella scheda (piano delle prove, C4, C8, C9 e C10). */
import { dataOraRoma, entra } from './aiuti.js';
import { expect, test } from './fixture.js';
import {
  azioni,
  aziendaLibera,
  chiama,
  finoInFondo,
  pannello,
  riga,
  salva,
  TRATTORIA,
  unico,
} from './pagina-lavoro.js';

const ELENCO = 'Note dell’azienda';
const scrivi = 'Scrivi una nota';
const SALVA = 'Salva la nota';

test('C4, C10: la nota resta com’è scritta, con autore e ora, e la più recente sta in alto', async ({
  page,
  operatori,
  operatore,
}) => {
  await entra(page, operatori, operatore);
  const { id } = await aziendaLibera(page, TRATTORIA);
  await page.goto(`/aziende/${id}`);
  const segno = unico('Però così non va');
  const lunga = `${segno} «è» <b>testo</b>\n\nSeconda riga: 100% sì, l’ha detto Zoë 👍\n${'parola '.repeat(550).trim()}`;
  await page.getByLabel('Tipo di nota').selectOption({ label: 'Demo' });
  await page.getByLabel(scrivi).fill(lunga);
  await page.getByRole('button', { name: SALVA }).click();
  await expect(page.getByLabel(scrivi)).toHaveValue('');
  const seconda = unico('Seconda nota');
  await page.getByLabel(scrivi).fill(seconda);
  await page.getByRole('button', { name: SALVA }).click();
  await expect(riga(page, ELENCO, seconda)).toHaveCount(1);

  await page.reload();
  const nota = riga(page, ELENCO, segno);
  await expect(nota).toHaveCount(1);
  expect(await nota.locator('bdi').evaluate((e) => e.textContent)).toBe(lunga);
  // A capo anche a schermo, non solo nel dato.
  expect(await nota.locator('bdi').innerText()).toContain('\n\nSeconda riga');
  await expect(nota).toContainText('Demo');
  await expect(nota).toContainText(operatore.nome);
  const oggi = dataOraRoma(new Date()).slice(0, 10);
  await expect(nota).toContainText(new RegExp(`${oggi}, \\d\\d:\\d\\d`));
  const testi = await page
    .getByRole('list', { name: ELENCO, exact: true })
    .locator('> li')
    .allInnerTexts();
  const posto = (testo: string) => testi.findIndex((t) => t.includes(testo));
  expect(posto(seconda)).toBeGreaterThanOrEqual(0);
  expect(posto(seconda)).toBeLessThan(posto(segno));

  // Vuota o troppo lunga non parte.
  await page.getByRole('button', { name: SALVA }).click();
  await expect(page.getByText('Questo campo serve.')).toBeVisible();
  await page.getByLabel(scrivi).fill('x'.repeat(5002));
  await page.getByRole('button', { name: SALVA }).click();
  await expect(page.getByText('Al massimo 5.000 caratteri: togline 2.')).toBeVisible();
  await page.getByLabel(scrivi).fill('');

  // Si corregge e si elimina.
  await riga(page, ELENCO, seconda).getByRole('button', { name: 'Modifica' }).click();
  const modifica = pannello(page, 'Modifica la nota');
  const corretta = unico('Nota corretta');
  await modifica.getByLabel('Testo').fill(corretta);
  await salva(modifica);
  await expect(riga(page, ELENCO, corretta)).toContainText(`modificata da ${operatore.nome}, `);
  await expect(riga(page, ELENCO, seconda)).toHaveCount(0);
  await riga(page, ELENCO, corretta).getByRole('button', { name: 'Elimina' }).click();
  await salva(pannello(page, 'Eliminare la nota?'), 'Elimina');
  await expect(riga(page, ELENCO, corretta)).toHaveCount(0);
  await page.reload();
  await expect(riga(page, ELENCO, segno)).toHaveCount(1);
  await expect(riga(page, ELENCO, corretta)).toHaveCount(0);

  expect(await azioni(operatore.id)).toMatchObject({
    'nota.creata': 2,
    'nota.modificata': 1,
    'nota.eliminata': 1,
  });
});

test('C8: la nota di un operatore si legge, si cambia e si elimina anche dall’altro', async ({
  page,
  browser,
  controllo,
  operatori,
  operatore,
}) => {
  await entra(page, operatori, operatore);
  const { id } = await aziendaLibera(page, TRATTORIA);
  await page.goto(`/aziende/${id}`);
  const testo = unico('Scritta dal primo');
  await page.getByLabel(scrivi).fill(testo);
  await page.getByRole('button', { name: SALVA }).click();
  await expect(riga(page, ELENCO, testo)).toHaveCount(1);

  const altro = await browser.newContext();
  controllo.segui(altro);
  const secondo = await altro.newPage();
  const collega = await operatori.attivato();
  await entra(secondo, operatori, collega, `/aziende/${id}`);
  const vista = riga(secondo, ELENCO, testo);
  await expect(vista).toContainText(operatore.nome);
  await expect(vista).not.toContainText('modificata da');
  await vista.getByRole('button', { name: 'Modifica' }).click();
  const modifica = pannello(secondo, 'Modifica la nota');
  const corretta = unico('Corretta dal secondo');
  await modifica.getByLabel('Testo').fill(corretta);
  await salva(modifica);

  // L'autore resta il primo; si vede chi l'ha cambiata per ultimo.
  await page.reload();
  for (const p of [page, secondo]) {
    const nota = riga(p, ELENCO, corretta);
    await expect(nota).toContainText(`${operatore.nome}, `);
    await expect(nota).toContainText(`modificata da ${collega.nome}, `);
  }

  await riga(secondo, ELENCO, corretta).getByRole('button', { name: 'Elimina' }).click();
  await salva(pannello(secondo, 'Eliminare la nota?'), 'Elimina');
  await expect(riga(secondo, ELENCO, corretta)).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel(scrivi)).toBeVisible();
  const rimaste = await chiama(page, 'GET', `/api/aziende/${id}/note`);
  expect(JSON.stringify(rimaste.corpo)).not.toContain(corretta);
  await altro.close();
  expect(await azioni(collega.id)).toMatchObject({ 'nota.modificata': 1, 'nota.eliminata': 1 });
});

test('C9: doppio clic su «Salva la nota»: una nota sola', async ({
  page,
  operatori,
  operatore,
}) => {
  await entra(page, operatori, operatore);
  const { id } = await aziendaLibera(page, TRATTORIA);
  await page.goto(`/aziende/${id}`);
  const testo = unico('Doppio clic');
  await page.getByLabel(scrivi).fill(testo);
  await page.getByRole('button', { name: SALVA }).dblclick();
  await expect(riga(page, ELENCO, testo)).toHaveCount(1);
  await page.reload();
  await expect(riga(page, ELENCO, testo)).toHaveCount(1);
  expect((await azioni(operatore.id))['nota.creata']).toBe(1);
});

test('Con una nota a metà si chiede prima di cambiare pagina', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  const { id } = await aziendaLibera(page, TRATTORIA);
  await page.goto(`/aziende/${id}`);
  await page.getByLabel(scrivi).fill('A metà');
  await page.getByRole('link', { name: 'Torna ai clienti' }).click();
  const domanda = pannello(page, 'Vuoi uscire senza salvare?');
  await domanda.getByRole('button', { name: 'Annulla' }).click();
  await expect(page.getByLabel(scrivi)).toHaveValue('A metà');
  await page.getByRole('link', { name: 'Torna ai clienti' }).click();
  await domanda.getByRole('button', { name: 'Esci senza salvare' }).click();
  await expect(page).toHaveURL(/\/(\?.*)?$/);
});

test('Più di 50 note, da tastiera: si arriva in fondo e il focus non si perde', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  // Un'azienda di cui nessun'altra prova guarda le note: qui ne servono tante.
  const { id } = await aziendaLibera(page, 'Caffè Così Così (esempio)');
  await page.goto(`/aziende/${id}`);
  await expect(
    page.getByText('Ancora nessuna nota.').or(page.getByRole('list', { name: ELENCO })),
  ).toBeVisible();
  const prima = unico('La più vecchia');
  for (let n = 0; n < 55; n++) {
    const { stato } = await chiama(page, 'POST', `/api/aziende/${id}/note`, {
      tipo: 'altro',
      testo: n === 0 ? prima : `Nota ${String(n)}`,
      chiave: crypto.randomUUID(),
    });
    expect(stato).toBe(201);
  }
  await page.reload();
  await expect(page.getByRole('list', { name: ELENCO }).locator('> li')).toHaveCount(50);
  await expect(riga(page, ELENCO, prima)).toHaveCount(0);
  await finoInFondo(page, 'Mostra le note precedenti');
  await expect(riga(page, ELENCO, prima)).toHaveCount(1);
});
