/**
 * Pagina Prezzi: tre piani, scelta mensile/annuale, tabella di confronto.
 * Gli importi sono scritti qui apposta, non letti dai contenuti: se cambiano da una parte sola, la prova fallisce.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { prezzi } from '../../src/content/prezzi';
import { brani, expect, focusVisibile, osserva, pulisci, tab, test } from './aiuti';
import { LARGHEZZE, PAGINE } from './indirizzi';

const PAGINA = '/prezzi/';
const PIANI = [
  { id: 'base', nome: 'Base', mensile: 19, annuale: 190, sedi: '1', extra: 12, spazio: '5 GB' },
  { id: 'pro', nome: 'Pro', mensile: 39, annuale: 390, sedi: '2', extra: 12, spazio: '25 GB' },
  { id: 'completo', nome: 'Completo', mensile: 69, annuale: 690, sedi: '5', extra: 9, spazio: '100 GB' },
] as const;
type Periodo = 'mensile' | 'annuale';
const ALTRO = { mensile: 'annuale', annuale: 'mensile' } as const;
const UNITA = { mensile: /al mese/i, annuale: /all'anno/i };

const card = (page: Page, id: string) => page.locator(`[data-piano="${id}"]`);
const prezzo = (page: Page, id: string, periodo: Periodo) => card(page, id).locator(`[data-prezzo="${periodo}"]`);
const scelta = (page: Page, periodo: Periodo) => page.getByRole('radio', { name: new RegExp(`^${periodo}`, 'i') });
/** Con il mouse si clicca l'etichetta: il campo può essere nascosto alla vista. */
const scegli = (page: Page, periodo: Periodo) => page.locator('label').filter({ has: scelta(page, periodo) }).click();
const tabella = (page: Page) => page.getByRole('table');

/** Ogni card mostra l'importo del periodo scelto, e solo quello. */
async function mostra(page: Page, periodo: Periodo) {
  await expect(scelta(page, periodo)).toBeChecked();
  await expect(scelta(page, ALTRO[periodo])).not.toBeChecked();
  for (const p of PIANI) {
    await expect(prezzo(page, p.id, periodo), p.nome).toBeVisible();
    await expect(prezzo(page, p.id, ALTRO[periodo]), p.nome).toBeHidden();
    const testo = pulisci(await prezzo(page, p.id, periodo).innerText());
    expect(testo, p.nome).toMatch(new RegExp(`(?<!\\d)${p[periodo]} €`));
    expect(testo, p.nome).toMatch(UNITA[periodo]);
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto(PAGINA);
});

test('tre piani in ordine, con i prezzi giusti al mese e all’anno', async ({ page }) => {
  const guai = osserva(page);
  await expect(page.locator('[data-piano]')).toHaveCount(3);
  expect(await page.locator('[data-piano]').evaluateAll((c) => c.map((e) => (e as HTMLElement).dataset.piano))).toEqual(PIANI.map((p) => p.id));
  for (const p of PIANI) await expect(card(page, p.id).getByRole('heading', { name: p.nome, exact: true })).toBeVisible();
  await mostra(page, 'mensile');
  await scegli(page, 'annuale');
  await mostra(page, 'annuale');
  await scegli(page, 'mensile');
  await mostra(page, 'mensile');
  expect(guai).toEqual([]);
});

test('«IVA esclusa» si legge accanto a ogni prezzo o nella stessa sezione, in tutti e due i periodi', async ({ page }) => {
  const sezione = page.locator('section', { has: page.locator('[data-piano]') });
  for (const periodo of ['mensile', 'annuale'] as const) {
    await scegli(page, periodo);
    const viste = await sezione.getByText(/IVA esclusa/i).filter({ visible: true }).count();
    expect(viste, periodo).toBeGreaterThan(0);
  }
});

