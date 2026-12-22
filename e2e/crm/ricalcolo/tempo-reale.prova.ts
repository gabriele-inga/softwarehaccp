/**
 * F-358: ciò che salva un operatore compare da solo all'altro, senza un gesto. Il secondo salva con
 * chiamate vere del servizio; il primo guarda e non tocca niente. Una prova alla volta: le novità
 * valgono per tutti, e i cambi delle prove in parallelo si vedrebbero anche qui.
 */
import type { Locator, Page, Request } from '@playwright/test';
import { alloAccesso, entra, esci, FRASI, siLeggeESiTocca, titolo } from '../aiuti.js';
import {
  cambia,
  crea,
  creaNota,
  creaPromemoria,
  test as base,
  type Creato,
} from '../due-operatori.js';
import { aspettaIlCalcolo } from '../elenco.js';
import { expect } from '../fixture.js';
import { data, PaginaElenco, piano } from '../pagina-elenco.js';
import {
  aziendaLibera,
  chiama,
  pannello,
  riga,
  salva,
  TRATTORIA,
  unico,
  ZAFFERANO,
} from '../pagina-lavoro.js';
import { righeNelDatabase } from '../registro.js';
import { eAutomatica, eGesto } from '../rete.js';
import { piuGiorni, scheda } from '../scheda.js';
import { giornoRoma } from '../verifica/calcolo.js';
import { disattiva } from './ricalcolo.js';

const NOTE = 'Note dell’azienda';
const SCRIVI = 'Scrivi una nota';
/** Entro quanto deve comparire il cambio dell'altro: il segnale parte ogni 7 secondi. */
const DA_SOLO = { timeout: 15_000 };

const test = base.extend<{ id: string; richieste: Request[] }>({
  id: async ({ page, operatori, operatore }, use) => {
    await entra(page, operatori, operatore);
    await aspettaIlCalcolo(page);
    await use((await aziendaLibera(page, TRATTORIA)).id);
  },
  /** Le richieste di dati partite dal browser del primo operatore. */
  richieste: async ({ page }, use) => {
    const partite: Request[] = [];
    page.on('request', (r) => {
      if (new URL(r.url()).pathname.startsWith('/api/')) partite.push(r);
    });
    await use(partite);
  },
});
test.describe.configure({ timeout: 90_000 });

const percorsi = (richieste: Request[], quali: (r: Request) => boolean): string[] =>
  richieste.filter(quali).map((r) => `${r.method()} ${new URL(r.url()).pathname}`);

/** Apre una pagina e aspetta che abbia letto tutto: da qui in poi il primo non tocca niente. */
async function guarda(page: Page, percorso: string, richieste: Request[]): Promise<void> {
  await page.goto(percorso);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  richieste.length = 0;
}

/** L'avviso fisso in basso, con il suo «Aggiorna»: Clienti e Registro ne hanno anche un altro. */
const avvisoFisso = (page: Page, frase: string): Locator =>
  page.getByRole('status').filter({ hasText: frase });

/** Le righe della pagina anche con un pannello aperto sopra. */
const rigaDietro = (page: Page, testo: string): Locator =>
  page.locator('main li').filter({ hasText: testo });

