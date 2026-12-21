/**
 * Due operatori sulla stessa nota, sullo stesso promemoria o sullo stesso referente (F-356): chi
 * arriva secondo vede prima com'è adesso, e solo dopo decide. Due browser veri, ognuno con il suo
 * operatore; il secondo cambia i dati dalle pagine, come farebbe una persona.
 */
import type { BrowserContext, Locator, Page } from '@playwright/test';
import { bersagliPiccoli, entra, senzaScorrimentoOrizzontale, violazioniAxe } from './aiuti.js';
import { expect, test as base } from './fixture.js';
import type { OperatoreCrm } from './operatori.js';
import { data } from './pagina-elenco.js';
import {
  aziendaLibera,
  azioni,
  chiama,
  pannello,
  riga,
  salva,
  TRATTORIA,
  unico,
} from './pagina-lavoro.js';
import { piuGiorni, scheda } from './scheda.js';
import { giornoRoma } from './verifica/calcolo.js';

const NOTE = 'Note dell’azienda';
const PROMEMORIA = 'Promemoria';
/** Per un secondo il pulsante che conferma non risponde: nessuno ha ancora letto. */
const LETTURA_MS = 1200;

interface Collega {
  page: Page;
  operatore: OperatoreCrm;
}

const test = base.extend<{ id: string; collega: Collega; esiti: string[] }>({
  /** L'azienda, con il primo operatore già entrato in `page`. */
  id: async ({ page, operatori, operatore }, use) => {
    await entra(page, operatori, operatore);
    await use((await aziendaLibera(page, TRATTORIA)).id);
  },
  collega: async ({ browser, controllo, operatori }, use) => {
    const contesto: BrowserContext = await browser.newContext();
    controllo.segui(contesto);
    const page = await contesto.newPage();
    const operatore = await operatori.attivato();
    await entra(page, operatori, operatore);
    await use({ page, operatore });
    await contesto.close();
  },
  /** Le modifiche mandate dal primo operatore, con la risposta: «PUT 409». */
  esiti: async ({ page }, use) => {
    const visti: string[] = [];
    page.on('response', (r) => {
      const metodo = r.request().method();
      if (/^\/api\/(note|promemoria|referenti)\//.test(new URL(r.url()).pathname)) {
        if (metodo !== 'GET') visti.push(`${metodo} ${String(r.status())}`);
      }
    });
    await use(visti);
  },
});

const avviso = (modulo: Locator): Locator =>
  modulo.getByRole('group', { name: 'È cambiato intanto' });

async function crea(page: Page, percorso: string, corpo: object): Promise<string> {
  const r = await chiama(page, 'POST', percorso, corpo);
  expect(r.stato, percorso).toBe(201);
  return (r.corpo as { id: string }).id;
}

const creaNota = (page: Page, id: string, testo: string) =>
  crea(page, `/api/aziende/${id}/note`, { tipo: 'altro', testo, chiave: crypto.randomUUID() });

/** I testi delle note che il servizio ha adesso. */
async function testiSalvati(page: Page, id: string): Promise<string[]> {
  const r = await chiama(page, 'GET', `/api/aziende/${id}/note`);
  expect(r.stato).toBe(200);
  return (r.corpo as { note: { testo: string }[] }).note.map((n) => n.testo);
}

/**
 * Il secondo clic di un doppio clic, nel momento peggiore: appena il pulsante nuovo è disegnato al
 * posto di quello premuto. Lo fa la pagina: da fuori arriverebbe tardi, a tempi diversi.
 */
async function doppioClic(modulo: Locator, primo: string, secondo: string): Promise<void> {
  const page = modulo.page();
  const premuto = page.evaluate(
    (nome) =>
      new Promise<void>((risolvi) => {
        const guarda = () => {
          const pulsante = [...document.querySelectorAll<HTMLElement>('dialog[open] button')].find(
            (b) => b.textContent.trim() === nome,
          );
          if (!pulsante) {
            requestAnimationFrame(guarda);
            return;
          }
          // Due disegni: prima, nessuna persona potrebbe averlo visto né premuto.
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              pulsante.click();
              risolvi();
            }),
          );
        };
        guarda();
      }),
    secondo,
  );
  await modulo.getByRole('button', { name: primo, exact: true }).click();
  await premuto;
}