test('solo Pro è «Consigliato», e tutti e tre i pulsanti portano alla demo con un nome diverso', async ({ page }) => {
  for (const p of PIANI) await expect(card(page, p.id).getByText(/^consigliato$/i)).toHaveCount(p.id === 'pro' ? 1 : 0);
  await expect(card(page, 'pro').getByText(/^consigliato$/i)).toBeVisible();
  for (const p of PIANI) {
    const pulsante = card(page, p.id).getByRole('link');
    await expect(pulsante).toHaveCount(1);
    await expect(pulsante).toHaveAccessibleName(new RegExp(`^Richiedi una demo.*\\b${p.nome}$`));
    expect(new URL((await pulsante.getAttribute('href'))!, page.url()).pathname).toBe('/richiedi-demo/');
  }
});

test('il periodo si sceglie da tastiera, con il focus ben visibile', async ({ page, browserName }) => {
  const suRadio = () => page.evaluate(() => document.activeElement?.matches('input[type=radio]') ?? false);
  for (let i = 0; i < 40 && !(await suRadio()); i++) await page.keyboard.press(tab(browserName));
  await expect(scelta(page, 'mensile')).toBeFocused();
  for (const [tasto, periodo] of [['ArrowRight', 'annuale'], ['ArrowLeft', 'mensile'], ['ArrowDown', 'annuale'], ['ArrowUp', 'mensile']] as const) {
    await page.keyboard.press(tasto);
    await expect(scelta(page, periodo)).toBeFocused();
    await mostra(page, periodo);
    expect(await focusVisibile(page), 'focus coperto').toBe(true);
    const contorno = await scelta(page, periodo).evaluate((e) => {
      const s = getComputedStyle(e.closest('label') ?? e);
      return s.outlineStyle === 'none' ? 0 : parseFloat(s.outlineWidth);
    });
    expect(contorno, `contorno su «${periodo}»`).toBeGreaterThanOrEqual(2);
  }
  // La scelta è una sola fermata: il Tab successivo esce dal gruppo.
  await page.keyboard.press(tab(browserName));
  expect(await suRadio()).toBe(false);
});

test('per i lettori di schermo: gruppo con nome, due opzioni, un solo prezzo letto per piano', async ({ page }) => {
  const gruppo = page.locator('fieldset, [role=radiogroup]').filter({ has: page.getByRole('radio') });
  await expect(gruppo).toHaveCount(1);
  await expect(gruppo).toHaveAccessibleName(/\S{3,}/);
  await expect(gruppo.getByRole('radio')).toHaveCount(2);
  for (const periodo of ['annuale', 'mensile'] as const) {
    await scegli(page, periodo);
    await mostra(page, periodo);
    for (const p of PIANI) {
      const letto = pulisci(await card(page, p.id).ariaSnapshot());
      expect(letto, p.nome).toMatch(new RegExp(`(?<!\\d)${p[periodo]} €`));
      expect(letto, p.nome).not.toMatch(new RegExp(`(?<!\\d)${p[ALTRO[periodo]]} €`));
    }
  }
});

