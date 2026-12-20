/** Modulo «Richiedi una demo»: le regole sono in lavoro/modulo.md. */
import type { Page, Route } from '@playwright/test';
import { expect, test } from './aiuti';
import { SITO_SPENTO } from './indirizzi';
import { postaDi, SENZA_CONFERMA } from './posta-finta';

const PAGINA = '/richiedi-demo/';
const OBBLIGATORI = ['nome', 'email', 'attivita', 'sedi', 'privacy'];
const RIUSCITA = /richiesta ricevuta/i;

const campo = (page: Page, nome: string) => page.locator(`form [name="${nome}"]`);
/** Visibile: la pagina può tenere pronto e nascosto il riquadro della riuscita. */
const riuscita = (page: Page) => page.getByText(RIUSCITA).filter({ visible: true });
const invia = (page: Page) => page.locator('form [type="submit"]');
let contatore = 0;
const nuovaEmail = () => `prova-${Date.now()}-${process.pid}-${contatore++}@esempio.it`;

async function compila(page: Page, email = nuovaEmail()) {
  await campo(page, 'nome').fill('Giulia Prova');
  await campo(page, 'email').fill(email);
  await campo(page, 'telefono').fill('+39 02 1234567');
  await campo(page, 'attivita').selectOption('bar');
  await campo(page, 'sedi').fill('2');
  await campo(page, 'messaggio').fill('Vorrei vedere i controlli.');
  await campo(page, 'privacy').check();
  return email;
}

/** Sotto i 3 secondi dal caricamento il server respinge l'invio. */
const aspetta = (page: Page) => page.waitForTimeout(3200);

/** Conta gli invii partiti dalla pagina. */
function conta(page: Page) {
  const invii: Record<string, unknown>[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/demo')) invii.push(r.postDataJSON() as Record<string, unknown>);
  });
  return invii;
}

const rispondi = (status: number, corpo: unknown) => (route: Route) => route.fulfill({ status, json: corpo as object });

async function datiRimasti(page: Page, email: string) {
  await expect(campo(page, 'nome')).toHaveValue('Giulia Prova');
  await expect(campo(page, 'email')).toHaveValue(email);
  await expect(campo(page, 'attivita')).toHaveValue('bar');
  await expect(campo(page, 'messaggio')).toHaveValue('Vorrei vedere i controlli.');
  await expect(campo(page, 'privacy')).toBeChecked();
}

test('i campi sono quelli concordati, la privacy non è già spuntata', async ({ page }) => {
  await page.goto(PAGINA);
  for (const nome of [...OBBLIGATORI, 'telefono', 'messaggio', 'nota_interna', 'tempo']) await expect(campo(page, nome)).toHaveCount(1);
  await expect(campo(page, 'privacy')).not.toBeChecked();
  await expect(campo(page, 'attivita')).toHaveValue('');
  expect(await campo(page, 'attivita').locator('option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))).toEqual([
    '', 'ristorante', 'bar', 'panificio', 'negozio', 'produzione', 'mensa', 'consulente', 'altro',
  ]);
  await expect(page.locator('form a[href*="privacy"]')).toHaveCount(1);
});

test('il campo trappola non si vede e non si raggiunge', async ({ page }) => {
  await page.goto(PAGINA);
  const trappola = campo(page, 'nota_interna');
  await expect(trappola).not.toBeInViewport();
  await expect(trappola).toHaveAttribute('tabindex', '-1');
  expect(await trappola.evaluate((e) => !!e.closest('[aria-hidden=true]') && getComputedStyle(e).display !== 'none')).toBe(true);
});

test('giusto: arriva l’email a noi e la conferma a chi scrive', async ({ page }) => {
  const invii = conta(page);
  await page.goto(PAGINA);
  const email = await compila(page);
  await aspetta(page);
  const risposta = page.waitForResponse('**/api/demo');
  await invia(page).click();
  expect((await risposta).status()).toBe(200);
  await expect(riuscita(page).first()).toBeVisible();
  expect(invii).toHaveLength(1);
  expect(invii[0]).toMatchObject({ nome: 'Giulia Prova', email, attivita: 'bar', messaggio: 'Vorrei vedere i controlli.' });
  expect(page.url()).not.toContain('Giulia');
  await expect.poll(() => postaDi(email).flatMap((e) => e.a).sort()).toEqual(['demo@esempio.it', email].sort());
});

test('solo i campi obbligatori: si invia lo stesso', async ({ page }) => {
  await page.goto(PAGINA);
  await compila(page);
  await campo(page, 'telefono').fill('');
  await campo(page, 'messaggio').fill('');
  await aspetta(page);
  await invia(page).click();
  await expect(riuscita(page).first()).toBeVisible();
});

test('vuoto: non si invia, il focus va sul primo campo e si capisce che cosa manca', async ({ page }) => {
  await page.goto(PAGINA);
  await aspetta(page);
  await invia(page).click();
  await expect(campo(page, 'nome')).toBeFocused();
  for (const nome of OBBLIGATORI) expect(await segnalato(page, nome), nome).toBe(true);
  await expect(riuscita(page)).toHaveCount(0);
});

