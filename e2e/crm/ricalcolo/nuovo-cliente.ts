/** Un cliente registrato nel programma vero, solo per la prova che lo crea, e già in elenco. */
import { randomUUID } from 'node:crypto';
import { entra } from '../aiuti.js';
import { test as base } from '../due-operatori.js';
import { aspettaIlCalcolo } from '../elenco.js';
import type { Piano, Stato } from '../pagina-cambi.js';
import { Cliente, VERSO_IL_PROGRAMMA } from './programma.js';
import { ricalcola } from './ricalcolo.js';

type NuovoCliente = (dati: { nome?: string; stato: Stato; piano: Piano }) => Promise<Cliente>;

/** Con `nuovoCliente` l'operatore della prova è già entrato in `page`. */
export const test = base.extend<{ nuovoCliente: NuovoCliente }>({
  nuovoCliente: async ({ playwright, page, operatori, operatore }, use) => {
    await entra(page, operatori, operatore);
    await aspettaIlCalcolo(page);
    const aperti: { dispose: () => Promise<void> }[] = [];
    await use(async (dati) => {
      const api = await playwright.request.newContext(VERSO_IL_PROGRAMMA);
      aperti.push(api);
      const nome = dati.nome ?? `Cambi ${randomUUID().slice(0, 8)}`;
      const cliente = await Cliente.crea(api, { ...dati, nome });
      // Il CRM mette in elenco un cliente nuovo al calcolo dopo.
      await ricalcola();
      return cliente;
    });
    for (const api of aperti) await api.dispose();
    // Le altre prove trovano numeri aggiornati.
    await ricalcola();
  },
});