test('Scheda: note, promemoria, referenti e rapporto dell’altro compaiono da soli', async ({
  page,
  id,
  collega,
  richieste,
}) => {
  const altro = collega.page;
  const [prima, dopo, fare, persona] = [
    unico('Prima'),
    unico('Corretta'),
    unico('Fare'),
    unico('Rif'),
  ];
  const { statoCommerciale } = (await scheda(altro, id)).commerciale;
  const oggi = giornoRoma(new Date());
  await guarda(page, `/aziende/${id}`, richieste);

  const nota = await creaNota(altro, id, prima);
  await expect(riga(page, NOTE, prima)).toContainText(collega.operatore.nome, DA_SOLO);

  const { versione } = (await cambia(altro, 'PUT', `/api/note/${nota.id}`, {
    tipo: 'demo',
    testo: dopo,
    versione: nota.versione,
  })) as { versione: number };
  await expect(riga(page, NOTE, dopo)).toContainText(
    `modificata da ${collega.operatore.nome}`,
    DA_SOLO,
  );
  await expect(riga(page, NOTE, prima)).toHaveCount(0);

  const promemoria = await creaPromemoria(altro, id, {
    chi: collega.operatore.id,
    titolo: fare,
    scadenza: oggi,
  });
  const referente = await crea(altro, `/api/aziende/${id}/referenti`, {
    nome: persona,
    ruolo: null,
    telefono: '000 0000003',
    email: null,
    principale: false,
  });
  const nuovo = statoCommerciale === 'in_trattativa' ? 'da_richiamare' : 'in_trattativa';
  const fraseNuova = nuovo === 'in_trattativa' ? 'In trattativa' : 'Da richiamare';
  const rapporto = page.getByRole('region', { name: 'Rapporto con l’azienda' });
  await expect(rapporto).toBeVisible();
  await expect(rapporto).not.toContainText(fraseNuova);
  await cambia(altro, 'PUT', `/api/aziende/${id}/commerciale`, { statoCommerciale: nuovo });
  try {
    await expect(riga(page, 'Promemoria', fare)).toBeVisible(DA_SOLO);
    await expect(page.getByRole('button', { name: `Modifica: ${persona}` })).toBeVisible(DA_SOLO);
    await expect(rapporto).toContainText(fraseNuova, DA_SOLO);
  } finally {
    await cambia(altro, 'PUT', `/api/aziende/${id}/commerciale`, { statoCommerciale });
    await cambia(altro, 'DELETE', `/api/referenti/${referente.id}`, {
      versione: referente.versione,
    });
    await cambia(altro, 'PUT', `/api/promemoria/${promemoria.id}`, {
      stato: 'annullato',
      versione: promemoria.versione,
    });
    await cambia(altro, 'DELETE', `/api/note/${nota.id}`, { versione });
  }
  await expect(riga(page, NOTE, dopo)).toHaveCount(0, DA_SOLO);
  await expect(riga(page, 'Promemoria', fare)).toHaveCount(0, DA_SOLO);
  await expect(page.getByRole('button', { name: `Modifica: ${persona}` })).toHaveCount(0, DA_SOLO);

  // Tutto da solo: nessuna lettura che valga come gesto, e solo delle parti cambiate.
  expect(percorsi(richieste, eGesto)).toEqual([]);
  expect([...new Set(percorsi(richieste, eAutomatica))].sort()).toEqual([
    `GET /api/aziende/${id}`,
    `GET /api/aziende/${id}/note`,
    'GET /api/promemoria',
  ]);
});

test('Promemoria ed elenco: il promemoria dell’altro compare e sparisce da solo', async ({
  page,
  id,
  operatore,
  collega,
  richieste,
}, info) => {
  const altro = collega.page;
  const oggi = giornoRoma(new Date());
  const fare = unico('Affidato');
  await guarda(page, `/promemoria?chi=${operatore.id}`, richieste);
  const daFare = await creaPromemoria(altro, id, {
    chi: operatore.id,
    titolo: fare,
    scadenza: oggi,
  });
  await expect(riga(page, 'Oggi', fare)).toBeVisible(DA_SOLO);
  await cambia(altro, 'POST', `/api/promemoria/${daFare.id}/completa`);
  await expect(riga(page, 'Oggi', fare)).toHaveCount(0, DA_SOLO);
  expect(percorsi(richieste, eGesto)).toEqual([]);

  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await guarda(page, '/', richieste);
  // Così vecchio da essere il più vicino, qualunque altro promemoria abbia l'azienda.
  const lontano = piuGiorni(oggi, -400);
  const vecchio = await creaPromemoria(altro, id, {
    chi: collega.operatore.id,
    titolo: unico('Vecchio'),
    scadenza: lontano,
  });
  const frase = `Promemoria scaduto da 400 giorni (${data(lontano)})`;
  await expect(clienti.riga(TRATTORIA)).toContainText(frase, DA_SOLO);
  await cambia(altro, 'PUT', `/api/promemoria/${vecchio.id}`, {
    stato: 'annullato',
    versione: vecchio.versione,
  });
  await expect(clienti.riga(TRATTORIA)).not.toContainText(frase, DA_SOLO);
  // Le righe sono le stesse, nello stesso ordine: non c'è niente da chiedere.
  await expect(avvisoFisso(page, 'L’elenco è cambiato.')).toHaveCount(0);
  expect(percorsi(richieste, eGesto)).toEqual([]);
  expect(new Set(percorsi(richieste, eAutomatica))).toContain('POST /api/aziende/cerca');
});

