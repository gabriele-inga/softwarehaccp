/**
 * Operatori e sessioni delle prove del CRM. Gli operatori nascono con la connessione di
 * amministratore del database di prova (il comando `crm:operatore-crea` ha già le sue prove in
 * `apps/crm`), ma si attivano con le rotte vere. Il tempo che passa si simula spostando indietro
 * le colonne delle scadenze (docs/12-crm.md §7.5): il prodotto non ha interruttori per le prove.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import postgres from 'postgres';
import { codiceIn } from '../../apps/crm/src/server/totp.js';
import { emailRicevute, urlAdminDb, type EmailAvviso } from './ambiente.js';
import { chiamaCrm, indirizzoLocale } from './rete.js';

export interface Invitato {
  id: string;
  nome: string;
  email: string;
  /** Token del collegamento: si apre `/attiva#<token>`. */
  token: string;
}

export interface OperatoreCrm {
  id: string;
  nome: string;
  email: string;
  password: string;
  /** Chiave dell'app di autenticazione (base32). */
  chiave: string;
  codiciRecupero: string[];
}

type Scopo = 'attivazione' | 'nuova_password' | 'nuovo_secondo_fattore';

/** Password casuale accettata dal servizio: lunga, con spazi e accenti. */
export const nuovaPassword = (): string => `perché sì ${randomBytes(12).toString('base64url')}`;

export const nuovoToken = (): string => randomBytes(32).toString('base64url');

