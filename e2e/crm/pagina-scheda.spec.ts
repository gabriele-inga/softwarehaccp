/**
 * Funzione 3, la pagina della scheda (piano delle prove, S1–S8, S10, S11). I numeri del servizio li
 * confronta `scheda.spec.ts`: qui si prova che la pagina li mostri giusti e chieda solo il dovuto.
 */
import { randomUUID } from 'node:crypto';
import { get } from 'node:http';
import type { Locator } from '@playwright/test';
import { bersagliPiccoli, entra, senzaScorrimentoOrizzontale, titolo } from './aiuti.js';
import { PORTA_CRM, URL_CRM } from './ambiente.js';
import { aspettaIlCalcolo, tutteLeAziende, type RigaElenco } from './elenco.js';
import { expect, test as base } from './fixture.js';
import {
  data,
  fineProva,
  LIVELLI,
  motivo,
  NOMI,
  PaginaElenco,
  piano,
  STATI,
  ultimoAccesso,
} from './pagina-elenco.js';
import { finoInFondo, pannello } from './pagina-lavoro.js';
import { conNomi, PaginaScheda } from './pagina-scheda.js';
import { giorniAttesi, operazioniGrezze, piuGiorni, scheda } from './scheda.js';

const TUTTOBENE = 'Osteria Tuttobene (esempio) S.r.l.';
const APPENA_ARRIVATO = 'Bar Appena Arrivato (esempio)';
const TRE_SEDI = 'Gruppo Tre Sedi (esempio) S.p.A.';
const CHIUSA = 'Tavola Calda Chiusa (esempio)';
const MAI_ENTRATA = 'Locanda Mai Entrata (esempio)';
const SCADE_PRESTO = 'Pizzeria Scade Presto (esempio)';
const NON_TROVATA = 'Azienda non trovata';

const test = base.extend<{ cliente: PaginaScheda; esempio: (nome: string) => RigaElenco }>({
  esempio: async ({ page, operatori, operatoreDiProcesso }, use) => {
    await entra(page, operatori, operatoreDiProcesso);
    await aspettaIlCalcolo(page);
    const { aziende } = await tutteLeAziende(page);
    await use((nome) => {
      const a = aziende.find((x) => x.ragioneSociale === nome);
      if (!a) throw new Error(`${nome}: non è nell'elenco`);
      return a;
    });
  },
  cliente: async ({ page }, use) => {
    await use(new PaginaScheda(page));
  },
});

