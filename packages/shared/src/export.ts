/** Esportazioni PDF (F-076): richiesta, stato e collegamento di scaricamento a scadenza. */
import { z } from 'zod';
import { LIMITI_MISURE_ETICHETTA } from './adatta-etichetta.js';
import { FORMATI_ETICHETTA } from './etichetta.js';
import { TIPI_CODICE_ETICHETTA } from './gs1.js';
import { MERCATI_VENDITA } from './dati-normativi/mercati-etichetta.js';
import { LINGUE_ETICHETTA } from './traduzioni-etichetta.js';
import { FORMATI_ALLERGENI_MENU } from './menu-allergeni.js';

/** Coda del worker che genera i PDF: dati solo identificativi. */
export const CODA_EXPORT = 'export-pdf';
export const schemaJobExport = z.object({ tenantId: z.uuid(), exportId: z.uuid() });

/** Tipi disponibili. */
export const TIPI_EXPORT = [
  'prova',
  'registri',
  'piano',
  'nc',
  'pacchetto_ispezione',
  'completo',
  'verifica_interna',
  /** F-165: moduli vuoti da compilare a mano. */
  'modulo_vuoto',
  'registro_vuoto',
  /** F-166: modello compilato (si richiede con `POST /compilazioni`). */
  'documento_compilato',
  /** F-099: confronto tra sedi e periodi (funzione Pro `report_avanzati`). */
  'report_confronto',
  /** F-210: manuale di autocontrollo (si richiede da `POST /sedi/:s/manuale-autocontrollo/genera`). */
  'manuale_autocontrollo',
  /** F-303 (corsia B): matrice degli allergeni delle ricette attive (tutta l'azienda). */
  'matrice_allergeni',
  /** F-304 (corsia B): etichetta UE di un prodotto (ricetta, lotto e data di produzione). */
  'etichetta_prodotto',
  /** F-320 (corsia B): cartello o scheda allergeni di un menu, con data e versione. */
  'allergeni_menu',
  /** F-321 (corsia B): matrice della contaminazione crociata di una sede. */
  'contaminazione_crociata',
  /** F-322 (corsia B): scheda di un prodotto o di tutti i prodotti attivi (per il manuale). */
  'scheda_prodotto',
  /** F-227 (corsia B): organigramma e responsabilità (anche per il manuale). */
  'organigramma',
  /** F-436: verbale di visita della sede. */
  'verbale_visita',
] as const;
export type TipoExport = (typeof TIPI_EXPORT)[number];
/** Tipi con sede e periodo (dal–al). */
export const TIPI_CON_PERIODO: readonly TipoExport[] = ['registri', 'nc', 'pacchetto_ispezione'];

/** Giorni in cui il PDF resta scaricabile (parametro tecnico, non un valore HACCP). */
export const GIORNI_VALIDITA_EXPORT = 7;

/** Giorni massimi di un export dei registri (parametro tecnico: dimensione del PDF). */
export const GIORNI_MAX_EXPORT_REGISTRI = 366;

const giorniTra = (dal: string, al: string) =>
  (Date.parse(`${al}T00:00:00Z`) - Date.parse(`${dal}T00:00:00Z`)) / 86_400_000;

/** F-165: righe di un foglio vuoto di registro (parametro di impaginazione). */
export const RIGHE_REGISTRO_VUOTO = { min: 5, max: 60, predefinite: 25 } as const;

