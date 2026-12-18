/** Materie prime e lotti al ricevimento (F-139). Nessun elenco di materie prime precaricato. */
import { z } from 'zod';
import { schemaFormatoStampa } from './formati-stampa.js';

const testo = (max: number) => z.string().trim().max(max);

/** F-241: limite tecnico di inserimento della durata (non un valore HACCP). */
export const MAX_DURATA_GIORNI = 3650;

export const schemaDatiMateriaPrima = z.object({
  nome: testo(80).min(1, { error: 'Campo obbligatorio' }),
  categoria: testo(60).nullable().optional(),
  unita: testo(20).nullable().optional(),
  fornitori: z.array(z.uuid()).max(20).optional(),
  /**
   * F-241: durata in giorni decisa dall'azienda (nessun default), per proporre la scadenza al
   * ricevimento. Il massimo è solo un limite tecnico di inserimento.
   */
  durataGiorni: z.number().int().positive().max(MAX_DURATA_GIORNI).nullable().optional(),
});
export type DatiMateriaPrima = z.input<typeof schemaDatiMateriaPrima>;

export const schemaModificaMateriaPrima = schemaDatiMateriaPrima
  .partial()
  .extend({ attiva: z.boolean().optional() });

export const schemaMateriaPrima = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    categoria: z.string().nullable(),
    unita: z.string().nullable(),
    fornitori: z.array(z.uuid()),
    attiva: z.boolean(),
    /** F-241: durata in giorni decisa dall'azienda, `null` = nessuna. */
    durataGiorni: z.number().int().nullable().default(null),
  })
  .meta({ id: 'MateriaPrima' });
export type MateriaPrima = z.infer<typeof schemaMateriaPrima>;
export const schemaElencoMateriePrime = z.object({ materie: z.array(schemaMateriaPrima) });

export const TIPI_SCADENZA_LOTTO = ['scadenza', 'tmc'] as const;

export const schemaRigaLotto = z.object({
  materiaPrimaId: z.uuid(),
  codice: testo(60).min(1, { error: 'Campo obbligatorio' }),
  scadenza: z.iso.date().nullable().optional(),
  /** Data di scadenza o termine minimo di conservazione ("da consumarsi preferibilmente"). */
  tipoScadenza: z.enum(TIPI_SCADENZA_LOTTO).default('scadenza'),
  quantita: z.number().positive().max(1_000_000).nullable().optional(),
  unita: testo(20).nullable().optional(),
  /** Vuoto: il fornitore del ricevimento. */
  fornitoreId: z.uuid().nullable().optional(),
  /** F-240: codice lotto interno; vuoto: generato dal formato dell'azienda, se impostato. */
  codiceInterno: testo(60)
    .regex(/^[A-Za-z0-9._/-]+$/, { error: 'Solo lettere, cifre, punto, barra e trattino' })
    .nullable()
    .optional(),
  /** F-207: costo d'acquisto per unità (kg, l o pz), facoltativo. */
  costo: z
    .object({
      costoUnitario: z.number().nonnegative().max(1_000_000),
      unita: z.enum(['kg', 'l', 'pz']),
    })
    .nullable()
    .optional(),
});
export type RigaLotto = z.input<typeof schemaRigaLotto>;
export const schemaNuoviLotti = z.object({ righe: z.array(schemaRigaLotto).min(1).max(50) });

export const schemaLotto = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    materiaPrimaId: z.uuid(),
    materia: z.string(),
    /** Lotto del fornitore (ripetibile). */
    codice: z.string(),
    /** F-240: codice lotto interno, unico nell'azienda. */
    codiceInterno: z.string().nullable(),
    /** F-207: costo d'acquisto (assente nei client scritti prima). */
    costo: z
      .object({ costoUnitario: z.number(), unita: z.enum(['kg', 'l', 'pz']) })
      .nullable()
      .optional(),
    scadenza: z.iso.date().nullable(),
    tipoScadenza: z.enum(TIPI_SCADENZA_LOTTO).nullable(),
    quantita: z.number().nullable(),
    unita: z.string().nullable(),
    fornitoreId: z.uuid().nullable(),
    fornitore: z.string().nullable(),
    registrazioneId: z.uuid().nullable(),
    ricevutoIl: z.iso.datetime({ offset: true }),
    esaurito: z.boolean(),
    /** F-206: lotto bloccato (richiamo o sospetto): non si usa in produzione né in preparazioni. */
    bloccato: z.boolean(),
    motivoBlocco: z.string().nullable(),
  })
  .meta({ id: 'Lotto' });
