/**
 * crm-sicurezza, S-35: HTML e script scritti da operatori e clienti restano testo nel browser vero.
 * Le violazioni della CSP e gli errori in console li ferma già il controllo di `fixture.ts`.
 */
import type { Page } from '@playwright/test';
import { entra } from '../aiuti.js';
import { expect, test } from '../fixture.js';
import { aziendaLibera, chiama, pannello, riga, unico, ZAFFERANO } from '../pagina-lavoro.js';
import { registro, type RigaRegistro } from '../registro.js';
import { scheda } from '../scheda.js';

const IMMAGINE = '<img src=x onerror=alert(1)>';
const SCRIPT = '<script>alert(1)</script>';
const COLLEGAMENTO = '<a href="javascript:alert(1)">qui</a> javascript:alert(1)';

/** Nessuna finestra, nessun elemento nato dai testi. */
async function restaTesto(page: Page): Promise<void> {
  const nati = await page.evaluate(
    () =>
      document.querySelectorAll(
        'img[src="x"], [onerror], a[href^="javascript:" i], body script:not([src])',
      ).length,
  );
  expect(nati, 'elementi nati dai testi').toBe(0);
}

test('S-35: note, promemoria, referenti ed etichette ostili si vedono come testo', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  const finestre: string[] = [];
  page.on('dialog', (d) => {
    finestre.push(d.message());
    void d.dismiss();
  });
  await entra(page, operatori, operatoreDiProcesso);
  const { id } = await aziendaLibera(page, ZAFFERANO);
  const crea = async (percorso: string, corpo: unknown): Promise<string> => {
    const r = await chiama(page, 'POST', percorso, corpo);
    expect(r.stato, percorso).toBe(201);
    return (r.corpo as { id: string }).id;
  };
  const sessione = await chiama(page, 'GET', '/api/sessione');
  const io = (sessione.corpo as { operatore: { id: string } }).operatore.id;
  const chiave = () => page.evaluate(() => crypto.randomUUID());

  const nota = `${unico('Nota')} ${SCRIPT}\n${IMMAGINE} ${COLLEGAMENTO}`;
  const titolo = `${unico('Fare')} ${IMMAGINE}`;
  const persona = `${unico('Rif')} ${SCRIPT}`;
  // Al massimo 40 caratteri.
  const etichetta = `${unico('')}${IMMAGINE}`.trim();

  const idNota = await crea(`/api/aziende/${id}/note`, {
    tipo: 'altro',
    testo: nota,
    chiave: await chiave(),
  });
  const idPromemoria = await crea(`/api/aziende/${id}/promemoria`, {
    titolo,
    scadenza: '2030-01-15',
    assegnatarioId: io,
    chiave: await chiave(),
  });
  const idReferente = await crea(`/api/aziende/${id}/referenti`, {
    nome: persona,
    ruolo: IMMAGINE,
    telefono: null,
    email: null,
    principale: false,
  });
  // Non si mette su nessuna azienda: cambierebbe l'elenco mentre altre prove lo confrontano.
  const idEtichetta = await crea('/api/etichette', { nome: etichetta, colore: 'critico' });
  const rimessi: number[] = [];
  try {
    await page.goto(`/aziende/${id}`);
    const vista = riga(page, 'Note dell’azienda', nota.slice(0, 13)).locator('bdi');
    await expect(vista).toHaveCount(1);
    expect(await vista.evaluate((e) => e.textContent)).toBe(nota);
    await expect(page.getByText(titolo, { exact: true })).toBeVisible();
    await expect(page.getByText(persona, { exact: true }).first()).toBeVisible();
    await restaTesto(page);

    await page.goto('/promemoria');
    await expect(page.getByText(titolo, { exact: true })).toBeVisible();
    await restaTesto(page);

    // Nel titolo della conferma il nome dell'etichetta è dentro una frase.
    await page.goto('/impostazioni?parte=etichette');
    await page.getByRole('button', { name: `Elimina: ${etichetta}`, exact: true }).click();
    await expect(pannello(page, `Eliminare «${etichetta}»?`)).toBeVisible();
    await restaTesto(page);

    // Il registro dice che cosa è successo, senza i testi.
    await page.goto('/registro');
    await expect(page.getByText('Ha scritto una nota').first()).toBeVisible();
    await expect(page.getByText(nota.slice(0, 13))).toHaveCount(0);
    await restaTesto(page);
  } finally {
    // Appena creati e mai cambiati: la versione è la prima.
    const versione = 1;
    for (const [metodo, percorso, corpo] of [
      ['DELETE', `/api/note/${idNota}`, { versione }],
      ['PUT', `/api/promemoria/${idPromemoria}`, { stato: 'annullato', versione }],
      ['DELETE', `/api/referenti/${idReferente}`, { versione }],
      ['DELETE', `/api/etichette/${idEtichetta}`, undefined],
    ] as const) {
      rimessi.push((await chiama(page, metodo, percorso, corpo)).stato);
    }
  }
  expect(rimessi, 'dati rimessi a posto').toEqual([204, 200, 204, 204]);
  expect(finestre).toEqual([]);
});