export const schemaRichiestaExport = z
  .object({
    tipo: z.enum(TIPI_EXPORT),
    sedeId: z.uuid().nullable().optional(),
    /** F-077: periodo dei registri (date locali, estremi compresi). */
    dal: z.iso.date().optional(),
    al: z.iso.date().optional(),
    /** F-078: versione del piano da esportare. */
    versioneId: z.uuid().optional(),
    /** F-099: periodo di confronto del report (vuoto: periodo precedente). */
    confrontoDal: z.iso.date().optional(),
    confrontoAl: z.iso.date().optional(),
    /** F-098: audit interno (report). */
    verificaId: z.uuid().optional(),
    /** F-436: verbale di visita. */
    verbaleId: z.uuid().optional(),
    /** F-165: modello di documento (uuid dell'azienda o codice della piattaforma). */
    modelloId: z.string().max(80).optional(),
    /** F-165: modello di registro, punto di controllo facoltativo e righe del foglio. */
    modelloRegistroId: z.uuid().optional(),
    puntoId: z.uuid().optional(),
    righe: z.number().int().min(RIGHE_REGISTRO_VUOTO.min).max(RIGHE_REGISTRO_VUOTO.max).optional(),
    /** F-304: prodotto, lotto e data di produzione dell'etichetta. */
    ricettaId: z.uuid().optional(),
    lotto: z.string().trim().min(1).max(40).optional(),
    dataProduzione: z.iso.date().optional(),
    /** F-305: formato, peso della confezione a peso variabile, prezzo al kg. */
    formato: z.enum(FORMATI_ETICHETTA).optional(),
    pesoNettoG: z.number().positive().max(100_000).optional(),
    prezzoKg: z.number().min(0).max(100_000).optional(),
    /** F-306: codice GS1 da stampare. */
    codice: z.enum(TIPI_CODICE_ETICHETTA).optional(),
    /** F-311: lingua dell'etichetta (italiano se assente). */
    lingua: z.enum(LINGUE_ETICHETTA).optional(),
    /** F-337: paese di vendita (Unione europea se assente). */
    mercato: z.enum(MERCATI_VENDITA).optional(),
    /** F-336: misure dei formati che si adattano e confezione sotto 80 cm². */
    larghezzaMm: z
      .number()
      .min(LIMITI_MISURE_ETICHETTA.minMm)
      .max(LIMITI_MISURE_ETICHETTA.larghezzaMaxMm)
      .optional(),
    altezzaMm: z
      .number()
      .min(LIMITI_MISURE_ETICHETTA.minMm)
      .max(LIMITI_MISURE_ETICHETTA.altezzaMaxMm)
      .optional(),
    confezionePiccola: z.boolean().optional(),
    /** F-320: menu e formato (cartello o scheda) degli allergeni. */
    menuId: z.uuid().optional(),
    formatoAllergeni: z.enum(FORMATI_ALLERGENI_MENU).optional(),
  })
  .superRefine((r, c) => {
    if (r.tipo === 'piano' && !r.versioneId)
      c.addIssue({ code: 'custom', path: ['versioneId'], message: 'Campo obbligatorio' });
    if (r.tipo === 'modulo_vuoto' && !r.modelloId)
      c.addIssue({ code: 'custom', path: ['modelloId'], message: 'Campo obbligatorio' });
    if (r.tipo === 'registro_vuoto' && !r.modelloRegistroId)
      c.addIssue({ code: 'custom', path: ['modelloRegistroId'], message: 'Campo obbligatorio' });
    if (r.tipo === 'etichetta_prodotto' && !r.ricettaId)
      c.addIssue({ code: 'custom', path: ['ricettaId'], message: 'Campo obbligatorio' });
    if (r.tipo === 'allergeni_menu' && !r.menuId)
      c.addIssue({ code: 'custom', path: ['menuId'], message: 'Campo obbligatorio' });
    if (r.tipo === 'contaminazione_crociata' && !r.sedeId)
      c.addIssue({ code: 'custom', path: ['sedeId'], message: 'Campo obbligatorio' });
    if (r.puntoId && !r.sedeId)
      c.addIssue({ code: 'custom', path: ['sedeId'], message: 'Campo obbligatorio' });
    if (r.tipo === 'verifica_interna') {
      if (!r.verificaId)
        c.addIssue({ code: 'custom', path: ['verificaId'], message: 'Campo obbligatorio' });
      if (!r.sedeId)
        c.addIssue({ code: 'custom', path: ['sedeId'], message: 'Campo obbligatorio' });
    }
    if (r.tipo === 'verbale_visita') {
      if (!r.verbaleId)
        c.addIssue({ code: 'custom', path: ['verbaleId'], message: 'Campo obbligatorio' });
      if (!r.sedeId)
        c.addIssue({ code: 'custom', path: ['sedeId'], message: 'Campo obbligatorio' });
    }
    if (!TIPI_CON_PERIODO.includes(r.tipo)) return;
    if (!r.sedeId) c.addIssue({ code: 'custom', path: ['sedeId'], message: 'Campo obbligatorio' });
    if (!r.dal) c.addIssue({ code: 'custom', path: ['dal'], message: 'Campo obbligatorio' });
    if (!r.al) c.addIssue({ code: 'custom', path: ['al'], message: 'Campo obbligatorio' });
    if (r.dal && r.al) {
      const g = giorniTra(r.dal, r.al);
      if (g < 0) c.addIssue({ code: 'custom', path: ['al'], message: 'La fine precede l’inizio' });
      else if (g >= GIORNI_MAX_EXPORT_REGISTRI)
        c.addIssue({
          code: 'custom',
          path: ['al'],
          message: 'Periodo troppo lungo (massimo un anno)',
        });
    }
  });

/** F-078: parametri salvati nella richiesta del piano. */
export const schemaParametriPiano = z.object({ versioneId: z.uuid(), numero: z.number().int() });

export const schemaParametriModuloVuoto = z.object({ modelloId: z.string().max(80) });
export const schemaParametriRegistroVuoto = z.object({
  modelloRegistroId: z.uuid(),
  puntoId: z.uuid().nullable(),
  righe: z.number().int(),
});

export const schemaParametriCompilazione = z.object({ compilazioneId: z.uuid() });

