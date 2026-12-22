/**
 * La scheda del cliente vista da chi la usa: nomi e frasi riscritti a mano da
 * `apps/crm/src/web/i18n/it.ts` (blocco `scheda`), come in `pagina-elenco.ts`.
 */
import { expect, type Locator, type Page, type Response } from '@playwright/test';
import { piano } from './pagina-elenco.js';
import { eAutomatica } from './rete.js';
import type { Attivita, Scheda, Utilizzo } from './scheda.js';

/** Moduli usati dalle aziende di esempio, come li scrive la pagina (senza maiuscole). */
export const NOMI_MODULI: Record<string, string> = {
  registri: 'registri',
  pulizie: 'pulizie',
  tracciabilita: 'tracciabilità e produzione',
  non_conformita: 'non conformità',
  documenti: 'documenti e manuali',
  piano_haccp: 'piano haccp e procedure',
  configurazione: 'configurazione',
};

const percorso = (r: Response): string => new URL(r.url()).pathname;
/** `1.234` → 1234. */
const intero = (testo: string): number => Number(testo.replaceAll('.', ''));

export class PaginaScheda {
  readonly comeSta: Locator;
  readonly chiChiamare: Locator;
  readonly moduli: Locator;
  readonly mostraAttivita: Locator;
  readonly giorni: Locator;
  readonly precedenti: Locator;

  constructor(readonly page: Page) {
    this.comeSta = page.getByRole('region', { name: 'Come sta' });
    this.chiChiamare = page.getByRole('region', { name: 'Chi chiamare' });
    this.moduli = page.getByRole('region', { name: 'Operazioni per modulo' });
    this.mostraAttivita = page.getByRole('button', { name: 'Mostra l’attività' });
    this.giorni = page.getByRole('list', { name: 'Attività per giorno' }).locator('> li');
    this.precedenti = page.getByRole('button', { name: 'Mostra i giorni precedenti' });
  }

  /** Fa un gesto che apre la scheda e restituisce ciò che il servizio ha mandato. */
  async apri(id: string, gesto?: () => Promise<unknown>): Promise<[Scheda, Utilizzo]> {
    const attese = Promise.all([
      this.page.waitForResponse(
        (r) => percorso(r) === `/api/aziende/${id}` && !eAutomatica(r.request()),
      ),
      this.page.waitForResponse((r) => percorso(r) === `/api/aziende/${id}/utilizzo`),
    ]);
    await (gesto ? gesto() : this.page.goto(`/aziende/${id}`));
    const [s, u] = await attese;
    expect([s.status(), u.status()]).toEqual([200, 200]);
    const scheda = (await s.json()) as Scheda;
    await expect(this.page.getByRole('heading', { level: 1 })).toHaveText(
      scheda.azienda.ragioneSociale,
    );
    return [scheda, (await u.json()) as Utilizzo];
  }

  /** Il valore accanto a un nome, dentro un riquadro o in tutta la pagina. */
  async valore(nome: string, dove: Locator = this.page.getByRole('main')): Promise<string> {
    const nomi = dove.locator('dt').filter({ hasText: new RegExp(`^${nome}$`) });
    return piano(await nomi.locator('xpath=following-sibling::dd[1]').innerText());
  }

  /** Il riquadro «Operazioni per modulo»: nome del modulo e quante. */
  async operazioniPerModulo(): Promise<Record<string, number>> {
    const righe = await this.moduli.getByRole('listitem').allInnerTexts();
    return Object.fromEntries(
      righe.map((r) => {
        const m = /^(.+) ([\d.]+)$/.exec(piano(r));
        if (!m) throw new Error(`riga del modulo non letta: ${r}`);
        return [m[1] ?? '', intero(m[2] ?? '')];
      }),
    );
  }

  /** Le 12 settimane della tabella: operazioni e utenti attivi. */
  async settimane(): Promise<{ operazioni: number; utentiAttivi: number }[]> {
    const riassunto = this.page.getByText('Vedi i numeri in tabella');
    const tabella = this.page.getByRole('table').filter({ hasText: 'Settimana' });
    if (!(await tabella.isVisible())) await riassunto.click();
    const righe = await tabella
      .locator('tbody tr')
      .evaluateAll((trs) =>
        trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent)),
      );
    return righe.map(([operazioni = '', utenti = '']) => ({
      operazioni: intero(operazioni),
      utentiAttivi: intero(utenti),
    }));
  }

  /** Preme un pulsante dell'attività e aspetta la finestra di giorni che ne nasce. */
  async finestra(pulsante: Locator): Promise<Attivita> {
    const prima = await this.giorni.count();
    const attesa = this.page.waitForResponse((r) => percorso(r).endsWith('/attivita'));
    await pulsante.click();
    const risposta = await attesa;
    expect(risposta.status()).toBe(200);
    const a = (await risposta.json()) as Attivita;
    await expect(this.giorni).toHaveCount(prima + a.giorni.length);
    return a;
  }

  /** I giorni a schermo: data, quante operazioni e quante per modulo. */
  async giorniMostrati(): Promise<
    { giorno: string; operazioni: number; voci: Record<string, number> }[]
  > {
    const righe = await this.giorni.evaluateAll((lis) =>
      lis.map((li) => ({
        testa: (li.firstElementChild as HTMLElement).innerText,
        voci: [...li.querySelectorAll('li')].map((v) => v.innerText),
      })),
    );
    return righe.map(({ testa, voci }) => {
      const m = /^(\d\d)\/(\d\d)\/(\d{4}) ([\d.]+) operazion[ei]$/.exec(piano(testa));
      if (!m) throw new Error(`giorno non letto: ${testa}`);
      return {
        giorno: `${m[3] ?? ''}-${m[2] ?? ''}-${m[1] ?? ''}`,
        operazioni: intero(m[4] ?? ''),
        voci: Object.fromEntries(
          voci.map((v) => {
            const t = piano(v);
            const i = t.lastIndexOf(' ');
            return [t.slice(0, i), intero(t.slice(i + 1))];
          }),
        ),
      };
    });
  }
}

/** Gli stessi conteggi con i nomi dei moduli come a schermo. */
export const conNomi = (voci: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(voci).map(([m, n]) => [NOMI_MODULI[m] ?? `?${m}`, n]));