for (const [width, height] of [[360, 740], [768, 1024], [1440, 900]] as const) {
  test(`cambiare periodo non sposta niente, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('label').filter({ has: scelta(page, 'mensile') }).scrollIntoViewIfNeeded();
    const misure = () =>
      page.evaluate(() => ({
        pagina: document.documentElement.scrollHeight,
        scroll: Math.round(scrollY),
        parti: [...document.querySelectorAll('[data-piano], [data-piano] :is(h2, h3, a, li), main label')].map((e) => {
          const r = e.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height].map(Math.round).join(' ');
        }),
      }));
    const prima = await misure();
    for (const periodo of ['annuale', 'mensile'] as const) {
      await scegli(page, periodo);
      await mostra(page, periodo);
      await page.waitForTimeout(500);
      expect(await misure(), periodo).toEqual(prima);
    }
  });
}

test('tornando dalla pagina della demo, o ricaricando, scelta e prezzi vanno d’accordo', async ({ page }) => {
  const insieme = async () => mostra(page, (await scelta(page, 'annuale').isChecked()) ? 'annuale' : 'mensile');
  await scegli(page, 'annuale');
  await mostra(page, 'annuale');
  await card(page, 'pro').getByRole('link').click();
  await expect(page).toHaveURL(/\/richiedi-demo\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/prezzi\/$/);
  await insieme();
  await page.reload();
  await insieme();
});

test.describe('senza JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('si leggono tutti e due i prezzi di ogni piano, e il confronto', async ({ page }) => {
    for (const p of PIANI) {
      for (const periodo of ['mensile', 'annuale'] as const) {
        await expect(prezzo(page, p.id, periodo), `${p.nome}, ${periodo}`).toBeVisible();
        expect(pulisci(await prezzo(page, p.id, periodo).innerText())).toMatch(new RegExp(`(?<!\\d)${p[periodo]} €`));
      }
    }
    await expect(tabella(page)).toBeVisible();
  });
});

test.describe('tabella di confronto', () => {
  test('ha titolo, intestazioni di colonna e di riga, e nessuna cella vuota', async ({ page }) => {
    const t = tabella(page);
    await expect(t).toHaveCount(1);
    await expect(t).toHaveAccessibleName(/\S{3,}/);
    const difetti = await t.evaluate((e, nomi) => {
      const r: string[] = [];
      const tab = e as HTMLTableElement;
      const colonne = [...tab.querySelectorAll('thead th')];
      const testo = (x: Element) => (x.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (colonne.length !== 4) r.push(`${colonne.length} intestazioni di colonna invece di 4`);
      if (colonne.slice(1).map(testo).some((c, i) => !c.startsWith(nomi[i]))) r.push(`colonne: ${colonne.map(testo).join(' | ')}`);
      for (const c of colonne) {
        if (c.getAttribute('scope') !== 'col') r.push(`senza scope="col": ${testo(c)}`);
        if (!testo(c)) r.push('intestazione di colonna vuota');
      }
      for (const riga of tab.querySelectorAll('tbody tr')) {
        const celle = [...riga.querySelectorAll('td')];
        const testate = [...riga.querySelectorAll('th')];
        if (testate.length !== 1 || !testo(testate[0])) r.push(`riga senza una sola intestazione: ${testo(riga).slice(0, 50)}`);
        const ambito = testate[0]?.getAttribute('scope') ?? '';
        if (celle.length ? ambito !== 'row' : !/^(row|col)group$/.test(ambito)) r.push(`scope «${ambito}» in ${testo(riga).slice(0, 50)}`);
        if (celle.some((c) => !testo(c))) r.push(`cella vuota in ${testo(riga).slice(0, 50)}`);
        if (celle.length && celle.length !== 3) r.push(`${celle.length} valori in ${testo(riga).slice(0, 50)}`);
      }
      // Un display diverso può togliere il ruolo all'elemento: allora serve scritto.
      for (const x of [tab, ...tab.querySelectorAll('thead,tbody,tr,th,td')]) {
        if (!getComputedStyle(x).display.startsWith('table') && !x.hasAttribute('role')) r.push(`ruolo perso: ${x.tagName} «${testo(x).slice(0, 30)}»`);
      }
      return [...new Set(r)];
    }, PIANI.map((p) => p.nome));
    expect(difetti).toEqual([]);
  });

  for (const width of [390, 1440]) {
    test(`Chromium legge davvero righe e colonne, ${width} px`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'l’albero letto dai lettori di schermo si interroga solo in Chromium');
      await page.setViewportSize({ width, height: 900 });
      const righe = await tabella(page).locator('tbody tr:has(td)').count();
      const cdp = await page.context().newCDPSession(page);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const quanti = (ruolo: string) => nodes.filter((n) => !n.ignored && n.role?.value === ruolo).length;
      expect(quanti('table')).toBe(1);
      expect(quanti('rowheader')).toBeGreaterThanOrEqual(righe);
      expect(quanti('columnheader')).toBeGreaterThanOrEqual(4);
      expect(quanti('cell') + quanti('gridcell')).toBe(righe * 3);
    });
  }

  test('sedi, sede in più, spazio e accessi sono quelli decisi', async ({ page }) => {
    const valori = async (nome: RegExp) => {
      const riga = tabella(page).locator('tbody tr').filter({ has: page.getByRole('rowheader', { name: nome }) });
      await expect(riga, String(nome)).toHaveCount(1);
      return (await riga.locator('td').allTextContents()).map(pulisci);
    };
    expect(await valori(/^sedi (comprese|incluse)/i)).toEqual(PIANI.map((p) => p.sedi));
    expect(await valori(/sede in più/i)).toEqual(PIANI.map((p) => `${p.extra} € al mese`));
    expect(await valori(/^spazio/i)).toEqual(PIANI.map((p) => p.spazio));
    for (const r of [/^utenti/i, /consulente/i]) for (const v of await valori(r)) expect(v).toMatch(/^illimitati$/i);
  });

  for (const periodo of ['mensile', 'annuale'] as const) {
    test(`la pagina non scorre mai di lato e ogni colonna si raggiunge, ${periodo}`, async ({ page }) => {
      await scegli(page, periodo);
      const difetti: string[] = [];
      for (const width of LARGHEZZE) {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const guasti = await tabella(page).evaluate((t) => {
          const r: string[] = [];
          const largo = document.documentElement.clientWidth;
          const eccesso = document.documentElement.scrollWidth - largo;
          if (eccesso > 0) r.push(`la pagina scorre di ${eccesso}px`);
          let c: Element | null = t;
          while (c && !(/auto|scroll/.test(getComputedStyle(c).overflowX) && c.scrollWidth > c.clientWidth)) c = c.parentElement;
          if (c && c !== document.documentElement && c !== document.body) {
            // La tabella scorre nel suo riquadro: deve potersi fare anche da tastiera.
            if ((c as HTMLElement).tabIndex < 0) r.push('il riquadro che scorre non si raggiunge da tastiera');
            if (!c.hasAttribute('role') || !(c.hasAttribute('aria-label') || c.hasAttribute('aria-labelledby'))) r.push('il riquadro che scorre non ha ruolo e nome');
          } else {
            for (const x of t.querySelectorAll('th,td')) {
              const q = x.getBoundingClientRect();
              if (q.width && (q.right > largo + 1 || q.left < -1)) r.push(`fuori dallo schermo: ${x.textContent?.trim().slice(0, 30)}`);
            }
          }
          return r;
        });
        difetti.push(...guasti.map((g) => `${width}px: ${g}`));
      }
      expect(difetti).toEqual([]);
    });
  }
});

test('nella tabella ogni valore si capisce dal testo, senza colore né icona', async ({ page }) => {
  const { gruppi, si, no } = prezzi.confronto;
  for (const r of gruppi.flatMap((g) => g.righe)) {
    const riga = tabella(page).locator('tbody tr').filter({ has: page.getByRole('rowheader', { name: pulisci(r.nome), exact: true }) });
    await expect(riga, r.nome).toHaveCount(1);
    const letti = (await riga.locator('td').allTextContents()).map(pulisci);
    expect(letti, r.nome).toEqual(PIANI.map(({ id }) => pulisci(r.valori[id] === true ? si : r.valori[id] === false ? no : String(r.valori[id]))));
  }
  const forme = await tabella(page).evaluate((t, testi) => {
    const segni = (testo: string) => [
      ...new Set(
        [...t.querySelectorAll('tbody td')]
          .filter((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim() === testo)
          .map((c) => [...c.querySelectorAll('svg')].map((g) => g.innerHTML).join('') || (c as HTMLElement).innerText.trim()),
      ),
    ];
    return { si: segni(testi.si), no: segni(testi.no) };
  }, { si, no });
  expect(forme.si).toHaveLength(1);
  expect(forme.no).toHaveLength(1);
  expect(forme.si, 'compreso e non compreso hanno lo stesso segno').not.toEqual(forme.no);
});

test('le voci delle card sono quelle dei contenuti', async ({ page }) => {
  for (const p of prezzi.piani) {
    for (const v of p.voci) await expect(card(page, p.id).getByRole('listitem').filter({ hasText: pulisci(v) }), v).toBeVisible();
  }
});

test('le funzioni «In arrivo» stanno a parte e lo dicono a parole, senza spunta', async ({ page }) => {
  const blocco = page.locator('[data-in-arrivo]');
  await expect(blocco).toHaveCount(1);
  await expect(blocco.getByRole('heading', { name: /in arrivo/i }).first()).toBeVisible();
  await expect(blocco.getByText(/non sono ancora disponibili/i)).toBeVisible();
  // Né dentro una card o la tabella, né il contrario.
  await expect(page.locator('[data-piano] [data-in-arrivo], table [data-in-arrivo], [data-in-arrivo] [data-piano], [data-in-arrivo] table')).toHaveCount(0);
  const comprese = pulisci([...(await page.locator('[data-piano]').allTextContents()), ...(await tabella(page).allTextContents())].join(' '));
  for (const { nome, piani } of prezzi.inArrivo.voci) {
    const voce = blocco.getByRole('listitem').filter({ hasText: pulisci(nome) });
    await expect(voce, nome).toBeVisible();
    expect(pulisci(await voce.innerText()), nome).toContain(piani);
    expect(comprese, nome).not.toContain(pulisci(nome));
  }
  expect(pulisci(await blocco.ariaSnapshot())).not.toMatch(/(?<!non )compreso/i);
  // Per ciò che nel programma non esiste, anche scritto con altre parole.
  expect(comprese).not.toMatch(/intelligenza artificiale|\bAI\b|\bAPI\b|\bSSO\b|tuo marchio/i);
  const spunte = await page.evaluate(() => {
    const forma = document.querySelector('[data-piano] li svg')?.innerHTML;
    return forma ? [...document.querySelectorAll('[data-in-arrivo] svg')].filter((g) => g.innerHTML === forma).length : 0;
  });
  expect(spunte, 'stessa spunta delle funzioni comprese').toBe(0);
});

test('la prova gratuita si vede vicino al titolo o alle schede: 21 giorni, piano Pro, senza carta, attivata da noi', async ({ page }) => {
  const testa = page.locator('section', { has: page.locator('[data-piano]') });
  const titolo = testa.getByText(/prova gratuita di 21\s+giorni/i).filter({ visible: true });
  await expect(titolo.first()).toBeVisible();
  const testo = pulisci(await testa.innerText());
  expect(testo).toMatch(/provi il piano Pro/i);
  expect(testo).toMatch(/senza (?:dare la )?carta/i);
  expect(testo).toMatch(/la attiviamo noi/i);
});

test('nessuna altra durata della prova, e niente che faccia pensare a un’iscrizione automatica', async ({ page }) => {
  const colpe: string[] = [];
  for (const percorso of PAGINE) {
    await page.goto(percorso);
    for (const b of await brani(page)) {
      if (!/\bprova\b|\bprovi\b|\bprovar/i.test(b.testo)) continue;
      for (const g of b.testo.matchAll(/(\d+) giorni|\b(?:un|trenta|quindici|quattordici) (?:mese|giorni)\b/gi)) if (g[1] !== '21') colpe.push(`${percorso} ${b.testo.slice(0, 90)}`);
    }
    const comandi = await page.locator('a, button').evaluateAll((l) => l.map((e) => `${e.textContent ?? ''} ${e.getAttribute('aria-label') ?? ''}`.replace(/\s+/g, ' ').trim()));
    for (const c of comandi) if (/registrati|iscriviti|crea (?:un |il tuo )?account|(?:inizia|parti|attiva|prova) (?:subito|ora|gratis)|inizia la prova/i.test(c)) colpe.push(`${percorso} comando «${c}»`);
  }
  await page.goto(PAGINA);
  expect((await brani(page)).filter((b) => /\b30 giorni/i.test(b.testo))).toEqual([]);
  expect(colpe).toEqual([]);
});

test('le cinque domande sui prezzi: prima la prova, e l’annuale dice che non c’è rimborso', async ({ page }) => {
  const domande = page.locator('main details');
  await expect(domande).toHaveCount(5);
  await expect(domande.first().locator('summary')).toContainText(/prova gratuita/i);
  for (const d of await domande.all()) {
    await d.locator('summary').click();
    await expect(d.locator('p')).toBeVisible();
  }
  const annuale = domande.filter({ hasText: /pagare un anno intero/i });
  await annuale.locator('summary').click();
  await expect(annuale.getByText(/non viene rimborsat/i)).toBeVisible();
});

test('API, accesso aziendale e marchio proprio non compaiono in nessuna pagina', async ({ page }) => {
  expect(prezzi.inArrivo.voci).toHaveLength(2);
  const colpe: string[] = [];
  for (const percorso of PAGINE) {
    await page.goto(percorso);
    for (const b of await brani(page)) if (/\bAPI\b|\bSSO\b|account aziendal|(?:tuo|proprio) marchio|white.?label/i.test(b.testo.replace(/https?:\S+/g, ''))) colpe.push(`${percorso} ${b.testo.slice(0, 90)}`);
  }
  expect(colpe).toEqual([]);
});

test('gli importi in euro su Prezzi e Domande sono solo quelli decisi', async ({ page }) => {
  const ammessi = new Set<number>(PIANI.flatMap((p) => [p.mensile, p.annuale, p.extra]));
  // Esempio nelle domande: cinque sedi con Pro.
  ammessi.add(39 + 3 * 12);
  const colpe: string[] = [];
  for (const percorso of [PAGINA, '/domande/']) {
    await page.goto(percorso);
    for (const b of await brani(page)) {
      for (const m of b.testo.matchAll(/(\d[\d.,]*)\s*(?:€|euro)|€\s*(\d[\d.,]*)/gi)) {
        if (!ammessi.has(Number((m[1] ?? m[2]).replace(/[.,]$/, '').replace(',', '.')))) colpe.push(`${percorso} ${b.testo.slice(0, 90)}`);
      }
    }
  }
  expect(colpe).toEqual([]);
});

test('nessuna popolarità inventata, nessun concorrente, niente costi interni', async ({ page }) => {
  // I nomi vengono dall'analisi già nel progetto, così qui non serve ripeterli.
  const analisi = readFileSync(join(import.meta.dirname, '../../lavoro/qualita/concorrenti.md'), 'utf8');
  const nomi = [...analisi.matchAll(/^## \d+\. ([^(\n]+?)\s*\(/gm)].map((m) => m[1]);
  expect(nomi.length).toBeGreaterThanOrEqual(6);
  const concorrenti = new RegExp(nomi.map((n) => n.replace(/[^a-z0-9]/gi, '').split('').join('[\\s-]?')).join('|'), 'i');
  const vietate = /più (?:popolar|scelt|vendut|amat|richiest)\w*|best ?seller|concorren\w+|\bmargin[ei]\b|rispetto (?:al mercato|agli altri)|altri (?:software|programmi HACCP)/i;
  const colpe: string[] = [];
  for (const percorso of PAGINE) {
    await page.goto(percorso);
    for (const b of await brani(page)) {
      if (concorrenti.test(b.testo) || (percorso === PAGINA && vietate.test(b.testo))) colpe.push(`${percorso} ${b.testo.slice(0, 90)}`);
    }
  }
  expect(colpe).toEqual([]);
});
