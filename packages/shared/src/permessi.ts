/**
 * Ruoli e permessi (docs/08). Unica fonte di verità, usata dal backend per autorizzare
 * e dal frontend solo per nascondere ciò che non è consentito.
 *
 * Permesso effettivo su (funzionalità, sede):
 * `override(sede) ?? override(tutte le sedi) ?? default(ruolo)`, poi limitato dal tetto del ruolo.
 */

export const RUOLI = [
  'admin',
  'responsabile_haccp',
  'dipendente',
  'consulente',
  'auditor',
] as const;
export type Ruolo = (typeof RUOLI)[number];

export const FUNZIONALITA = [
  'anagrafica',
  'utenti',
  'piano',
  'config_registri',
  'registri',
  'nc',
  'documenti',
  'formazione',
  'manutenzioni',
  'notifiche',
  'dashboard',
  'export',
  'audit',
] as const;
export type Funzionalita = (typeof FUNZIONALITA)[number];

/** Livelli gerarchici: nessuno < lettura < scrittura < gestione. */
export const LIVELLI = ['nessuno', 'lettura', 'scrittura', 'gestione'] as const;
export type Livello = (typeof LIVELLI)[number];

/** Ciò che si può chiedere a `can`: un livello oppure l'approvazione (flag `A`, separato). */
export type Requisito = Exclude<Livello, 'nessuno'> | 'approvazione';

export interface Permesso {
  livello: Livello;
  /** Flag `A`: approvare/firmare piano, documenti, chiusura NC, correzioni fuori finestra. */
  approvazione: boolean;
}

/** Azioni puntuali che non si esprimono con un livello (docs/08, note della matrice). */
export const CAPACITA = ['export_completo', 'reset_pin_dipendenti'] as const;
export type Capacita = (typeof CAPACITA)[number];

/** Override di una membership: `sedeId = null` vale per tutte le sedi (tabella `permesso_override`, F-021). */
export interface OverridePermesso {
  sedeId: string | null;
  funzionalita: Funzionalita;
  permesso: Permesso;
}

const RANGO: Record<Livello, number> = { nessuno: 0, lettura: 1, scrittura: 2, gestione: 3 };

const p = (livello: Livello, approvazione = false): Permesso => ({ livello, approvazione });
const NO = p('nessuno');
const L = p('lettura');
const S = p('scrittura');
const SA = p('scrittura', true);
const G = p('gestione');
const GA = p('gestione', true);

type Tabella = Readonly<Record<Funzionalita, Permesso>>;

/**
 * Matrice default ruolo × funzionalità (docs/08). Le restrizioni a livello di riga
 * (es. il dipendente vede solo le proprie registrazioni) sono dei singoli moduli.
 */
export const MATRICE_DEFAULT: Readonly<Record<Ruolo, Tabella>> = {
  admin: {
    anagrafica: G,
    utenti: G,
    piano: GA,
    config_registri: G,
    registri: GA,
    nc: GA,
    documenti: GA,
    formazione: G,
    manutenzioni: G,
    notifiche: G,
    dashboard: L,
    export: S,
    audit: L,
  },
  responsabile_haccp: {
    anagrafica: L,
    utenti: L,
    piano: SA,
    config_registri: S,
    registri: SA,
    nc: GA,
    documenti: SA,
    formazione: S,
    manutenzioni: S,
    notifiche: G,
    dashboard: L,
    export: S,
    audit: L,
  },
  dipendente: {
    anagrafica: NO,
    utenti: NO,
    piano: L,
    config_registri: NO,
    registri: S,
    nc: S,
    documenti: L,
    formazione: L,
    manutenzioni: S,
    notifiche: NO,
    dashboard: NO,
    export: NO,
    audit: NO,
  },
  consulente: {
    anagrafica: S,
    utenti: L,
    piano: G,
    config_registri: G,
    registri: L,
    nc: S,
    documenti: S,
    formazione: L,
    manutenzioni: L,
    notifiche: S,
    dashboard: L,
    export: S,
    audit: L,
  },
  auditor: {
    anagrafica: L,
    utenti: NO,
    piano: L,
    config_registri: L,
    registri: L,
    nc: L,
    documenti: L,
    formazione: L,
    manutenzioni: L,
    notifiche: NO,
    dashboard: L,
    // Solo il pacchetto ispezione (l'export completo è una capacità del solo Admin).
    export: S,
    audit: NO,
  },
};

const tutte = (permesso: Permesso): Record<Funzionalita, Permesso> =>
  Object.fromEntries(FUNZIONALITA.map((f) => [f, permesso])) as Record<Funzionalita, Permesso>;

/** Tetti per ruolo (docs/08): nessun override può superarli. */
export const TETTI: Readonly<Record<Ruolo, Tabella>> = {
  admin: tutte(GA),
  // `utenti` ≤ L (il reset PIN dei dipendenti è una capacità a parte).
  responsabile_haccp: { ...tutte(GA), utenti: L },
  dipendente: { ...tutte(S), utenti: NO, audit: NO, config_registri: NO },
  // Niente gestione di `utenti`; `A` sul piano solo se concessa esplicitamente (Q-018).
  consulente: { ...tutte(GA), utenti: S },
  // Tutto ≤ L; export solo del pacchetto ispezione.
  auditor: { ...tutte(L), utenti: NO, audit: NO, export: S },
};