export type Lotto = z.infer<typeof schemaLotto>;
export const schemaElencoLotti = z.object({ lotti: z.array(schemaLotto) });
export const schemaFiltriLotti = z.object({
  giacenza: z.stringbool().optional(),
  materiaPrimaId: z.uuid().optional(),
  /** F-143: ricerca per parte del codice del lotto. */
  codice: testo(80).min(1).optional(),
});

/** F-140: DDT fotografato al ricevimento (pagine come file della sede). */
export const schemaDatiDdt = z.object({
  numero: testo(40).min(1, { error: 'Campo obbligatorio' }),
  data: z.iso.date(),
  /** Vuoto: il fornitore del ricevimento. */
  fornitoreId: z.uuid().nullable().optional(),
  registrazioneId: z.uuid().nullable().optional(),
  pagine: z.array(z.uuid()).min(1, { error: 'Almeno una pagina' }).max(20),
  note: testo(500).nullable().optional(),
});
export type DatiDdt = z.input<typeof schemaDatiDdt>;

export const schemaDdt = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    numero: z.string(),
    data: z.iso.date(),
    fornitoreId: z.uuid().nullable(),
    fornitore: z.string().nullable(),
    registrazioneId: z.uuid().nullable(),
    pagine: z.array(z.uuid()),
    note: z.string().nullable(),
  })
  .meta({ id: 'Ddt' });
export type Ddt = z.infer<typeof schemaDdt>;
export const schemaElencoDdt = z.object({ ddt: z.array(schemaDdt) });
export const schemaFiltriDdt = z.object({
  fornitoreId: z.uuid().optional(),
  numero: testo(40).optional(),
  dal: z.iso.date().optional(),
  al: z.iso.date().optional(),
  registrazioneId: z.uuid().optional(),
});

// Le ricette (F-142) sono in `ricette.ts` (modulo della corsia B, F-300).

/** F-142: ingrediente usato: un lotto ricevuto oppure un'altra preparazione della sede. */
export const schemaIngredienteUsato = z.union([
  z.object({ lottoId: z.uuid() }),
  z.object({ preparazioneId: z.uuid() }),
]);
export const schemaDatiPreparazione = z.object({
  ricettaId: z.uuid().nullable().optional(),
  nome: testo(80).min(1, { error: 'Campo obbligatorio' }),
  preparataIl: z.iso.datetime({ offset: true }),
  ingredienti: z.array(schemaIngredienteUsato).min(1, { error: 'Almeno un ingrediente' }).max(50),
  quantita: z.number().positive().max(1_000_000).nullable().optional(),
  unita: testo(20).nullable().optional(),
  note: testo(500).nullable().optional(),
});
export type DatiPreparazione = z.input<typeof schemaDatiPreparazione>;

export const schemaIngredientePreparazione = z.object({
  lottoId: z.uuid().nullable(),
  codiceLotto: z.string().nullable(),
  materia: z.string().nullable(),
  scadenza: z.iso.date().nullable(),
  fornitore: z.string().nullable(),
  preparazioneId: z.uuid().nullable(),
  preparazione: z.string().nullable(),
  lottoInterno: z.string().nullable(),
});
export const schemaPreparazione = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    nome: z.string(),
    ricetta: z.string().nullable(),
    lottoInterno: z.string(),
    preparataIl: z.iso.datetime({ offset: true }),
    quantita: z.number().nullable(),
    unita: z.string().nullable(),
    note: z.string().nullable(),
    operatore: z.string(),
    ingredienti: z.array(schemaIngredientePreparazione),
  })
  .meta({ id: 'Preparazione' });
export type Preparazione = z.infer<typeof schemaPreparazione>;
export const schemaVocePreparazione = schemaPreparazione
  .omit({ ingredienti: true })
  .extend({ numeroIngredienti: z.number().int() });
export const schemaElencoPreparazioni = z.object({
  preparazioni: z.array(schemaVocePreparazione),
});