test('«L’elenco è cambiato»: le righe non si muovono finché non si preme «Aggiorna»', async ({
  page,
  id: diPartenza,
  collega,
  richieste,
}, info) => {
  const altro = collega.page;
  const { id } = await aziendaLibera(altro, ZAFFERANO);
  expect(id).not.toBe(diPartenza);
  const fineProva = (giorno: string | null) =>
    cambia(altro, 'PUT', `/api/aziende/${id}/commerciale`, { fineProva: giorno });
  // In prova e senza una data: con una data vicina entra nella vista.
  const { azienda, commerciale } = await scheda(altro, id);
  expect(azienda.stato).toBe('prova');
  await fineProva(null);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await guarda(page, '/', richieste);
  const prima = await clienti.scegliVista('in_scadenza');
  const nomi = prima.aziende.map((a) => a.ragioneSociale);
  expect(nomi).not.toContain(ZAFFERANO);
  richieste.length = 0;

  await fineProva(piuGiorni(prima.oggi, 3));
  try {
    const avviso = avvisoFisso(page, 'L’elenco è cambiato.');
    await expect(avviso).toBeVisible(DA_SOLO);
    // I conteggi cambiano da soli, le righe no: sotto il dito resta la stessa azienda.
    await expect(
      page.getByRole('button', {
        name: `In prova in scadenza ${String(prima.conteggi.inScadenza + 1)}`,
      }),
    ).toBeVisible();
    await clienti.mostra(nomi);
    await siLeggeESiTocca(page, clienti.telefono);
    expect(percorsi(richieste, eGesto)).toEqual([]);

    const nuovo = await clienti.dopo(() =>
      avviso.getByRole('button', { name: 'Aggiorna', exact: true }).click(),
    );
    expect(nuovo.aziende.map((a) => a.ragioneSociale)).toContain(ZAFFERANO);
    await expect(avviso).toHaveCount(0);
    expect(percorsi(richieste, eGesto)).toEqual(['POST /api/aziende/cerca']);
  } finally {
    await fineProva(commerciale.fineProva);
  }
});

test('Un testo a metà resta com’è mentre arrivano le novità, anche se la nota sparisce', async ({
  page,
  id,
  collega,
}, info) => {
  const altro = collega.page;
  const [sua, contesa, cambiata] = [unico('In arrivo'), unico('Contesa'), unico('Cambiata')];
  const nota = await creaNota(page, id, contesa);
  await page.goto(`/aziende/${id}`);
  await expect(riga(page, NOTE, contesa)).toBeVisible();

  await test.step('mentre si scrive una nota nuova', async () => {
    const campo = page.getByLabel(SCRIVI);
    await campo.fill('Comincio a scr');
    const arrivata = await creaNota(altro, id, sua);
    await expect(riga(page, NOTE, sua)).toBeVisible(DA_SOLO);
    await expect(campo).toBeFocused();
    // Il cursore è dov'era: si continua la parola.
    await page.keyboard.type('ivere', { delay: 40 });
    await expect(campo).toHaveValue('Comincio a scrivere');
    await campo.fill('');
    await cambia(altro, 'DELETE', `/api/note/${arrivata.id}`, { versione: arrivata.versione });
  });

  await riga(page, NOTE, contesa).getByRole('button', { name: 'Modifica' }).click();
  const modulo = pannello(page, 'Modifica la nota');
  const testo = modulo.getByLabel('Testo');
  await testo.fill('Il mio testo a metà');
  const { versione } = (await cambia(altro, 'PUT', `/api/note/${nota.id}`, {
    tipo: 'altro',
    testo: cambiata,
    versione: nota.versione,
  })) as { versione: number };

  await test.step('l’altro cambia la stessa nota: si vede la sua, il mio testo resta', async () => {
    const intanto = modulo.getByRole('status').filter({ hasText: cambiata });
    await expect(intanto).toContainText(
      'È cambiato mentre lo stavi modificando. Adesso è così:',
      DA_SOLO,
    );
    await siLeggeESiTocca(page, info.project.name.endsWith('mobile'));
    await expect(testo).toHaveValue('Il mio testo a metà');
    await expect(testo).toBeFocused();
  });

  await test.step('l’altro la elimina: sparisce la riga, non il modulo', async () => {
    await cambia(altro, 'DELETE', `/api/note/${nota.id}`, { versione });
    await expect(rigaDietro(page, cambiata)).toHaveCount(0, DA_SOLO);
    await expect(testo).toHaveValue('Il mio testo a metà');
    await expect(testo).toBeFocused();
  });

  // Il pulsante che aveva aperto il modulo non c'è più: si va al titolo della sezione.
  await modulo.getByRole('button', { name: 'Annulla', exact: true }).click();
  await page
    .getByRole('alertdialog', { name: 'Vuoi uscire senza salvare?' })
    .getByRole('button', { name: 'Esci senza salvare' })
    .click();
  await expect(modulo).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Note', exact: true })).toBeFocused();
});

