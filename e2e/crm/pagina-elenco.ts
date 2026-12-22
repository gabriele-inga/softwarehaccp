/**
 * La pagina «Clienti» vista da chi la usa: tutti i nomi e i testi delle prove dell'elenco stanno
 * qui, riscritti a mano da `apps/crm/src/web/i18n/it.ts` (blocchi `clienti`, `azienda`, `pagine`)
 * e dal piano delle prove (§1.7 e §1.8): se la pagina cambia una frase, la prova se ne accorge.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import type { RigaElenco, RispostaElenco } from './elenco.js';
import { eAutomatica } from './rete.js';
import { giorniFa } from './verifica/calcolo.js';

export const NOMI = {
  elenco: 'Aziende clienti',
  viste: {
    tutte: /^Tutte\b/,
    in_scadenza: /^In prova in scadenza\b/,
    da_richiamare: /^Da richiamare\b/,
  },
  cerca: 'Cerca per nome, partita IVA o città',
  pulsanteCerca: 'Cerca',
  filtri: { stato: 'Stato', piano: 'Piano', indicatore: 'Utilizzo', etichetta: 'Etichetta' },
  ordine: 'Ordina per',
  apriFiltri: /^Filtri/,
  togliFiltri: 'Togli i filtri',
  chiudi: 'Chiudi',
  vuota: /^(Nessuna azienda con questi filtri|Nessuna prova in scadenza|Nessuno da richiamare)$/,
  paginaPrima: 'Pagina precedente',
  paginaDopo: 'Pagina successiva',
} as const;

export type Vista = keyof typeof NOMI.viste;
export type Filtro = keyof typeof NOMI.filtri;

const conta = (n: number, uno: string, tanti: string): string =>
  `${String(n)} ${n === 1 ? uno : tanti}`;

/** Testo confrontabile: apostrofi uguali, spazi singoli, minuscolo. */
export const piano = (t: string): string =>
  t.replaceAll('’', "'").replace(/\s+/g, ' ').trim().toLowerCase();

/** `AAAA-MM-GG` come lo scrive la pagina. */
export const data = (giorno: string): string => giorno.split('-').reverse().join('/');

export function ultimoAccesso(r: RigaElenco, oggi: string): string {
  if (!r.ultimoAccesso) return 'mai';
  const n = giorniFa(r.ultimoAccesso, oggi);
  if (n === 0) return 'oggi';
  return n === 1 ? 'ieri' : `${data(r.ultimoAccesso)} (${String(n)} giorni fa)`;
}

export function fineProva(r: RigaElenco, oggi: string): string | null {
  if (r.stato !== 'prova') return null;
  if (!r.fineProva) return 'fine prova non impostata';
  const n = -giorniFa(r.fineProva, oggi);
  if (n < 0) return `scaduta da ${conta(-n, 'giorno', 'giorni')} (${data(r.fineProva)})`;
  if (n === 0) return 'scade oggi';
  return n === 1 ? 'scade domani' : `scade tra ${String(n)} giorni (${data(r.fineProva)})`;
}

const quando = (giorni: number): string =>
  giorni === 0 ? 'oggi' : giorni === 1 ? 'ieri' : `${String(giorni)} giorni fa`;

export function motivo(r: RigaElenco): string {
  const n = r.indicatoreNumeri;
  const giorni = conta(n.giorniAccesso ?? -1, 'giorno', 'giorni');
  switch (r.indicatoreRegola) {
    case 0:
      return r.stato === 'sospeso' ? 'azienda sospesa' : 'azienda disdetta';
    case 1:
      return `nessun accesso dall'iscrizione, ${conta(n.giorniIscrizione ?? -1, 'giorno', 'giorni')} fa`;
    case 2:
    case 4:
      return `nessun accesso da ${giorni}`;
    case 3:
      return 'nessuna operazione negli ultimi 30 giorni';
    case 5:
      return 'nessuna operazione negli ultimi 7 giorni';
    case 6:
      return `avvio incompleto: ${String(n.passi ?? -1)} di 4 passi`;
    default:
      return `ultimo accesso ${quando(n.giorniAccesso ?? -1)}, ${conta(n.operazioni7 ?? -1, 'operazione', 'operazioni')} in 7 giorni`;
  }
}

export const LIVELLI: Record<string, string> = {
  non_valutato: 'non valutato',
  buono: 'buono',
  da_seguire: 'da seguire',
  a_rischio: 'a rischio',
};
export const STATI: Record<string, string> = {
  prova: 'in prova',
  attivo: 'attivo',
  sospeso: 'sospeso',
  disdetto: 'disdetto',
};

export class PaginaElenco {
  /** Tabella da 1280 px, righe a scheda sul telefono: una sola delle due è nel documento. */
  readonly elenco: Locator;
  /** Millisecondi dall'ultimo gesto alle righe giuste a schermo. */
  durata = 0;

  constructor(
    readonly page: Page,
    readonly telefono: boolean,
  ) {
    this.elenco = page.getByRole(telefono ? 'list' : 'table', { name: NOMI.elenco });
  }

