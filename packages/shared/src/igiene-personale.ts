/**
 * Igiene del personale (F-220, corsia B): disponibilità degli addetti alla manipolazione degli
 * alimenti (Reg. CE 852/2004, All. II, cap. VIII, punto 2). È un dato relativo alla salute
 * (GDPR art. 4 n. 15, considerando 35): solo un motivo da elenco chiuso e non clinico, niente
 * diagnosi, sintomi o testo libero (docs/ricerche/F-220-igiene-personale.md).
 */
import { z } from 'zod';

export const MOTIVI_NON_DISPONIBILITA = [
  'sintomi_segnalati',
  'ferita_non_protetta',
  'abbigliamento',
  'altro',
] as const;
export type MotivoNonDisponibilita = (typeof MOTIVI_NON_DISPONIBILITA)[number];

/** Ruoli che vedono e gestiscono la disponibilità di tutti (accesso selettivo, art. 2-septies). */
export const RUOLI_IDONEITA = ['admin', 'responsabile_haccp'] as const;

export const schemaNuovaNonDisponibilita = z.object({
  addettoId: z.uuid(),
  motivo: z.enum(MOTIVI_NON_DISPONIBILITA),
  dal: z.iso.date(),
});
export type NuovaNonDisponibilita = z.input<typeof schemaNuovaNonDisponibilita>;

export const schemaChiudiNonDisponibilita = z.object({ al: z.iso.date() });

export const schemaPeriodoNonDisponibilita = z
  .object({
    id: z.uuid(),
    addettoId: z.uuid(),
    addetto: z.string(),
    motivo: z.enum(MOTIVI_NON_DISPONIBILITA),
    segnalataDaAddetto: z.boolean(),
    dal: z.iso.date(),
    al: z.iso.date().nullable(),
    /** Chiuso e oltre la conservazione impostata: da cancellare. */
    daCancellare: z.boolean(),
  })
  .meta({ id: 'PeriodoNonDisponibilita' });
export type PeriodoNonDisponibilita = z.infer<typeof schemaPeriodoNonDisponibilita>;

export const schemaImpostazioniIgienePersonale = z.object({
  /** Giorni dopo la fine del periodo; `null` = non impostata. */
  conservazioneGiorni: z.number().int().min(1).max(3650).nullable(),
});
export type ImpostazioniIgienePersonale = z.infer<typeof schemaImpostazioniIgienePersonale>;

export const schemaDisponibilitaPersonale = z
  .object({
    impostazioni: schemaImpostazioniIgienePersonale,
    /** Addetti attivi visibili, con il periodo in corso (se non disponibili). */
    addetti: z.array(
      z.object({
        addettoId: z.uuid(),
        nome: z.string(),
        inCorso: schemaPeriodoNonDisponibilita.nullable(),
      }),
    ),
    /** Periodi chiusi, dal più recente. */
    storico: z.array(schemaPeriodoNonDisponibilita),
  })
  .meta({ id: 'DisponibilitaPersonale' });
export type DisponibilitaPersonale = z.infer<typeof schemaDisponibilitaPersonale>;

/** La propria disponibilità (l'addetto collegato all'utente). */
export const schemaMiaDisponibilita = z
  .object({
    /** `false` se l'utente non è collegato a un addetto. */
    addetto: z.boolean(),
    nonDisponibileDal: z.iso.date().nullable(),
  })
  .meta({ id: 'MiaDisponibilita' });
export type MiaDisponibilita = z.infer<typeof schemaMiaDisponibilita>;
