/**
 * F-171: dati legali dell'azienda (titolare o legale rappresentante, sede legale, REA, Camera di
 * commercio, PEC, visura camerale) e SCIA/notifica sanitaria della sede con l'eventuale
 * riconoscimento. **Tutti i campi sono facoltativi**: il software non stabilisce quali dati
 * siano obbligatori. I dati del titolare sono dati personali (docs/10: export e cancellazione).
 */
import { z } from 'zod';
import { codiceFiscaleValido } from './anagrafica.js';

/** Testo facoltativo: vuoto ⇒ `null`. */
const testo = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Al massimo ${String(max)} caratteri` })
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/** Campo facoltativo con un formato: vuoto ⇒ `null`, altrimenti deve rispettare `schema`. */
const conFormato = (schema: z.ZodType<string, string>, maiuscolo = false) =>
  z
    .string()
    .trim()
    .transform((v) => (maiuscolo ? v.toUpperCase() : v))
    .transform((v) => (v === '' ? null : v))
    .pipe(schema.nullable())
    .nullable()
    .optional();

const email = conFormato(
  z.email({ error: 'Indirizzo email non valido' }).max(254, { error: 'Al massimo 254 caratteri' }),
);
const data = conFormato(z.iso.date({ error: 'Data non valida' }));

/** Campi della persona: si cancellano insieme (diritto alla cancellazione, docs/10). */
export const CAMPI_TITOLARE = [
  'titolareNome',
  'titolareCognome',
  'titolareCodiceFiscale',
  'titolareQualifica',
  'titolareTelefono',
  'titolareEmail',
] as const;

export const schemaModificaDatiLegali = z
  .object({
    titolareNome: testo(100),
    titolareCognome: testo(100),
    titolareCodiceFiscale: conFormato(
      z.string().refine(codiceFiscaleValido, { error: 'Codice fiscale non valido' }),
      true,
    ),
    /** Testo libero (per esempio "Titolare" o "Legale rappresentante"). */
    titolareQualifica: testo(100),
    titolareTelefono: testo(30),
    titolareEmail: email,
    sedeLegaleIndirizzo: testo(200),
    sedeLegaleComune: testo(100),
    sedeLegaleProvincia: conFormato(
      z.string().regex(/^[A-Z]{2}$/, { error: 'Sigla di 2 lettere' }),
      true,
    ),
    sedeLegaleCap: conFormato(z.string().regex(/^\d{5}$/, { error: 'CAP di 5 cifre' })),
    numeroRea: testo(30),
    cameraCommercio: testo(100),
    pec: email,
  })
  .partial();
export type DatiModificaDatiLegali = z.input<typeof schemaModificaDatiLegali>;
export type CampoDatiLegali = keyof z.output<typeof schemaModificaDatiLegali>;
export const CAMPI_DATI_LEGALI = Object.keys(
  schemaModificaDatiLegali.shape,
) as readonly CampoDatiLegali[];

export const schemaModificaScia = z
  .object({
    /** Numero o protocollo della SCIA/notifica sanitaria, come riportato sulla ricevuta. */
    numeroProtocollo: testo(60),
    dataPresentazione: data,
    /** Comune o SUAP a cui è stata presentata. */
    comuneSuap: testo(120),
    attivitaDichiarate: testo(1000),
    /** Eventuale riconoscimento dello stabilimento: numero e data, come forniti dall'azienda. */
    riconoscimentoNumero: testo(60),
    riconoscimentoData: data,
  })
  .partial();
export type DatiModificaScia = z.input<typeof schemaModificaScia>;
export type CampoScia = keyof z.output<typeof schemaModificaScia>;
export const CAMPI_SCIA = Object.keys(schemaModificaScia.shape) as readonly CampoScia[];

const nullabile = z.string().nullable();

export const schemaCampiDatiLegali = z.object(
  Object.fromEntries(CAMPI_DATI_LEGALI.map((c) => [c, nullabile])) as Record<
    CampoDatiLegali,
    typeof nullabile
  >,
);
export type CampiDatiLegali = z.infer<typeof schemaCampiDatiLegali>;

export const schemaCampiScia = z.object(
  Object.fromEntries(CAMPI_SCIA.map((c) => [c, nullabile])) as Record<CampoScia, typeof nullabile>,
);
export type CampiScia = z.infer<typeof schemaCampiScia>;

/**
 * Allegato nell'archivio documenti (visura o ricevuta SCIA) con la data del documento. `null`
 * quando non c'è o chi guarda non vede la sua categoria nell'archivio.
 */
export const schemaAllegatoLegale = z
  .object({
    documentoId: z.uuid(),
    titolo: z.string(),
    dataDocumento: z.iso.date().nullable(),
    versione: z
      .object({ numero: z.number().int(), fileId: z.uuid(), nomeFile: z.string() })
      .nullable(),
  })
  .meta({ id: 'AllegatoLegale' });
export type AllegatoLegale = z.infer<typeof schemaAllegatoLegale>;

export const schemaDatiLegali = z
  .object({
    /** Chi chiede può modificare (`anagrafica` in scrittura: Admin e Consulente di default). */
    puoModificare: z.boolean(),
    /** Può anche allegare la visura (serve pure `documenti` in scrittura). */
    puoAllegare: z.boolean(),
    campi: schemaCampiDatiLegali,
    visura: schemaAllegatoLegale.nullable(),
    aggiornatoIl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'DatiLegali' });
export type DatiLegali = z.infer<typeof schemaDatiLegali>;

export const schemaSciaSede = z
  .object({
    sedeId: z.uuid(),
    puoModificare: z.boolean(),
    puoAllegare: z.boolean(),
    campi: schemaCampiScia,
    ricevuta: schemaAllegatoLegale.nullable(),
    aggiornatoIl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'SciaSede' });
export type SciaSede = z.infer<typeof schemaSciaSede>;

/** Visura o ricevuta: file già caricato (PDF o immagine) e data del documento. */
export const schemaNuovoAllegatoLegale = z.object({
  fileId: z.uuid(),
  dataDocumento: data,
});
export type NuovoAllegatoLegale = z.input<typeof schemaNuovoAllegatoLegale>;

/** Categorie dell'archivio usate (e create se mancano, senza approvazione) per gli allegati. */
export const CATEGORIA_VISURA = 'Visura camerale';
export const CATEGORIA_SCIA = 'SCIA e notifica sanitaria';
export const TITOLO_VISURA = 'Visura camerale';
export const TITOLO_RICEVUTA_SCIA = 'Ricevuta SCIA';

/** Export dei dati personali del titolare (diritto di accesso, docs/10). */
export const schemaExportTitolare = z
  .object({
    generatoIl: z.iso.datetime({ offset: true }),
    ragioneSociale: z.string(),
    titolare: z.object(
      Object.fromEntries(CAMPI_TITOLARE.map((c) => [c, nullabile])) as Record<
        (typeof CAMPI_TITOLARE)[number],
        typeof nullabile
      >,
    ),
    aggiornatoIl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'ExportTitolare' });
export type ExportTitolare = z.infer<typeof schemaExportTitolare>;

/** F-171: dati dell'azienda e della sede nella modalità ispezione (F-148). */
export const schemaAnagraficaIspezione = z.object({
  ragioneSociale: z.string(),
  piva: z.string().nullable(),
  codiceFiscale: z.string().nullable(),
  azienda: schemaCampiDatiLegali.nullable(),
  visura: schemaAllegatoLegale.nullable(),
  scia: schemaCampiScia.nullable(),
  ricevuta: schemaAllegatoLegale.nullable(),
});
export type AnagraficaIspezione = z.infer<typeof schemaAnagraficaIspezione>;

/**
 * Riga di riferimenti per l'intestazione dei PDF: solo dati dell'impresa e della sede (nessun
 * dato personale del titolare). Vuota se non c'è nulla da mostrare.
 */
export function riferimentiIntestazione(o: {
  piva?: string | null;
  numeroRea?: string | null;
  cameraCommercio?: string | null;
  numeroProtocollo?: string | null;
  dataPresentazione?: string | null;
  riconoscimentoNumero?: string | null;
}): string {
  const parti: string[] = [];
  if (o.piva) parti.push(`P.IVA ${o.piva}`);
  if (o.numeroRea)
    parti.push(`REA ${o.cameraCommercio ? `${o.cameraCommercio} ` : ''}${o.numeroRea}`);
  if (o.numeroProtocollo || o.dataPresentazione) {
    const quando = o.dataPresentazione
      ? ` del ${o.dataPresentazione.split('-').reverse().join('/')}`
      : '';
    parti.push(`SCIA${o.numeroProtocollo ? ` n. ${o.numeroProtocollo}` : ''}${quando}`);
  }
  if (o.riconoscimentoNumero) parti.push(`Riconoscimento ${o.riconoscimentoNumero}`);
  return parti.join(' · ');
}

/** Dimensione massima del logo aziendale riportato nell'intestazione dei PDF (parametro tecnico). */
export const LOGO_MAX_BYTE_EXPORT = 2 * 1024 * 1024;

/**
 * Intestazione dei PDF dai dati letti con `datiIntestazioneExport` di `@haccp/db` e dal logo già
 * letto dallo storage (data URL o `null`). La usano il worker (PDF) e l'api (anteprime, F-210).
 */
export function intestazioneExport(
  d: {
    azienda: string;
    sede: string | null;
    riferimenti: Parameters<typeof riferimentiIntestazione>[0];
  },
  logo: string | null,
): { azienda: string; sede: string | null; logo: string | null; riferimenti: string | null } {
  const riferimenti = riferimentiIntestazione(d.riferimenti);
  return { azienda: d.azienda, sede: d.sede, logo, riferimenti: riferimenti || null };
}
