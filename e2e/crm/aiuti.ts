/** Gesti e controlli comuni alle prove del CRM: accesso, moduli, accessibilità, larghezza. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, type Locator, type Page } from '@playwright/test';
import { codiceIn } from '../../apps/crm/src/server/totp.js';
import type { OperatoreCrm, Operatori } from './operatori.js';

export const FRASI = {
  nonRiuscito: /^Accesso non riuscito: email, password o codice non corretti\./,
  scaduta: 'La sessione si è chiusa. Entra di nuovo per continuare.',
  confermaErrata: /^Password o codice non corretti\./,
  collegamentoNonValido: 'Collegamento non più valido',
} as const;

/** Forma di un codice di recupero mostrato all'operatore. */
export const FORMA_RECUPERO = /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/;

export const titolo = (page: Page, nome: string | RegExp): Locator =>
  page.getByRole('heading', { level: 1, name: nome });

export const alloAccesso = (page: Page): Promise<void> =>
  expect(titolo(page, 'Entra nel CRM')).toBeVisible();

// ── Accesso ──

/** Primo passo, a mano: email e password. */
export async function scriviPassword(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Continua' }).click();
}

/**
 * Invia il secondo passo e ne restituisce lo stato. Dopo un rifiuto aspetta che la pagina abbia
 * svuotato il campo: chi scrive prima perderebbe il testo.
 */
async function inviaSecondoPasso(page: Page, campo: Locator, pulsante: string): Promise<number> {
  const risposta = page.waitForResponse('**/api/accesso/codice');
  await page.getByRole('button', { name: pulsante, exact: true }).click();
  const stato = (await risposta).status();
  if (stato === 401) await expect(campo).toHaveValue('');
  return stato;
}

/** Secondo passo, a mano, con il codice a 6 cifre. */
export async function scriviCodice(page: Page, codice: string): Promise<number> {
  const campo = page.getByLabel('Codice a 6 cifre', { exact: true });
  await campo.fill(codice);
  return inviaSecondoPasso(page, campo, 'Entra');
}

export async function scriviCodiceRecupero(page: Page, codice: string): Promise<number> {
  const campo = page.getByLabel('Codice di recupero', { exact: true });
  await campo.fill(codice);
  return inviaSecondoPasso(page, campo, 'Entra con il codice di recupero');
}

/** Un codice a 6 cifre sicuramente sbagliato (nemmeno quello di prima o di dopo). */
export function codiceSbagliato(chiave: string): string {
  const adesso = Date.now();
  const buoni = [-2, -1, 0, 1, 2].map((n) => codiceIn(chiave, new Date(adesso + n * 30_000)));
  for (let n = 0; ; n++) {
    const c = String(n).padStart(6, '0');
    if (!buoni.includes(c)) return c;
  }
}

/**
 * I due passi dell'accesso con le chiamate vere, dal browser (stesso cookie, stesso
 * `User-Agent`), senza riempire i moduli. Restituisce lo stato del secondo passo: 204 = dentro.
 */
export async function tentaAccesso(
  page: Page,
  email: string,
  password: string,
  conferma: { codice: string } | { codiceRecupero: string },
): Promise<number> {
  await page.goto('/accedi');
  return page.evaluate(
    async ({ primo, secondo }) => {
      const invia = async (percorso: string, corpo: unknown) =>
        (
          await fetch(percorso, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-requested-with': 'crm' },
            body: JSON.stringify(corpo),
          })
        ).status;
      const stato = await invia('/api/accesso/password', primo);
      return stato === 200 ? invia('/api/accesso/codice', secondo) : stato;
    },
    { primo: { email, password }, secondo: conferma },
  );
}

/**
 * Entra senza passare dai moduli e apre una pagina: per tutte le prove che non provano l'accesso.
 * `await entra(page, operatori, operatoreDiProcesso, '/promemoria')`.
 */
export async function entra(
  page: Page,
  operatori: Operatori,
  o: OperatoreCrm,
  percorso = '/',
): Promise<void> {
  const codice = await operatori.codice(o);
  expect(await tentaAccesso(page, o.email, o.password, { codice }), 'accesso').toBe(204);
  await page.goto(percorso);
  await expect(page.getByRole('banner').getByRole('button', { name: 'Esci' })).toBeVisible();
}

/** «Esci» nella barra in alto: c'è su computer e telefono. */
export const esci = (page: Page): Promise<void> =>
  page.getByRole('banner').getByRole('button', { name: 'Esci' }).click();

// ── Moduli ──

/** Il modulo che ha quel pulsante: nelle impostazioni più moduli hanno campi con lo stesso nome. */
export const modulo = (page: Page, pulsante: string): Locator =>
  page.locator('form').filter({ has: page.getByRole('button', { name: pulsante, exact: true }) });