/** F-304: parametri dell'etichetta di prodotto. */
export const schemaParametriEtichetta = z.object({
  ricettaId: z.uuid(),
  lotto: z.string().nullable(),
  dataProduzione: z.iso.date().nullable(),
  formato: z.enum(FORMATI_ETICHETTA).optional(),
  pesoNettoG: z.number().nullable().optional(),
  prezzoKg: z.number().nullable().optional(),
  codice: z.enum(TIPI_CODICE_ETICHETTA).optional(),
  /** F-311: lingua dell'etichetta. */
  lingua: z.enum(LINGUE_ETICHETTA).optional(),
  /** F-337: paese di vendita. */
  mercato: z.enum(MERCATI_VENDITA).optional(),
  /** F-336: misure del PDF singolo dei formati che si adattano; su fogli e rotoli conta il posto. */
  larghezzaMm: z.number().optional(),
  altezzaMm: z.number().optional(),
  confezionePiccola: z.boolean().optional(),
});

/** F-320: parametri del cartello o della scheda allergeni (versione decisa alla richiesta). */
export const schemaParametriAllergeniMenu = z.object({
  menuId: z.uuid(),
  formato: z.enum(FORMATI_ALLERGENI_MENU),
  versione: z.number().int(),
  stampatoIl: z.string(),
});

/** F-322: parametri delle schede prodotto (`null` = tutti i prodotti attivi). */
export const schemaParametriSchedaProdotto = z.object({ ricettaId: z.uuid().nullable() });

/** F-098: parametri del report di un audit interno. */
export const schemaParametriVerifica = z.object({ verificaId: z.uuid() });

/** F-436: parametri del PDF di un verbale di visita. */
export const schemaParametriVerbale = z.object({ verbaleId: z.uuid() });

/** Parametri salvati nelle richieste con periodo (registri, NC, pacchetto ispezione). */
export const schemaParametriRegistri = z.object({ dal: z.iso.date(), al: z.iso.date() });
export type RichiestaExport = z.input<typeof schemaRichiestaExport>;

export const STATI_EXPORT = ['in_coda', 'in_corso', 'completato', 'errore', 'scaduto'] as const;

export const schemaExport = z
  .object({
    id: z.uuid(),
    tipo: z.enum(TIPI_EXPORT),
    sedeId: z.uuid().nullable(),
    /** F-077: periodo dei registri. */
    dal: z.iso.date().nullable(),
    al: z.iso.date().nullable(),
    /** F-078: numero della versione del piano; F-298: anche del cartello allergeni del menu. */
    versione: z.number().int().nullable(),
    /**
     * F-298: a che cosa si riferisce il file (prodotto, menu, modello, sede…), letto dai dati
     * dell'azienda; `null` se riguarda tutta l'azienda o non è più visibile. Assente nelle
     * risposte salvate prima di F-298 (app offline): vale `null`.
     */
    riferimento: z.string().nullable().default(null),
    /** F-298: lotto dell'etichetta di prodotto. */
    lotto: z.string().nullable().default(null),
    stato: z.enum(STATI_EXPORT),
    creatoIl: z.iso.datetime({ offset: true }),
    completatoIl: z.iso.datetime({ offset: true }).nullable(),
    scadeIl: z.iso.datetime({ offset: true }).nullable(),
    impronta: z.string().nullable(),
    /** URL firmato di breve durata, solo per i PDF completati e non scaduti. */
    url: z.string().nullable(),
  })
  .meta({ id: 'Export' });
export type Export = z.infer<typeof schemaExport>;
export const schemaElencoExport = z.object({ export: z.array(schemaExport) });

/** F-080: dati personali dell'utente (diritto di accesso), in JSON. */
export const schemaDatiPersonali = z
  .object({
    generatoIl: z.iso.datetime({ offset: true }),
    utente: z.object({
      id: z.uuid(),
      email: z.string(),
      nome: z.string().nullable(),
      cognome: z.string().nullable(),
      emailVerificata: z.boolean(),
      creatoIl: z.iso.datetime({ offset: true }),
    }),
    preferenzeNotifiche: z.object({
      digest: z.object({ attivo: z.boolean(), ora: z.number().int() }),
      spente: z.array(z.object({ evento: z.string(), canale: z.string() })),
    }),
    accessi: z.array(
      z.object({
        il: z.iso.datetime({ offset: true }),
        azione: z.string(),
        ip: z.string().nullable(),
        userAgent: z.string().nullable(),
      }),
    ),
    aziende: z.array(
      z.object({
        tenantId: z.uuid(),
        ragioneSociale: z.string(),
        ruolo: z.string(),
        validoAl: z.iso.datetime({ offset: true }).nullable(),
        registrazioni: z.array(
          z.object({
            id: z.uuid(),
            eseguitaIl: z.iso.datetime({ offset: true }),
            punto: z.string(),
            esito: z.string(),
            versione: z.number().int(),
          }),
        ),
        firme: z.array(
          z.object({
            entitaTipo: z.string(),
            entitaId: z.uuid(),
            azione: z.string(),
            firmataIl: z.iso.datetime({ offset: true }),
            metodo: z.string(),
          }),
        ),
      }),
    ),
  })
  .meta({ id: 'DatiPersonali' });
export type DatiPersonali = z.infer<typeof schemaDatiPersonali>;