test('S1, S3, S4, S7: la pagina mostra i valori dell’azienda, uguali all’elenco', async ({
  page,
  cliente,
  esempio,
}) => {
  for (const nome of [TUTTOBENE, APPENA_ARRIVATO, TRE_SEDI, CHIUSA, MAI_ENTRATA]) {
    const riga = esempio(nome);
    const [s, u] = await cliente.apri(riga.id);
    const r = s.riepilogo;
    if (!r) throw new Error(`${nome}: senza riepilogo`);
    await test.step(nome, async () => {
      // Il nome non finisce nella cronologia del browser.
      expect(await page.title()).not.toContain(nome);
      const pagina = piano(await page.getByRole('main').innerText());
      const passi = Object.values(r.passi).filter((p) => p !== null);
      const attesi = [
        STATI[riga.stato],
        `piano ${riga.piano}`,
        fineProva(riga, s.oggi),
        passi.length === 4 ? 'tutti e 4 fatti' : `${String(passi.length)} di 4 fatti`,
        ...passi.map((p) => `fatto il ${data(p)}`),
        `sedi (${String(s.azienda.sedi.length)})`,
        ...s.azienda.sedi.map((x) => piano(x.nome)),
        ...(riga.stato === 'disdetto' ? ['questa azienda ha disdetto.'] : []),
        ...riga.etichette.map((e) => piano(e.nome)),
      ].filter((x) => x !== null && x !== undefined);
      expect.soft(attesi.filter((a) => !pagina.includes(a))).toEqual([]);
      // Stati vuoti in italiano, mai un valore tecnico (S10).
      expect.soft(pagina).not.toMatch(/\b(nan|null|undefined|invalid)\b|\[object/);

      const comeSta = piano(await cliente.comeSta.innerText());
      expect.soft(comeSta).toContain(LIVELLI[riga.indicatore ?? 'non_valutato']);
      expect.soft(comeSta).toContain(motivo(riga));
      expect
        .soft(await cliente.valore('Ultimo accesso', cliente.comeSta))
        .toBe(ultimoAccesso(riga, s.oggi));
      expect
        .soft(await cliente.valore('Ultima operazione', cliente.comeSta))
        .toBe(ultimoAccesso({ ...riga, ultimoAccesso: r.ultimaOperazione }, s.oggi));
      expect
        .soft(await cliente.valore('Utenti attivi', cliente.comeSta))
        .toBe(
          `${String(riga.utentiAttivi7)} in 7 giorni, ${String(riga.utentiAttivi30)} in 30 giorni, ` +
            `su ${String(r.utentiTotali)}`,
        );
      expect.soft(await cliente.valore('Partita IVA')).toBe(riga.piva ?? 'non indicato');
      expect.soft(await cliente.valore('Iscritta il')).toBe(data(riga.iscrittaIl));

      const attesiModuli = Object.fromEntries(u.perModulo.map((v) => [v.modulo, v.operazioni]));
      expect.soft(await cliente.operazioniPerModulo()).toEqual(conNomi(attesiModuli));
      expect
        .soft(await cliente.settimane())
        .toEqual(u.settimane.map(({ operazioni, utentiAttivi }) => ({ operazioni, utentiAttivi })));
    });
  }
});

test('S3: cambiando periodo cambiano i moduli, non le settimane', async ({
  page,
  cliente,
  esempio,
}) => {
  const [s] = await cliente.apri(esempio(TRE_SEDI).id);
  const settimane = await cliente.settimane();
  const periodo = page.getByRole('group', { name: 'Periodo' });
  await expect(periodo.getByRole('button', { name: '30 giorni' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(cliente.moduli).toContainText(
    `${String(s.riepilogo?.operazioni30)} operazioni in tutto`,
  );
  await periodo.getByRole('button', { name: '7 giorni', exact: true }).click();
  await expect(cliente.moduli).toContainText(
    `${String(s.riepilogo?.operazioni7)} operazioni in tutto`,
  );
  expect(await cliente.settimane()).toEqual(settimane);
});

test('S2: chi chiamare, con telefono ed email pronti da usare', async ({
  page,
  cliente,
  esempio,
}) => {
  await cliente.apri(esempio(TRE_SEDI).id);
  await expect(cliente.chiChiamare).toContainText('Referente Principale (esempio)');
  await expect(cliente.chiChiamare).not.toContainText('Secondo Referente');
  await expect(cliente.chiChiamare.getByRole('link', { name: 'Chiama' })).toHaveAttribute(
    'href',
    'tel:0000000002',
  );
  await expect(cliente.chiChiamare.getByRole('link', { name: 'Scrivi' })).toHaveAttribute(
    'href',
    /^mailto:referente-tresedi@crm\.example$/,
  );
  // Il secondo sta più in basso; senza email non c'è «Scrivi».
  await expect(page.getByText('Secondo Referente (esempio)')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Chiama' })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Scrivi' })).toHaveCount(1);

  await cliente.apri(esempio(MAI_ENTRATA).id);
  await expect(cliente.chiChiamare).toContainText('Nessun referente inserito.');
  await expect(page.getByRole('link', { name: /Chiama|Scrivi/ })).toHaveCount(0);
});

test('S5: l’attività si legge solo se la si chiede, poi fino alla prima operazione', async ({
  page,
  cliente,
  esempio,
  rete,
}) => {
  const { id } = esempio(TRE_SEDI);
  await cliente.apri(id);
  await cliente.settimane();
  const chieste = () => rete.risposte.filter((r) => r.percorso.includes('/attivita')).length;
  expect(chieste(), 'prima di premere').toBe(0);

  let finestra = await cliente.finestra(cliente.mostraAttivita);
  expect(chieste()).toBe(1);
  for (let giri = 0; finestra.precedente !== null; giri++) {
    expect(giri, 'le finestre finiscono').toBeLessThan(60);
    finestra = await cliente.finestra(cliente.precedenti);
  }
  await expect(cliente.precedenti).toHaveCount(0);
  const attesi = giorniAttesi(await operazioniGrezze(id, new Date()));
  expect(await cliente.giorniMostrati()).toEqual(
    attesi.map((g) => ({ ...g, voci: conNomi(g.voci) })),
  );

  // Lo stesso con la sola tastiera: in fondo il focus non si perde.
  await cliente.apri(id);
  await cliente.finestra(cliente.mostraAttivita);
  await finoInFondo(page, 'Mostra i giorni precedenti');
  await expect(cliente.giorni).toHaveCount(attesi.length);
});

test('S8: azienda inesistente o indirizzo scritto male: stessa pagina, nessun errore tecnico', async ({
  page,
  esempio,
  rete,
}) => {
  const { id } = esempio(TUTTOBENE);
  await page.goto(`/aziende/${randomUUID()}`);
  await expect(titolo(page, NON_TROVATA)).toBeVisible();
  // Scritto male: la pagina non lo manda nemmeno al servizio.
  const prima = rete.risposte.length;
  for (const sbagliato of ['non-un-id', `${id}x`, '%3Cb%3E']) {
    await page.goto(`/aziende/${sbagliato}`);
    await expect(titolo(page, NON_TROVATA), sbagliato).toBeVisible();
  }
  // Con una barra codificata si ferma già il servizio, prima della pagina (chiamata diretta: nel
  // browser il controllo automatico non ammette pagine con 404).
  const stato = await new Promise((risolvi, rifiuta) => {
    const headers = { host: new URL(URL_CRM).host };
    get({ host: '127.0.0.1', port: PORTA_CRM, path: '/aziende/..%2Fregistro', headers }, (res) => {
      res.resume();
      risolvi(res.statusCode);
    }).on('error', rifiuta);
  });
  expect(stato).toBe(404);
  const chieste = rete.risposte.slice(prima).filter((r) => r.percorso.startsWith('/api/aziende/'));
  expect(chieste.map((r) => r.percorso)).toEqual([]);
  await page.getByRole('link', { name: 'Torna ai clienti' }).click();
  await expect(titolo(page, 'Clienti')).toBeVisible();
});

test('Dall’elenco alla scheda e ritorno, con filtri e testo cercato', async ({
  page,
  cliente,
  esempio,
}, info) => {
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await clienti.dopo(() => page.reload());
  await clienti.filtra('stato', 'Attivo');
  await clienti.cerca('osteria tuttobene');
  await cliente.apri(esempio(TUTTOBENE).id, () => clienti.nomi.first().click());
  expect(decodeURIComponent(page.url()).toLowerCase()).not.toContain('tuttobene');
  await page.getByRole('link', { name: 'Torna ai clienti' }).click();
  await expect(titolo(page, 'Clienti')).toBeVisible();
  await expect(page.getByRole('searchbox', { name: NOMI.cerca })).toHaveValue('osteria tuttobene');
  await expect(page).toHaveURL(/[?&]stato=attivo(&|$)/);
  await clienti.mostra([TUTTOBENE]);
});

test('Da «Chi ha guardato questa azienda» al registro di quella sola azienda', async ({
  page,
  cliente,
  esempio,
}) => {
  const { id } = esempio(CHIUSA);
  await cliente.apri(id);
  await page.getByRole('link', { name: 'Chi ha guardato questa azienda' }).click();
  await expect(titolo(page, 'Registro')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/registro\\?azienda=${id}$`));
  await expect(page.getByRole('button', { name: `Solo ${CHIUSA}` })).toBeVisible();
  await expect(page.getByText('Ha aperto la scheda').first()).toBeVisible();
});

test('S11: sul telefono tutto si raggiunge e i numeri si leggono', async ({
  page,
  cliente,
  esempio,
}, info) => {
  test.skip(!info.project.name.endsWith('mobile'), 'Vale solo per il telefono');
  for (const nome of [TRE_SEDI, MAI_ENTRATA]) {
    await cliente.apri(esempio(nome).id);
    await cliente.settimane();
    if (nome === TRE_SEDI) await cliente.finestra(cliente.mostraAttivita);
    await senzaScorrimentoOrizzontale(page);
    expect(await bersagliPiccoli(page), nome).toEqual([]);
  }
  await cliente.apri(esempio(TRE_SEDI).id);
  const grafico = page.getByTestId('barre-nel-tempo');
  await grafico.scrollIntoViewIfNeeded();
  await expect(grafico).toBeInViewport({ ratio: 1 });
  await expect(grafico.locator('svg')).toHaveCount(12);
  // In fondo alla pagina la barra di navigazione non copre l'ultimo collegamento.
  const ultimo = page.getByRole('link', { name: 'Chi ha guardato questa azienda' });
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await ultimo.click({ trial: true });
});

test('Con la sola tastiera: dall’elenco alla scheda, all’attività e ritorno', async ({
  page,
  cliente,
  esempio,
}, info) => {
  test.skip(info.project.name.endsWith('mobile'), 'La tastiera si usa sul computer');
  /** Avanza con Tab fino a quell'elemento: se il focus non ci arriva, la prova è rossa. */
  const arriva = async (dove: Locator): Promise<void> => {
    for (let i = 0; i < 150; i++) {
      if (await dove.evaluate((e) => e === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    await expect(dove).toBeFocused();
  };
  const { id } = esempio(TRE_SEDI);
  const clienti = new PaginaElenco(page, false);
  await clienti.dopo(() => page.reload());
  await arriva(page.getByRole('searchbox', { name: NOMI.cerca }));
  await page.keyboard.type('gruppo tre sedi');
  await clienti.dopo(() => page.keyboard.press('Enter'));
  await arriva(clienti.nomi.first());
  await cliente.apri(id, () => page.keyboard.press('Enter'));

  await arriva(cliente.mostraAttivita);
  await page.keyboard.press('Enter');
  await expect(cliente.giorni.first()).toBeVisible();
  // Mostrata l'attività il focus non si perde: da lì si arriva ai giorni precedenti.
  await arriva(cliente.precedenti);
  const prima = await cliente.giorni.count();
  await page.keyboard.press('Enter');
  await expect.poll(() => cliente.giorni.count()).toBeGreaterThan(prima);
  await arriva(page.getByRole('link', { name: 'Chi ha guardato questa azienda' }));
  await page.keyboard.press('Enter');
  await expect(titolo(page, 'Registro')).toBeVisible();
});

test('C2: se i 21 giorni sono già passati lo dice e propone anche da oggi; senza «Salva» non cambia niente', async ({
  page,
  cliente,
  esempio,
}) => {
  // Iscritta da più di 21 giorni, ma con una data: si svuota il campo, senza salvare.
  const { id } = esempio(SCADE_PRESTO);
  const [prima] = await cliente.apri(id);
  const daIscrizione = piuGiorni(prima.azienda.iscrittaIl, 21);
  const daOggi = piuGiorni(prima.oggi, 21);
  expect(daIscrizione < prima.oggi, 'la data dall’iscrizione è passata').toBe(true);

  await page.getByRole('button', { name: 'Modifica il rapporto' }).click();
  const modulo = pannello(page, 'Rapporto con l’azienda');
  const campo = modulo.getByLabel('Fine della prova');
  const proposte = modulo.getByRole('button', { name: /^Metti / });
  await expect(campo).toHaveValue(prima.commerciale.fineProva ?? '');
  await expect(proposte).toHaveCount(0);
  for (const [n, attesa] of [daIscrizione, daOggi].entries()) {
    await campo.fill('');
    await expect(proposte).toHaveText([
      `Metti ${data(daIscrizione)} (21 giorni dall’iscrizione, già passata)`,
      `Metti ${data(daOggi)} (21 giorni da oggi)`,
    ]);
    await proposte.nth(n).click();
    await expect(campo).toHaveValue(attesa);
  }
  await modulo.getByRole('button', { name: 'Annulla' }).click();
  await page
    .getByRole('alertdialog', { name: 'Vuoi uscire senza salvare?' })
    .getByRole('button', { name: 'Esci senza salvare' })
    .click();
  await expect(modulo).toHaveCount(0);
  expect((await scheda(page, id)).commerciale).toEqual(prima.commerciale);
});

test('C2: a un cliente che non è in prova la fine prova non si propone', async ({
  page,
  cliente,
  esempio,
}) => {
  const [s] = await cliente.apri(esempio(TRE_SEDI).id);
  expect([s.azienda.stato, s.commerciale.fineProva]).toEqual(['attivo', null]);
  await page.getByRole('button', { name: 'Modifica il rapporto' }).click();
  const modulo = pannello(page, 'Rapporto con l’azienda');
  await expect(modulo.getByLabel('Fine della prova')).toHaveValue('');
  await expect(modulo.getByRole('button', { name: /^Metti / })).toHaveCount(0);
});