/** F-143: preparazione collegata nella catena, con la distanza dall'origine (1 = diretta). */
export const schemaPreparazioneCollegata = z.object({
  id: z.uuid(),
  nome: z.string(),
  lottoInterno: z.string(),
  preparataIl: z.iso.datetime({ offset: true }),
  livello: z.number().int(),
});
export type PreparazioneCollegata = z.infer<typeof schemaPreparazioneCollegata>;
export const schemaLottoCollegato = z.object({
  id: z.uuid(),
  codice: z.string(),
  materia: z.string(),
  scadenza: z.iso.date().nullable(),
  fornitoreId: z.uuid().nullable(),
  fornitore: z.string().nullable(),
  livello: z.number().int(),
});
export type LottoCollegato = z.infer<typeof schemaLottoCollegato>;
/**
 * F-143: tracciabilità di un lotto ricevuto o di una preparazione: a monte i lotti e le
 * preparazioni usati (vuoto per un lotto ricevuto), a valle le preparazioni che lo contengono.
 */
export const schemaTracciabilita = z
  .object({
    lotto: schemaLotto.nullable(),
    preparazione: schemaVocePreparazione.nullable(),
    aMonte: z.object({
      lotti: z.array(schemaLottoCollegato),
      preparazioni: z.array(schemaPreparazioneCollegata),
    }),
    aValle: z.array(schemaPreparazioneCollegata),
  })
  .meta({ id: 'Tracciabilita' });
export type Tracciabilita = z.infer<typeof schemaTracciabilita>;

/**
 * Collaudo M-04: lotto scaduto = data indicata (scadenza o TMC) prima di `oggi` (`AAAA-MM-GG`,
 * giorno locale Europe/Rome). Stessa regola della proposta FEFO (`proponiFefo`): il lotto vale
 * fino al giorno indicato compreso. Nessun preavviso: quello lo decide l'azienda altrove.
 */
export function lottoScaduto(scadenza: string | null, oggi: string): boolean {
  return scadenza !== null && scadenza < oggi;
}

/**
 * F-241: scadenza proposta al ricevimento = data di ricevimento (`AAAA-MM-GG`) + durata in giorni.
 * Solo una proposta per la UI (modificabile); senza durata nessuna proposta.
 */
