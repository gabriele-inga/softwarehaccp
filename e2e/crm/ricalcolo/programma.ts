/**
 * Il programma vero visto da un cliente (F-353): un amministratore registrato con l'api vera e
 * un'azienda tutta sua, che nessun'altra prova guarda. Il CRM non la conosce prima del calcolo.
 */
import { randomUUID } from 'node:crypto';
import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';
import { URL_WEB } from '../../ambiente.js';
import type { Piano, Stato } from '../pagina-cambi.js';
import { giornoRoma } from '../verifica/calcolo.js';
import { conAdmin } from './ricalcolo.js';

/** Le prove del CRM escono da un intermediario che lascia passare solo il CRM: qui non serve. */
export const VERSO_IL_PROGRAMMA = { baseURL: URL_WEB, proxy: undefined };

interface Risposta {
  stato: number;
  /** Il codice d'errore dell'api, se c'è. */
  codice: string | undefined;
  corpo: unknown;
}

export interface VoceCliente {
  attore: string;
  utente: unknown;
  azione: string;
  entitaId: string | null;
  prima: unknown;
  dopo: unknown;
  motivo: string | null;
}

export class Cliente {
  private constructor(
    private readonly api: APIRequestContext,
    readonly id: string,
    readonly nome: string,
    private readonly sedeId: string,
  ) {}

  /** `api` nasce con `VERSO_IL_PROGRAMMA` e tiene il cookie della registrazione. */
  static async crea(
    api: APIRequestContext,
    { nome, stato, piano }: { nome: string; stato: Stato; piano: Piano },
  ): Promise<Cliente> {
    const r = await api.post('/api/v1/auth/registrazione', {
      headers: { 'x-requested-with': 'haccp' },
      data: {
        email: `cambi-${randomUUID().slice(0, 8)}@esempio.it`,
        password: 'una-password-lunga-e2e',
        nome: 'Anna',
      },
    });
    expect(r.status(), 'registrazione nel programma').toBe(201);
    const { utente } = (await r.json()) as { utente: { id: string } };
    const [id, sedeId] = [randomUUID(), randomUUID()];
    await conAdmin(async (sql) => {
      await sql.begin(async (tx) => {
        await tx`update utente set giro_iniziale_il = now() where id = ${utente.id}`;
        await tx`insert into tenant (id, ragione_sociale, stato, piano)
          values (${id}, ${nome}, ${stato}, ${piano})`;
        await tx`insert into sede (id, tenant_id, nome) values (${sedeId}, ${id}, 'Sede di prova')`;
        await tx`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
          values (${utente.id}, ${id}, 'admin', 'attivo', true)`;
      });
    });
    return new Cliente(api, id, nome, sedeId);
  }

  private async chiama(percorso: string, dati?: object): Promise<Risposta> {
    const indirizzo = `/api/v1/t/${this.id}${percorso}`;
    const r = dati
      ? await this.api.post(indirizzo, { headers: { 'x-requested-with': 'haccp' }, data: dati })
      : await this.api.get(indirizzo);
    const testo = await r.text();
    const json = (r.headers()['content-type'] ?? '').includes('json');
    const corpo: unknown = json ? JSON.parse(testo) : testo;
    const errore = json ? (corpo as { errore?: { codice?: string } }).errore : undefined;
    return { stato: r.status(), codice: errore?.codice, corpo };
  }

  /** Le sedi che il cliente vede, dal programma. */
  async sedi(): Promise<string[]> {
    const r = await this.chiama('/sedi');
    expect(r.stato, 'sedi').toBe(200);
    return (r.corpo as { sedi: { nome: string }[] }).sedi.map((s) => s.nome).sort();
  }

  /** Prova a salvare una sede nuova: stato e codice d'errore della risposta. */
  async salva(): Promise<[number, string | undefined]> {
    const r = await this.chiama('/sedi', { nome: `Sede ${randomUUID().slice(0, 8)}` });
    return [r.stato, r.codice];
  }

  /** Una funzione che c'è solo se inclusa: il calendario delle attività. */
  async calendario(): Promise<[number, string | undefined]> {
    const oggi = giornoRoma(new Date());
    const r = await this.chiama(`/sedi/${this.sedeId}/calendario?dal=${oggi}&al=${oggi}`);
    return [r.stato, r.codice];
  }

  /** Che cosa può fare davvero il cliente quando la sua azienda è in quello stato. */
  async siComportaDa(stato: Stato): Promise<void> {
    const contesto = await this.chiama('/contesto');
    const csv = await this.chiama('/audit.csv');
    const { membership } = (await (await this.api.get('/api/v1/me')).json()) as {
      membership: unknown[];
    };
    if (stato === 'disdetto') {
      // Per il programma l'azienda non esiste più: né leggere, né esportare, né scrivere.
      expect([contesto.stato, csv.stato, (await this.chiama('/sedi')).stato]).toEqual([
        404, 404, 404,
      ]);
      expect(await this.salva()).toEqual([404, 'NON_TROVATO']);
      expect(membership, 'aziende in cui entrare').toEqual([]);
      return;
    }
    expect(JSON.stringify(membership)).toContain(this.id);
    expect(contesto.corpo).toMatchObject({
      statoTenant: stato,
      soloLettura: stato === 'sospeso',
    });
    // Legge ed esporta.
    expect(csv.stato, 'esportazione').toBe(200);
    expect(String(csv.corpo)).toContain('progressivo');
    const prima = await this.sedi();
    expect(prima).toContain('Sede di prova');
    // Salva, oppure no.
    const sospesa = stato === 'sospeso';
    expect(await this.salva(), 'salvataggio').toEqual(
      sospesa ? [403, 'TENANT_SOSPESO'] : [201, undefined],
    );
    expect(await this.sedi()).toHaveLength(prima.length + (sospesa ? 0 : 1));
  }

  /** Le righe scritte da noi nel registro del cliente, dalla più recente, come le dà il programma. */
  async nostreRighe(): Promise<VoceCliente[]> {
    const r = await this.chiama('/audit');
    expect(r.stato, 'registro del cliente').toBe(200);
    return (r.corpo as { voci: VoceCliente[] }).voci.filter((v) => v.attore === 'piattaforma');
  }

  /** Tutto il registro del cliente come testo: dal database e, se può entrare, dal programma. */
  async tuttoIlRegistro(entra: boolean): Promise<string> {
    const righe = await conAdmin(
      (sql) => sql`select to_jsonb(a) as riga from audit_log a where tenant_id = ${this.id}`,
    );
    const letti = entra
      ? [await this.chiama('/audit'), await this.chiama('/audit.csv')].map((r) => r.corpo)
      : [];
    return JSON.stringify([righe, letti]);
  }

  /** Il programma nel browser, già entrati: chi la apre la chiude con il suo contesto. */
  async pagina(browser: Browser, percorso: string): Promise<Page> {
    const contesto = await browser.newContext({
      ...VERSO_IL_PROGRAMMA,
      storageState: await this.api.storageState(),
    });
    const page = await contesto.newPage();
    await page.addInitScript(() => {
      localStorage.setItem('haccp.cookie.visto', '1');
    });
    await page.goto(`/t/${this.id}${percorso}`);
    return page;
  }
}