test('S-35: nome dell’azienda, sedi ed etichette ostili nella scheda', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  const finestre: string[] = [];
  page.on('dialog', (d) => {
    finestre.push(d.message());
    void d.dismiss();
  });
  await entra(page, operatori, operatoreDiProcesso);
  const { id } = await aziendaLibera(page, ZAFFERANO);
  const nome = `${SCRIPT}${IMMAGINE}`;
  // La scheda è quella vera, letta dalla pagina: cambiano solo i testi, senza toccare la demo.
  const vera = await scheda(page, id);
  expect(vera.azienda.sedi.length).toBeGreaterThan(0);
  const ostile = {
    ...vera,
    azienda: {
      ...vera.azienda,
      ragioneSociale: nome,
      sedi: vera.azienda.sedi.map((s) => ({ ...s, nome: IMMAGINE, comune: SCRIPT })),
    },
    etichette: [{ id, nome: `Etichetta ${IMMAGINE}`, colore: 'critico' }],
  };
  await page.route(`**/api/aziende/${id}`, (rotta) => rotta.fulfill({ json: ostile }));
  await page.goto(`/aziende/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(nome);
  await expect(page.getByText(`Etichetta ${IMMAGINE}`, { exact: true })).toBeVisible();
  // Nome e comune della sede, nel riquadro dei dati.
  await expect(page.getByText(SCRIPT).last()).toBeVisible();
  // Il nome non finisce nemmeno nella cronologia del browser.
  expect(await page.title()).not.toContain('alert');
  await restaTesto(page);
  expect(finestre).toEqual([]);
});

test('S-35, F-353: il motivo ostile di un cambio resta testo nel registro', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  const finestre: string[] = [];
  page.on('dialog', (d) => {
    finestre.push(d.message());
    void d.dismiss();
  });
  await entra(page, operatori, operatoreDiProcesso);
  // Una riga vera, letta dalla pagina: cambiano solo azione e dettagli, perché ciò che si scrive nel
  // registro ci resta per sempre.
  const [vera] = (await registro(page)).righe;
  if (!vera) throw new Error('registro vuoto');
  const cambio = (
    azione: string,
    prima: object,
    dopo: object,
    causale: string,
    motivo: string,
  ) => ({
    azione,
    dettagli: { prima, dopo, causale, motivo },
  });
  const motivi = [
    `${SCRIPT} ${IMMAGINE}`,
    COLLEGAMENTO,
    // Lungo quanto si può, e con un carattere che gira il verso del testo.
    `\u202e${IMMAGINE}${'x'.repeat(500 - IMMAGINE.length - 1)}`,
  ] as const;
  const fuoriPosto = `Fuori posto ${IMMAGINE}`;
  const righe: RigaRegistro[] = [
    cambio(
      'azienda.stato_cambiato',
      { stato: 'attivo' },
      { stato: 'sospeso' },
      'sospensione',
      motivi[0],
    ),
    cambio(
      'azienda.piano_cambiato',
      { piano: 'base' },
      { piano: 'pro' },
      'cambio_piano',
      motivi[1],
    ),
    cambio(
      'azienda.eccezioni_cambiate',
      { sso: null },
      { sso: true },
      'cambio_funzioni',
      motivi[2],
    ),
    // Per ogni altra azione, conosciuta o no, un motivo libero non si mostra.
    { azione: 'azienda.aperta', dettagli: { motivo: fuoriPosto } },
    { azione: 'azione.sconosciuta', dettagli: { motivo: fuoriPosto } },
  ].map((r, n) => ({ ...vera, ...r, progressivo: 1000 - n }));
  await page.route(
    (url) => url.pathname === '/api/registro',
    (rotta) => rotta.fulfill({ json: { righe, altre: false } }),
  );
  await page.goto('/registro');

  const elenco = page.getByRole('region', { name: 'Righe del registro' });
  const mostrati = elenco.locator('bdi');
  await expect(mostrati).toHaveCount(motivi.length);
  expect(await mostrati.allTextContents()).toEqual([...motivi]);
  // Un carattere che gira il verso non tocca le parole del CRM intorno.
  expect(await mostrati.evaluateAll((e) => e.map((x) => getComputedStyle(x).unicodeBidi))).toEqual(
    motivi.map(() => 'isolate'),
  );
  // Le altre due righe ci sono, senza il loro motivo.
  await expect(elenco.getByText('Ha aperto la scheda')).toBeVisible();
  await expect(page.getByText('Fuori posto')).toHaveCount(0);
  expect(await page.title()).not.toContain('alert');
  await restaTesto(page);
  expect(finestre).toEqual([]);
});