/**
 * Dopo aver letto, conferma. Se il doppio clic avesse già confermato, qui il pannello non ci
 * sarebbe più e la prova sarebbe rossa.
 */
async function confermaDopoAverLetto(modulo: Locator, pulsante: string): Promise<void> {
  await modulo.page().waitForTimeout(LETTURA_MS);
  await expect(avviso(modulo)).toBeVisible();
  await salva(modulo, pulsante);
}

async function apriNota(page: Page, id: string, testo: string, pulsante: string): Promise<Locator> {
  await page.goto(`/aziende/${id}`);
  await riga(page, NOTE, testo).getByRole('button', { name: pulsante, exact: true }).click();
  const modulo = pannello(
    page,
    pulsante === 'Modifica' ? 'Modifica la nota' : 'Eliminare la nota?',
  );
  await expect(modulo).toBeVisible();
  return modulo;
}

async function cambiaNota(page: Page, id: string, da: string, a: string): Promise<void> {
  const modulo = await apriNota(page, id, da, 'Modifica');
  await modulo.getByLabel('Tipo di nota').selectOption({ label: 'Demo' });
  await modulo.getByLabel('Testo').fill(a);
  await salva(modulo);
  await expect(riga(page, NOTE, a)).toHaveCount(1);
}

test('Nota cambiata dall’altro: prima si legge la sua, poi «Salva lo stesso»', async ({
  page,
  operatore,
  id,
  collega,
  esiti,
}, info) => {
  const [partenza, mio, suo] = [unico('Partenza'), unico('Testo mio'), unico('Testo del collega')];
  await creaNota(page, id, partenza);
  const modulo = await apriNota(page, id, partenza, 'Modifica');
  await modulo.getByLabel('Testo').fill(mio);
  await cambiaNota(collega.page, id, partenza, suo);

  await doppioClic(modulo, 'Salva', 'Salva lo stesso');
  await expect(avviso(modulo)).toBeFocused();
  await expect(avviso(modulo)).toContainText('Questa nota è cambiata dopo che l’hai aperta.');
  await expect(avviso(modulo)).toContainText(suo);
  await expect(avviso(modulo)).toContainText('Demo');
  await expect(avviso(modulo)).toContainText(`modificata da ${collega.operatore.nome}`);
  await expect(avviso(modulo)).toContainText('Il tuo testo non è ancora salvato.');
  await expect(modulo.getByLabel('Testo')).toHaveValue(mio);

  await test.step('l’avviso si legge nei due temi e sul telefono', async () => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      expect.soft(await violazioniAxe(page), colorScheme).toEqual([]);
    }
    await senzaScorrimentoOrizzontale(page);
    if (info.project.name.endsWith('mobile')) expect.soft(await bersagliPiccoli(page)).toEqual([]);
  });

  // Il doppio clic non ha coperto niente: nel servizio c'è ancora il testo del collega.
  const prima = await testiSalvati(page, id);
  expect(prima).toContain(suo);
  expect(prima).not.toContain(mio);
  expect(esiti).toEqual(['PUT 409']);

  await confermaDopoAverLetto(modulo, 'Salva lo stesso');
  expect(esiti).toEqual(['PUT 409', 'PUT 200']);
  await collega.page.reload();
  for (const p of [page, collega.page]) {
    await expect(riga(p, NOTE, mio)).toContainText(`${operatore.nome}, `);
    await expect(riga(p, NOTE, mio)).toContainText(`modificata da ${operatore.nome}, `);
    await expect(riga(p, NOTE, suo)).toHaveCount(0);
  }
  expect((await azioni(operatore.id))['nota.modificata']).toBe(1);
  expect((await azioni(collega.operatore.id))['nota.modificata']).toBe(1);
});

