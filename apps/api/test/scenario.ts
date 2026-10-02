/**
 * Scenario per i test delle rotte aziendali: utenti registrati con l'api (2FA già attiva),
 * azienda creata dall'amministratore, altri membri inseriti nel DB con ruolo e sedi.
 */
import { randomUUID } from 'node:crypto';
import type { AppTest } from './app-test.js';
import { cookieDi, CSRF, dueFattoriGiaAttiva } from './app-test.js';

export interface Utente {
  id: string;
  cookie: string;
}

type Metodo = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export function scenario({ app, admin }: Pick<AppTest, 'app' | 'admin'>) {
  async function utente(nome = 'U'): Promise<Utente> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/registrazione',
      headers: CSRF,
      payload: {
        email: `s-${randomUUID()}@esempio.test`,
        password: 'una-password-lunga-1',
        nome,
      },
    });
    const id = res.json<{ utente: { id: string } }>().utente.id;
    await dueFattoriGiaAttiva(admin, id);
    return { id, cookie: cookieDi(res) };
  }

  const chiama = (metodo: Metodo, url: string, u: Utente, payload?: object) =>
    app.inject({
      method: metodo,
      url: `/api/v1${url}`,
      headers: { cookie: u.cookie, ...(metodo === 'GET' ? {} : CSRF) },
      ...(payload ? { payload: payload as Record<string, unknown> } : {}),
    });

  /** Azienda (piano pro) con due sedi; `membro` aggiunge utenti con ruolo e sedi. */
  async function azienda() {
    const amministratore = await utente('Admin');
    const tenantId = (
      await chiama('POST', '/tenant', amministratore, { ragioneSociale: 'T' })
    ).json<{ id: string }>().id;
    await admin`update tenant set piano = 'pro' where id = ${tenantId}`;
    const t = `/t/${tenantId}`;
    const sede = async (nome: string) =>
      (await chiama('POST', `${t}/sedi`, amministratore, { nome })).json<{ id: string }>().id;
    const s1 = await sede('S1');
    const s2 = await sede('S2');
    const membro = async (ruolo: string, sedi: string[] | '*', nome = ruolo) => {
      const u = await utente(nome);
      const id = randomUUID();
      await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_al)
        values (${id}, ${u.id}, ${tenantId}, ${ruolo}, 'attivo', ${sedi === '*'},
          ${ruolo === 'auditor' ? new Date(Date.now() + 86_400_000) : null})`;
      if (sedi !== '*') {
        for (const s of sedi)
          await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${tenantId}, ${id}, ${s})`;
      }
      return u;
    };
    return { t, tenantId, s1, s2, amministratore, membro };
  }

  return { utente, chiama, azienda };
}

export const codiceErrore = (res: { json: <T>() => T }) =>
  res.json<{ errore: { codice: string } }>().errore.codice;
