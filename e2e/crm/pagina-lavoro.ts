/**
 * Note, promemoria e moduli del lavoro commerciale (F-351) visti da chi li usa. Nomi riscritti a
 * mano da `apps/crm/src/web/i18n/lavoro.ts`. Le prove lavorano sulle due aziende della demo che
 * non sono tra quelle di esempio: nessun'altra prova ne controlla i dati commerciali.
 */
import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { cercaAziende, type RigaElenco } from './elenco.js';
import { righeNelDatabase } from './registro.js';
import { eGesto } from './rete.js';

export const TRATTORIA = 'Trattoria da Esempio S.r.l.';
export const ZAFFERANO = 'Zafferano Bistrot (demo)';

/** Un testo che nessun'altra prova scrive. */
export const unico = (testo: string): string => `${testo} ${randomUUID().slice(0, 8)}`;

export async function aziendaLibera(page: Page, nome: string): Promise<RigaElenco> {
  const trovata = (await cercaAziende(page, { cerca: nome })).aziende.find(
    (a) => a.ragioneSociale === nome,
  );
  if (!trovata) throw new Error(`${nome}: non è nell'elenco`);
  return trovata;
}

/** Una chiamata del servizio dalla pagina, per preparare e rimettere a posto. */
export async function chiama(
  page: Page,
  metodo: 'GET' | 'POST' | 'PUT' | 'DELETE',
  percorso: string,
  corpo?: unknown,
): Promise<{ stato: number; corpo: unknown }> {
  const r = await page.evaluate(
    async (c) => {
      // Come la pagina: le modifiche hanno sempre un corpo JSON, o il servizio le rifiuta (403).
      const modifica = c.metodo !== 'GET';
      const risposta = await fetch(c.percorso, {
        method: c.metodo,
        headers: {
          'x-requested-with': 'crm',
          ...(modifica ? { 'content-type': 'application/json' } : {}),
        },
        ...(modifica ? { body: JSON.stringify(c.corpo ?? {}) } : {}),
      });
      return { stato: risposta.status, testo: await risposta.text() };
    },
    { metodo, percorso, corpo },
  );
  return { stato: r.stato, corpo: r.testo === '' ? null : (JSON.parse(r.testo) as unknown) };
}

/** Pannello laterale o finestra di conferma, dal suo titolo. */
export const pannello = (page: Page, titolo: string | RegExp): Locator =>
  page.getByRole('dialog', { name: titolo });

/** Una riga di un elenco con nome, dal testo che contiene. */
export const riga = (page: Page, elenco: string, testo: string): Locator =>
  page.getByRole('list', { name: elenco, exact: true }).locator('> li').filter({ hasText: testo });

/** Le azioni di un operatore nel registro del CRM: quante volte ognuna. */
export async function azioni(operatoreId: string): Promise<Record<string, number>> {
  const conta: Record<string, number> = {};
  for (const { azione } of await righeNelDatabase(operatoreId)) {
    conta[azione] = (conta[azione] ?? 0) + 1;
  }
  return conta;
}

/**
 * Con la sola tastiera fino in fondo a un elenco che si allunga a pezzi: Invio sul pulsante finché
 * sparisce, poi il focus dev'essere sulla riga che dice che è finito. Durante il caricamento il
 * pulsante cambia nome: è finito solo quando lo dice la riga, non quando il nome non si trova.
 */
export async function finoInFondo(page: Page, pulsante: string): Promise<number> {
  const FINE = 'Non c’è altro da mostrare.';
  const altre = page.getByRole('button', { name: pulsante });
  await altre.focus();
  let pezzi = 0;
  for (let testo = pulsante; testo !== FINE; pezzi++) {
    expect(pezzi, 'i pezzi finiscono').toBeLessThan(80);
    await expect(altre).toBeFocused();
    const partita = page.waitForRequest((r) => eGesto(r));
    await page.keyboard.press('Enter');
    await (await (await partita).response())?.finished();
    await expect
      .poll(async () => {
        testo = await page.evaluate(() => document.activeElement?.textContent ?? '');
        return testo === pulsante || testo === FINE;
      }, 'il focus resta sul pulsante o passa alla riga finale')
      .toBe(true);
  }
  await expect(altre).toHaveCount(0);
  await expect(page.locator(':focus')).toHaveText(FINE);
  return pezzi;
}

/** Il pannello si chiude solo a salvataggio riuscito. */
export async function salva(modulo: Locator, pulsante = 'Salva'): Promise<void> {
  await modulo.getByRole('button', { name: pulsante, exact: true }).click();
  await expect(modulo).toHaveCount(0);
}
