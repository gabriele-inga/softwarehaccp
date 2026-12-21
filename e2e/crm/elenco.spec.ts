/**
 * Funzione 2, la pagina dell'elenco (piano delle prove, E1–E9). I numeri del servizio li confronta
 * `numeri.spec.ts` con il calcolo indipendente: qui si prova che la pagina li mostri giusti.
 */
import { bersagliPiccoli, entra, senzaScorrimentoOrizzontale, titolo } from './aiuti.js';
import {
  ATTESE_DA_RICHIAMARE,
  ATTESE_IN_SCADENZA,
  ATTESI,
  AZIENDE_TESTI_DIFFICILI,
} from './attesi.js';
import { aspettaIlCalcolo, NOMI_ESEMPIO, type RispostaElenco } from './elenco.js';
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

const ANCORA = 'L\'Òstería dell\'Àncora & Figli — "Da Zoë" (esempio)';
const TUTTOBENE = 'Osteria Tuttobene (esempio) S.r.l.';

const nomiDi = (r: RispostaElenco): string[] => r.aziende.map((a) => a.ragioneSociale);
/** Solo le aziende di esempio, nell'ordine in cui compaiono: le altre prove non disturbano. */
const esempio = (r: RispostaElenco): string[] => nomiDi(r).filter((n) => NOMI_ESEMPIO.includes(n));

/** Pagina Clienti già aperta, con i riepiloghi calcolati; `iniziale` è la prima risposta. */
const test = base.extend<{ clienti: PaginaElenco & { iniziale: RispostaElenco } }>({
  clienti: async ({ page, operatori, operatoreDiProcesso }, use, info) => {
    await entra(page, operatori, operatoreDiProcesso);
    await aspettaIlCalcolo(page);
    const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
    const iniziale = await clienti.dopo(() => page.reload());
    await expect(titolo(page, 'Clienti')).toBeVisible();
    await use(Object.assign(clienti, { iniziale }));
  },
});

test('E1, E2: ogni azienda di esempio mostra i suoi valori, con il motivo dell’indicatore', async ({
  page,
  clienti,
}) => {
  const r = clienti.iniziale;
  expect(esempio(r).sort()).toEqual([...NOMI_ESEMPIO].sort());
  const ora = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(r.calcolatoIl ?? ''));
  await expect(page.getByText(/^Numeri calcolati/).filter({ hasText: ora })).toBeVisible();

  for (const azienda of r.aziende.filter((a) => NOMI_ESEMPIO.includes(a.ragioneSociale))) {
    const nome = azienda.ragioneSociale;
    const riga = clienti.riga(nome);
    await expect(riga, nome).toHaveCount(1);
    const testo = piano(await riga.innerText());
    const accesso = ultimoAccesso(azienda, r.oggi);
    const attesi = [
      STATI[azienda.stato],
      motivo(azienda),
      LIVELLI[azienda.indicatore ?? 'non_valutato'],
      fineProva(azienda, r.oggi),
      azienda.piva,
      ...azienda.comuni.slice(0, 1).map(piano),
      ...(clienti.telefono ? [`piano ${azienda.piano}`] : []),
      // Con la regola 7 l'ultimo accesso è già nel motivo e sul telefono non si ripete.
      ...(clienti.telefono && azienda.indicatoreRegola !== 7 ? [`ultimo accesso: ${accesso}`] : []),
    ].filter((a) => a !== null && a !== undefined);
    expect
      .soft(
        attesi.filter((a) => !testo.includes(a)),
        `${nome}: testi che mancano`,
      )
      .toEqual([]);
    if (clienti.telefono) continue;
    // Nella tabella ogni valore va cercato nella sua colonna: «0» da qualche parte non basta.
    for (const [colonna, atteso] of [
      ['Piano', azienda.piano],
      ['Iscrizione', data(azienda.iscrittaIl)],
      ['Ultimo accesso', accesso],
      [
        'Utenti attivi',
        `${String(azienda.utentiAttivi7)} in 7 giorni ${String(azienda.utentiAttivi30)} in 30 giorni`,
      ],
    ] as const) {
      expect
        .soft(piano(await clienti.cella(nome, new RegExp(`^${colonna}`))), `${nome}: ${colonna}`)
        .toBe(atteso);
    }
  }
});

