/**
 * Funzione 5, i cambi veri di stato, piano e funzioni (F-353; piano delle prove, P1–P6, P9). Ogni
 * prova crea nel programma un cliente suo, che nessun'altra guarda: dopo ogni cambio scheda, elenco
 * e filtri del CRM devono dire lo stesso, e il programma vero deve comportarsi di conseguenza.
 */
import { randomUUID } from 'node:crypto';
import type { Browser, Page } from '@playwright/test';
import { entra, siLeggeESiTocca } from '../aiuti.js';
import { cambiaAzienda } from '../due-operatori.js';
import {
  cercaAziende,
  misureIndipendenti,
  rigaAttesa,
  rigaMostrata,
  type RigaElenco,
} from '../elenco.js';
import { expect } from '../fixture.js';
import type { OperatoreCrm } from '../operatori.js';
import {
  ERRORI,
  fotografia,
  NOMI_PIANI,
  NOMI_STATI,
  PannelloCambio,
  riquadro,
  scelta,
  type Piano,
  type Stato,
} from '../pagina-cambi.js';
import { motivo as motivoUtilizzo, PaginaElenco, piano as piatto } from '../pagina-elenco.js';
import { righeNelDatabase } from '../registro.js';
import { scheda } from '../scheda.js';
import { test } from './nuovo-cliente.js';
import type { Cliente } from './programma.js';
import { ricalcola } from './ricalcolo.js';

const CALENDARIO = 'Calendario delle attività';
/** Parole che il cliente non deve trovare da nessuna parte. */
const motivoSegreto = (): string => `Motivo solo per noi ${randomUUID().slice(0, 8)}`;

test.describe.configure({ timeout: 90_000 });

async function rigaDi(page: Page, c: Cliente): Promise<RigaElenco> {
  const r = (await cercaAziende(page, { cerca: c.nome })).aziende.find((a) => a.id === c.id);
  if (!r) throw new Error(`${c.nome}: non è nell'elenco`);
  return r;
}

/** Scheda, elenco e filtri dicono tutti questo, subito e anche dopo il calcolo. */
async function diconoLoStesso(
  page: Page,
  telefono: boolean,
  c: Cliente,
  atteso: { stato: Stato; piano: Piano },
): Promise<void> {
  // Ciò che c'è a schermo senza ricaricare, poi dopo aver ricaricato.
  const aSchermo = async () => {
    await expect(riquadro(page).locator('dd')).toHaveText([
      NOMI_STATI[atteso.stato],
      NOMI_PIANI[atteso.piano],
    ]);
  };
  await aSchermo();
  await page.reload();
  await aSchermo();
  const { azienda, riepilogo } = await scheda(page, c.id);
  expect(azienda).toMatchObject(atteso);
  const riga = await rigaDi(page, c);
  expect(riga).toMatchObject(atteso);
  expect(riepilogo?.indicatore, 'indicatore di scheda ed elenco').toBe(riga.indicatore);

  // L'elenco e i suoi filtri, come li usa una persona.
  const clienti = new PaginaElenco(page, telefono);
  await clienti.dopo(() => page.goto('/'));
  await clienti.cerca(c.nome);
  const testo = piatto(await clienti.riga(c.nome).innerText());
  expect(testo).toContain(piatto(NOMI_STATI[atteso.stato]));
  expect(testo).toContain(motivoUtilizzo(riga));
  if (telefono) expect(testo).toContain(`piano ${atteso.piano}`);
  else expect(piatto(await clienti.cella(c.nome, /^Piano/))).toBe(atteso.piano);
  expect((await clienti.filtra('stato', NOMI_STATI[atteso.stato])).totale).toBe(1);
  expect((await clienti.filtra('piano', NOMI_PIANI[atteso.piano])).totale).toBe(1);
  for (const stato of Object.keys(NOMI_STATI)) {
    const { totale } = await cercaAziende(page, { cerca: c.nome, stato });
    expect(totale, `filtro ${stato}`).toBe(stato === atteso.stato ? 1 : 0);
  }
  for (const p of Object.keys(NOMI_PIANI)) {
    const { totale } = await cercaAziende(page, { cerca: c.nome, piano: p });
    expect(totale, `filtro ${p}`).toBe(p === atteso.piano ? 1 : 0);
  }

  // Il calcolo dopo conferma, e torna con quello indipendente.
  const calcolatoIl = await ricalcola();
  const dopo = await rigaDi(page, c);
  const essenziale = ({ stato, piano, indicatore, indicatoreRegola, fineProva }: RigaElenco) => ({
    stato,
    piano,
    indicatore,
    indicatoreRegola,
    fineProva,
  });
  expect(essenziale(dopo), 'uguale prima e dopo il calcolo').toEqual(essenziale(riga));
  const misura = (await misureIndipendenti(calcolatoIl)).get(c.id);
  if (!misura) throw new Error('azienda assente dal calcolo indipendente');
  expect(rigaMostrata(dopo)).toEqual(rigaAttesa(misura, calcolatoIl));
  await page.goto(`/aziende/${c.id}`);
}

