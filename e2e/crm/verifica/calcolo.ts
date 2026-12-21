/**
 * Calcolo indipendente delle misure del CRM (docs/12-crm.md, parte 2): legge le tabelle grezze
 * del programma con la connessione di amministratore della demo e rifà ogni misura in
 * TypeScript, in memoria. Non importa niente da `apps/crm` né da `packages/db/src/crm` e non
 * condivide SQL con le funzioni di lettura: se i due risultati coincidono, il numero è giusto.
 * Solo per le prove.
 */
import type postgres from 'postgres';

const FUSO = 'Europe/Rome';
const ACCESSI_RIUSCITI = new Set(['registrazione', 'login', 'login_pin']);

/** Soglie dell'indicatore (giorni): le stesse della parte 2.3, riscritte qui apposta. */
const SOGLIA_SEGUIRE = 7;
const SOGLIA_RISCHIO = 14;
const SOGLIA_MESE = 30;
const GIORNI_SCADENZA = 7;
const SETTIMANE = 12;

// ── Giorni di calendario a Roma ──────────────────────────────────────────────────────────────

const FORMATO_GIORNO = new Intl.DateTimeFormat('sv-SE', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Giorno `YYYY-MM-DD` di un istante a Roma. */
export function giornoRoma(istante: Date): string {
  return FORMATO_GIORNO.format(istante);
}

function numeroGiorno(giorno: string): number {
  const [anno, mese, g] = giorno.split('-').map(Number);
  return Math.round(Date.UTC(anno ?? 0, (mese ?? 1) - 1, g ?? 1) / 86_400_000);
}

/** Giorni di calendario da `giorno` a `oggi` (0 = oggi, 1 = ieri; negativo = futuro). */
export function giorniFa(giorno: string, oggi: string): number {
  return numeroGiorno(oggi) - numeroGiorno(giorno);
}

// ── Dati grezzi ──────────────────────────────────────────────────────────────────────────────

export interface Grezzi {
  tenant: { id: string; ragione_sociale: string; stato: string; piano: string; creato_il: Date }[];
  sede: { tenant_id: string; comune: string | null; archiviata_il: Date | null; creato_il: Date }[];
  membership: {
    tenant_id: string;
    utente_id: string;
    ruolo: string;
    stato: string;
    valido_dal: Date;
    valido_al: Date | null;
  }[];
  utente: { id: string; stato: string; giro_iniziale_il: Date | null }[];
  invito: { tenant_id: string; accettato_il: Date | null }[];
  accessi: { utente_id: string | null; azione: string; il: Date }[];
  audit: {
    tenant_id: string;
    utente_id: string | null;
    attore: string;
    azione: string;
    entita_tipo: string;
    il: Date;
  }[];
  file: { tenant_id: string; dimensione: string }[];
  /** Fine prova dalla scheda commerciale del CRM (un dato nostro, non una misura). */
  fineProva: { azienda_id: string; fine_prova: string | null }[];
}

/** Legge le tabelle così come sono. `sql` è la connessione di amministratore della demo. */
export async function leggiGrezzi(sql: postgres.Sql): Promise<Grezzi> {
  const [schedaCrm] = await sql<{ c: string | null }[]>`
    select to_regclass('crm.azienda_scheda')::text as c`;
  return {
    tenant: await sql`select id, ragione_sociale, stato::text, piano, creato_il from tenant`,
    sede: await sql`select tenant_id, comune, archiviata_il, creato_il from sede`,
    membership: await sql`
      select tenant_id, utente_id, ruolo::text, stato::text, valido_dal, valido_al from membership`,
    utente: await sql`select id, stato::text, giro_iniziale_il from utente`,
    invito: await sql`select tenant_id, accettato_il from invito`,
    accessi: await sql`select utente_id, azione, il from audit_accessi`,
    audit: await sql`select tenant_id, utente_id, attore, azione, entita_tipo, il from audit_log`,
    file: await sql`select tenant_id, dimensione::text from file`,
    fineProva: schedaCrm?.c
      ? await sql`select azienda_id, fine_prova::text from crm.azienda_scheda`
      : [],
  };
}

// ── Misure ───────────────────────────────────────────────────────────────────────────────────

export interface Misure {
  aziendaId: string;
  ragioneSociale: string;
  stato: string;
  piano: string;
  /** Giorni `YYYY-MM-DD` a Roma; `null` = mai. */
  iscrittaIl: string;
  eta: number;
  sediAttive: number;
  comuni: string[];
  utentiTotali: number;
  ultimoAccesso: string | null;
  ultimaOperazione: string | null;
  utentiAttivi7: number;
  utentiAttivi30: number;
  /** Utenti attivi nelle ultime 12 settimane, dal lunedì; l'ultima è quella in corso. */
  utentiAttiviSettimane: { dal: string; utentiAttivi: number }[];
  operazioni7: number;
  operazioni30: number;
  perTipo7: Record<string, number>;
  perTipo30: Record<string, number>;
  passoSede: string | null;
  passoInvito: string | null;
  passoGiro: string | null;
  passoRegistrazione: string | null;
  passiFatti: number;
  spazioByte: number;
  indicatore: 'buono' | 'da_seguire' | 'a_rischio' | null;
  regola: number;
  fineProva: string | null;
  inScadenza: boolean;
  daRichiamare: boolean;
}

function aggiungi<K>(mappa: Map<K, Date[]>, chiave: K, valore: Date): void {
  const elenco = mappa.get(chiave);
  if (elenco) elenco.push(valore);
  else mappa.set(chiave, [valore]);
}

function minimo(date: (Date | null)[]): Date | null {
  let m: Date | null = null;
  for (const d of date) if (d && (!m || d < m)) m = d;
  return m;
}

function massimo(date: (Date | null)[]): Date | null {
  let m: Date | null = null;
  for (const d of date) if (d && (!m || d > m)) m = d;
  return m;
}

/** Tutte le misure di tutte le aziende all'istante `adesso` (il `calcolato_il` del CRM). */
export function calcola(g: Grezzi, adesso: Date): Map<string, Misure> {
  const oggi = giornoRoma(adesso);
  /** Dentro la finestra a N giorni: da 00:00 di `oggi − (N − 1)` ad `adesso`. */
  const nellaFinestra = (il: Date, n: number): boolean => {
    if (il > adesso) return false;
    const fa = giorniFa(giornoRoma(il), oggi);
    return fa >= 0 && fa < n;
  };

  const statoTenant = new Map(g.tenant.map((t) => [t.id, t.stato]));
  const utente = new Map(g.utente.map((u) => [u.id, u]));

  // Utenti che contano: membership attiva e valida adesso, utente attivo.
  const conta = g.membership.filter(
    (m) =>
      m.stato === 'attivo' &&
      m.valido_dal <= adesso &&
      (!m.valido_al || m.valido_al > adesso) &&
      utente.get(m.utente_id)?.stato === 'attivo',
  );
  // In quante aziende non disdette conta ogni utente.
  const aziendeVive = new Map<string, number>();
  for (const m of conta) {
    if (statoTenant.get(m.tenant_id) !== 'disdetto') {
      aziendeVive.set(m.utente_id, (aziendeVive.get(m.utente_id) ?? 0) + 1);
    }
  }
  const accessiDi = new Map<string, Date[]>();
  for (const a of g.accessi) {
    if (a.utente_id && ACCESSI_RIUSCITI.has(a.azione)) aggiungi(accessiDi, a.utente_id, a.il);
  }
  const operazioniDi = new Map<string, Grezzi['audit']>();
  for (const riga of g.audit) {
    if (riga.attore !== 'utente') continue;
    const elenco = operazioniDi.get(riga.tenant_id);
    if (elenco) elenco.push(riga);
    else operazioniDi.set(riga.tenant_id, [riga]);
  }
  const fineProva = new Map(g.fineProva.map((s) => [s.azienda_id, s.fine_prova]));

  const esito = new Map<string, Misure>();
  for (const t of g.tenant) {
    const disdetta = t.stato === 'disdetto';
    const membri = conta.filter((m) => m.tenant_id === t.id);
    const operazioni = operazioniDi.get(t.id) ?? [];

    // Accessi attribuibili: solo di chi conta in una sola azienda non disdetta.
    const segni = new Map<string, Date[]>();
    const accessiAttribuiti: Date[] = [];
    for (const m of membri) {
      if (aziendeVive.get(m.utente_id) !== 1) continue;
      for (const il of accessiDi.get(m.utente_id) ?? []) {
        accessiAttribuiti.push(il);
        aggiungi(segni, m.utente_id, il);
      }
    }
    const idMembri = new Set(membri.map((m) => m.utente_id));
    for (const o of operazioni) {
      if (o.utente_id && idMembri.has(o.utente_id)) aggiungi(segni, o.utente_id, o.il);
    }
    const attivi = (n: number): number =>
      disdetta ? 0 : [...segni.values()].filter((d) => d.some((il) => nellaFinestra(il, n))).length;

    // Per ogni utente le settimane in cui ha dato almeno un segno, contate a ritroso da oggi.
    const oggiN = numeroGiorno(oggi);
    // Il giorno 0 (1/1/1970) era un giovedì.
    const lunedi = oggiN - ((oggiN + 3) % 7);
    const perSettimana = new Array<number>(SETTIMANE).fill(0);
    for (const date of disdetta ? [] : segni.values()) {
      const sue = new Set<number>();
      for (const il of date) {
        const giorno = numeroGiorno(giornoRoma(il));
        if (il <= adesso) sue.add(Math.max(0, Math.ceil((lunedi - giorno) / 7)));
      }
      for (const n of sue) if (n < SETTIMANE) perSettimana[n] = (perSettimana[n] ?? 0) + 1;
    }
    const utentiAttiviSettimane = perSettimana
      .map((utentiAttivi, n) => ({
        dal: new Date((lunedi - 7 * n) * 86_400_000).toISOString().slice(0, 10),
        utentiAttivi,
      }))
      .reverse();

    const ultimaOperazione = massimo(operazioni.map((o) => o.il));
    const ultimoAccesso = massimo([ultimaOperazione, ...(disdetta ? [] : accessiAttribuiti)]);

    const perTipo = (n: number): Record<string, number> => {
      const r: Record<string, number> = {};
      for (const o of operazioni) {
        if (nellaFinestra(o.il, n)) r[o.entita_tipo] = (r[o.entita_tipo] ?? 0) + 1;
      }
      return r;
    };
    const perTipo7 = perTipo(SOGLIA_SEGUIRE);
    const perTipo30 = perTipo(SOGLIA_MESE);
    const somma = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
    const operazioni7 = somma(perTipo7);
    const operazioni30 = somma(perTipo30);

    const sedi = g.sede.filter((s) => s.tenant_id === t.id && !s.archiviata_il);
    const passoSede = minimo(sedi.map((s) => s.creato_il));
    const passoInvito = minimo(
      g.invito.filter((i) => i.tenant_id === t.id).map((i) => i.accettato_il),
    );
    const passoGiro = minimo(
      membri
        .filter((m) => m.ruolo === 'admin')
        .map((m) => utente.get(m.utente_id)?.giro_iniziale_il ?? null),
    );
    const passoRegistrazione = minimo(
      operazioni
        .filter((o) => o.azione === 'crea' && o.entita_tipo === 'registrazione')
        .map((o) => o.il),
    );
    const passiFatti = [passoSede, passoInvito, passoGiro, passoRegistrazione].filter(
      Boolean,
    ).length;

    const iscrittaIl = giornoRoma(t.creato_il);
    const eta = giorniFa(iscrittaIl, oggi);
    const giornoAccesso = ultimoAccesso ? giornoRoma(ultimoAccesso) : null;
    const fermo = giornoAccesso === null ? null : giorniFa(giornoAccesso, oggi);

    // Indicatore: vale la prima regola vera, in ordine.
    let regola: number;
    if (t.stato === 'sospeso' || disdetta) regola = 0;
    else if (fermo === null && eta >= SOGLIA_SEGUIRE) regola = 1;
    else if (fermo !== null && fermo >= SOGLIA_RISCHIO) regola = 2;
    else if (operazioni30 === 0 && eta >= SOGLIA_MESE) regola = 3;
    else if (fermo !== null && fermo >= SOGLIA_SEGUIRE) regola = 4;
    else if (operazioni7 === 0 && eta >= SOGLIA_SEGUIRE) regola = 5;
    else if (passiFatti < 4 && eta <= SOGLIA_MESE) regola = 6;
    else regola = 7;
    const indicatore =
      regola === 0 ? null : regola <= 3 ? 'a_rischio' : regola <= 6 ? 'da_seguire' : 'buono';

    const fine = fineProva.get(t.id) ?? null;
    const aperta = t.stato === 'prova' || t.stato === 'attivo';

    esito.set(t.id, {
      aziendaId: t.id,
      ragioneSociale: t.ragione_sociale,
      stato: t.stato,
      piano: t.piano,
      iscrittaIl,
      eta,
      sediAttive: sedi.length,
      comuni: [...new Set(sedi.map((s) => s.comune).filter((c): c is string => Boolean(c)))].sort(),
      utentiTotali: membri.length,
      ultimoAccesso: giornoAccesso,
      ultimaOperazione: ultimaOperazione ? giornoRoma(ultimaOperazione) : null,
      utentiAttivi7: attivi(SOGLIA_SEGUIRE),
      utentiAttivi30: attivi(SOGLIA_MESE),
      utentiAttiviSettimane,
      operazioni7,
      operazioni30,
      perTipo7,
      perTipo30,
      passoSede: passoSede ? giornoRoma(passoSede) : null,
      passoInvito: passoInvito ? giornoRoma(passoInvito) : null,
      passoGiro: passoGiro ? giornoRoma(passoGiro) : null,
      passoRegistrazione: passoRegistrazione ? giornoRoma(passoRegistrazione) : null,
      passiFatti,
      spazioByte: g.file
        .filter((f) => f.tenant_id === t.id)
        .reduce((a, f) => a + Number(f.dimensione), 0),
      indicatore,
      regola,
      fineProva: fine,
      inScadenza: t.stato === 'prova' && fine !== null && giorniFa(fine, oggi) >= -GIORNI_SCADENZA,
      daRichiamare: aperta && (regola === 1 || regola === 2),
    });
  }
  return esito;
}