test('Etichette: quelle create, cambiate o tolte dall’altro si vedono da sole, anche nel modulo', async ({
  page,
  id,
  collega,
  richieste,
}, info) => {
  const altro = collega.page;
  const telefono = info.project.name.endsWith('mobile');
  const [prima, sua, mia, ultima] = [unico('Fiera'), unico('Sua'), unico('Mia'), unico('Ultima')];
  const TUTTE = 'Tutte le etichette';
  await guarda(page, '/impostazioni?parte=etichette', richieste);

  const etichetta = await crea(altro, '/api/etichette', { nome: prima, colore: 'info' });
  const rinomina = (nome: string) =>
    cambia(altro, 'PUT', `/api/etichette/${etichetta.id}`, { nome, colore: 'successo' });
  await expect(riga(page, TUTTE, prima)).toContainText('Non usata', DA_SOLO);
  await cambia(altro, 'PUT', `/api/aziende/${id}/etichette`, {
    aggiungi: [etichetta.id],
    togli: [],
  });
  await expect(riga(page, TUTTE, prima)).toContainText('Usata da 1 azienda', DA_SOLO);
  expect(percorsi(richieste, eGesto)).toEqual([]);

  await test.step('nel modulo aperto: si vede la sua, ciò che ho scritto resta', async () => {
    await page.getByRole('button', { name: `Modifica: ${prima}` }).click();
    const modulo = pannello(page, 'Modifica l’etichetta');
    const nome = modulo.getByLabel('Nome');
    await nome.fill(mia);
    await rinomina(sua);
    const intanto = modulo.getByRole('status').filter({ hasText: sua });
    await expect(intanto).toContainText(
      'È cambiato mentre lo stavi modificando. Adesso è così:',
      DA_SOLO,
    );
    await expect(intanto).toContainText(
      'Se salvi, il nome e il colore che vedi qui sotto prendono il posto di questi.',
    );
    await expect(nome).toHaveValue(mia);
    await expect(nome).toBeFocused();
    await siLeggeESiTocca(page, telefono);
    await salva(modulo);
    await expect(riga(page, TUTTE, mia)).toBeVisible();
    await expect(riga(page, TUTTE, sua)).toHaveCount(0);
  });

  await test.step('nell’elenco dei clienti cambia nome al suo posto', async () => {
    const clienti = new PaginaElenco(page, telefono);
    await guarda(page, '/', richieste);
    await expect(clienti.riga(TRATTORIA)).toContainText(mia);
    await rinomina(ultima);
    await expect(clienti.riga(TRATTORIA)).toContainText(ultima, DA_SOLO);
    await expect(clienti.riga(TRATTORIA)).not.toContainText(mia);
    expect(percorsi(richieste, eGesto)).toEqual([]);
  });

  await test.step('nella scheda sparisce quando l’altro la elimina', async () => {
    await guarda(page, `/aziende/${id}`, richieste);
    await expect(page.getByRole('list', { name: 'Etichette', exact: true })).toContainText(ultima);
    await cambia(altro, 'DELETE', `/api/etichette/${etichetta.id}`);
    await expect(page.locator('main')).not.toContainText(ultima, DA_SOLO);
    expect(percorsi(richieste, eGesto)).toEqual([]);
  });
});

test('Una nota in cima non sposta ciò che si legge, e il focus non si perde', async ({
  page,
  id,
  collega,
}) => {
  const altro = collega.page;
  const mie = Array.from({ length: 10 }, (_, n) => unico(`Riga ${String(n)}`));
  const create: Creato[] = [];
  for (const testo of mie) create.push(await creaNota(altro, id, testo));
  // Tutta la scheda già letta: una parte che arriva tardi sposterebbe la pagina come la nota nuova.
  await guarda(page, `/aziende/${id}`, []);
  const letta = riga(page, NOTE, mie[3] ?? '');
  await letta.evaluate((e) => {
    e.scrollIntoView({ block: 'center' });
  });
  const dove = () =>
    letta.evaluate((e) => ({ alto: e.getBoundingClientRect().top, scorsa: window.scrollY }));
  const prima = await dove();
  expect(prima.scorsa, 'la pagina è scorsa').toBeGreaterThan(0);

  const inCima = unico('In cima');
  await creaNota(altro, id, `${inCima}\n${'una riga in più\n'.repeat(6)}`);
  await expect(riga(page, NOTE, inCima)).toHaveCount(1, DA_SOLO);
  await expect.poll(async () => Math.abs((await dove()).alto - prima.alto)).toBeLessThanOrEqual(2);
  // È la pagina ad aver compensato: la nota nuova sta sopra e occupa posto.
  expect((await dove()).scorsa).toBeGreaterThan(prima.scorsa + 50);

  await letta.getByRole('button', { name: 'Modifica' }).focus();
  const nota = create[3];
  await cambia(altro, 'DELETE', `/api/note/${nota?.id ?? ''}`, { versione: nota?.versione });
  await expect(letta).toHaveCount(0, DA_SOLO);
  await expect(page.getByRole('heading', { name: 'Note', exact: true })).toBeFocused();
});

