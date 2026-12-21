/**
 * Funzione 5, stato, piano e funzioni (F-353): tutto ciò che NON deve cambiare niente (piano delle
 * prove, P7, P8, P10, P11). Qui le prove girano insieme alle altre, quindi nessuna riesce a fare un
 * cambio: quelli veri stanno in `ricalcolo/cambi.prova.ts`, su aziende create apposta.
 */
import type { Page } from '@playwright/test';
import {
  bersagliPiccoli,
  codiceSbagliato,
  entra,
  senzaScorrimentoOrizzontale,
  violazioniAxe,
} from './aiuti.js';
import { aspettaIlCalcolo, cercaAziende } from './elenco.js';
import { expect, test as base } from './fixture.js';
import {
  ERRORI,
  fotografia,
  PannelloCambio,
  PASSAGGI,
  scelta,
  type Stato,
} from './pagina-cambi.js';
import { aziendaLibera, azioni, chiama } from './pagina-lavoro.js';

/** Azienda di esempio in prova, con il piano Base: la usano solo prove che leggono. */
const CHIOSCO = 'Chiosco Senza Partita IVA (esempio)';
const MOTIVO = 'Prova che non deve cambiare niente';
const SOSPENDI = scelta('prova', 'sospeso');
const CONFERMA = 'Sospendi l’azienda';

const test = base.extend<{ id: string; invii: string[] }>({
  /**
   * Per ogni prova: la scheda aperta, e alla fine l'azienda, l'elenco e i due registri devono essere
   * come all'inizio.
   */
  id: [
    async ({ page, operatori, operatore }, use) => {
      await entra(page, operatori, operatore);
      await aspettaIlCalcolo(page);
      const { id } = await aziendaLibera(page, CHIOSCO);
      const prima = await fotografia(id);
      expect(prima, 'da dove si parte').toMatchObject({ stato: 'prova', piano: 'base' });
      await page.goto(`/aziende/${id}`);
      await use(id);
      expect(await fotografia(id), 'non è cambiato niente').toEqual(prima);
      const scritte = Object.keys(await azioni(operatore.id));
      expect(scritte.filter((a) => /_cambiat[oe]$/.test(a))).toEqual([]);
    },
    { auto: true },
  ],
  /** I cambi partiti dal browser. */
  invii: async ({ page }, use) => {
    const partiti: string[] = [];
    page.on('request', (r) => {
      const { pathname } = new URL(r.url());
      if (r.method() === 'POST' && /\/(stato|piano|eccezioni)$/.test(pathname)) {
        partiti.push(pathname);
      }
    });
    await use(partiti);
  },
});

/** Il pannello dello stato con «Sospendi» già scelto. */
async function sospensione(page: Page): Promise<PannelloCambio> {
  const p = new PannelloCambio(page, 'stato');
  await p.apri();
  await p.scegli(SOSPENDI);
  return p;
}

test('P7: senza scelta, motivo, nome o codice non parte niente', async ({ page, invii }) => {
  for (const [quale, pulsante] of [
    ['stato', 'Cambia lo stato'],
    ['piano', 'Cambia il piano'],
    ['funzioni', 'Cambia le funzioni'],
  ] as const) {
    const p = new PannelloCambio(page, quale);
    await p.apri();
    await expect(
      p.finestra.getByRole(quale === 'funzioni' ? 'combobox' : 'radio').first(),
    ).toBeVisible();
    await p.conferma(pulsante).click();
    await expect(p.finestra.getByRole('alert')).toContainText(ERRORI.scegliPrima);
    await p.finestra.getByRole('button', { name: 'Annulla', exact: true }).click();
    await expect(p.finestra).toHaveCount(0);
  }

  const p = await sospensione(page);
  await p.conferma(CONFERMA).click();
  await expect(p.motivo).toBeFocused();
  for (const frase of [ERRORI.motivoCorto, ERRORI.nomeVuoto, ERRORI.codiceCorto]) {
    await expect(p.finestra.getByText(frase, { exact: true })).toBeVisible();
  }
  for (const [motivo, frase] of [
    ['troppo co', ERRORI.motivoCorto],
    ['a              b', ERRORI.motivoCorto],
    ['x'.repeat(501), ERRORI.motivoLungo],
  ] as const) {
    await p.compila({ motivo, nome: CHIOSCO, codice: '000000' });
    await p.conferma(CONFERMA).click();
    await expect(p.finestra.getByText(frase, { exact: true })).toBeVisible();
  }
  expect(invii, 'richieste partite').toEqual([]);
});

