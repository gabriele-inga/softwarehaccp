/**
 * Persone e inviti (F-020, docs/08): invito via email con ruolo e sedi, token monouso a scadenza.
 * L'auditor ha una membership a tempo (F-024) e non si invita da qui.
 */
import { z } from 'zod';
import { FUNZIONALITA, LIVELLI, RUOLI } from './permessi.js';

export const RUOLI_INVITABILI = [
  'admin',
  'responsabile_haccp',
  'dipendente',
  'consulente',
] as const;
export type RuoloInvitabile = (typeof RUOLI_INVITABILI)[number];

const sediAssegnate = {
  tutteLeSedi: z.boolean(),
  sedi: z.array(z.uuid()).max(200),
};
const almenoUnaSede = (v: { tutteLeSedi?: boolean; sedi?: string[] }) =>
  v.tutteLeSedi !== false || (v.sedi?.length ?? 0) > 0;

export const schemaNuovoInvito = z
  .object({
    /** F-401: id deciso dal client: un invio ripetuto non crea (né spedisce) un altro invito. */
    id: z.uuid().optional(),
    email: z.email({ error: 'Email non valida' }).trim().toLowerCase().max(254),
    /** F-024: anche l'Auditor, sempre con la fine dell'accesso (`validoAl`). */
    ruolo: z.enum([...RUOLI_INVITABILI, 'auditor']),
    ...sediAssegnate,
    validoAl: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .refine(almenoUnaSede, { error: 'Scegli almeno una sede', path: ['sedi'] })
  .refine((v) => v.ruolo !== 'auditor' || Boolean(v.validoAl), {
    error: 'Per l’Auditor indica fino a quando vale l’accesso',
    path: ['validoAl'],
  });
export type NuovoInvito = z.input<typeof schemaNuovoInvito>;

export const schemaModificaMembro = z
  .object({
    ruolo: z.enum(RUOLI_INVITABILI).optional(),
    tutteLeSedi: z.boolean().optional(),
    sedi: z.array(z.uuid()).max(200).optional(),
  })
  .refine(almenoUnaSede, { error: 'Scegli almeno una sede', path: ['sedi'] });
export type ModificaMembro = z.input<typeof schemaModificaMembro>;

export const schemaMembro = z.object({
  id: z.uuid(),
  utenteId: z.uuid(),
  nome: z.string(),
  email: z.string(),
  ruolo: z.enum(RUOLI),
  stato: z.enum(['invitato', 'attivo', 'sospeso', 'revocato']),
  tutteLeSedi: z.boolean(),
  sedi: z.array(z.uuid()),
  /** F-024: fine dell'accesso (Auditor), `null` se senza scadenza. */
  validoAl: z.iso.datetime({ offset: true }).nullable(),
  /** È chi sta guardando (non può modificarsi). */
  io: z.boolean(),
});
export type MembroApi = z.infer<typeof schemaMembro>;

export const schemaInvitoInAttesa = z.object({
  id: z.uuid(),
  email: z.string(),
  ruolo: z.enum(RUOLI),
  tutteLeSedi: z.boolean(),
  sedi: z.array(z.uuid()),
  scadeIl: z.iso.datetime({ offset: true }),
  scaduto: z.boolean(),
});

export const schemaPersone = z
  .object({ membri: z.array(schemaMembro), inviti: z.array(schemaInvitoInAttesa) })
  .meta({ id: 'Persone' });
export type Persone = z.infer<typeof schemaPersone>;

/** Invito visto da chi lo riceve (link dell'email). */
export const schemaInvitoRicevuto = z.object({
  azienda: z.string(),
  ruolo: z.enum(RUOLI),
  email: z.string(),
  stato: z.enum(['valido', 'scaduto', 'usato']),
});
export type InvitoRicevuto = z.infer<typeof schemaInvitoRicevuto>;

export const schemaTokenInvito = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/) });
export const schemaInvitoAccettato = z.object({ tenantId: z.uuid() });

/** F-021: override di un permesso (una sede o tutte, `sedeId` nullo). */
export const schemaVoceOverride = z.object({
  sedeId: z.uuid().nullable(),
  funzionalita: z.enum(FUNZIONALITA),
  livello: z.enum(LIVELLI),
  approvazione: z.boolean(),
});
export type VoceOverrideApi = z.infer<typeof schemaVoceOverride>;

const schemaPermessoApi = z.object({ livello: z.enum(LIVELLI), approvazione: z.boolean() });

export const schemaPermessiMembro = z.object({
  ruolo: z.enum(RUOLI),
  /** Default del ruolo (già entro il tetto) e tetto per funzionalità. */
  predefiniti: z.record(z.enum(FUNZIONALITA), schemaPermessoApi),
  tetti: z.record(z.enum(FUNZIONALITA), schemaPermessoApi),
  override: z.array(schemaVoceOverride),
});
export type PermessiMembro = z.infer<typeof schemaPermessiMembro>;

export const schemaSalvaPermessi = z.object({
  override: z
    .array(schemaVoceOverride)
    .max(500)
    .refine(
      (v) => new Set(v.map((o) => `${o.sedeId ?? '*'}:${o.funzionalita}`)).size === v.length,
      { error: 'Override ripetuti' },
    ),
});

/**
 * F-023/F-075: semaforo di sintesi di un'azienda cliente: da configurare, attenzione (NC aperte,
 * controlli mancati negli ultimi 7 giorni, scadenze) o in ordine. Misura il completamento dei
 * controlli configurati, non la conformità.
 * F-403 (B-08): NC aperte, controlli mancati e scadenze prevalgono su «da configurare»: un'azienda
 * con problemi da seguire non deve sembrare uguale a una appena creata.
 */