test('A scheda nascosta non parte niente; quando torna in vista si aggiorna subito', async ({
  page,
  id,
  collega,
  richieste,
}) => {
  /** Il browser delle prove non nasconde mai le schede: si dichiara nascosta la pagina. */
  const nascondi = (si: boolean) =>
    page.evaluate((nascosta) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => nascosta });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => (nascosta ? 'hidden' : 'visible'),
      });
      document.dispatchEvent(new Event('visibilitychange'));
    }, si);
  await guarda(page, `/aziende/${id}`, richieste);
  // Prima si controlla che a scheda in vista il segnale parta davvero.
  await expect.poll(() => percorsi(richieste, () => true), DA_SOLO).toContain('GET /api/novita');

  await nascondi(true);
  await page.waitForTimeout(500);
  richieste.length = 0;
  const testo = unico('Mentre era nascosta');
  await creaNota(collega.page, id, testo);
  await page.waitForTimeout(16_000);
  expect(percorsi(richieste, () => true)).toEqual([]);
  await expect(riga(page, NOTE, testo)).toHaveCount(0);

  await nascondi(false);
  await expect(riga(page, NOTE, testo)).toBeVisible({ timeout: 4_000 });
  expect(percorsi(richieste, eAutomatica)).toContain(`GET /api/aziende/${id}/note`);
  expect(percorsi(richieste, eGesto)).toEqual([]);
});

test('Le riletture non tengono viva la sessione: dopo 30 minuti senza gesti si esce', async ({
  page,
  id,
  operatori,
  operatore,
  collega,
  richieste,
}) => {
  await guarda(page, `/aziende/${id}`, richieste);
  await operatori.invecchiaSessioni(operatore.id, { iniziata: 40, ultimaAttivita: 20 });
  const prima = (await operatori.sessioni(operatore.id))[0]?.ultimaAttivitaIl;

  const viste = unico('Vista senza gesti');
  await creaNota(collega.page, id, viste);
  await expect(riga(page, NOTE, viste)).toBeVisible(DA_SOLO);
  expect(percorsi(richieste, eAutomatica)).toContain(`GET /api/aziende/${id}/note`);
  const [s] = await operatori.sessioni(operatore.id);
  expect(s?.ultimaAttivitaIl, 'l’ultima attività è ancora quella').toEqual(prima);
  expect(s?.chiusa).toBe(false);

  // Passa il trentesimo minuto: nessuno tocca niente, e la pagina se ne accorge da sola.
  await operatori.invecchiaSessioni(operatore.id, { iniziata: 60, ultimaAttivita: 31 });
  const dopo = unico('Mai vista');
  await creaNota(collega.page, id, dopo);
  await expect(titolo(page, 'Entra nel CRM')).toBeVisible(DA_SOLO);
  await expect(page.getByText(FRASI.scaduta)).toBeVisible();
  await expect(page.getByText(viste)).toHaveCount(0);
  await expect(page.getByText(dopo)).toHaveCount(0);
  expect(percorsi(richieste, eGesto)).toEqual([]);
  expect((await operatori.sessioni(operatore.id)).map((x) => x.motivo)).toEqual(['inattivita']);
});

test('Operatore disattivato: è fuori entro pochi secondi, senza toccare niente', async ({
  page,
  id,
  operatore,
  collega,
  richieste,
}) => {
  const testo = unico('Da non vedere più');
  await creaNota(collega.page, id, testo);
  await guarda(page, `/aziende/${id}`, richieste);
  await expect(riga(page, NOTE, testo)).toBeVisible();
  expect((await disattiva(operatore.email)).sessioniChiuse).toBe(1);

  await expect(titolo(page, 'Entra nel CRM')).toBeVisible(DA_SOLO);
  await expect(page.getByText(testo)).toHaveCount(0);
  await expect(page.getByText(TRATTORIA)).toHaveCount(0);
  expect(percorsi(richieste, eGesto)).toEqual([]);
  // L'altro resta dentro.
  expect((await chiama(collega.page, 'GET', '/api/sessione')).stato).toBe(200);
});