test('P7: nome o codice sbagliato, e il codice buono non si spreca', async ({
  page,
  operatori,
  operatore,
  invii,
}) => {
  const p = await sospensione(page);
  const codice = await operatori.codice(operatore);
  for (const nome of [CHIOSCO.toUpperCase(), CHIOSCO.slice(0, -1)]) {
    await p.compila({ motivo: MOTIVO, nome, codice });
    await p.conferma(CONFERMA).click();
    await expect(p.finestra.getByText(ERRORI.nomeDiverso, { exact: true })).toBeVisible();
    await expect(p.nome).toBeFocused();
    await expect(p.codice).toHaveValue(codice);
    await expect(p.motivo).toHaveValue(MOTIVO);
  }
  await p.compila({ motivo: MOTIVO, nome: CHIOSCO, codice: codiceSbagliato(operatore.chiave) });
  await p.conferma(CONFERMA).click();
  await expect(p.finestra.getByText(ERRORI.codiceSbagliato, { exact: true })).toBeVisible();
  await expect(p.codice).toHaveValue('');
  await expect(p.motivo).toHaveValue(MOTIVO);
  expect(invii).toHaveLength(3);
  // Il nome sbagliato non conta tra i tentativi, il codice sì.
  expect((await azioni(operatore.id))['profilo.conferma_errata']).toBe(1);
});

test('P8: Annulla ed Esc chiudono, e non resta niente di scritto', async ({ page, invii }) => {
  const p = await sospensione(page);
  // Solo una scelta: si chiude subito.
  await p.finestra.getByRole('button', { name: 'Annulla', exact: true }).click();
  await expect(p.finestra).toHaveCount(0);

  await p.apri();
  await p.scegli(SOSPENDI);
  await p.compila({ motivo: MOTIVO, nome: CHIOSCO, codice: '123456' });
  await page.keyboard.press('Escape');
  const domanda = page.getByRole('alertdialog', { name: 'Vuoi uscire senza salvare?' });
  await expect(domanda).toBeVisible();
  await domanda.getByRole('button', { name: 'Resta qui' }).click();
  await expect(domanda).toHaveCount(0);
  await expect(p.motivo).toHaveValue(MOTIVO);
  await p.abbandona();

  await p.apri();
  await expect(p.finestra.getByRole('radio', { checked: true })).toHaveCount(0);
  await p.scegli(SOSPENDI);
  for (const campo of [p.motivo, p.nome, p.codice]) await expect(campo).toHaveValue('');
  expect(invii).toEqual([]);
});

