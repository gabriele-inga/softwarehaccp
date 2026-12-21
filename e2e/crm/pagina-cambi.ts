/**
 * I pannelli «Cambia lo stato», «Cambia il piano» e «Cambia le funzioni» (F-353) visti da chi li
 * usa. Nomi e frasi riscritti a mano da `apps/crm/src/web/i18n/cambi.ts` e, per le parole che legge
 * il cliente, da docs/12-crm.md §5.2: se cambia una frase, la prova se ne accorge.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import postgres from 'postgres';
import { urlAdminDb } from './ambiente.js';

export type Stato = 'prova' | 'attivo' | 'sospeso' | 'disdetto';
export type Piano = 'base' | 'pro' | 'enterprise';

export const NOMI_STATI: Record<Stato, string> = {
  prova: 'In prova',
  attivo: 'Attivo',
  sospeso: 'Sospeso',
  disdetto: 'Disdetto',
};
export const NOMI_PIANI: Record<Piano, string> = {
  base: 'Base',
  pro: 'Pro',
  enterprise: 'Enterprise',
};

/** I soli passaggi ammessi, da docs/12-crm.md §5.1: nessuno torna a «In prova» (P10). */
export const PASSAGGI: Record<Stato, readonly Stato[]> = {
  prova: ['attivo', 'sospeso', 'disdetto'],
  attivo: ['sospeso', 'disdetto'],
  sospeso: ['attivo', 'disdetto'],
  disdetto: ['sospeso'],
};
const VERBI: Record<string, string> = {
  'prova>attivo': 'Attiva dopo la prova',
  'prova>sospeso': 'Sospendi',
  'attivo>sospeso': 'Sospendi',
  'sospeso>attivo': 'Riattiva',
  'prova>disdetto': 'Disdici',
  'attivo>disdetto': 'Disdici',
  'sospeso>disdetto': 'Disdici',
  'disdetto>sospeso': 'Ripristina',
};
/** Come si legge una scelta: `Sospendi (Attivo → Sospeso)`. */
export const scelta = (da: Stato, a: Stato): string =>
  `${VERBI[`${da}>${a}`] ?? '?'} (${NOMI_STATI[da]} → ${NOMI_STATI[a]})`;

export const ERRORI = {
  scegliPrima: 'Scegli prima che cosa cambiare.',
  motivoCorto: 'Scrivi almeno 10 caratteri.',
  motivoLungo: 'Al massimo 500 caratteri: togline 1.',
  nomeVuoto: 'Scrivi il nome che vedi qui sopra.',
  codiceCorto: 'Il codice ha 6 cifre.',
  nomeDiverso: 'Il nome non è uguale a quello qui sopra. Controlla maiuscole e punteggiatura.',
  codiceSbagliato:
    'Codice sbagliato o già usato. Aspetta che l’app ne mostri uno nuovo. Dopo 5 errori si esce dal CRM.',
  cambiato: /Questa volta non è stato cambiato niente: il valore era già cambiato/,
  occupato: /Non è stato cambiato niente: questa azienda è in uso proprio adesso\./,
  forseFatto: /La risposta non è arrivata: il cambio potrebbe essere già stato fatto\./,
} as const;

const TITOLI = {
  stato: 'Cambia lo stato',
  piano: 'Cambia il piano',
  funzioni: 'Cambia le funzioni',
} as const;

export class PannelloCambio {
  readonly finestra: Locator;
  readonly motivo: Locator;
  readonly nome: Locator;
  readonly codice: Locator;
  readonly causale: Locator;
  /** Le parole che il cliente troverà nel suo registro. */
  readonly leggera: Locator;

  constructor(
    readonly page: Page,
    readonly quale: keyof typeof TITOLI,
  ) {
    this.finestra = page.getByRole('dialog', { name: TITOLI[quale] });
    this.motivo = this.finestra.getByLabel('Motivo, solo per noi');
    this.nome = this.finestra.getByLabel('Scrivi il nome dell’azienda');
    this.codice = this.finestra.getByLabel('Codice a 6 cifre dell’app');
    this.causale = this.finestra.getByLabel('Frase per il cliente');
    this.leggera = this.finestra.locator('blockquote');
  }