test('Chi rinuncia dopo l’avviso lascia il testo dell’altro, e lo trova nell’elenco', async ({
  page,
  operatore,
  id,
  collega,
  esiti,
}) => {
  const [partenza, suo] = [unico('Partenza'), unico('Testo del collega')];
  await creaNota(page, id, partenza);
  const modulo = await apriNota(page, id, partenza, 'Modifica');
  await modulo.getByLabel('Testo').fill(unico('Da buttare'));
  await cambiaNota(collega.page, id, partenza, suo);
  await modulo.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(avviso(modulo)).toContainText(suo);
  await modulo.getByRole('button', { name: 'Annulla', exact: true }).click();
  await page
    .getByRole('alertdialog', { name: 'Vuoi uscire senza salvare?' })
    .getByRole('button', { name: 'Esci senza salvare' })
    .click();
  await expect(modulo).toHaveCount(0);
  await expect(riga(page, NOTE, suo)).toContainText(`modificata da ${collega.operatore.nome}, `);
  await expect(riga(page, NOTE, partenza)).toHaveCount(0);
  expect(esiti).toEqual(['PUT 409']);
  expect(await azioni(operatore.id)).not.toHaveProperty(['nota.modificata']);
});

test('Eliminare una nota cambiata dall’altro: prima si legge, poi «Elimina lo stesso»', async ({
  page,
  id,
  collega,
  esiti,
}) => {
  const [partenza, suo] = [unico('Da eliminare'), unico('Aggiunta importante')];
  await creaNota(page, id, partenza);
  const conferma = await apriNota(page, id, partenza, 'Elimina');
  await cambiaNota(collega.page, id, partenza, suo);

  await doppioClic(conferma, 'Elimina', 'Elimina lo stesso');
  await expect(avviso(conferma)).toContainText(suo);
  await expect(avviso(conferma)).toContainText('Non è stato eliminato niente.');
  expect(await testiSalvati(page, id)).toContain(suo);

  await confermaDopoAverLetto(conferma, 'Elimina lo stesso');
  expect(esiti).toEqual(['DELETE 409', 'DELETE 204']);
  expect(await testiSalvati(page, id)).not.toContain(suo);
  await collega.page.reload();
  await expect(collega.page.getByRole('heading', { level: 1 })).toHaveText(TRATTORIA);
  await expect(riga(collega.page, NOTE, suo)).toHaveCount(0);
});

test('Nota eliminata intanto: il testo a metà resta e si salva come nota nuova', async ({
  page,
  operatore,
  id,
  collega,
  esiti,
}) => {
  const [partenza, mio] = [unico('Che sparisce'), unico('Scritto a metà')];
  await creaNota(page, id, partenza);
  const modulo = await apriNota(page, id, partenza, 'Modifica');
  await modulo.getByLabel('Testo').fill(mio);
  await salva(await apriNota(collega.page, id, partenza, 'Elimina'), 'Elimina');

  await doppioClic(modulo, 'Salva', 'Salva come nota nuova');
  await expect(avviso(modulo)).toContainText(
    'Questa nota è stata eliminata dopo che l’hai aperta.',
  );
  await expect(modulo.getByLabel('Testo')).toHaveValue(mio);
  // Il secondo clic non ha creato niente.
  expect(await testiSalvati(page, id)).not.toContain(mio);

  await confermaDopoAverLetto(modulo, 'Salva come nota nuova');
  expect(esiti).toEqual(['PUT 404']);
  await expect(riga(page, NOTE, partenza)).toHaveCount(0);
  await expect(riga(page, NOTE, mio)).toHaveCount(1);
  await expect(riga(page, NOTE, mio)).toContainText(operatore.nome);
  expect((await azioni(operatore.id))['nota.creata']).toBe(2);
});

