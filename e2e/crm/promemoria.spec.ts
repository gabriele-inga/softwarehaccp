/**
 * Funzione 4, i promemoria (piano delle prove, C5, C6, C9 e C10). Ogni prova ha un operatore suo e
 * nella pagina guarda solo i suoi, con «Di chi»: le altre prove non disturbano.
 */
import type { Page } from '@playwright/test';
import { entra, titolo } from './aiuti.js';
import { expect, test } from './fixture.js';
import { data } from './pagina-elenco.js';
import {
  azioni,
  aziendaLibera,
  chiama,
  pannello,
  riga,
  salva,
  unico,
  ZAFFERANO,
} from './pagina-lavoro.js';
import { righeNelDatabase } from './registro.js';
import { piuGiorni } from './scheda.js';
import { giornoRoma } from './verifica/calcolo.js';

const ELENCO = 'Promemoria';

async function crea(
  page: Page,
  aziendaId: string,
  assegnatarioId: string,
  scadenza: string,
  cosa: string,
): Promise<string> {
  const nome = unico(cosa);
  const r = await chiama(page, 'POST', `/api/aziende/${aziendaId}/promemoria`, {
    titolo: nome,
    scadenza,
    assegnatarioId,
    chiave: crypto.randomUUID(),
  });
  expect(r.stato).toBe(201);
  return nome;
}

test('C5: dalla scheda alla pagina, ognuno nel gruppo della sua data', async ({
  page,
  operatori,
  operatore,
}) => {
  await entra(page, operatori, operatore);
  const { id } = await aziendaLibera(page, ZAFFERANO);
  await page.goto(`/aziende/${id}`);
  const oggi = giornoRoma(new Date());

  // Il primo dalla pagina: parte da domani e da chi è entrato.
  await page.getByRole('button', { name: 'Nuovo promemoria' }).click();
  const nuovo = pannello(page, 'Nuovo promemoria');
  await expect(nuovo.getByLabel('Quando')).toHaveValue(piuGiorni(oggi, 1));
  await expect(nuovo.getByLabel('Chi lo fa')).toHaveValue(operatore.id);
  await nuovo.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(nuovo.getByText('Questo campo serve.')).toBeVisible();
  const domani = unico('Richiamare');
  await nuovo.getByLabel('Che cosa c’è da fare').fill(domani);
  await salva(nuovo);
  await expect(riga(page, ELENCO, domani)).toContainText('Domani');

  const altri = {
    ieri: await crea(page, id, operatore.id, piuGiorni(oggi, -1), 'Ieri'),
    oggi: await crea(page, id, operatore.id, oggi, 'Oggi'),
    sette: await crea(page, id, operatore.id, piuGiorni(oggi, 7), 'Fra sette'),
    otto: await crea(page, id, operatore.id, piuGiorni(oggi, 8), 'Fra otto'),
  };
  await page.goto('/promemoria');
  await expect(titolo(page, 'Promemoria')).toBeVisible();
  await page.getByLabel('Di chi').selectOption(operatore.id);
  await expect(page).toHaveURL(new RegExp(`[?&]chi=${operatore.id}`));
  for (const [gruppo, attesi] of [
    ['Scaduti', [[altri.ieri, `Scaduto da 1 giorno (${data(piuGiorni(oggi, -1))})`]]],
    ['Oggi', [[altri.oggi, 'Oggi']]],
    [
      'Prossimi 7 giorni',
      [
        [domani, 'Domani'],
        [altri.sette, `Per il ${data(piuGiorni(oggi, 7))}`],
      ],
    ],
    ['Più avanti', [[altri.otto, `Per il ${data(piuGiorni(oggi, 8))}`]]],
  ] as const) {
    const voci = page.getByRole('list', { name: gruppo, exact: true }).locator('> li');
    await expect(voci, gruppo).toHaveCount(attesi.length);
    for (const [i, [nome, quando]] of attesi.entries()) {
      await expect(voci.nth(i)).toContainText(nome);
      await expect(voci.nth(i)).toContainText(quando);
      await expect(voci.nth(i).getByRole('link', { name: ZAFFERANO })).toBeVisible();
    }
  }
  // Nell'indirizzo mai titoli né nomi.
  expect(decodeURIComponent(page.url())).not.toContain('Richiamare');
});