export function scadenzaProposta(data: string, durataGiorni: number | null): string | null {
  if (durataGiorni === null || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
  const d = new Date(`${data}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + durataGiorni);
  return d.toISOString().slice(0, 10);
}

/** F-241: scorta minima di una materia prima nella sede, decisa dall'azienda. */
export const schemaDatiScortaMinima = z.object({
  minimo: z.number().positive().max(1_000_000),
  unita: testo(20).min(1, { error: 'Campo obbligatorio' }),
});
export type DatiScortaMinima = z.input<typeof schemaDatiScortaMinima>;

export const schemaScortaMateria = z
  .object({
    materiaPrimaId: z.uuid(),
    materia: z.string(),
    attiva: z.boolean(),
    minimo: z.number(),
    unita: z.string(),
    /**
     * Somma dei residui dei lotti disponibili della sede (non esauriti né bloccati, ricevuto meno
     * il consumato nei lotti di produzione) nella stessa unità del minimo (issue #186).
     */
    giacenza: z.number(),
    lottiConteggiati: z.number().int(),
    /** Lotti disponibili con un'altra unità o senza quantità: segnalati, non sommati. */
    lottiNonConfrontabili: z.number().int(),
    sottoScorta: z.boolean(),
    aggiornatoIl: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'ScortaMateria' });
export type ScortaMateria = z.infer<typeof schemaScortaMateria>;
export const schemaElencoScorte = z.object({ scorte: z.array(schemaScortaMateria) });
export const schemaFiltriScorte = z.object({ sottoScorta: z.stringbool().optional() });

/** Unità confrontabili: stesse lettere a meno di spazi e maiuscole (nessuna conversione). */
export const stessaUnita = (a: string | null, b: string | null) =>
  a !== null && b !== null && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * F-241: giacenza di una materia prima rispetto al minimo. Somma solo i lotti non esauriti con
 * quantità (il residuo, issue #186) nella stessa unità del minimo (in millesimi, per non accumulare errori); gli altri
 * sono "non confrontabili". Sotto scorta = giacenza strettamente minore del minimo.
 */
export function calcolaScorta(
  minimo: { minimo: number; unita: string },
  lotti: readonly { quantita: number | null; unita: string | null; esaurito: boolean }[],
) {
  let millesimi = 0;
  let lottiConteggiati = 0;
  let lottiNonConfrontabili = 0;
  for (const l of lotti) {
    if (l.esaurito) continue;
    if (l.quantita === null || !stessaUnita(l.unita, minimo.unita)) {
      lottiNonConfrontabili++;
      continue;
    }
    millesimi += Math.round(l.quantita * 1000);
    lottiConteggiati++;
  }
  const giacenza = millesimi / 1000;
  return {
    giacenza,
    lottiConteggiati,
    lottiNonConfrontabili,
    sottoScorta: millesimi < Math.round(minimo.minimo * 1000),
  };
}

/**
 * F-242: scheda del lotto di materia prima (destinazione del QR dell'etichetta). `url` è il link
 * interno all'app scritto nel QR (nessun dato oltre al link); `qr` l'immagine SVG del QR come
 * data URL, generata dall'api. `stampe` conta stampe e ristampe dell'etichetta registrate.
 */
export const schemaSchedaLotto = schemaLotto
  .extend({
    url: z.string(),
    qr: z.string(),
    stampe: z.number().int(),
    ultimaStampa: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'SchedaLotto' });
export type SchedaLotto = z.infer<typeof schemaSchedaLotto>;

/** Limite tecnico di copie per una stampa (come le etichette interne). */
export const MAX_COPIE_ETICHETTA_LOTTO = 100;

export const schemaRichiestaEtichettaLotto = z.object({
  copie: z.number().int().min(1).max(MAX_COPIE_ETICHETTA_LOTTO),
  /** Formato di stampa aziendale (F-145); vuoto = A4 a due colonne. */
  formatoId: z.uuid().nullable().optional(),
});
export type RichiestaEtichettaLotto = z.input<typeof schemaRichiestaEtichettaLotto>;

/** Etichetta registrata (audit) e pronta per la stampa dal browser. */
export const schemaEtichettaLotto = z
  .object({
    scheda: schemaSchedaLotto,
    copie: z.number().int(),
    formato: schemaFormatoStampa.nullable(),
    ristampa: z.boolean(),
  })
  .meta({ id: 'EtichettaLotto' });
export type EtichettaLotto = z.infer<typeof schemaEtichettaLotto>;

// ── F-283: CSV dell'anagrafica delle materie prime (stesse colonne in export e in import) ──

/** I fornitori si scrivono per ragione sociale, separati da `|`; «Attiva» non si importa. */
export const COLONNE_CSV_MATERIE_PRIME = [
  { intestazione: 'Nome', campo: 'nome' },
  { intestazione: 'Categoria', campo: 'categoria' },
  { intestazione: 'Unità', campo: 'unita' },
  { intestazione: 'Fornitori', campo: 'fornitori' },
  { intestazione: 'Durata in giorni', campo: 'durataGiorni' },
  { intestazione: 'Attiva', campo: null },
] as const;

/** Riga del file: i dati della materia prima con i fornitori per nome (risolti dall'api). */
export const schemaMateriaPrimaCsv = schemaDatiMateriaPrima.omit({ fornitori: true }).extend({
  fornitori: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
});

/** Celle del file → valori per `schemaMateriaPrimaCsv` (solo le colonne presenti). */
export function preparaMateriaPrimaCsv(
  celle: Record<string, string>,
  errori: string[],
): Record<string, unknown> {
  const v: Record<string, unknown> = { ...celle };
  for (const c of ['categoria', 'unita'] as const)
    if (celle[c] !== undefined) v[c] = celle[c].trim() || null;
  if (celle['fornitori'] !== undefined)
    v['fornitori'] = celle['fornitori']
      .split('|')
      .map((x) => x.trim())
      .filter((x) => x !== '');
  if (celle['durataGiorni'] !== undefined) {
    const t = celle['durataGiorni'].trim();
    if (t === '') v['durataGiorni'] = null;
    else if (/^\d+$/.test(t)) v['durataGiorni'] = Number(t);
    else {
      errori.push('Durata in giorni: scrivi un numero intero di giorni');
      v['durataGiorni'] = null;
    }
  }
  return v;
}