/** Né chi l'ha fatto né perché: lo sappiamo solo noi. */
async function nienteDiNostro(
  c: Cliente,
  o: OperatoreCrm,
  motivi: string[],
  entraNelProgramma: boolean,
): Promise<void> {
  const tutto = await c.tuttoIlRegistro(entraNelProgramma);
  for (const segreto of [o.id, o.nome, o.email, ...motivi]) {
    expect(tutto, 'registro del cliente').not.toContain(segreto);
  }
}

interface RigaCliente {
  azione: string;
  motivo: string;
  prima: object;
  dopo: object;
}

/**
 * La pagina «Registro delle attività» del programma, aperta dal cliente: queste righe nostre e
 * nessun'altra, dalla più recente, ognuna con il suo dettaglio. L'autore si cerca dentro la riga: nel
 * resto della pagina «veloCCP» c'è comunque, è il logo.
 */
async function leggeIlCliente(
  browser: Browser,
  c: Cliente,
  attese: RigaCliente[],
  segreti: string[],
): Promise<void> {
  const sua = await c.pagina(browser, '/audit');
  const righe = sua.locator('tr, li').filter({
    has: sua.getByRole('button', { name: /^Apri la voce n\. \d+: cambia_\w+ · azienda$/ }),
  });
  await expect(righe).toHaveCount(attese.length);
  const senzaSegreti = async () => {
    const visto = await sua.locator('body').innerText();
    for (const segreto of segreti) expect(visto, 'pagina del cliente').not.toContain(segreto);
  };
  await senzaSegreti();
  for (const [i, { azione, motivo, prima, dopo }] of attese.entries()) {
    const riga = righe.nth(i);
    await expect(riga).toContainText('veloCCP');
    await expect(riga).toContainText(`${azione} · azienda`);
    await riga.getByRole('button', { name: /^Apri la voce/ }).click();
    const dettaglio = sua.getByRole('dialog', { name: /^Voce n\. \d+$/ });
    await expect(dettaglio).toContainText('veloCCP');
    await expect(dettaglio.locator('dd').filter({ hasText: motivo })).toHaveText(motivo);
    const valori = (await dettaglio.locator('pre').allTextContents()).map(
      (v) => JSON.parse(v) as unknown,
    );
    expect(valori, `${azione}: prima e dopo`).toEqual([prima, dopo]);
    await senzaSegreti();
    await sua.keyboard.press('Escape');
    await expect(dettaglio).toHaveCount(0);
  }
  await sua.context().close();
}