test('E3: filtri per stato, piano e utilizzo, anche insieme', async ({ page, clienti }) => {
  const prova = await clienti.filtra('stato', 'In prova');
  expect(esempio(prova).sort()).toEqual(
    [
      ...ATTESI.filter((a) => a.stato === 'prova').map((a) => a.ragioneSociale),
      ...AZIENDE_TESTI_DIFFICILI,
    ].sort(),
  );
  expect(esempio(await clienti.filtra('indicatore', 'A rischio'))).toEqual([
    'Locanda Mai Entrata (esempio)',
  ]);
  // Nessuna azienda in prova, a rischio e con il piano Pro: la pagina lo dice.
  expect(nomiDi(await clienti.filtra('piano', 'Pro'))).toEqual([]);
  await page.getByRole('button', { name: NOMI.togliFiltri, exact: true }).first().click();
  await clienti.mostra(nomiDi(clienti.iniziale));
});

test('E3: filtro per etichetta', async ({ clienti }) => {
  expect(nomiDi(await clienti.filtra('etichetta', 'Collaudo (esempio)')).sort()).toEqual(
    [...NOMI_ESEMPIO].sort(),
  );
  expect(nomiDi(await clienti.filtra('etichetta', 'Catena (esempio)'))).toEqual([
    'Gruppo Tre Sedi (esempio) S.p.A.',
  ]);
});

test('E4: ricerca per nome, partita IVA e comune, senza badare ad accenti e maiuscole', async ({
  clienti,
}) => {
  const piva = clienti.iniziale.aziende.find((a) => a.ragioneSociale === ANCORA)?.piva ?? '';
  expect(piva).toMatch(/^\d{11}$/);
  for (const [testo, attesi] of [
    ['OSTERIA', [ANCORA, TUTTOBENE]],
    ['l’osteria', [ANCORA]],
    ["sant'esempio", [ANCORA]],
    [piva, [ANCORA]],
  ] as [string, string[]][]) {
    expect(esempio(await clienti.cerca(testo)).sort(), `«${testo}»`).toEqual([...attesi].sort());
  }
  // Con niente da mostrare la pagina lo dice (lo controlla `mostra`).
  for (const testo of ['%', 'azienda che non c’è']) {
    expect(nomiDi(await clienti.cerca(testo)), `«${testo}»`).toEqual([]);
  }
});

test('E5: ordine per ultimo accesso e per iscrizione, nei due versi', async ({ clienti }) => {
  // L'ordine esatto, con le parità, lo prova `numeri.spec.ts`: `dopo` controlla che sia a schermo.
  const mai = 'Locanda Mai Entrata (esempio)';
  const chiusa = 'Tavola Calda Chiusa (esempio)';
  expect(esempio(clienti.iniziale).at(-1)).toBe(mai);
  const vecchio = esempio(await clienti.ordina('Ultimo accesso, dal più vecchio'));
  expect(vecchio.slice(0, 3)).toEqual([mai, chiusa, 'Trattoria Sparita (esempio)']);
  if (!clienti.telefono) {
    const colonna = clienti.elenco.getByRole('columnheader', { name: 'Ultimo accesso' });
    await expect(colonna).toHaveAttribute('aria-sort', 'ascending');
  }
  // L'ordine di partenza è «dal più recente»: si torna alle righe di prima.
  await clienti.riordina('Ultimo accesso, dal più recente');
  await clienti.mostra(nomiDi(clienti.iniziale));
  expect(esempio(await clienti.ordina('Iscrizione, dalla più vecchia'))[0]).toBe(chiusa);
  expect(esempio(await clienti.ordina('Iscrizione, dalla più recente')).at(-1)).toBe(chiusa);
});