test('Registro: le riletture della pagina si riconoscono e si possono nascondere', async ({
  page,
  id,
  operatore,
  collega,
  richieste,
}, info) => {
  await guarda(page, `/aziende/${id}`, richieste);
  const testo = unico('Per il registro');
  await creaNota(collega.page, id, testo);
  await expect(riga(page, NOTE, testo)).toBeVisible(DA_SOLO);
  const lettureDiNote = (await righeNelDatabase(operatore.id)).filter(
    (r) => r.azione === 'note.consultate',
  );
  // Una riga per l'apertura voluta e una per la rilettura: nessuna copre l'altra.
  expect(lettureDiNote.map((r) => r.dettagli.automatica === true)).toEqual([true, false]);

  await page.goto(`/registro?chi=${operatore.id}`);
  const righe = info.project.name.endsWith('mobile')
    ? page.getByRole('list', { name: 'Righe del registro' }).locator('> li')
    : page.getByRole('table', { name: 'Righe del registro' }).locator('tbody tr');
  const daSola = righe.filter({ hasText: 'La pagina si è aggiornata da sola: note' });
  const voluta = righe.filter({ hasText: 'Ha aperto la scheda' });
  await expect(daSola).toHaveCount(1);
  await expect(daSola).toContainText(operatore.nome);
  await expect(voluta).toHaveCount(1);

  await page
    .getByRole('combobox', { name: 'Aggiornamenti automatici' })
    .selectOption({ label: 'Nascondi' });
  await expect(page.getByText('Gli aggiornamenti automatici sono nascosti.')).toBeVisible();
  await expect(page).toHaveURL(/[?&]automatiche=nascondi/);
  await expect(daSola).toHaveCount(0);
  await expect(voluta).toHaveCount(1);
  await page.getByRole('button', { name: 'Mostrali' }).click();
  await expect(daSola).toHaveCount(1);

  await test.step('righe nuove: si dice, e non si spostano quelle che si leggono', async () => {
    await page.goto('/registro');
    await expect(righe.first()).toBeVisible();
    const prime = piano(await righe.first().innerText());
    await creaNota(collega.page, id, unico('Riga nuova'));
    const avviso = avvisoFisso(page, 'Ci sono righe nuove.');
    await expect(avviso).toBeVisible(DA_SOLO);
    expect(piano(await righe.first().innerText())).toBe(prime);
    await avviso.getByRole('button', { name: 'Aggiorna', exact: true }).click();
    await expect(avviso).toHaveCount(0);
    // Dopo quelle che si leggevano c'è solo la nota: è lei la prima, con chi l'ha scritta.
    await expect(righe.first()).toContainText('Ha scritto una nota');
    await expect(righe.first()).toContainText(collega.operatore.nome);
  });
});

test('Dopo l’uscita nessun dato torna, anche con una rilettura in viaggio', async ({
  page,
  id,
  collega,
  richieste,
}) => {
  let trattenute = 0;
  let libera = (): void => undefined;
  const cancello = new Promise<void>((r) => (libera = r));
  await page.route('**/api/aziende/*/note', async (rotta) => {
    if (eAutomatica(rotta.request())) {
      trattenute++;
      await cancello;
    }
    // All'uscita la pagina l'ha già annullata: non c'è più niente da mandare avanti.
    await rotta.continue().catch(() => undefined);
  });
  await guarda(page, `/aziende/${id}`, richieste);
  const testo = unico('In viaggio');
  await creaNota(collega.page, id, testo);
  await expect.poll(() => trattenute, DA_SOLO).toBe(1);

  await esci(page);
  await alloAccesso(page);
  richieste.length = 0;
  libera();
  // Più di un giro del segnale.
  await page.waitForTimeout(9_000);
  expect(percorsi(richieste, () => true)).toEqual([]);
  await expect(page.getByText(testo)).toHaveCount(0);
  await expect(page.getByText(TRATTORIA)).toHaveCount(0);

  await page.goBack();
  await alloAccesso(page);
  await expect(page.getByText(testo)).toHaveCount(0);
  await expect(page.getByText(TRATTORIA)).toHaveCount(0);
});
