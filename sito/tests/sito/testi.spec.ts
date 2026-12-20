/** Nome, parole vietate e voci da completare, in ogni pagina e nei file compilati. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brani, expect, pulisci, test } from './aiuti';
import { PAGINA_ASSENTE, PAGINE, PAGINE_LEGALI } from './indirizzi';

const FRASE = "veloCCP supporta il lavoro dell'azienda e del consulente; non è «certificato HACCP» e non garantisce la conformità normativa.";
// «registri» e «HACCP» affiancate, con qualsiasi scrittura e separatore: richiesta dell'utente del 16/12/2026.
const VECCHIO_NOME = /registri(?:\s|&nbsp;|&#160;|[-_./])*haccp/i;
const VIETATE = [/\bcertificat[oaie]\b/i, /(?<!\bnon )\bconform(?:e|i|ità)\b/i, /\ba norma\b/i, /\bgaranti(?:sce|sci|amo|scono|re|to|ta|ti|te)\b|\bgaranzi[ae]\b/i];
const NEGAZIONE = /\b(?:non|nessun\w*|né|mai)\b/i;
const FRASI_FATTE = /soluzione innovativa|a 360 gradi|rivoluziona|semplice e intuitiv|partner ideale|era digitale|non solo\b.*\bma anche/i;

for (const percorso of [...PAGINE, PAGINA_ASSENTE]) {
  test.describe(percorso, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(percorso);
    });

    test('mai il vecchio nome, e veloCCP scritto sempre così', async ({ page }) => {
      const tutti = (await brani(page)).map((b) => b.testo);
      expect(tutti.filter((t) => VECCHIO_NOME.test(t))).toEqual([]);
      const nomi = tutti.filter((t) => !/^https?:|^\//.test(t)).flatMap((t) => t.replace(/\S+@\S+|https?:\S+/g, '').match(/velo[\s-]?ccp/gi) ?? []);
      expect(nomi.filter((n) => n !== 'veloCCP')).toEqual([]);
    });

    test('nessuna parola vietata fuori dai punti ammessi', async ({ page }) => {
      const colpe: string[] = [];
      for (const b of await brani(page)) {
        const testo = b.zona === 'piede' ? b.testo.replace(FRASE, '') : b.testo;
        for (const frase of testo.split(/(?<=[.!?])\s+/)) {
          if (!VIETATE.some((v) => v.test(frase))) continue;
          const ammessa = (b.zona === 'domande' || b.zona === 'dati') && (frase.endsWith('?') || NEGAZIONE.test(frase));
          if (ammessa) continue;
          // Nelle pagine legali si parla di norme sui dati, non del prodotto: lì decide una persona.
          const legale = PAGINE_LEGALI.includes(percorso) && !/veloCCP|HACCP|software|programma/i.test(frase);
          if (legale) test.info().annotations.push({ type: 'da guardare', description: `${percorso} «${frase}»` });
          else colpe.push(`${b.zona}: ${frase}`);
        }
      }
      expect(colpe).toEqual([]);
    });

    test('niente frasi fatte né punti esclamativi', async ({ page }) => {
      expect((await brani(page)).map((b) => b.testo).filter((t) => FRASI_FATTE.test(t) || /!(\s|$)/.test(t))).toEqual([]);
    });

    test('in fondo c’è la frase sulla conformità', async ({ page }) => {
      expect(pulisci((await page.locator('footer').textContent()) ?? '')).toContain(FRASE);
    });

    test('elenco dei [DA DEFINIRE rimasti', async ({ page }) => {
      for (const b of await brani(page)) {
        for (const v of b.testo.match(/\[DA DEFINIRE[^\]]*\]?/g) ?? []) {
          test.info().annotations.push({ type: 'da completare', description: `${percorso} ${v}${b.nascosto ? ' (nascosto)' : ''}` });
        }
      }
    });
  });
}

for (const percorso of ['/', '/servizi/']) {
  test(`${percorso} dice che i valori mostrati sono di esempio`, async ({ page }) => {
    await page.goto(percorso);
    await expect(page.getByText(/valori di esempio/i).first()).toBeVisible();
  });
}

test('il vecchio nome manca anche nei file compilati e nei loro nomi', () => {
  const radice = join(import.meta.dirname, '../../dist/client');
  const colpe: string[] = [];
  for (const f of readdirSync(radice, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const nome = join(f.parentPath, f.name);
    if (VECCHIO_NOME.test(f.name)) colpe.push(nome);
    if (/\.(html|css|js|svg|json|xml|txt|webmanifest)$/.test(f.name) && VECCHIO_NOME.test(readFileSync(nome, 'utf8'))) colpe.push(nome);
  }
  expect(colpe).toEqual([]);
});

test('nessuna pagina parla ancora di preventivo: i prezzi sono pubblici', async ({ page }) => {
  const colpe: string[] = [];
  for (const percorso of [...PAGINE, PAGINA_ASSENTE]) {
    await page.goto(percorso);
    for (const b of await brani(page)) if (/preventiv/i.test(b.testo)) colpe.push(`${percorso} ${b.testo.slice(0, 90)}`);
  }
  expect(colpe).toEqual([]);
});

test('Home: i controlli disegnati nella giornata sono quanti dice il testo, e gli stessi della schermata', async ({ page }) => {
  await page.goto('/');
  const giornata = page.locator('main [role=img]').filter({ hasText: /controlli fatti/ });
  await expect(giornata).toHaveCount(1);
  const gruppi = await giornata.locator('.gruppo').evaluateAll((g) =>
    g.map((e) => ({ scritti: Number(e.querySelector('.etichetta')?.textContent?.match(/\d+/)?.[0]), disegnati: e.querySelectorAll('.segno').length })),
  );
  expect(gruppi).toHaveLength(2);
  for (const g of gruppi) expect(g.disegnati).toBe(g.scritti);
  const etichetta = (await giornata.getAttribute('aria-label')) ?? '';
  const cruscotto = (await page.locator('main img[alt^="Cruscotto di veloCCP sul computer"]').first().getAttribute('alt')) ?? '';
  for (const { scritti } of gruppi) {
    expect(etichetta).toMatch(new RegExp(`\\b${scritti}\\b`));
    expect(cruscotto).toMatch(new RegExp(`\\b${scritti}\\b`));
  }
});