test('vuoto e inviato subito: indica i campi da compilare, non di aspettare', async ({ page }) => {
  await page.goto(PAGINA);
  await invia(page).click();
  await expect(campo(page, 'nome')).toBeFocused();
  for (const nome of OBBLIGATORI) expect(await segnalato(page, nome), nome).toBe(true);
});

/** Segnalato dalla pagina (messaggio collegato al campo) o dal controllo del browser. */
async function segnalato(page: Page, nome: string) {
  return campo(page, nome).evaluate((e) => {
    const c = e as HTMLInputElement;
    if (c.form && !c.form.noValidate) return !c.validity.valid;
    const testo = (c.getAttribute('aria-describedby') ?? '')
      .split(/\s+/)
      .map((id) => document.getElementById(id))
      .filter((x) => x?.checkVisibility())
      .map((x) => x!.textContent?.trim())
      .join(' ');
    return c.getAttribute('aria-invalid') === 'true' && testo.length > 0;
  });
}

for (const [nome, valore] of [
  ['nome', 'G'],
  ['email', 'giulia@'],
  ['email', 'giulia@esempio'],
  ['telefono', 'abc'],
  ['sedi', '0'],
  ['sedi', '1000'],
  ['sedi', '1.5'],
] as const) {
  test(`sbagliato: ${nome} «${valore}» viene segnalato e si può correggere`, async ({ page }) => {
    await page.goto(PAGINA);
    const giusti: Record<string, string> = { nome: 'Giulia Prova', telefono: '+39 02 1234567', sedi: '2' };
    const email = await compila(page);
    await campo(page, nome).fill(valore);
    await aspetta(page);
    await invia(page).click();
    await expect(campo(page, nome)).toBeFocused();
    await expect.poll(() => segnalatoOra(page, nome)).toBe(true);
    await expect(riuscita(page)).toHaveCount(0);
    await campo(page, nome).fill(giusti[nome] ?? email);
    await invia(page).click();
    await expect(riuscita(page).first()).toBeVisible();
  });
}

/** Come sopra, ma vale anche l'errore arrivato dal server quando il browser considera buono il valore. */
const segnalatoOra = (page: Page, nome: string) =>
  campo(page, nome).evaluate((e) => {
    const c = e as HTMLInputElement;
    return c.getAttribute('aria-invalid') === 'true' || (!c.form?.noValidate && !c.validity.valid);
  });

test('errori per campo dal server: messaggio sotto il campo, focus sul primo, dati al loro posto', async ({ page }) => {
  const errori = { email: 'Messaggio di prova per email.', sedi: 'Messaggio di prova per sedi.' };
  await page.route('**/api/demo', rispondi(422, { ok: false, codice: 'dati_non_validi', messaggio: 'Controlla i campi segnalati e invia di nuovo.', errori, contatto: 'aiuto@esempio.it' }));
  await page.goto(PAGINA);
  const email = await compila(page);
  await invia(page).click();
  for (const [nome, testo] of Object.entries(errori)) {
    await expect(page.getByText(testo)).toBeVisible();
    await expect(campo(page, nome)).toHaveAttribute('aria-invalid', 'true');
    await expect(campo(page, nome)).toHaveAccessibleDescription(new RegExp(testo));
  }
  await expect(campo(page, 'email')).toBeFocused();
  await expect(campo(page, 'nome')).not.toHaveAttribute('aria-invalid', 'true');
  await datiRimasti(page, email);
});