test('Risposta persa: si salva di nuovo, senza un falso avviso e senza due modifiche', async ({
  page,
  operatore,
  id,
  rete,
  esiti,
}) => {
  const [partenza, mio] = [unico('Partenza'), unico('Salvato senza saperlo')];
  const percorso = `/api/note/${await creaNota(page, id, partenza)}`;
  const modulo = await apriNota(page, id, partenza, 'Modifica');
  await modulo.getByLabel('Testo').fill(mio);
  rete.senzaRisposta.push(percorso);
  await modulo.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(modulo.getByRole('alert')).toBeVisible();
  await expect(modulo.getByLabel('Testo')).toHaveValue(mio);
  rete.senzaRisposta.length = 0;
  await salva(modulo);
  expect(esiti).toEqual(['PUT 502', 'PUT 204']);
  await expect(riga(page, NOTE, mio)).toHaveCount(1);
  expect((await azioni(operatore.id))['nota.modificata']).toBe(1);
});

/** Un promemoria di `chi` e il suo modulo aperto nella scheda. */
async function apriPromemoria(page: Page, id: string, titolo: string): Promise<Locator> {
  await page.goto(`/aziende/${id}`);
  await page.getByRole('button', { name: `Modifica: ${titolo}`, exact: true }).click();
  const modulo = pannello(page, 'Modifica il promemoria');
  await expect(modulo).toBeVisible();
  return modulo;
}

const creaPromemoria = (page: Page, id: string, chi: string, titolo: string, scadenza: string) =>
  crea(page, `/api/aziende/${id}/promemoria`, {
    titolo,
    scadenza,
    assegnatarioId: chi,
    chiave: crypto.randomUUID(),
  });

test('Promemoria cambiato insieme: restano le modifiche di tutti e due, poi si toglie', async ({
  page,
  operatore,
  id,
  collega,
  esiti,
}) => {
  const oggi = giornoRoma(new Date());
  const [partenza, mio, suo] = [unico('Richiamare'), unico('Titolo mio'), unico('Titolo suo')];
  await creaPromemoria(page, id, operatore.id, partenza, piuGiorni(oggi, 3));
  const modulo = await apriPromemoria(page, id, partenza);
  await modulo.getByLabel('Che cosa c’è da fare').fill(mio);
  const altro = await apriPromemoria(collega.page, id, partenza);
  await altro.getByLabel('Quando').fill(piuGiorni(oggi, 20));
  await salva(altro);

  await doppioClic(modulo, 'Salva', 'Salva lo stesso');
  await expect(avviso(modulo)).toContainText('Questo promemoria è cambiato dopo che l’hai aperto.');
  await expect(avviso(modulo)).toContainText(partenza);
  await expect(avviso(modulo)).toContainText(`Quando: ${data(piuGiorni(oggi, 20))}`);
  await expect(modulo.getByLabel('Che cosa c’è da fare')).toHaveValue(mio);
  await confermaDopoAverLetto(modulo, 'Salva lo stesso');
  expect(esiti).toEqual(['PUT 409', 'PUT 200']);
  // Il titolo è mio, la data è del collega.
  await expect(riga(page, PROMEMORIA, mio)).toContainText(`Per il ${data(piuGiorni(oggi, 20))}`);

  await test.step('toglierlo dopo un cambio del collega', async () => {
    await (
      await apriPromemoria(page, id, mio)
    )
      .getByRole('button', { name: 'Togli il promemoria' })
      .click();
    const ancora = await apriPromemoria(collega.page, id, mio);
    await ancora.getByLabel('Che cosa c’è da fare').fill(suo);
    await salva(ancora);
    const conferma = pannello(page, 'Togliere il promemoria?');
    await doppioClic(conferma, 'Togli', 'Togli lo stesso');
    await expect(avviso(conferma)).toContainText(suo);
    await expect(avviso(conferma)).toContainText('Non è stato tolto.');
    await confermaDopoAverLetto(conferma, 'Togli lo stesso');
    expect(esiti).toEqual(['PUT 409', 'PUT 200', 'PUT 409', 'PUT 200']);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Nuovo promemoria' })).toBeVisible();
    await expect(riga(page, PROMEMORIA, suo)).toHaveCount(0);
  });
});