test('E6: «In prova in scadenza», con quanti giorni mancano', async ({ page, clienti }) => {
  const r = await clienti.scegliVista('in_scadenza');
  await expect(page.getByRole('button', { name: NOMI.viste.in_scadenza })).toContainText(
    String(r.conteggi.inScadenza),
  );
  expect(r.totale).toBe(r.conteggi.inScadenza);
  expect(esempio(r)).toEqual(ATTESE_IN_SCADENZA);
  // Vero solo il giorno del caricamento: dopo la mezzanotte i giorni si contano dalla data.
  for (const azienda of r.aziende.filter((a) => ATTESE_IN_SCADENZA.includes(a.ragioneSociale))) {
    const testo = piano(await clienti.riga(azienda.ragioneSociale).innerText());
    expect(testo).toContain(fineProva(azienda, r.oggi));
  }
});

test('E7: «Da richiamare» mostra solo chi non entra da tempo', async ({ page, clienti }) => {
  const r = await clienti.scegliVista('da_richiamare');
  await expect(page.getByRole('button', { name: NOMI.viste.da_richiamare })).toContainText(
    String(r.conteggi.daRichiamare),
  );
  expect(r.totale).toBe(r.conteggi.daRichiamare);
  expect(esempio(r)).toEqual(ATTESE_DA_RICHIAMARE);
});

test('E8: sul telefono niente scorrimento, filtri raggiungibili e pulsanti da 48 px', async ({
  page,
  clienti,
}) => {
  test.skip(!clienti.telefono, 'Vale solo per il telefono');
  await senzaScorrimentoOrizzontale(page);
  expect(await bersagliPiccoli(page), 'elenco').toEqual([]);
  await clienti.apriFiltri();
  for (const nome of [NOMI.filtri.stato, NOMI.filtri.piano, NOMI.filtri.indicatore, NOMI.ordine]) {
    const campo = page.getByLabel(nome, { exact: true });
    await campo.scrollIntoViewIfNeeded();
    await expect(campo).toBeInViewport({ ratio: 1 });
  }
  expect(await bersagliPiccoli(page), 'pannello dei filtri').toEqual([]);
  await clienti.chiudiFiltri();
  // Le righe stanno nello schermo, compreso il nome di 200 caratteri.
  const fuori = await clienti.elenco.getByRole('listitem').evaluateAll((righe) =>
    righe
      .filter((r) => {
        const b = r.getBoundingClientRect();
        return b.left < 0 || b.right > window.innerWidth || r.scrollWidth > r.clientWidth;
      })
      .map((r) => r.textContent.slice(0, 60)),
  );
  expect(fuori).toEqual([]);
});

test('E9: filtri nell’indirizzo, testo cercato solo in memoria', async ({
  page,
  rete,
  clienti,
}) => {
  const cercato = 'osteria tuttobene';
  const nascosto = async (quando: string): Promise<void> => {
    const archivi = await page.evaluate(() =>
      JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state]),
    );
    const indirizzi = [page.url(), ...rete.risposte.map((r) => r.percorso)].map((u) =>
      decodeURIComponent(u.replaceAll('+', ' ')),
    );
    for (const testo of [archivi, ...indirizzi]) {
      expect(testo.toLowerCase(), quando).not.toContain('tuttobene');
    }
  };

  await clienti.filtra('stato', 'Attivo');
  const ordinate = await clienti.ordina('Iscrizione, dalla più vecchia');
  expect(nomiDi(await clienti.cerca(cercato))).toEqual([TUTTOBENE]);
  await nascosto('dopo la ricerca');

  // Dalla scheda si torna con tutto, testo compreso.
  await clienti.nomi.first().click();
  await expect(titolo(page, 'Clienti')).toHaveCount(0);
  await nascosto('nella scheda');
  await page.goBack();
  const campo = page.getByRole('searchbox', { name: NOMI.cerca });
  await expect(campo).toHaveValue(cercato);
  await clienti.mostra([TUTTOBENE]);
  await nascosto('tornati dalla scheda');

  // Dopo la ricarica restano filtri e ordine, non il testo.
  const ricaricata = await clienti.dopo(() => page.reload());
  expect(nomiDi(ricaricata)).toEqual(nomiDi(ordinate));
  await expect(campo).toHaveValue('');
  await nascosto('dopo la ricarica');

  // Anche la vista resta dopo la ricarica.
  await clienti.scegliVista('da_richiamare');
  const vista = await clienti.dopo(() => page.reload());
  expect(esempio(vista)).toEqual(['Trattoria Sparita (esempio)']);
});