/** I codici di recupero a schermo; poi li segna come salvati. */
export async function salvaCodiciRecupero(page: Page): Promise<string[]> {
  const voci = page.getByRole('list', { name: 'Codici di recupero' }).getByRole('listitem');
  await expect(voci).toHaveCount(10);
  const codici = (await voci.allTextContents()).map((c) => c.trim());
  for (const c of codici) expect(c).toMatch(FORMA_RECUPERO);
  expect(new Set(codici).size).toBe(10);
  await page.getByLabel('Ho salvato i codici in un posto sicuro').check();
  return codici;
}

/** Data e ora come le mostra il CRM (`GG/MM/AAAA, HH:MM`, ora di Roma), rifatte qui. */
export function dataOraRoma(d: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.day ?? ''}/${p.month ?? ''}/${p.year ?? ''}, ${p.hour ?? ''}:${p.minute ?? ''}`;
}

// ── Accessibilità e telefono ──

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

interface Violazione {
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: string[]; any?: { data?: unknown }[] }[];
}

/**
 * Aspetta la fine delle comparse: a metà dissolvenza (200 ms, anche con «meno movimento») i colori
 * sono mescolati allo sfondo e il contrasto misurato non è quello che si legge. Esclude solo le
 * animazioni senza fine (le sagome di caricamento).
 */
async function animazioniFinite(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (x) =>
                x.playState === 'running' && x.effect?.getComputedTiming().endTime !== Infinity,
            ).length,
      ),
    )
    .toBe(0);
}

/** Per il contrasto: colori e rapporto misurati, così una violazione si capisce dal registro. */
function misura(n: Violazione['nodes'][number]): string {
  const d = n.any?.[0]?.data as
    { fgColor?: string; bgColor?: string; contrastRatio?: number } | null | undefined;
  return d?.contrastRatio === undefined
    ? ''
    : ` [${String(d.fgColor)} su ${String(d.bgColor)}, ${String(d.contrastRatio)}]`;
}

/**
 * Cambia tema a pagina aperta e aspetta che la pagina l'abbia fatto suo: prima di allora nessuna
 * animazione è ancora partita, e axe misurerebbe i colori a metà del passaggio.
 */
export async function cambiaTema(page: Page, tema: 'chiaro' | 'scuro'): Promise<void> {
  await page.emulateMedia({ colorScheme: tema === 'scuro' ? 'dark' : 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-tema', tema);
}

/** Violazioni gravi o critiche (WCAG 2.1 A/AA). La CSP vieta gli script aggiunti: si valuta. */
export async function violazioniAxe(page: Page): Promise<string[]> {
  await animazioniFinite(page);
  await page.evaluate(`${AXE};undefined`);
  const violazioni = await page.evaluate(async () => {
    const { axe } = window as unknown as {
      axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Violazione[] }> };
    };
    const r = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return r.violations;
  });
  return violazioni
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.help}): ${v.nodes.map((n) => n.target.join(' ') + misura(n)).join(', ')}`,
    );
}

/** Ciò che è comparso da solo si legge nei due temi, sta nella larghezza e sul telefono si tocca. */
export async function siLeggeESiTocca(page: Page, telefono: boolean): Promise<void> {
  for (const tema of ['scuro', 'chiaro'] as const) {
    await cambiaTema(page, tema);
    expect.soft(await violazioniAxe(page), tema).toEqual([]);
  }
  await senzaScorrimentoOrizzontale(page);
  if (telefono) expect.soft(await bersagliPiccoli(page)).toEqual([]);
}

/** Controlli più piccoli di 48 px sul telefono (come `e2e/test/accessibilita.spec.ts`). */
export function bersagliPiccoli(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const piccoli: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      'a[href], button, select, textarea, input:not([type=hidden]), [role=button], summary',
    )) {
      const stile = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || stile.visibility === 'hidden') continue;
      // Il collegamento «Vai al contenuto» si vede solo con il focus; quelli nel testo sono esclusi.
      if (el.classList.contains('sr-only')) continue;
      if (el.tagName === 'A' && stile.display === 'inline') continue;
      // Per le caselle conta l'etichetta che le avvolge.
      const casella = el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type);
      const b = ((casella ? el.closest('label') : null) ?? el).getBoundingClientRect();
      if (b.width < 47.5 || b.height < 47.5) {
        const nome = (el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 50);
        piccoli.push(
          `${el.tagName.toLowerCase()} «${nome}» ${String(Math.round(b.width))}×${String(Math.round(b.height))}`,
        );
      }
    }
    return piccoli;
  });
}

/** La pagina non scorre in orizzontale. */
export async function senzaScorrimentoOrizzontale(page: Page): Promise<void> {
  const oltre = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(oltre, 'pixel oltre la larghezza della pagina').toBeLessThanOrEqual(0);
}