test('Promemoria chiuso intanto: quello che ho scritto resta, e non c’è niente da salvare', async ({
  page,
  operatore,
  id,
  collega,
  esiti,
}) => {
  const [partenza, mio] = [unico('Sentire'), unico('Scritto a metà')];
  await creaPromemoria(page, id, operatore.id, partenza, giornoRoma(new Date()));
  const modulo = await apriPromemoria(page, id, partenza);
  await modulo.getByLabel('Che cosa c’è da fare').fill(mio);
  await collega.page.goto(`/aziende/${id}`);
  await collega.page.getByRole('button', { name: `Segna come fatto: ${partenza}` }).click();
  await salva(pannello(collega.page, 'Promemoria fatto'), 'Segna come fatto');

  await modulo.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(avviso(modulo)).toContainText('è già stato segnato come fatto o tolto');
  await expect(modulo.getByLabel('Che cosa c’è da fare')).toHaveValue(mio);
  await expect(modulo.getByRole('button', { name: /Salva|Togli/ })).toHaveCount(0);
  await modulo.getByRole('button', { name: 'Annulla', exact: true }).click();
  await page
    .getByRole('alertdialog', { name: 'Vuoi uscire senza salvare?' })
    .getByRole('button', { name: 'Esci senza salvare' })
    .click();
  await expect(modulo).toHaveCount(0);
  await expect(riga(page, PROMEMORIA, partenza)).toHaveCount(0);
  expect(esiti).toEqual(['PUT 409']);
});

test('Referente cambiato insieme: restano le modifiche di tutti e due, poi si elimina', async ({
  page,
  id,
  collega,
  esiti,
}) => {
  const nome = unico('Rif');
  const idReferente = await crea(page, `/api/aziende/${id}/referenti`, {
    nome,
    ruolo: 'Cuoco',
    telefono: '000 0000001',
    email: null,
    principale: false,
  });
  const salvato = async () => (await scheda(page, id)).referenti.find((r) => r.id === idReferente);
  const apri = async (p: Page, pulsante: 'Modifica' | 'Elimina'): Promise<Locator> => {
    await p.goto(`/aziende/${id}`);
    await p.getByRole('button', { name: `${pulsante}: ${nome}`, exact: true }).click();
    return pannello(
      p,
      pulsante === 'Modifica' ? 'Modifica il referente' : 'Eliminare il referente?',
    );
  };
  const cambiaRuolo = async (ruolo: string) => {
    const altro = await apri(collega.page, 'Modifica');
    await altro.getByLabel('Ruolo').fill(ruolo);
    await salva(altro);
  };

  const modulo = await apri(page, 'Modifica');
  await modulo.getByLabel('Telefono').fill('000 0000002');
  await cambiaRuolo('Direttrice');
  await doppioClic(modulo, 'Salva', 'Salva lo stesso');
  await expect(avviso(modulo)).toContainText('Questo referente è cambiato dopo che l’hai aperto.');
  await expect(avviso(modulo)).toContainText('Ruolo: Direttrice');
  await expect(avviso(modulo)).toContainText('Telefono: 000 0000001');
  expect(await salvato()).toMatchObject({ ruolo: 'Direttrice', telefono: '000 0000001' });
  await confermaDopoAverLetto(modulo, 'Salva lo stesso');
  expect(await salvato()).toMatchObject({ ruolo: 'Direttrice', telefono: '000 0000002' });

  const conferma = await apri(page, 'Elimina');
  await cambiaRuolo('Socia');
  await doppioClic(conferma, 'Elimina', 'Elimina lo stesso');
  await expect(avviso(conferma)).toContainText('Ruolo: Socia');
  expect(await salvato()).toMatchObject({ ruolo: 'Socia' });
  await confermaDopoAverLetto(conferma, 'Elimina lo stesso');
  expect(await salvato()).toBeUndefined();
  expect(esiti).toEqual(['PUT 409', 'PUT 200', 'DELETE 409', 'DELETE 204']);
});
