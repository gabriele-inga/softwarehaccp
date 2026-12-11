/**
 * Dati demo locali (F-136): "Trattoria da Esempio" (docs/03) con sede, locali e utenti di prova.
 * Punto d'ingresso: i dati stanno in `demo/dati/` (base HACCP in `haccp.ts`, poi i moduli di
 * ciascuna corsia in `corsia-a.ts` e `corsia-b.ts`). Idempotente: se i dati ci sono già
 * restituisce le credenziali salvate. Mai in produzione.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import postgres from 'postgres';
import {
  PASSWORD_DEMO,
  UTENTI,
  type DatiDemo,
  type OpzioniDatiDemo,
  type UtenteDemo,
} from './dati/base.js';
import { seminaCorsiaA } from './dati/corsia-a.js';
import { seminaCorsiaB } from './dati/corsia-b.js';
import { seminaHaccp } from './dati/haccp.js';

export { PASSWORD_DEMO, type DatiDemo, type OpzioniDatiDemo, type UtenteDemo };

export async function caricaDatiDemo(o: OpzioniDatiDemo): Promise<DatiDemo> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('I dati demo non si caricano con NODE_ENV=production');
  }
  const sql = postgres(o.urlAdminDb, { max: 1, onnotice: () => undefined });
  try {
    const [esistente] = await sql`select 1 from utente where email = ${UTENTI[0]?.email ?? ''}`;
    if (esistente) {
      if (!existsSync(o.file)) {
        throw new Error(
          `Dati demo presenti ma credenziali mancanti (${o.file}): esegui pnpm demo:reset`,
        );
      }
      return JSON.parse(readFileSync(o.file, 'utf8')) as DatiDemo;
    }

    const ctx = await seminaHaccp(sql, o);
    await seminaCorsiaA(ctx);
    await seminaCorsiaB(ctx);

    const { api, t, sedeId, tenantId } = ctx;
    const marco = ctx.cookie.get('marco@esempio.it') ?? '';
    // F-169 (Q-007): soglia di inserimento tardivo della sede, impostata alla fine perché lo
    // storico di esempio è caricato "a posteriori".
    // ESEMPIO – valore dimostrativo, configurabile per sede
    await api.chiama('PATCH', `${t}/sedi/${sedeId}`, { sogliaTardivaMinuti: 120 }, marco);

    const dati: DatiDemo = {
      tenantId,
      sedeId,
      password: PASSWORD_DEMO,
      utenti: UTENTI.map((u) => ({
        ...u,
        ...(u.ruolo === 'admin' ? { dueFattori: ctx.dueFattoriMarco } : {}),
        ...(u.ruolo === 'consulente' ? { dueFattori: ctx.dueFattoriRossi } : {}),
      })),
    };
    mkdirSync(dirname(o.file), { recursive: true });
    writeFileSync(o.file, JSON.stringify(dati, null, 2));
    return dati;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

const RUOLI: Record<UtenteDemo['ruolo'], string> = {
  admin: 'Amministratore',
  responsabile_haccp: 'Responsabile HACCP',
  consulente: 'Consulente',
  dipendente: 'Dipendente',
};

/** Riepilogo per il terminale. */
export function descriviDatiDemo(d: DatiDemo): string {
  const righe = [`  Utenti demo (password per tutti: ${d.password})`];
  for (const u of d.utenti) {
    righe.push(`   • ${RUOLI[u.ruolo].padEnd(19)} ${u.email}`);
    if (u.dueFattori) {
      righe.push(
        `       2FA: aggiungi nell'app di autenticazione la chiave ${u.dueFattori.segreto}`,
        `       oppure usa un codice di backup (uno per accesso): ${u.dueFattori.codiciBackup.slice(0, 3).join(', ')}…`,
      );
    }
  }
  return righe.join('\n');
}