  /** Ogni riga ha un solo collegamento, con il nome dell'azienda. */
  get nomi(): Locator {
    return this.elenco.getByRole('link');
  }

  riga(nome: string): Locator {
    return this.elenco
      .getByRole(this.telefono ? 'listitem' : 'row')
      .filter({ has: this.page.getByRole('link', { name: nome, exact: true }) });
  }

  /** Il testo della cella sotto quella colonna (solo tabella). */
  async cella(nome: string, colonna: RegExp): Promise<string> {
    const colonne = await this.elenco.getByRole('columnheader').allInnerTexts();
    const i = colonne.findIndex((c) => colonna.test(c.trim()));
    expect(i, `colonna ${String(colonna)}`).toBeGreaterThanOrEqual(0);
    return this.riga(nome).locator('th, td').nth(i).innerText();
  }

  /**
   * Fa un gesto, aspetta la ricerca che ne nasce e che a schermo ci siano proprio quelle righe.
   * Restituisce la risposta del servizio. Non va bene per tornare a una scelta fatta da meno di 30
   * secondi: la pagina ha già le righe e non le richiede (si usa `mostra`).
   */
  async dopo(gesto: () => Promise<unknown>): Promise<RispostaElenco> {
    const attesa = this.page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/aziende/cerca' && !eAutomatica(r.request()),
    );
    const inizio = performance.now();
    await gesto();
    const risposta = await attesa;
    expect(risposta.status(), 'ricerca').toBe(200);
    const r = (await risposta.json()) as RispostaElenco;
    await this.mostra(r.aziende.map((a) => a.ragioneSociale));
    this.durata = Math.round(performance.now() - inizio);
    // Il conteggio annunciato ai lettori di schermo è quello del servizio.
    await expect(this.page.getByRole('status').getByRole('heading', { level: 2 })).toHaveText(
      new RegExp(`^${conta(r.totale, 'azienda', 'aziende')}(, pagina \\d+ di \\d+)?$`),
    );
    return r;
  }

  /** A schermo ci sono queste aziende, in quest'ordine e nessun'altra. */
  async mostra(nomi: string[]): Promise<void> {
    if (nomi.length === 0) await expect(this.page.getByText(NOMI.vuota)).toBeVisible();
    await expect(this.nomi).toHaveText(nomi, { useInnerText: false });
  }

  async scegliVista(vista: Vista): Promise<RispostaElenco> {
    return this.dopo(() => this.page.getByRole('button', { name: NOMI.viste[vista] }).click());
  }

  async cerca(testo: string): Promise<RispostaElenco> {
    await this.page.getByRole('searchbox', { name: NOMI.cerca }).fill(testo);
    return this.dopo(() =>
      this.page.getByRole('button', { name: NOMI.pulsanteCerca, exact: true }).click(),
    );
  }

  /** Sul telefono filtri e ordine stanno in un pannello. */
  async apriFiltri(): Promise<void> {
    if (!this.telefono) return;
    const stato = this.page.getByLabel(NOMI.filtri.stato, { exact: true });
    if (!(await stato.isVisible())) {
      await this.page.getByRole('button', { name: NOMI.apriFiltri }).click();
      await expect(stato).toBeVisible();
    }
  }

  /** Il pannello copre la pagina: prima di fare altro si chiude. */
  async chiudiFiltri(): Promise<void> {
    if (!this.telefono) return;
    const chiudi = this.page.getByRole('button', { name: NOMI.chiudi, exact: true });
    await chiudi.click();
    await expect(chiudi).toHaveCount(0);
  }

  async filtra(filtro: Filtro, voce: string | RegExp): Promise<RispostaElenco> {
    return this.dopoLaScelta(NOMI.filtri[filtro], voce);
  }

  async ordina(voce: string | RegExp): Promise<RispostaElenco> {
    return this.dopoLaScelta(NOMI.ordine, voce);
  }

  private async dopoLaScelta(nome: string, voce: string | RegExp): Promise<RispostaElenco> {
    await this.apriFiltri();
    const campo = this.page.getByLabel(nome, { exact: true });
    const r = await this.dopo(() => scegli(campo, voce));
    await this.chiudiFiltri();
    return r;
  }

  /** Come `ordina`, per tornare a un ordine già visto: niente richiesta da aspettare. */
  async riordina(voce: string | RegExp): Promise<void> {
    await this.apriFiltri();
    await scegli(this.page.getByLabel(NOMI.ordine, { exact: true }), voce);
    await this.chiudiFiltri();
  }
}

/** Sceglie in un `select` la voce che contiene quel testo (possono avere un simbolo davanti). */
async function scegli(campo: Locator, voce: string | RegExp): Promise<void> {
  const opzione = campo.locator('option').filter({ hasText: voce });
  await expect(opzione).toHaveCount(1);
  await campo.selectOption({ label: (await opzione.innerText()).trim() });
}