/** Capacità puntuali per ruolo (non concedibili con override). */
export const CAPACITA_RUOLO: Readonly<Record<Ruolo, readonly Capacita[]>> = {
  admin: ['export_completo', 'reset_pin_dipendenti'],
  responsabile_haccp: ['reset_pin_dipendenti'],
  dipendente: [],
  consulente: [],
  auditor: [],
};

export function livelloAlmeno(livello: Livello, minimo: Livello): boolean {
  return RANGO[livello] >= RANGO[minimo];
}

/** Riduce `permesso` al `tetto`. */
export function limitaAlTetto(permesso: Permesso, tetto: Permesso): Permesso {
  return {
    livello: livelloAlmeno(permesso.livello, tetto.livello) ? tetto.livello : permesso.livello,
    approvazione: permesso.approvazione && tetto.approvazione,
  };
}

function soddisfa(permesso: Permesso, requisito: Requisito): boolean {
  return requisito === 'approvazione'
    ? permesso.approvazione
    : livelloAlmeno(permesso.livello, requisito);
}

/**
 * Permesso effettivo di un ruolo su una funzionalità. `sedeId = null` = livello aziendale
 * (override valido per tutte le sedi, altrimenti il default).
 */
export function permessoEffettivo(
  ruolo: Ruolo,
  funzionalita: Funzionalita,
  sedeId: string | null,
  override: readonly OverridePermesso[] = [],
): Permesso {
  const diSede =
    sedeId === null
      ? undefined
      : override.find((o) => o.funzionalita === funzionalita && o.sedeId === sedeId);
  const globale = override.find((o) => o.funzionalita === funzionalita && o.sedeId === null);
  const base = diSede?.permesso ?? globale?.permesso ?? MATRICE_DEFAULT[ruolo][funzionalita];
  return limitaAlTetto(base, TETTI[ruolo][funzionalita]);
}

/** Sottoinsieme del `ctx` di richiesta (docs/04) che serve ad autorizzare. */
export interface ContestoPermessi {
  ruolo: Ruolo;
  /** Sedi consentite; `'*'` = tutte le sedi del tenant, presenti e future. */
  sedi: readonly string[] | '*';
  override: readonly OverridePermesso[];
}

export function sedeInAmbito(ctx: Pick<ContestoPermessi, 'sedi'>, sedeId: string): boolean {
  return ctx.sedi === '*' || ctx.sedi.includes(sedeId);
}

/**
 * Esito dell'autorizzazione: `fuori_ambito` (sede non consentita ⇒ 404, per non rivelarne
 * l'esistenza) è distinto da `negato` (permesso insufficiente ⇒ 403).
 */
export type EsitoPermesso = 'consentito' | 'negato' | 'fuori_ambito';

/**
 * Verifica un requisito su una sede oppure, con `sedeId` null/assente, su dati aziendali.
 * Dati aziendali: la lettura basta in almeno una sede consentita (docs/08 "Ambito sede");
 * scrittura, gestione e approvazione usano il permesso valido per tutte le sedi.
 * Una membership senza sedi non accede a nulla.
 */
export function verificaPermesso(
  ctx: ContestoPermessi,
  funzionalita: Funzionalita,
  requisito: Requisito,
  sedeId?: string | null,
): EsitoPermesso {
  if (ctx.sedi !== '*' && ctx.sedi.length === 0) return 'fuori_ambito';
  if (sedeId != null) {
    if (!sedeInAmbito(ctx, sedeId)) return 'fuori_ambito';
    const permesso = permessoEffettivo(ctx.ruolo, funzionalita, sedeId, ctx.override);
    return soddisfa(permesso, requisito) ? 'consentito' : 'negato';
  }
  if (soddisfa(permessoEffettivo(ctx.ruolo, funzionalita, null, ctx.override), requisito)) {
    return 'consentito';
  }
  const letturaInUnaSede =
    requisito === 'lettura' &&
    ctx.override.some(
      (o) =>
        o.funzionalita === funzionalita &&
        o.sedeId !== null &&
        sedeInAmbito(ctx, o.sedeId) &&
        soddisfa(permessoEffettivo(ctx.ruolo, funzionalita, o.sedeId, ctx.override), 'lettura'),
    );
  return letturaInUnaSede ? 'consentito' : 'negato';
}

/** `can(ctx, funz, livello, sedeId)` di docs/08: `true` solo se consentito. */
export function can(
  ctx: ContestoPermessi,
  funzionalita: Funzionalita,
  requisito: Requisito,
  sedeId?: string | null,
): boolean {
  return verificaPermesso(ctx, funzionalita, requisito, sedeId) === 'consentito';
}

export function haCapacita(ctx: Pick<ContestoPermessi, 'ruolo'>, capacita: Capacita): boolean {
  return CAPACITA_RUOLO[ctx.ruolo].includes(capacita);
}

/** Permessi effettivi a livello aziendale per tutte le funzionalità (per la UI). */
export function permessiAziendali(ctx: ContestoPermessi): Record<Funzionalita, Permesso> {
  return Object.fromEntries(
    FUNZIONALITA.map((f) => [f, permessoEffettivo(ctx.ruolo, f, null, ctx.override)]),
  ) as Record<Funzionalita, Permesso>;
}