export class Operatori {
  private readonly sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });

  async chiudi(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }

  // ── Creazione e attivazione ──

  /** Operatore creato ma non attivato, con nome ed email che nessun'altra prova usa. */
  async invita(): Promise<Invitato> {
    const sigla = randomUUID().slice(0, 8);
    const nome = `Collaudo ${sigla}`;
    const email = `prova.${sigla}@example.test`;
    const [r] = await this.sql<{ id: string }[]>`
      insert into crm.operatore (nome, email) values (${nome}, ${email}) returning id`;
    if (!r) throw new Error('operatore di prova non creato');
    return { id: r.id, nome, email, token: await this.collegamento(r.id, 'attivazione') };
  }

  /** Collegamento nuovo, come lo creano i comandi: annulla quello aperto. Restituisce il token. */
  async collegamento(operatoreId: string, scopo: Scopo): Promise<string> {
    const token = nuovoToken();
    await this.sql.begin(async (tx) => {
      await tx`
        update crm.attivazione set annullato_il = now(), password_hash_provvisorio = null,
          totp_segreto_provvisorio = null
        where operatore_id = ${operatoreId} and usato_il is null and annullato_il is null`;
      await tx`
        insert into crm.attivazione (operatore_id, scopo, token_hash, scade_il)
        values (${operatoreId}, ${scopo}, ${createHash('sha256').update(token).digest('hex')},
                now() + interval '1 hour')`;
    });
    return token;
  }

  async scadeIlCollegamento(operatoreId: string): Promise<void> {
    await this.sql`
      update crm.attivazione set scade_il = now() - interval '1 minute'
      where operatore_id = ${operatoreId} and usato_il is null`;
  }

  /** Operatore pronto per entrare: password e secondo fattore scelti con le rotte vere. */
  async attivato(): Promise<OperatoreCrm> {
    const { id, nome, email, token } = await this.invita();
    const password = nuovaPassword();
    const indirizzo = indirizzoLocale();
    const p = await chiamaCrm('/api/attivazione/prepara', { token, password }, indirizzo);
    expect(p.stato, 'attivazione: prepara').toBe(200);
    const { chiave } = (p.corpo as { secondoFattore: { chiave: string } }).secondoFattore;
    const c = await chiamaCrm(
      '/api/attivazione/completa',
      { token, codice: codiceIn(chiave, new Date()) },
      indirizzo,
    );
    expect(c.stato, 'attivazione: completa').toBe(200);
    const { codiciRecupero } = c.corpo as { codiciRecupero: string[] };
    return { id, nome, email, password, chiave, codiciRecupero };
  }

  /** Come `crm:password-azzera`: via la password, e un collegamento per sceglierne una nuova. */
  async azzeraPassword(o: OperatoreCrm): Promise<string> {
    await this.sql`update crm.operatore set password_hash = null where id = ${o.id}`;
    return this.collegamento(o.id, 'nuova_password');
  }

  /** Come `crm:totp-azzera`: via app e codici di recupero, e un collegamento per il nuovo QR. */
  async azzeraSecondoFattore(o: OperatoreCrm): Promise<string> {
    await this.sql`
      update crm.operatore set totp_segreto = null, totp_attivato_il = null,
        totp_ultimo_passo = null where id = ${o.id}`;
    await this.sql`delete from crm.codice_recupero where operatore_id = ${o.id}`;
    return this.collegamento(o.id, 'nuovo_secondo_fattore');
  }

  // ── Codici a 6 cifre ──

  /**
   * Il codice di adesso, sempre buono: dimentica l'ultimo usato, altrimenti tra due azioni
   * bisognerebbe aspettare 30 secondi. Che un codice valga una volta sola lo prova `accesso.spec`
   * (che riusa lo stesso senza passare da qui) e, con due richieste insieme, il servizio.
   */
  async codice(o: Pick<OperatoreCrm, 'id' | 'chiave'>): Promise<string> {
    await this.sql`update crm.operatore set totp_ultimo_passo = null where id = ${o.id}`;
    return codiceIn(o.chiave, new Date());
  }

  // ── Il tempo che passa ──

  /** Sposta indietro le sessioni aperte: inizio e ultima attività, in minuti da adesso. */
  async invecchiaSessioni(
    operatoreId: string,
    { iniziata, ultimaAttivita }: { iniziata: number; ultimaAttivita: number },
  ): Promise<void> {
    await this.sql`
      update crm.sessione set
        creato_il = now() - ${iniziata}::int * interval '1 minute',
        scade_il = now() - ${iniziata}::int * interval '1 minute' + interval '12 hours',
        ultima_attivita_il = now() - ${ultimaAttivita}::int * interval '1 minute'
      where operatore_id = ${operatoreId} and chiusa_il is null`;
  }

  async sessioni(
    operatoreId: string,
  ): Promise<{ ultimaAttivitaIl: Date; chiusa: boolean; motivo: string | null }[]> {
    const r = await this.sql<
      { ultima_attivita_il: Date; chiusa_il: Date | null; motivo_chiusura: string | null }[]
    >`select ultima_attivita_il, chiusa_il, motivo_chiusura from crm.sessione
      where operatore_id = ${operatoreId} order by creato_il`;
    return r.map((s) => ({
      ultimaAttivitaIl: s.ultima_attivita_il,
      chiusa: s.chiusa_il !== null,
      motivo: s.motivo_chiusura,
    }));
  }

  /** Passano 15 minuti dal blocco dell'account con questa chiave (è nel cookie della sfida). */
  async passaIlBlocco(chiave: string): Promise<void> {
    const r = await this.sql`
      update crm.blocco_accesso set bloccato_fino = bloccato_fino - interval '15 minutes',
        finestra_dal = finestra_dal - interval '15 minutes'
      where chiave = ${chiave} and bloccato_fino is not null returning chiave`;
    expect(r.length, 'account bloccato').toBe(1);
  }

  // ── Che cosa resta scritto ──

  /** Azioni di un operatore nel registro del CRM, dalla più vecchia. */
  async registro(operatoreId: string): Promise<string[]> {
    const r = await this.sql<{ azione: string }[]>`
      select azione from crm.registro where operatore_id = ${operatoreId} order by progressivo`;
    return r.map((x) => x.azione);
  }

  /** Email di avviso che parlano di un operatore (i nomi delle prove sono unici). */
  avvisi(o: { nome: string }): EmailAvviso[] {
    return emailRicevute().filter((e) => e.testo.includes(o.nome));
  }

  /** Aspetta l'avviso con quell'oggetto: parte dopo la risposta, quindi può tardare un attimo. */
  async avviso(o: { nome: string }, oggetto: string): Promise<EmailAvviso> {
    const trova = () => this.avvisi(o).find((e) => e.oggetto === oggetto);
    await expect.poll(() => trova()?.oggetto, { message: `email «${oggetto}»` }).toBe(oggetto);
    const trovato = trova();
    if (!trovato) throw new Error(`email «${oggetto}» non arrivata`);
    return trovato;
  }
}