  /** Dalla scheda già aperta. */
  async apri(): Promise<void> {
    await this.page.getByRole('button', { name: TITOLI[this.quale], exact: true }).click();
    await expect(this.finestra).toBeVisible();
  }

  /** Stato o piano nuovo. */
  async scegli(nome: string): Promise<void> {
    await this.finestra.getByRole('radio', { name: nome, exact: true }).check();
  }

  async compila(dati: { motivo: string; nome: string; codice: string }): Promise<void> {
    await this.motivo.fill(dati.motivo);
    await this.nome.fill(dati.nome);
    await this.codice.fill(dati.codice);
  }

  /** Una scelta qualsiasi, diversa da com'è adesso: serve a vedere il pannello intero. */
  async scegliQualcosa(): Promise<void> {
    if (this.quale === 'funzioni') {
      const campo = this.funzione('Calendario delle attività');
      await campo.selectOption((await campo.inputValue()) === 'si' ? 'no' : 'si');
    } else {
      await this.finestra.getByRole('radio').first().check();
    }
    await expect(this.motivo).toBeVisible();
  }

  /** La scelta di una funzione: `piano`, `si` o `no`. */
  funzione(nome: string): Locator {
    return this.finestra.getByLabel(nome);
  }

  /** «Annulla» con qualcosa di scritto: si esce solo dicendolo due volte. */
  async abbandona(): Promise<void> {
    await this.finestra.getByRole('button', { name: 'Annulla', exact: true }).click();
    await this.page.getByRole('button', { name: 'Esci senza salvare', exact: true }).click();
    await expect(this.finestra).toHaveCount(0);
  }

  conferma(pulsante: string): Locator {
    return this.finestra.getByRole('button', { name: pulsante, exact: true });
  }

  /** Il pannello si chiude solo se il cambio è riuscito, e la scheda lo dice. */
  async riesce(pulsante: string, frase: string): Promise<void> {
    await this.conferma(pulsante).click();
    await expect(this.finestra).toHaveCount(0);
    await expect(this.page.getByText(frase, { exact: true })).toBeVisible();
  }
}

/** Il riquadro «Stato, piano e funzioni» della scheda. */
export const riquadro = (page: Page): Locator =>
  page
    .getByRole('main')
    .locator('dl')
    .filter({ has: page.locator('dt', { hasText: /^Stato$/ }) })
    .filter({ has: page.locator('dt', { hasText: /^Piano$/ }) });

/**
 * Tutto ciò che un cambio tocca, letto dal database: azienda, riga dell'elenco e quante righe ci
 * sono nei due registri. Se dopo un errore è uguale a prima, non è cambiato niente.
 */
export async function fotografia(aziendaId: string): Promise<Record<string, unknown>> {
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  try {
    const [r] = await sql<Record<string, unknown>[]>`
      select t.stato::text as stato, t.piano as piano, t.feature_flags as funzioni,
        t.aggiornato_il::text as "aggiornatoIl",
        (select to_jsonb(e) - 'calcolato_il' from crm.riepilogo_azienda e
          where e.azienda_id = t.id) as elenco,
        (select count(*)::int from audit_log a
          where a.tenant_id = t.id and a.attore = 'piattaforma') as "righeCliente",
        (select count(*)::int from crm.registro g where g.azienda_id = t.id and g.azione in
          ('azienda.stato_cambiato', 'azienda.piano_cambiato', 'azienda.eccezioni_cambiate')
        ) as "righeCrm"
      from tenant t where t.id = ${aziendaId}`;
    if (!r) throw new Error(`azienda ${aziendaId} non trovata`);
    return r;
  } finally {
    await sql.end({ timeout: 5 });
  }
}
