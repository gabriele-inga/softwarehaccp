/** Un secondo operatore nel suo browser, per le prove di lavoro insieme (F-356, F-357, F-358). */
import { expect, type Page } from '@playwright/test';
import { entra } from './aiuti.js';
import { test as base } from './fixture.js';
import type { OperatoreCrm, Operatori } from './operatori.js';
import { chiama } from './pagina-lavoro.js';

export interface Collega {
  page: Page;
  operatore: OperatoreCrm;
}

export const test = base.extend<{ collega: Collega }>({
  collega: async ({ browser, controllo, operatori }, use) => {
    const contesto = await browser.newContext();
    controllo.segui(contesto);
    const page = await contesto.newPage();
    const operatore = await operatori.attivato();
    await entra(page, operatori, operatore);
    await use({ page, operatore });
    await contesto.close();
  },
});

/** Ciò che il servizio crea ha un id e, se si può cambiare, la versione da rimandare. */
export interface Creato {
  id: string;
  versione: number;
}

export async function crea(page: Page, percorso: string, corpo: object): Promise<Creato> {
  const r = await chiama(page, 'POST', percorso, corpo);
  expect(r.stato, percorso).toBe(201);
  return r.corpo as Creato;
}

export const creaNota = (page: Page, aziendaId: string, testo: string): Promise<Creato> =>
  crea(page, `/api/aziende/${aziendaId}/note`, {
    tipo: 'altro',
    testo,
    chiave: crypto.randomUUID(),
  });

export const creaPromemoria = (
  page: Page,
  aziendaId: string,
  { chi, titolo, scadenza }: { chi: string; titolo: string; scadenza: string },
): Promise<Creato> =>
  crea(page, `/api/aziende/${aziendaId}/promemoria`, {
    titolo,
    scadenza,
    assegnatarioId: chi,
    chiave: crypto.randomUUID(),
  });

/** Una modifica già riuscita nel servizio quando la promessa finisce. */
export async function cambia(
  page: Page,
  metodo: 'POST' | 'PUT' | 'DELETE',
  percorso: string,
  corpo?: object,
): Promise<unknown> {
  const r = await chiama(page, metodo, percorso, corpo);
  expect([200, 204], `${metodo} ${percorso}`).toContain(r.stato);
  return r.corpo;
}

/** Il collega cambia stato o piano di un'azienda, con il suo codice e il nome scritto giusto. */
export async function cambiaAzienda(
  { page, operatore }: Collega,
  operatori: Operatori,
  azienda: { id: string; nome: string },
  che: 'stato' | 'piano',
  valori: { causale: string } & Record<string, string>,
): Promise<void> {
  await cambia(page, 'POST', `/api/aziende/${azienda.id}/${che}`, {
    ...valori,
    motivo: 'Cambio fatto dal collega',
    confermaNome: azienda.nome,
    codice: await operatori.codice(operatore),
  });
}
