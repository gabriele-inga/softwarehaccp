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
  // F-248 (corsia A): moduli di produzione e tracciabilità, separati da `registri` e
  // `anagrafica` per i profili "Produzione" e "Magazzino". I default replicano i permessi
  // che quei moduli usavano prima (vedi MATRICE_DEFAULT).
  'produzione',
  'spedizioni',
  'richiami',
  'food_cost',
  'report',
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
    produzione: GA,
    spedizioni: GA,
    richiami: GA,
    food_cost: G,
    report: L,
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
    produzione: SA,
    spedizioni: SA,
    richiami: SA,
    food_cost: L,
    report: L,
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
    produzione: S,
    spedizioni: S,
    richiami: S,
    food_cost: NO,
    report: L,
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
    produzione: L,
    spedizioni: L,
    richiami: L,
    food_cost: S,
    report: L,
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
    // Ogni export PDF (issue #186); l'export completo è una capacità del solo Admin.
    export: S,
    audit: NO,
    produzione: L,
    spedizioni: L,
    richiami: L,
    food_cost: L,
    report: L,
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
  // Tutto ≤ L tranne l'export (ogni PDF; niente export completo).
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

/**
 * F-248: profili di permesso predefiniti. Sono punti di partenza: nell'editor dei permessi di un
 * membro (F-021) si applicano come override e si possono cambiare voce per voce prima di
 * salvare. Le funzioni non elencate restano al predefinito del ruolo. Nessun valore normativo:
 * è l'organizzazione del lavoro scelta dall'azienda. ESEMPIO – valore dimostrativo.
 */
export const PROFILI_PERMESSI = ['produzione', 'magazzino'] as const;
export type ProfiloPermessi = (typeof PROFILI_PERMESSI)[number];

export const VOCI_PROFILI_PERMESSI: Readonly<
  Record<ProfiloPermessi, Partial<Record<Funzionalita, Permesso>>>
> = {
  // Chi produce: registra i lotti di produzione e i controlli, vede spedizioni e richiami.
  produzione: { registri: S, produzione: S, spedizioni: L, richiami: L, report: L, food_cost: NO },
  // Chi gestisce il magazzino: riceve la merce (registri), spedisce, vede produzione e richiami.
  magazzino: { registri: S, produzione: L, spedizioni: S, richiami: L, report: L, food_cost: NO },
};

/**
 * Override di un profilo per un ambito (`sedeId` null = tutte le sedi), già ridotti al tetto del
 * ruolo: sostituiscono gli override dello stesso ambito sulle funzioni del profilo.
 */
export function applicaProfilo<V extends OverridePiatto>(
  voci: readonly V[],
  profilo: ProfiloPermessi,
  sedeId: string | null,
  tetti: Readonly<Record<Funzionalita, Permesso>>,
): OverridePiatto[] {
  const nuove = (Object.entries(VOCI_PROFILI_PERMESSI[profilo]) as [Funzionalita, Permesso][]).map(
    ([funzionalita, permesso]) => ({
      funzionalita,
      sedeId,
      ...limitaAlTetto(permesso, tetti[funzionalita]),
    }),
  );
  const toccate = new Set(nuove.map((v) => v.funzionalita));
  return [...voci.filter((v) => !(v.sedeId === sedeId && toccate.has(v.funzionalita))), ...nuove];
}

/** Voce di override come la scambia l'api dei permessi (F-021). */
export interface OverridePiatto {
  funzionalita: Funzionalita;
  sedeId: string | null;
  livello: Livello;
  approvazione: boolean;
}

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