export const STATI_CLIENTE = ['da_configurare', 'attenzione', 'in_ordine'] as const;
export type StatoCliente = (typeof STATI_CLIENTE)[number];

export function statoCliente(s: {
  punti: number;
  puntiDaConfigurare: number;
  ncAperte: number;
  mancati?: number;
  scadenze?: number;
  /** F-433: nessuna registrazione da troppi giorni, con controlli attesi. */
  registrazioniFerme?: boolean;
}): StatoCliente {
  if (
    s.ncAperte > 0 ||
    (s.mancati ?? 0) > 0 ||
    (s.scadenze ?? 0) > 0 ||
    s.registrazioniFerme === true
  )
    return 'attenzione';
  return s.punti === 0 || s.puntiDaConfigurare > 0 ? 'da_configurare' : 'in_ordine';
}

export const schemaCliente = z.object({
  tenantId: z.uuid(),
  ragioneSociale: z.string(),
  sedi: z.number().int(),
  punti: z.number().int(),
  puntiDaConfigurare: z.number().int(),
  ncAperte: z.number().int(),
  /** F-430: colonne separate della vista riassuntiva. */
  ncGravi: z.number().int(),
  mancati: z.number().int(),
  scadenze: z.number().int(),
  scadute: z.number().int(),
  valoriEsempio: z.number().int(),
  riesami: z.number().int(),
  daApprovare: z.number().int(),
  /** F-433: controlli attesi finiti negli ultimi 7 giorni (il totale dei «mancati»). */
  attesi: z.number().int(),
  /** F-433: ultima registrazione nelle sedi consentite (eseguita, non futura). */
  ultimaRegistrazione: z.iso.datetime().nullable(),
  /** F-433: nessuna registrazione da almeno `giorniFermo` giorni, con controlli attesi. */
  registrazioniFerme: z.boolean(),
  /** F-434: da quando: la NC grave e quella non grave aperte più vecchie, la prima scaduta. */
  ncGravePiuVecchia: z.iso.datetime().nullable(),
  ncPiuVecchia: z.iso.datetime().nullable(),
  scadutaPiuVecchia: z.iso.date().nullable(),
  stato: z.enum(STATI_CLIENTE),
});
export type Cliente = z.infer<typeof schemaCliente>;
export const schemaClienti = z.object({ clienti: z.array(schemaCliente) });

/**
 * F-433: dopo quanti giorni senza registrazioni (con controlli attesi) un cliente risulta
 * «fermo». Nessuna fonte fissa un valore (docs/ricerche/F-433-vista-consulente.md): lo sceglie il
 * consulente.
 */
export const GIORNI_REGISTRAZIONI_FERME = 3; // ESEMPIO – valore dimostrativo
export const GIORNI_REGISTRAZIONI_FERME_MAX = 60;
export const schemaFiltroClienti = z.object({
  giorniFermo: z.coerce.number().int().min(1).max(GIORNI_REGISTRAZIONI_FERME_MAX).optional(),
});

/** F-433: il cliente è fermo se aveva controlli attesi ma nessuna registrazione da `giorni`. */
export function registrazioniFerme(
  s: { ultimaRegistrazione: string | null; attesiNelPeriodo: number },
  giorni: number,
  adesso: number,
): boolean {
  if (s.attesiNelPeriodo === 0) return false;
  if (!s.ultimaRegistrazione) return true;
  return Date.parse(s.ultimaRegistrazione) <= adesso - giorni * 86_400_000;
}

/**
 * F-431: scadenziario unico del consulente: le scadenze di tutte le aziende in cui è Consulente,
 * nelle sole sedi e nei soli moduli che può leggere. `percorso` apre la scadenza nell'azienda.
 */
export const TIPI_SCADENZA_CONSULENTE = [
  'documento',
  'attestato',
  'manutenzione',
  'strumento',
  'riesame',
  // F-435: campionamenti del piano delle analisi e rivalutazioni dei fornitori.
  'campionamento',
  'fornitore',
  // F-436: azioni concordate nei verbali di visita.
  'azione_verbale',
] as const;
export type TipoScadenzaConsulente = (typeof TIPI_SCADENZA_CONSULENTE)[number];
export const STATI_SCADENZA_CONSULENTE = ['scaduta', 'in_scadenza', 'prevista'] as const;
const dataIso = z.iso.date();
export const schemaVoceScadenzaConsulente = z.object({
  tenantId: z.uuid(),
  ragioneSociale: z.string(),
  tipo: z.enum(TIPI_SCADENZA_CONSULENTE),
  id: z.uuid(),
  sedeId: z.uuid().nullable(),
  nome: z.string(),
  scadenza: dataIso,
  stato: z.enum(STATI_SCADENZA_CONSULENTE),
  percorso: z.string(),
});
export type VoceScadenzaConsulente = z.infer<typeof schemaVoceScadenzaConsulente>;
export const schemaScadenzeConsulente = z.object({
  scadenze: z.array(schemaVoceScadenzaConsulente),
});
/** Periodo massimo richiedibile in avanti da oggi (giorni): limita il lavoro su molte aziende. */
export const ORIZZONTE_SCADENZIARIO_GIORNI = 731;
export const schemaFiltroScadenzeConsulente = z.object({
  da: dataIso.optional(),
  a: dataIso.optional(),
  tenantId: z.uuid().optional(),
});