for (const [stato, tipo, corpo, frase] of [
  [503, 'application/json', '{"errore":{"codice":"OCCUPATO","messaggio":"x"}}', ERRORI.occupato],
  [500, 'application/json', '{"errore":{"codice":"INTERNO","messaggio":"x"}}', ERRORI.forseFatto],
  // La pagina d'errore di chi sta davanti al servizio.
  [502, 'text/html', '<h1>Bad Gateway</h1>', ERRORI.forseFatto],
] as const) {
  test(`Risposta ${String(stato)}: la pagina lo dice, il motivo resta e parte un invio solo`, async ({
    page,
    id,
    invii,
  }) => {
    let rispondi = (): void => undefined;
    const via = new Promise<void>((fatto) => {
      rispondi = fatto;
    });
    await page.route(`**/api/aziende/${id}/stato`, async (rotta) => {
      await via;
      await rotta.fulfill({ status: stato, contentType: tipo, body: corpo });
    });
    const p = await sospensione(page);
    await p.compila({ motivo: MOTIVO, nome: CHIOSCO, codice: '123456' });
    await p.conferma(CONFERMA).dblclick();
    // A invio partito chiudere non annullerebbe niente: non si può.
    await expect(p.conferma('Invio in corso…')).toBeDisabled();
    await expect(p.finestra.getByRole('button', { name: 'Annulla' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(p.finestra).toBeVisible();
    rispondi();
    await expect(p.finestra.getByRole('alert')).toContainText(frase);
    await expect(p.motivo).toHaveValue(MOTIVO);
    await expect(p.codice).toHaveValue('');
    expect(invii).toHaveLength(1);
  });
}

test('P10: solo i passaggi possibili sono proposti, gli altri il servizio li rifiuta', async ({
  page,
  operatori,
  operatore,
}) => {
  const tutti = Object.keys(PASSAGGI) as Stato[];
  for (const da of tutti) {
    await test.step(da, async () => {
      const [azienda] = (await cercaAziende(page, { stato: da, perPagina: 1 })).aziende;
      if (!azienda) throw new Error(`nessuna azienda: ${da}`);
      const prima = await fotografia(azienda.id);
      await page.goto(`/aziende/${azienda.id}`);
      const p = new PannelloCambio(page, 'stato');
      await p.apri();
      const voci = p.finestra.locator('label').filter({ has: page.getByRole('radio') });
      await expect(voci).toHaveCount(PASSAGGI[da].length);
      const lette = (await voci.allInnerTexts()).map((v) => v.replace(/\s+/g, ' ').trim());
      expect(lette.sort()).toEqual(PASSAGGI[da].map((a) => scelta(da, a)).sort());

      const invia = async (nuovoStato: Stato, causale: string) => {
        const r = await chiama(page, 'POST', `/api/aziende/${azienda.id}/stato`, {
          statoAttuale: da,
          nuovoStato,
          causale,
          motivo: MOTIVO,
          confermaNome: azienda.ragioneSociale,
          codice: await operatori.codice(operatore),
        });
        const { errore } = r.corpo as { errore?: { codice: string } };
        return [r.stato, errore?.codice];
      };
      const rifiuto = [400, 'CAMBIO_NON_AMMESSO'];
      for (const a of tutti.filter((s) => !PASSAGGI[da].includes(s))) {
        expect(await invia(a, 'correzione'), `${da} → ${a}`).toEqual(rifiuto);
      }
      // Passaggio giusto, ma con la causale di un altro.
      expect(await invia(PASSAGGI[da][0] ?? da, 'cambio_piano')).toEqual(rifiuto);
      expect(await fotografia(azienda.id)).toEqual(prima);
    });
  }
});

test('P11: con la tastiera del telefono aperta si compila e si conferma', async ({
  page,
  operatori,
  operatore,
}, info) => {
  test.skip(!info.project.name.endsWith('mobile'), 'Vale solo per il telefono');
  const p = await sospensione(page);
  expect(await bersagliPiccoli(page)).toEqual([]);
  // La tastiera si prende quasi metà dello schermo.
  await page.setViewportSize({ width: 360, height: 400 });
  const conferma = p.conferma(CONFERMA);
  const codice = await operatori.codice(operatore);
  for (const [campo, testo] of [
    [p.motivo, MOTIVO],
    [p.nome, `${CHIOSCO} no`],
    [p.codice, codice],
  ] as const) {
    await campo.tap();
    // Al ritmo di una persona: con lo schermo basso Chromium perde i tasti che arrivano nei primi
    // centesimi di secondo dopo il tocco.
    await page.waitForTimeout(300);
    await campo.pressSequentially(testo, { delay: 40 });
    await expect(campo).toHaveValue(testo);
    await expect(campo).toBeInViewport();
    await expect(conferma).toBeInViewport({ ratio: 1 });
  }
  await senzaScorrimentoOrizzontale(page);
  await conferma.tap();
  await expect(p.finestra.getByText(ERRORI.nomeDiverso, { exact: true })).toBeVisible();
  await expect(p.nome).toBeFocused();
  await expect(p.nome).toBeInViewport();
});

for (const [colorScheme, tema] of [
  ['light', 'chiaro'],
  ['dark', 'scuro'],
] as const) {
  test.describe(`tema ${tema}`, () => {
    test.use({ colorScheme });

    test('axe sui tre pannelli, vuoti, compilati e con gli errori', async ({ page }) => {
      await expect(page.locator('html')).toHaveAttribute('data-tema', tema);
      const problemi: Record<string, string[]> = {};
      const controlla = async (nome: string) => {
        const v = await violazioniAxe(page);
        if (v.length > 0) problemi[nome] = v;
      };
      for (const quale of ['stato', 'piano', 'funzioni'] as const) {
        const p = new PannelloCambio(page, quale);
        await p.apri();
        await controlla(`${quale}, aperto`);
        await p.scegliQualcosa();
        await p.motivo.fill('corto');
        await controlla(`${quale}, scelto`);
        await p.finestra.locator('button[type="submit"]').click();
        await expect(p.finestra.getByText(ERRORI.motivoCorto, { exact: true })).toBeVisible();
        await controlla(`${quale}, con gli errori`);
        await p.abbandona();
      }
      expect(problemi).toEqual({});
    });
  });
}