test('P1–P4: attivata, sospesa, riattivata, disdetta e ripristinata', async ({
  page,
  browser,
  operatori,
  operatore,
  nuovoCliente,
}, info) => {
  test.setTimeout(180_000);
  const telefono = info.project.name.endsWith('mobile');
  const c = await nuovoCliente({ stato: 'prova', piano: 'enterprise' });
  await c.siComportaDa('prova');
  await page.goto(`/aziende/${c.id}`);

  const passi = [
    [
      'prova',
      'attivo',
      'Attiva l’azienda',
      'attivazione_dopo_prova',
      'Attivazione al termine della prova',
    ],
    ['attivo', 'sospeso', 'Sospendi l’azienda', 'sospensione', "Sospensione dell'account"],
    ['sospeso', 'attivo', 'Riattiva l’azienda', 'riattivazione', "Riattivazione dell'account"],
    ['attivo', 'disdetto', 'Disdici l’azienda', 'disdetta', 'Disdetta del servizio'],
    ['disdetto', 'sospeso', 'Ripristina l’azienda', 'ripristino', 'Ripristino dopo una disdetta'],
  ] as const;
  const motivi: string[] = [];
  for (const [da, a, pulsante, , frase] of passi) {
    await test.step(`${da} → ${a}`, async () => {
      const motivo = motivoSegreto();
      motivi.push(motivo);
      const p = new PannelloCambio(page, 'stato');
      await p.apri();
      await expect(
        p.finestra.getByText(`Adesso: ${NOMI_STATI[da]}`, { exact: true }),
      ).toBeVisible();
      await p.scegli(scelta(da, a));
      // La pagina promette al cliente proprio le parole che poi troverà.
      await expect(p.leggera).toContainText(frase);
      await expect(p.leggera).toContainText(`Prima: ${NOMI_STATI[da]}. Dopo: ${NOMI_STATI[a]}.`);
      await p.compila({ motivo, nome: c.nome, codice: await operatori.codice(operatore) });
      await p.riesce(pulsante, `Cambio fatto. ${NOMI_STATI[da]} → ${NOMI_STATI[a]}`);
      await c.siComportaDa(a);
      await diconoLoStesso(page, telefono, c, { stato: a, piano: 'enterprise' });
      await nienteDiNostro(c, operatore, motivi, a !== 'disdetto');
      // Anche da sospesa l'azienda apre il suo registro e ci trova la sospensione.
      if (a === 'sospeso') {
        await leggeIlCliente(
          browser,
          c,
          passi
            .slice(0, motivi.length)
            .toReversed()
            .map(([prima, dopo, , , parole]) => ({
              azione: 'cambia_stato',
              motivo: parole,
              prima: { stato: prima },
              dopo: { stato: dopo },
            })),
          [operatore.nome, operatore.email, ...motivi],
        );
      }
    });
  }

  // Una riga per cambio, senza un nome e con le parole promesse.
  expect(await c.nostreRighe()).toMatchObject(
    passi.toReversed().map(([da, a, , , frase]) => ({
      utente: null,
      azione: 'cambia_stato',
      entitaId: c.id,
      prima: { stato: da },
      dopo: { stato: a },
      motivo: frase,
    })),
  );
  // Nel registro del CRM c'è tutto, anche dopo la disdetta.
  const nostre = (await righeNelDatabase(operatore.id)).filter(
    (r) => r.azione === 'azienda.stato_cambiato',
  );
  expect(nostre.map((r) => r.dettagli)).toMatchObject(
    passi.toReversed().map(([da, a, , causale], i) => ({
      prima: { stato: da },
      dopo: { stato: a },
      causale,
      motivo: motivi.toReversed()[i],
    })),
  );
  await page.goto(`/registro?azienda=${c.id}`);
  const righe = page.getByRole('region', { name: 'Righe del registro' });
  await expect(righe.getByText('Ha cambiato lo stato dell’azienda')).toHaveCount(passi.length);
  await expect(righe.locator('bdi')).toHaveText(motivi.toReversed());
});