test('C6, C10: fatto con com’è andata: la nota è nella scheda, e si può riaprire', async ({
  page,
  operatori,
  operatore,
}) => {
  await entra(page, operatori, operatore);
  const { id } = await aziendaLibera(page, ZAFFERANO);
  const oggi = giornoRoma(new Date());
  const nome = await crea(page, id, operatore.id, oggi, 'Sentire il titolare');
  await page.goto(`/promemoria?chi=${operatore.id}`);
  await page.getByRole('button', { name: `Segna come fatto: ${nome}` }).click();
  const fatto = pannello(page, 'Promemoria fatto');
  const esito = unico('Ha confermato');
  await fatto.getByLabel('Com’è andata?').fill(esito);
  await fatto.getByLabel('Crea un promemoria per risentirlo').check();
  const risentire = unico('Risentire');
  await fatto.getByLabel('Che cosa c’è da fare').fill(risentire);
  await expect(fatto.getByLabel('Quando')).toHaveValue(piuGiorni(oggi, 7));
  await salva(fatto, 'Segna come fatto');
  await expect(riga(page, 'Oggi', nome)).toHaveCount(0);
  await expect(riga(page, 'Prossimi 7 giorni', risentire)).toHaveCount(1);

  await page
    .getByRole('group', { name: 'Quali promemoria' })
    .getByRole('button', { name: 'Fatti' })
    .click();
  const chiuso = riga(page, 'Fatti negli ultimi 30 giorni', nome);
  await expect(chiuso).toContainText(`Fatto da ${operatore.nome} il ${data(oggi)}`);
  await chiuso.getByRole('link', { name: ZAFFERANO }).click();
  await expect(riga(page, 'Note dell’azienda', esito)).toContainText(operatore.nome);
  await expect(riga(page, ELENCO, nome)).toHaveCount(0);

  await page.goto(`/promemoria?chi=${operatore.id}&vista=fatti`);
  await page.getByRole('button', { name: `Riapri: ${nome}` }).click();
  await expect(riga(page, 'Fatti negli ultimi 30 giorni', nome)).toHaveCount(0);
  await page.goto(`/promemoria?chi=${operatore.id}`);
  await expect(riga(page, 'Oggi', nome)).toHaveCount(1);

  // Tolto: sparisce dagli elenchi.
  await page.getByRole('button', { name: `Modifica: ${nome}` }).click();
  await pannello(page, 'Modifica il promemoria')
    .getByRole('button', { name: 'Togli il promemoria' })
    .click();
  await salva(pannello(page, 'Togliere il promemoria?'), 'Togli');
  await expect(riga(page, 'Oggi', nome)).toHaveCount(0);

  const fatte = await azioni(operatore.id);
  expect(fatte).toMatchObject({
    'promemoria.creato': 2,
    'promemoria.completato': 1,
    'promemoria.riaperto': 1,
    'promemoria.modificato': 1,
  });
  // docs/12-crm.md: la nota d'esito sta nella riga del completamento, con il suo id, non in una sua.
  expect(fatte).not.toHaveProperty(['nota.creata']);
  const completato = (await righeNelDatabase(operatore.id)).find(
    (r) => r.azione === 'promemoria.completato',
  );
  const note = (await chiama(page, 'GET', `/api/aziende/${id}/note`)).corpo as {
    note: { id: string; testo: string }[];
  };
  const nota = note.note.find((n) => n.testo === esito);
  expect(nota).toBeDefined();
  expect(completato?.dettagli).toMatchObject({ conEsito: true, nota: nota?.id });
});

test('C9: doppio clic su «Salva»: un promemoria solo', async ({ page, operatori, operatore }) => {
  await entra(page, operatori, operatore);
  const { id } = await aziendaLibera(page, ZAFFERANO);
  await page.goto(`/aziende/${id}`);
  await page.getByRole('button', { name: 'Nuovo promemoria' }).click();
  const nuovo = pannello(page, 'Nuovo promemoria');
  const nome = unico('Doppio clic');
  await nuovo.getByLabel('Che cosa c’è da fare').fill(nome);
  await nuovo.getByRole('button', { name: 'Salva', exact: true }).dblclick();
  await expect(nuovo).toHaveCount(0);
  await expect(riga(page, ELENCO, nome)).toHaveCount(1);
  expect((await azioni(operatore.id))['promemoria.creato']).toBe(1);
});