test('doppio clic: parte una sola richiesta', async ({ page }) => {
  const invii = conta(page);
  await page.route('**/api/demo', async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await page.goto(PAGINA);
  const email = await compila(page);
  await aspetta(page);
  await invia(page).dblclick();
  await expect(invia(page)).toBeDisabled();
  await expect(riuscita(page).first()).toBeVisible();
  expect(invii).toHaveLength(1);
  expect(postaDi(email).filter((e) => e.a.includes('demo@esempio.it'))).toHaveLength(1);
});

test('servizio email spento: non dice mai «ricevuta», mostra il contatto e tiene i dati', async ({ page }) => {
  await page.goto(`${SITO_SPENTO}${PAGINA}`);
  const email = await compila(page);
  await aspetta(page);
  const risposta = page.waitForResponse('**/api/demo');
  await invia(page).click();
  expect((await risposta).status()).toBe(503);
  const corpo = (await (await risposta).json()) as { messaggio: string };
  await expect(page.getByText(corpo.messaggio)).toBeVisible();
  await expect(page.getByText('aiuto@esempio.it').first()).toBeVisible();
  await expect(riuscita(page)).toHaveCount(0);
  await datiRimasti(page, email);
  await expect(invia(page)).toBeEnabled();
});

test('troppo veloce: lo dice, e dopo qualche secondo si può inviare', async ({ page }) => {
  await page.goto(PAGINA);
  await compila(page);
  await page.route('**/api/demo', rispondi(422, { ok: false, codice: 'troppo_veloce', messaggio: 'Prova troppo veloce.', contatto: 'aiuto@esempio.it' }), { times: 1 });
  await invia(page).click();
  await expect(page.getByText('Prova troppo veloce.')).toBeVisible();
  await aspetta(page);
  await invia(page).click();
  await expect(riuscita(page).first()).toBeVisible();
  await expect(page.getByText('Prova troppo veloce.')).toBeHidden();
});

for (const [stato, codice] of [[429, 'troppi_invii'], [502, 'invio_fallito'], [500, 'errore_interno'], [200, 'strano']] as const) {
  test(`errore ${stato} ${codice}: messaggio, contatto, dati al loro posto`, async ({ page }) => {
    await page.route('**/api/demo', rispondi(stato, { ok: false, codice, messaggio: `Messaggio di prova ${codice}.`, contatto: 'altro@esempio.it' }));
    await page.goto(PAGINA);
    const email = await compila(page);
    await invia(page).click();
    await expect(invia(page)).toBeEnabled();
    if (stato !== 200) {
      await expect(page.getByText(`Messaggio di prova ${codice}.`)).toBeVisible();
      await expect(page.getByText('altro@esempio.it').first()).toBeVisible();
    }
    await expect(riuscita(page)).toHaveCount(0);
    await datiRimasti(page, email);
  });
}

for (const [caso, gestisci] of [
  ['rete assente', (route: Route) => route.abort()],
  ['risposta che non è JSON', (route: Route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Altro</h1>' })],
] as const) {
  test(`${caso}: dice che non si sa se è arrivata`, async ({ page }) => {
    await page.route('**/api/demo', gestisci);
    await page.goto(PAGINA);
    const email = await compila(page);
    await invia(page).click();
    await expect(page.getByText(/non sappiamo se la richiesta è arrivata/i)).toBeVisible();
    await expect(riuscita(page)).toHaveCount(0);
    await datiRimasti(page, email);
    await expect(invia(page)).toBeEnabled();
  });
}

test('conferma non partita: è comunque una riuscita, con il messaggio ricevuto', async ({ page }) => {
  await page.route('**/api/demo', rispondi(200, { ok: true, conferma: false, messaggio: 'Messaggio di prova senza conferma.' }));
  await page.goto(PAGINA);
  await compila(page);
  await invia(page).click();
  await expect(page.getByText('Messaggio di prova senza conferma.')).toBeVisible();
});

test('conferma respinta dalla posta: la richiesta arriva e la pagina dice che la conferma non è partita', async ({ page }) => {
  await page.goto(PAGINA);
  await compila(page);
  const email = `${SENZA_CONFERMA}${nuovaEmail()}`;
  await campo(page, 'email').fill(email);
  await aspetta(page);
  await invia(page).click();
  await expect(page.getByText(/ci è arrivata.*non devi rifare nulla.*conferma.*non è partita/i)).toBeVisible();
  // La richiesta è una sola, per noi: nessuna conferma a chi scrive.
  await expect.poll(() => postaDi(email).length).toBe(1);
  expect(postaDi(email)[0]!.a).not.toContain(email);
});

test('solo con la tastiera si compila e si invia', async ({ page, browserName }) => {
  await page.goto(PAGINA);
  const email = nuovaEmail();
  await campo(page, 'nome').focus();
  await page.keyboard.type('Giulia Prova');
  const avanti = async (nome: string) => {
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
      if (await campo(page, nome).evaluate((e) => e === document.activeElement)) return;
    }
    throw new Error(`con Tab non si arriva a «${nome}»`);
  };
  await avanti('email');
  await page.keyboard.type(email);
  await campo(page, 'attivita').selectOption('bar');
  await campo(page, 'attivita').focus();
  await avanti('sedi');
  await page.keyboard.type('1');
  await avanti('messaggio');
  await avanti('privacy');
  await page.keyboard.press('Space');
  await expect(campo(page, 'privacy')).toBeChecked();
  await aspetta(page);
  await campo(page, 'email').press('Enter');
  await expect(riuscita(page).first()).toBeVisible();
});

test.describe('senza JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('giusto: porta alla pagina di conferma, senza dati nell’indirizzo', async ({ page }) => {
    await page.goto(PAGINA);
    const email = await compila(page);
    await invia(page).click();
    await expect(page).toHaveURL(/\/richiesta-ricevuta\/$/);
    await expect(riuscita(page).first()).toBeVisible();
    await expect.poll(() => postaDi(email).length).toBe(2);
  });

  test('servizio email spento: una pagina lo dice e dà il contatto', async ({ page }) => {
    await page.goto(`${SITO_SPENTO}${PAGINA}`);
    await compila(page);
    await invia(page).click();
    await expect(page.getByText('aiuto@esempio.it').first()).toBeVisible();
    await expect(riuscita(page)).toHaveCount(0);
  });
});