test('P5, P6: piano e funzioni, solo per quell’azienda', async ({
  page,
  browser,
  operatori,
  operatore,
  nuovoCliente,
}, info) => {
  test.setTimeout(180_000);
  const telefono = info.project.name.endsWith('mobile');
  const vicino = await nuovoCliente({ stato: 'attivo', piano: 'pro' });
  const c = await nuovoCliente({ stato: 'attivo', piano: 'base' });
  const [INCLUSA, NON_INCLUSA] = [
    [200, undefined],
    [403, 'FUNZIONE_NON_INCLUSA'],
  ];
  expect(await c.calendario()).toEqual(NON_INCLUSA);
  await page.goto(`/aziende/${c.id}`);
  const motivi: string[] = [];
  const compila = async (p: PannelloCambio) => {
    motivi.push(motivoSegreto());
    await p.compila({
      motivo: motivi.at(-1) ?? '',
      nome: c.nome,
      codice: await operatori.codice(operatore),
    });
  };
  const passaA = async (da: Piano, a: Piano, elenco: 'In più' | 'Perde') => {
    const p = new PannelloCambio(page, 'piano');
    await p.apri();
    await p.scegli(NOMI_PIANI[a]);
    await expect(p.finestra.getByRole('list', { name: elenco })).toContainText(CALENDARIO);
    await expect(p.leggera).toContainText('Cambio di piano');
    await compila(p);
    await p.riesce('Cambia il piano', `Cambio fatto. ${NOMI_PIANI[da]} → ${NOMI_PIANI[a]}`);
    await diconoLoStesso(page, telefono, c, { stato: 'attivo', piano: a });
  };
  const funzione = async (valore: 'piano' | 'si' | 'no', aSchermo: string, causale?: string) => {
    const p = new PannelloCambio(page, 'funzioni');
    await p.apri();
    await p.funzione(CALENDARIO).selectOption(valore);
    if (causale) await p.causale.selectOption({ label: causale });
    await expect(p.leggera).toContainText(causale ?? 'Modifica delle funzioni incluse');
    await compila(p);
    await p.riesce('Cambia le funzioni', 'Cambio fatto.');
    await expect(page.getByText(aSchermo, { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText(aSchermo, { exact: true })).toBeVisible();
    // Il piano resta quello, e le altre aziende non se ne accorgono.
    expect(await vicino.calendario()).toEqual(INCLUSA);
  };

  await passaA('base', 'pro', 'In più');
  expect(await c.calendario()).toEqual(INCLUSA);
  await funzione('no', `${CALENDARIO}: tolta`);
  expect(await c.calendario()).toEqual(NON_INCLUSA);
  await funzione('piano', 'Nessuna: ha quelle del suo piano.');
  expect(await c.calendario()).toEqual(INCLUSA);
  await passaA('pro', 'base', 'Perde');
  expect(await c.calendario()).toEqual(NON_INCLUSA);
  await funzione('si', `${CALENDARIO}: attivata`, 'Correzione di un errore');
  expect(await c.calendario()).toEqual(INCLUSA);
  await diconoLoStesso(page, telefono, c, { stato: 'attivo', piano: 'base' });

  // `null` vuol dire «come da piano» (docs/12-crm.md §5).
  const tolta = { calendario_attivita: false };
  const comeDaPiano = { calendario_attivita: null };
  const attese: RigaCliente[] = [
    {
      azione: 'cambia_eccezioni',
      motivo: 'Correzione di un errore',
      prima: comeDaPiano,
      dopo: { calendario_attivita: true },
    },
    {
      azione: 'cambia_piano',
      motivo: 'Cambio di piano',
      prima: { piano: 'pro' },
      dopo: { piano: 'base' },
    },
    {
      azione: 'cambia_eccezioni',
      motivo: 'Modifica delle funzioni incluse',
      prima: tolta,
      dopo: comeDaPiano,
    },
    {
      azione: 'cambia_eccezioni',
      motivo: 'Modifica delle funzioni incluse',
      prima: comeDaPiano,
      dopo: tolta,
    },
    {
      azione: 'cambia_piano',
      motivo: 'Cambio di piano',
      prima: { piano: 'base' },
      dopo: { piano: 'pro' },
    },
  ];
  expect(
    (await c.nostreRighe()).map(({ azione, motivo, prima, dopo }) => ({
      azione,
      motivo,
      prima,
      dopo,
    })),
  ).toEqual(attese);
  await leggeIlCliente(browser, c, attese, [operatore.nome, operatore.email, ...motivi]);
  await nienteDiNostro(c, operatore, motivi, true);
  expect(await vicino.nostreRighe()).toEqual([]);
  expect((await scheda(page, vicino.id)).azienda).toMatchObject({ piano: 'pro', eccezioni: {} });
});

test('P9: un nome con accenti, apostrofi, virgolette e spazi doppi si può scrivere', async ({
  page,
  operatori,
  operatore,
  nuovoCliente,
}) => {
  const sigla = randomUUID().slice(0, 8);
  const daScrivere = `L'Òstería dell’Àncora & Figli — "Da Zoë" «${sigla}»`;
  // Come può averlo scritto il cliente: accenti staccati, spazi in più, un carattere invisibile.
  const c = await nuovoCliente({
    nome: `  ${daScrivere.normalize('NFD').replace(' & ', '  &\u00a0 ').replace('Zoe', 'Z\u200boe')} `,
    stato: 'attivo',
    piano: 'pro',
  });
  await page.goto(`/aziende/${c.id}`);
  const p = new PannelloCambio(page, 'stato');
  await p.apri();
  await p.scegli(scelta('attivo', 'sospeso'));
  await expect(p.finestra.locator('bdi')).toHaveText(daScrivere);
  const codice = await operatori.codice(operatore);
  const prima = await fotografia(c.id);
  for (const nome of [
    daScrivere.toUpperCase(),
    daScrivere.replaceAll('"', ''),
    daScrivere.replace("L'", 'L’'),
    daScrivere.normalize('NFD').replace(/\p{M}/gu, ''),
  ]) {
    await p.compila({ motivo: motivoSegreto(), nome, codice });
    await p.conferma('Sospendi l’azienda').click();
    await expect(p.finestra.getByText(ERRORI.nomeDiverso, { exact: true })).toBeVisible();
    await expect(p.nome).toBeFocused();
  }
  expect(await fotografia(c.id)).toEqual(prima);
  // Spazi ai bordi: chi incolla ne porta spesso uno.
  await p.compila({
    motivo: motivoSegreto(),
    nome: `  ${daScrivere} `,
    codice: await operatori.codice(operatore),
  });
  await p.riesce('Sospendi l’azienda', 'Cambio fatto. Attivo → Sospeso');
});

test('Due finestre: il secondo cambio si ferma e fa vedere com’è adesso', async ({
  page,
  browser,
  controllo,
  operatori,
  operatore,
  nuovoCliente,
}) => {
  const c = await nuovoCliente({ stato: 'attivo', piano: 'pro' });
  await page.goto(`/aziende/${c.id}`);
  const primo = new PannelloCambio(page, 'stato');
  await primo.apri();
  await primo.scegli(scelta('attivo', 'disdetto'));

  const altra = await browser.newContext();
  controllo.segui(altra);
  const pagina = await altra.newPage();
  const collega = await operatori.attivato();
  await entra(pagina, operatori, collega, `/aziende/${c.id}`);
  const secondo = new PannelloCambio(pagina, 'stato');
  await secondo.apri();
  await secondo.scegli(scelta('attivo', 'sospeso'));
  await secondo.compila({
    motivo: motivoSegreto(),
    nome: c.nome,
    codice: await operatori.codice(collega),
  });
  await secondo.riesce('Sospendi l’azienda', 'Cambio fatto. Attivo → Sospeso');
  await altra.close();
  const prima = await fotografia(c.id);

  await primo.compila({
    motivo: motivoSegreto(),
    nome: c.nome,
    codice: await operatori.codice(operatore),
  });
  await primo.conferma('Disdici l’azienda').click();
  await expect(primo.finestra.getByRole('alert')).toContainText(ERRORI.cambiato);
  await expect(primo.finestra.getByText('Adesso: Sospeso', { exact: true })).toBeVisible();
  // La scelta di prima non vale più: si deve scegliere di nuovo, tra i passaggi di adesso.
  await expect(primo.finestra.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(
    primo.finestra.getByRole('radio', { name: scelta('sospeso', 'attivo'), exact: true }),
  ).toBeVisible();
  expect(await fotografia(c.id)).toEqual(prima);
  expect(prima).toMatchObject({ stato: 'sospeso', righeCliente: 1, righeCrm: 1 });
  await c.siComportaDa('sospeso');
});

test('Pannello aperto mentre il collega cambia lo stato: l’avviso lo dice, scelta e motivo restano', async ({
  page,
  operatori,
  collega,
  nuovoCliente,
}, info) => {
  const c = await nuovoCliente({ stato: 'attivo', piano: 'pro' });
  await page.goto(`/aziende/${c.id}`);
  const p = new PannelloCambio(page, 'stato');
  await p.apri();
  const disdici = p.finestra.getByRole('radio', {
    name: scelta('attivo', 'disdetto'),
    exact: true,
  });
  await disdici.check();
  const motivo = motivoSegreto();
  await p.motivo.fill(motivo);
  const avviso = p.finestra.getByText('Mentre il pannello era aperto qualcosa è cambiato.');
  await expect(avviso).toHaveCount(0);

  await cambiaAzienda(collega, operatori, c, 'stato', {
    causale: 'sospensione',
    statoAttuale: 'attivo',
    nuovoStato: 'sospeso',
  });
  // Il segnale parte ogni 7 secondi; nessuno preme niente.
  await expect(avviso).toHaveText(
    'Mentre il pannello era aperto qualcosa è cambiato. Adesso l’azienda è: Sospeso, piano Pro. ' +
      'Qui vedi com’era quando hai aperto: per ripartire da adesso chiudi e riapri.',
    { timeout: 15_000 },
  );
  await expect(p.finestra.getByText('Adesso: Attivo', { exact: true })).toBeVisible();
  await expect(disdici).toBeChecked();
  await expect(p.motivo).toHaveValue(motivo);
  await expect(p.motivo).toBeFocused();
  await siLeggeESiTocca(page, info.project.name.endsWith('mobile'));

  // Come dice l'avviso: si chiude, si riapre e si riparte da adesso.
  await p.abbandona();
  await p.apri();
  await expect(p.finestra.getByText('Adesso: Sospeso', { exact: true })).toBeVisible();
  await expect(avviso).toHaveCount(0);
  await expect(p.finestra.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(
    p.finestra.getByRole('radio', { name: scelta('sospeso', 'attivo'), exact: true }),
  ).toBeVisible();
  expect(await fotografia(c.id)).toMatchObject({ stato: 'sospeso', righeCliente: 1, righeCrm: 1 });
});

test('Risposta persa a cambio fatto: la pagina lo rilegge e non lo rifà', async ({
  page,
  rete,
  operatori,
  operatore,
  nuovoCliente,
}) => {
  const c = await nuovoCliente({ stato: 'attivo', piano: 'pro' });
  await page.goto(`/aziende/${c.id}`);
  // Il servizio il cambio lo fa: è la risposta che non arriva.
  rete.senzaRisposta.push(`/api/aziende/${c.id}/stato`);
  const p = new PannelloCambio(page, 'stato');
  await p.apri();
  await p.scegli(scelta('attivo', 'sospeso'));
  await p.compila({
    motivo: motivoSegreto(),
    nome: c.nome,
    codice: await operatori.codice(operatore),
  });
  await p.conferma('Sospendi l’azienda').click();
  await expect(p.finestra.getByRole('alert')).toContainText(ERRORI.forseFatto);
  await expect(p.finestra.getByText('Adesso: Sospeso', { exact: true })).toBeVisible();
  await expect(p.finestra.getByRole('radio', { checked: true })).toHaveCount(0);
  expect(await fotografia(c.id)).toMatchObject({
    stato: 'sospeso',
    righeCliente: 1,
    righeCrm: 1,
    elenco: { stato: 'sospeso' },
  });
});
