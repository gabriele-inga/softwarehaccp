/** Funzione 7, sessioni (piano delle prove, R3, R6, R7, R9). */
import type { Page } from '@playwright/test';
import { alloAccesso, dataOraRoma, entra, FRASI, titolo } from './aiuti.js';
import { expect, test } from './fixture.js';

const SESSIONI = '/impostazioni?parte=sessioni';
const righe = (page: Page) =>
  page.getByRole('list', { name: 'Sessioni attive' }).getByRole('listitem');
const avviso = (page: Page) => page.getByRole('dialog', { name: 'Sei ancora qui?' });

/** Una cosa che l'operatore fa e che chiede dati al servizio. */
const guardaLeSessioni = (page: Page) =>
  page.getByRole('button', { name: 'Sessioni attive', exact: true }).click();

test('R3: «Esci da tutti i dispositivi» chiude anche l’altro browser', async ({
  page,
  browser,
  controllo,
  operatori,
  operatore: o,
}) => {
  const altro = await browser.newContext();
  controllo.segui(altro);
  const altraPagina = await altro.newPage();
  await entra(altraPagina, operatori, o, '/impostazioni');
  await entra(page, operatori, o, SESSIONI);
  await expect(righe(page)).toHaveCount(2);

  await page.getByRole('button', { name: 'Esci da tutti i dispositivi' }).click();
  const finestra = page.getByRole('dialog', { name: 'Uscire da tutti i dispositivi?' });
  await finestra.getByRole('button', { name: 'Annulla' }).click();
  await expect(finestra).toBeHidden();
  await page.getByRole('button', { name: 'Esci da tutti i dispositivi' }).click();
  await finestra.getByRole('button', { name: 'Esci da tutti', exact: true }).click();
  await expect(page.getByText('Sei uscito da tutti i dispositivi.')).toBeVisible();

  // L'altro browser cade alla prima azione.
  await guardaLeSessioni(altraPagina);
  await expect(altraPagina.getByText(FRASI.scaduta)).toBeVisible();
  expect((await operatori.sessioni(o.id)).map((s) => s.motivo)).toEqual([
    'uscita_ovunque',
    'uscita_ovunque',
  ]);
  await altro.close();
});

test('R9: l’elenco riconosce la sessione in uso, dice da dove e da quando; se ne chiude una sola', async ({
  page,
  browser,
  controllo,
  operatori,
  operatore: o,
  rete,
}, info) => {
  const altro = await browser.newContext();
  controllo.segui(altro);
  const altraPagina = await altro.newPage();
  await entra(altraPagina, operatori, o, '/impostazioni');
  // L'altra è aperta da 20 minuti e ferma da 10.
  await operatori.invecchiaSessioni(o.id, { iniziata: 20, ultimaAttivita: 10 });
  const [vecchia] = await operatori.sessioni(o.id);
  if (!vecchia) throw new Error('sessione non trovata');

  await entra(page, operatori, o, SESSIONI);
  await expect(righe(page)).toHaveCount(2);
  const browserAtteso = info.project.name.endsWith('mobile')
    ? 'Chrome su Android'
    : 'Chrome su Windows';
  for (const riga of await righe(page).all()) {
    await expect(riga).toContainText(browserAtteso);
    await expect(riga).toContainText(rete.indirizzo);
  }
  const questa = righe(page).filter({ hasText: /Questa sessione/ });
  await expect(questa).toHaveCount(1);
  await expect(questa.getByRole('button')).toHaveCount(0);
  const quella = righe(page).filter({ hasNotText: /Questa sessione/ });
  await expect(quella).toContainText(dataOraRoma(vecchia.ultimaAttivitaIl));

  await quella.getByRole('button', { name: 'Chiudi questa sessione' }).click();
  await expect(righe(page)).toHaveCount(1);
  await expect(righe(page)).toContainText('Questa sessione');
  await guardaLeSessioni(altraPagina);
  await expect(altraPagina.getByText(FRASI.scaduta)).toBeVisible();
  await altro.close();
});

test('R6: dopo 31 minuti senza attività la prossima azione riporta all’accesso, con il perché', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await entra(page, operatori, o, '/impostazioni');
  await operatori.invecchiaSessioni(o.id, { iniziata: 40, ultimaAttivita: 31 });
  await guardaLeSessioni(page);
  await alloAccesso(page);
  await expect(page.getByText(FRASI.scaduta)).toBeVisible();
  await expect(page.getByText(o.nome)).toHaveCount(0);
  expect((await operatori.sessioni(o.id)).map((s) => s.motivo)).toEqual(['inattivita']);
});

test('R7: 12 ore dopo l’accesso la sessione finisce anche con attività continua', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await entra(page, operatori, o, '/impostazioni');
  await operatori.invecchiaSessioni(o.id, { iniziata: 12 * 60, ultimaAttivita: 0 });
  await guardaLeSessioni(page);
  await alloAccesso(page);
  await expect(page.getByText(FRASI.scaduta)).toBeVisible();
  expect((await operatori.sessioni(o.id)).map((s) => s.motivo)).toEqual(['scadenza']);
});

test('Prima della scadenza la pagina avvisa, e «Resta dentro» rinnova davvero', async ({
  page,
  operatori,
  operatore: o,
}) => {
  // Una pagina che da sola chiede solo la sessione: «Clienti» rilegge l'elenco, e quella lettura è
  // attività. Ricaricare qui non rinnova niente: l'avviso c'è.
  await entra(page, operatori, o, '/impostazioni');
  await operatori.invecchiaSessioni(o.id, { iniziata: 60, ultimaAttivita: 29 });
  await page.reload();
  await expect(avviso(page)).toContainText(/La sessione si chiude tra (1 minuto|\d+ secondi)/);
  const prima = Date.now();
  await avviso(page).getByRole('button', { name: 'Resta dentro' }).click();
  await expect(avviso(page)).toBeHidden();
  const [s] = await operatori.sessioni(o.id);
  expect(s?.chiusa).toBe(false);
  // Orologio del servizio e delle prove sono lo stesso PC: un secondo di margine basta.
  expect(s?.ultimaAttivitaIl.getTime()).toBeGreaterThan(prima - 1000);
  expect(await operatori.registro(o.id)).toContain('sessione.rinnovata');
});

test('Vicino alle 12 ore la pagina avvisa ma non offre di restare', async ({
  page,
  operatori,
  operatore: o,
}) => {
  await entra(page, operatori, o);
  await operatori.invecchiaSessioni(o.id, { iniziata: 12 * 60 - 1, ultimaAttivita: 0 });
  await page.reload();
  await expect(avviso(page)).toContainText('Sono passate quasi 12 ore dall’accesso');
  await expect(avviso(page).getByRole('button', { name: 'Resta dentro' })).toHaveCount(0);
  await avviso(page).getByRole('button', { name: 'Ho capito' }).click();
  await expect(avviso(page)).toBeHidden();
  await expect(titolo(page, 'Clienti')).toBeVisible();
});
