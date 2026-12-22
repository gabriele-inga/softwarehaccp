/**
 * Modelli di registro (F-026): tipi di campo, validazione dei modelli e dei valori compilati,
 * template di sistema **strutturali**. Nessun limite, soglia o frequenza: quelli li definisce
 * il consulente HACCP sui punti di controllo (F-028).
 */
import { z } from 'zod';
import { schemaValoreFornitore } from './fornitori.js';
import { valoreImpossibile } from './plausibilita.js';

export const TIPI_MODELLO = [
  'temperatura',
  'ricevimento',
  'pulizia',
  'infestanti',
  'scadenze',
  'olio',
  'cottura_raffreddamento',
  'acqua',
  /** F-147: abbattimento e bonifica dei prodotti ittici. */
  'abbattimento',
  /** F-223: registri a evento senza limiti precaricati. */
  'scongelamento',
  'mantenimento',
  'trasporto',
  'manutenzione',
  /** F-224: svuotamento dei contenitori dei rifiuti. */
  'rifiuti',
  /** F-220: controlli sull'igiene del personale. */
  'igiene_personale',
  'personalizzato',
] as const;
export type TipoModello = (typeof TIPI_MODELLO)[number];

export const TIPI_CAMPO = [
  'numero',
  'si_no',
  'scelta_singola',
  'scelta_multipla',
  'testo',
  'data',
  'foto',
  'firma',
  /** F-038: fornitore dall'anagrafica (valore `{id, nome}`). */
  'fornitore',
  /** F-045: orario "HH:MM" (fuso della sede). */
  'ora',
  /** F-045: minuti tra due campi `ora` (`da` → `a`), calcolati e non digitati. */
  'durata',
  /** F-147: data e ora "AAAA-MM-GGTHH:MM" (fuso della sede), per durate oltre le 24 ore. */
  'data_ora',
  /** F-046: documenti allegati (PDF o immagini, es. il referto del laboratorio). */
  'allegato',
  /** F-223: lotto ricevuto o preparazione della sede (F-139/F-142), valore `ValoreLotto`. */
  'lotto',
] as const;
export type TipoCampo = (typeof TIPI_CAMPO)[number];

/** F-223: origine di un campo `lotto`: lotto ricevuto (F-139) o preparazione (F-142). */
export const ORIGINI_LOTTO = ['lotto', 'preparazione'] as const;
export type OrigineLotto = (typeof ORIGINI_LOTTO)[number];

/**
 * F-223: valore di un campo `lotto`. Il client invia `id` e `origine`; codice e nome li prende il
 * server dall'anagrafica della sede e restano come fotografia (come il fornitore di F-038).
 */
export const schemaValoreLotto = z.strictObject({
  id: z.uuid(),
  origine: z.enum(ORIGINI_LOTTO),
  codice: z.string().max(200),
  nome: z.string().max(200),
});
export type ValoreLotto = z.infer<typeof schemaValoreLotto>;

/** F-223: testo leggibile di un valore `lotto` ("Lotto L1 – Salmone"); `null` se non lo è. */
export function testoValoreLotto(v: unknown): string | null {
  const r = schemaValoreLotto.safeParse(v);
  if (!r.success) return null;
  const { origine, codice, nome } = r.data;
  return `${origine === 'lotto' ? 'Lotto' : 'Preparazione'} ${codice}${nome ? ` – ${nome}` : ''}`;
}

const opzioni = z
  .array(z.string().trim().min(1).max(80))
  .min(2, { error: 'Servono almeno 2 opzioni' })
  .max(30)
  .refine((v) => new Set(v).size === v.length, { error: 'Opzioni ripetute' });

const chiave = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,39}$/, { error: 'Chiave: lettere minuscole, cifre e _' });
const base = {
  chiave,
  etichetta: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(80),
  obbligatorio: z.boolean(),
};

export const schemaCampo = z.discriminatedUnion('tipo', [
  z.object({
    ...base,
    tipo: z.literal('numero'),
    unita: z.string().trim().max(20).optional(),
    decimali: z.number().int().min(0).max(3).optional(),
  }),
  z.object({ ...base, tipo: z.literal('si_no') }),
  z.object({ ...base, tipo: z.literal('scelta_singola'), opzioni }),
  z.object({ ...base, tipo: z.literal('scelta_multipla'), opzioni }),
  z.object({ ...base, tipo: z.literal('testo') }),
  z.object({ ...base, tipo: z.literal('data') }),
  z.object({ ...base, tipo: z.literal('foto') }),
  z.object({ ...base, tipo: z.literal('firma') }),
  z.object({ ...base, tipo: z.literal('fornitore') }),
  z.object({ ...base, tipo: z.literal('ora') }),
  z.object({ ...base, tipo: z.literal('data_ora') }),
  z.object({ ...base, tipo: z.literal('allegato') }),
  z.object({ ...base, tipo: z.literal('lotto') }),
  z.object({ ...base, tipo: z.literal('durata'), da: chiave, a: chiave }),
]);
export type CampoModello = z.infer<typeof schemaCampo>;

export const schemaCampi = z
  .array(schemaCampo)
  .min(1, { error: 'Serve almeno un campo' })
  .max(50)
  .refine((c) => new Set(c.map((x) => x.chiave)).size === c.length, {
    error: 'Chiavi dei campi ripetute',
  })
  .refine(
    (c) =>
      c.every(
        (x) =>
          x.tipo !== 'durata' ||
          (x.da !== x.a &&
            ['ora', 'data_ora'].some((tipo) =>
              [x.da, x.a].every((k) => c.some((o) => o.chiave === k && o.tipo === tipo)),
            )),
      ),
    {
      error: 'Una durata deve collegare due campi diversi dello stesso tipo (ora o data e ora)',
    },
  );

/** Orario "HH:MM" (00:00–23:59). */
export const REGEX_ORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutiDa = (ora: string) => Number(ora.slice(0, 2)) * 60 + Number(ora.slice(3, 5));
/** Data e ora locali "AAAA-MM-GGTHH:MM". */
export const REGEX_DATA_ORA =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/;
/** Durata massima calcolabile in minuti (31 giorni): limite tecnico dei valori. */
export const DURATA_MAX_MINUTI = 31 * 1440;
const minutiDataOra = (v: string) => {
  const t = Date.UTC(
    Number(v.slice(0, 4)),
    Number(v.slice(5, 7)) - 1,
    Number(v.slice(8, 10)),
    Number(v.slice(11, 13)),
    Number(v.slice(14, 16)),
  );
  return t / 60_000;
};

/**
 * F-045: minuti tra due orari; se la fine è prima dell'inizio si intende il giorno dopo (es.
 * raffreddamento dalle 22:30 alle 01:00 = 150 minuti). `null` se manca o non è valido un orario.
 */
export function minutiTra(inizio: unknown, fine: unknown): number | null {
  if (typeof inizio !== 'string' || typeof fine !== 'string') return null;
  // F-147: con data e ora la fine deve venire dopo l'inizio (ora legale non considerata).
  if (REGEX_DATA_ORA.test(inizio) && REGEX_DATA_ORA.test(fine)) {
    const d = minutiDataOra(fine) - minutiDataOra(inizio);
    return d >= 0 && d <= DURATA_MAX_MINUTI ? d : null;
  }
  if (!REGEX_ORA.test(inizio) || !REGEX_ORA.test(fine)) return null;
  const d = minutiDa(fine) - minutiDa(inizio);
  return d >= 0 ? d : d + 1440;
}

/**
 * F-045: valori con le durate calcolate dagli orari (quelle inviate dal client sono ignorate);
 * senza entrambi gli orari la durata non c'è.
 */
export function conDurate(
  campi: readonly CampoModello[],
  valori: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const durate = new Map(
    campi.flatMap((c) =>
      c.tipo === 'durata' ? [[c.chiave, minutiTra(valori[c.da], valori[c.a])]] : [],
    ),
  );
  const esito = Object.fromEntries(Object.entries(valori).filter(([k]) => !durate.has(k)));
  for (const [chiave, minuti] of durate) if (minuti !== null) esito[chiave] = minuti;
  return esito;
}

/** Schema Zod dei valori di una compilazione per i campi di una versione del modello. */
export function schemaValori(campi: readonly CampoModello[]) {
  const forma: Record<string, z.ZodType> = {};
  for (const c of campi) {
    let s: z.ZodType;
    switch (c.tipo) {
      case 'numero': {
        const decimali = c.decimali ?? 3;
        const passo = 10 ** -decimali;
        const campo = c;
        s = z
          .number({ error: 'Numero non valido' })
          .finite({ error: 'Numero non valido' })
          // F-400: limite tecnico (il tastierino arriva a 6 cifre intere), prima dei decimali:
          // con un numero enorme il messaggio giusto è «troppo grande».
          .refine((v) => Math.abs(v) < 1_000_000, { error: 'Numero troppo grande', abort: true })
          .refine((v) => Math.abs(Math.round(v / passo) * passo - v) < passo / 1000, {
            error:
              decimali === 0
                ? 'Solo numeri interi'
                : `Al massimo ${String(decimali)} ${decimali === 1 ? 'decimale' : 'decimali'}`,
            abort: true,
          })
          // F-400 (collaudo B-01): valori fisicamente impossibili (sotto lo zero assoluto,
          // percentuali fuori da 0–100). Non sono limiti HACCP.
          .refine((v) => valoreImpossibile(campo, v) !== 'zeroAssoluto', {
            error: 'Valore impossibile: sotto lo zero assoluto (−273,15 °C)',
          })
          .refine((v) => valoreImpossibile(campo, v) !== 'percentuale', {
            error: 'Valore impossibile: una percentuale va da 0 a 100',
          });
        break;
      }
      case 'si_no':
        s = z.boolean();
        break;
      case 'scelta_singola':
        s = z.enum(c.opzioni as [string, ...string[]]);
        break;
      case 'scelta_multipla':
        s = z
          .array(z.enum(c.opzioni as [string, ...string[]]))
          .refine((v) => new Set(v).size === v.length);
        break;
      case 'testo':
        s = z.string().trim().max(1000);
        break;
      case 'data':
        s = z.iso.date();
        break;
      case 'foto':
      case 'allegato':
        s = z.array(z.uuid()).max(10);
        break;
      case 'firma':
        s = z.uuid();
        break;
      case 'fornitore':
        s = schemaValoreFornitore;
        break;
      case 'lotto':
        s = schemaValoreLotto;
        break;
      case 'ora':
        s = z.string().regex(REGEX_ORA, { error: 'Orario non valido (HH:MM)' });
        break;
      case 'data_ora':
        s = z.string().regex(REGEX_DATA_ORA, { error: 'Data e ora non valide' });
        break;
      case 'durata':
        s = z.number().int().min(0).max(DURATA_MAX_MINUTI);
        break;
    }
    // La durata è calcolata: obbligatori sono gli orari da cui deriva.
    forma[c.chiave] = c.obbligatorio && c.tipo !== 'durata' ? s : s.nullable().optional();
  }
  return z.strictObject(forma).superRefine((v, ctx) => {
    // F-147: con data e ora la fine non può precedere l'inizio né superare la durata massima.
    for (const c of campi) {
      if (c.tipo !== 'durata') continue;
      const [da, a] = [v[c.da], v[c.a]];
      if (typeof da === 'string' && typeof a === 'string' && REGEX_DATA_ORA.test(da)) {
        if (minutiTra(da, a) === null) {
          ctx.addIssue({
            code: 'custom',
            path: [c.a],
            message: 'La fine deve essere dopo l’inizio (al massimo 31 giorni)',
          });
        }
      }
    }
  });
}

/** Template di sistema: solo struttura (nessun limite, soglia o frequenza, Q-205). */
export interface TemplateRegistro {
  codice: string;
  tipo: TipoModello;
  nome: string;
  campi: CampoModello[];
  /**
   * Esiti che per definizione del registro sono non conformi (es. "Attività rilevata"): limiti
   * di scelta precompilati sui nuovi punti, modificabili. Mai valori numerici o normativi.
   */
  limitiStrutturali?: Record<string, { ammessi: string[] }>;
  /** Un esito non conforme apre di norma una NC (modificabile sul punto). */
  ncAutomatica?: boolean;
}

/** F-042: esiti della postazione di monitoraggio infestanti. */
export const ESITI_INFESTANTI = ['Nessuna attività', 'Attività rilevata'] as const;

export const TEMPLATE_REGISTRO: readonly TemplateRegistro[] = [
  {
    codice: 'temperatura',
    tipo: 'temperatura',
    nome: 'Temperatura di frigoriferi e congelatori',
    campi: [
      {
        chiave: 'temperatura',
        etichetta: 'Temperatura',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: true,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
      { chiave: 'foto', etichetta: 'Foto', tipo: 'foto', obbligatorio: false },
    ],
  },
  {
    codice: 'ricevimento',
    tipo: 'ricevimento',
    nome: 'Ricevimento merci',
    campi: [
      { chiave: 'fornitore', etichetta: 'Fornitore', tipo: 'fornitore', obbligatorio: true },
      // F-040 (Q-012, ipotesi di default): prodotto, lotto e scadenza; checklist sì/no che il
      // consulente adatta (limiti "atteso" sul punto); esito dai limiti; foto del DDT.
      { chiave: 'prodotto', etichetta: 'Prodotto', tipo: 'testo', obbligatorio: true },
      { chiave: 'lotto', etichetta: 'Lotto', tipo: 'testo', obbligatorio: false },
      {
        chiave: 'scadenza_prodotto',
        etichetta: 'Scadenza del prodotto',
        tipo: 'data',
        obbligatorio: false,
      },
      {
        chiave: 'temperatura_arrivo',
        etichetta: 'Temperatura all’arrivo',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      {
        chiave: 'imballo_integro',
        etichetta: 'Imballo integro',
        tipo: 'si_no',
        obbligatorio: true,
      },
      {
        chiave: 'etichetta_presente',
        etichetta: 'Etichetta presente e leggibile',
        tipo: 'si_no',
        obbligatorio: true,
      },
      {
        chiave: 'ddt_presente',
        etichetta: 'Documento di trasporto presente',
        tipo: 'si_no',
        obbligatorio: true,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
      { chiave: 'foto', etichetta: 'Foto del DDT', tipo: 'foto', obbligatorio: false },
    ],
  },
  {
    codice: 'pulizia',
    tipo: 'pulizia',
    nome: 'Pulizia',
    campi: [
      { chiave: 'eseguita', etichetta: 'Pulizia eseguita', tipo: 'si_no', obbligatorio: true },
      { chiave: 'prodotto', etichetta: 'Prodotto usato', tipo: 'testo', obbligatorio: false },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
  {
    // F-168: la sanificazione è un registro distinto dalla pulizia (stesse chiavi dei campi,
    // per la compilazione rapida); prodotti, dosi e frequenze li indica il consulente.
    codice: 'sanificazione',
    tipo: 'pulizia',
    nome: 'Sanificazione',
    campi: [
      {
        chiave: 'eseguita',
        etichetta: 'Sanificazione eseguita',
        tipo: 'si_no',
        obbligatorio: true,
      },
      {
        chiave: 'prodotto',
        etichetta: 'Prodotto sanificante usato',
        tipo: 'testo',
        obbligatorio: false,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
  {
    // F-220: controllo dell'igiene del personale in servizio, dal Reg. CE 852/2004, All. II,
    // cap. VIII, punti 1 e 2 (docs/ricerche/F-220-igiene-personale.md). Nessun dato sanitario:
    // chi non può manipolare alimenti si segna nella disponibilità alla manipolazione.
    codice: 'igiene_personale',
    tipo: 'igiene_personale',
    nome: 'Igiene del personale',
    campi: [
      {
        chiave: 'pulizia_personale',
        etichetta: 'Pulizia personale adeguata',
        tipo: 'si_no',
        obbligatorio: true,
      },
      {
        chiave: 'indumenti',
        etichetta: 'Indumenti adeguati, puliti e, dove serve, protettivi',
        tipo: 'si_no',
        obbligatorio: true,
      },
      {
        chiave: 'ferite_protette',
        etichetta: 'Eventuali ferite o lesioni protette',
        tipo: 'si_no',
        obbligatorio: false,
      },
      {
        chiave: 'note',
        etichetta: 'Note (niente nomi né sintomi)',
        tipo: 'testo',
        obbligatorio: false,
      },
    ],
  },
  {
    // F-224: un punto per contenitore dei rifiuti; campi dal Reg. CE 852/2004, all. II, cap. VI
    // (docs/ricerche/F-224-rifiuti.md). La frequenza la decide l'azienda sul punto.
    codice: 'rifiuti',
    tipo: 'rifiuti',
    nome: 'Svuotamento rifiuti',
    campi: [
      { chiave: 'svuotato', etichetta: 'Contenitore svuotato', tipo: 'si_no', obbligatorio: true },
      {
        chiave: 'contenitore_pulito',
        etichetta: 'Contenitore pulito',
        tipo: 'si_no',
        obbligatorio: false,
      },
      {
        chiave: 'deposito_pulito',
        etichetta: 'Deposito dei rifiuti pulito e protetto da animali e infestanti',
        tipo: 'si_no',
        obbligatorio: false,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
  {
    codice: 'infestanti',
    tipo: 'infestanti',
    nome: 'Controllo infestanti',
    campi: [
      {
        chiave: 'esito',
        etichetta: 'Esito della postazione',
        tipo: 'scelta_singola',
        opzioni: [...ESITI_INFESTANTI],
        obbligatorio: true,
      },
      {
        chiave: 'tipo_infestante',
        etichetta: 'Tipo di infestante rilevato',
        tipo: 'testo',
        obbligatorio: false,
      },
      { chiave: 'ditta', etichetta: 'Ditta incaricata', tipo: 'testo', obbligatorio: false },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
      {
        chiave: 'rapportino',
        etichetta: 'Foto del rapportino della ditta',
        tipo: 'foto',
        obbligatorio: false,
      },
    ],
    limitiStrutturali: { esito: { ammessi: ['Nessuna attività'] } },
    ncAutomatica: true,
  },
  {
    // F-043: un punto per area (frigo, dispensa…). Quale esito è non conforme e se apre una NC
    // lo decide il consulente sul punto (limite "ammessi" e NC automatica).
    codice: 'scadenze',
    tipo: 'scadenze',
    nome: 'Controllo scadenze prodotti',
    campi: [
      {
        chiave: 'esito',
        etichetta: 'Esito del controllo',
        tipo: 'scelta_singola',
        opzioni: ['Nessun prodotto scaduto', 'Prodotti scaduti trovati ed eliminati'],
        obbligatorio: true,
      },
      {
        chiave: 'prodotti_eliminati',
        etichetta: 'Prodotti eliminati (nome e quantità)',
        tipo: 'testo',
        obbligatorio: false,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
      { chiave: 'foto', etichetta: 'Foto', tipo: 'foto', obbligatorio: false },
    ],
  },
  {
    // F-044: un punto per friggitrice. Nessuna soglia: senza limite sul valore misurato non c'è
    // valutazione automatica; l'unità è quella dei tester più diffusi, modificabile.
    codice: 'olio',
    tipo: 'olio',
    nome: 'Oli di frittura',
    campi: [
      {
        chiave: 'tipo_controllo',
        etichetta: 'Tipo di controllo',
        tipo: 'scelta_singola',
        opzioni: ['Visivo', 'Strisce reattive', 'Tester elettronico'],
        obbligatorio: true,
      },
      {
        chiave: 'valore',
        etichetta: 'Valore misurato',
        tipo: 'numero',
        unita: '% composti polari',
        decimali: 1,
        obbligatorio: false,
      },
      { chiave: 'cambio_olio', etichetta: 'Olio cambiato', tipo: 'si_no', obbligatorio: true },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
  {
    // F-045: coppie orario/temperatura di inizio e fine con la durata calcolata. Nessun limite:
    // tempi e temperature li definisce il consulente sul punto (valutazione solo se impostati).
    codice: 'cottura_raffreddamento',
    tipo: 'cottura_raffreddamento',
    nome: 'Cottura e raffreddamento',
    campi: [
      {
        chiave: 'processo',
        etichetta: 'Processo',
        tipo: 'scelta_singola',
        opzioni: ['Cottura', 'Raffreddamento'],
        obbligatorio: true,
      },
      {
        chiave: 'prodotto',
        etichetta: 'Prodotto o preparazione',
        tipo: 'testo',
        obbligatorio: true,
      },
      { chiave: 'ora_inizio', etichetta: 'Ora di inizio', tipo: 'ora', obbligatorio: true },
      {
        chiave: 'temperatura_inizio',
        etichetta: 'Temperatura all’inizio',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      { chiave: 'ora_fine', etichetta: 'Ora di fine', tipo: 'ora', obbligatorio: true },
      {
        chiave: 'temperatura_fine',
        etichetta: 'Temperatura alla fine',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      {
        chiave: 'durata',
        etichetta: 'Durata',
        tipo: 'durata',
        da: 'ora_inizio',
        a: 'ora_fine',
        obbligatorio: false,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
  {
    // F-046: i parametri da registrare (nessuno precaricato) li aggiunge il consulente al
    // modello; "Non conforme" è l'esito del referto, quindi non conforme per definizione.
    codice: 'acqua',
    tipo: 'acqua',
    nome: 'Controlli acqua',
    campi: [
      { chiave: 'data_prelievo', etichetta: 'Data del prelievo', tipo: 'data', obbligatorio: true },
      { chiave: 'laboratorio', etichetta: 'Laboratorio', tipo: 'testo', obbligatorio: false },
      {
        chiave: 'esito',
        etichetta: 'Esito del referto',
        tipo: 'scelta_singola',
        opzioni: ['Conforme', 'Non conforme'],
        obbligatorio: true,
      },
      { chiave: 'referto', etichetta: 'Referto', tipo: 'allegato', obbligatorio: false },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
    limitiStrutturali: { esito: { ammessi: ['Conforme'] } },
    ncAutomatica: true,
  },
  {
    // F-147: a evento, con data e ora perché la bonifica può durare più di un giorno. Nessun
    // limite precaricato (Q-011, Q-026): tempi e temperature li definisce il consulente.
    codice: 'abbattimento',
    tipo: 'abbattimento',
    nome: 'Abbattimento e bonifica dei prodotti ittici',
    campi: [
      { chiave: 'prodotto', etichetta: 'Prodotto', tipo: 'testo', obbligatorio: true },
      { chiave: 'lotto', etichetta: 'Lotto', tipo: 'testo', obbligatorio: false },
      { chiave: 'apparecchio', etichetta: 'Apparecchio', tipo: 'testo', obbligatorio: false },
      { chiave: 'inizio', etichetta: 'Inizio', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'temperatura_iniziale',
        etichetta: 'Temperatura al cuore iniziale',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      { chiave: 'fine', etichetta: 'Fine', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'temperatura_finale',
        etichetta: 'Temperatura al cuore finale',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      {
        chiave: 'durata',
        etichetta: 'Durata',
        tipo: 'durata',
        da: 'inizio',
        a: 'fine',
        obbligatorio: false,
      },
      {
        chiave: 'esito',
        etichetta: 'Esito',
        tipo: 'scelta_singola',
        opzioni: ['Completato', 'Non completato'],
        obbligatorio: true,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
  {
    // F-223: a evento, con data e ora (lo scongelamento può durare più di un giorno). Nessun
    // tempo o temperatura precaricati: li definisce il consulente sul punto, se servono.
    codice: 'scongelamento',
    tipo: 'scongelamento',
    nome: 'Scongelamento',
    campi: [
      { chiave: 'prodotto', etichetta: 'Prodotto', tipo: 'testo', obbligatorio: true },
      {
        chiave: 'lotto_origine',
        etichetta: 'Lotto o preparazione',
        tipo: 'lotto',
        obbligatorio: false,
      },
      {
        chiave: 'metodo',
        etichetta: 'Metodo di scongelamento',
        tipo: 'scelta_singola',
        opzioni: [
          'In frigorifero',
          'In acqua corrente fredda',
          'Nel forno a microonde',
          'Direttamente in cottura',
          'Altro',
        ],
        obbligatorio: false,
      },
      {
        chiave: 'apparecchio',
        etichetta: 'Apparecchio o luogo',
        tipo: 'testo',
        obbligatorio: false,
      },
      { chiave: 'inizio', etichetta: 'Inizio', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'temperatura_inizio',
        etichetta: 'Temperatura all’inizio',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      { chiave: 'fine', etichetta: 'Fine', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'temperatura_fine',
        etichetta: 'Temperatura alla fine',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      {
        chiave: 'durata',
        etichetta: 'Durata',
        tipo: 'durata',
        da: 'inizio',
        a: 'fine',
        obbligatorio: false,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
  {
    // F-223: mantenimento a caldo, esposizione al banco o somministrazione. Nessuna temperatura
    // né tempo massimo precaricati (li definisce il consulente sul punto).
    codice: 'mantenimento',
    tipo: 'mantenimento',
    nome: 'Mantenimento a caldo ed esposizione',
    campi: [
      {
        chiave: 'modalita',
        etichetta: 'Modalità',
        tipo: 'scelta_singola',
        opzioni: [
          'Mantenimento a caldo',
          'Esposizione refrigerata',
          'Esposizione a temperatura ambiente',
          'Somministrazione',
        ],
        obbligatorio: true,
      },
      {
        chiave: 'prodotto',
        etichetta: 'Prodotto o preparazione',
        tipo: 'testo',
        obbligatorio: true,
      },
      {
        chiave: 'lotto_origine',
        etichetta: 'Lotto o preparazione',
        tipo: 'lotto',
        obbligatorio: false,
      },
      {
        chiave: 'apparecchio',
        etichetta: 'Apparecchio (es. vetrina, bagnomaria)',
        tipo: 'testo',
        obbligatorio: false,
      },
      { chiave: 'inizio', etichetta: 'Inizio', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'temperatura_inizio',
        etichetta: 'Temperatura all’inizio',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      { chiave: 'fine', etichetta: 'Fine', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'temperatura_fine',
        etichetta: 'Temperatura alla fine',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      {
        chiave: 'durata',
        etichetta: 'Durata',
        tipo: 'durata',
        da: 'inizio',
        a: 'fine',
        obbligatorio: false,
      },
      {
        chiave: 'residuo',
        etichetta: 'Destinazione dell’eventuale residuo',
        tipo: 'testo',
        obbligatorio: false,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
  {
    // F-223: trasporto di alimenti (es. verso un'altra sede o un evento). Nessuna temperatura o
    // durata precaricata: li definisce il consulente sul punto, se servono.
    codice: 'trasporto',
    tipo: 'trasporto',
    nome: 'Trasporto di alimenti',
    campi: [
      { chiave: 'prodotto', etichetta: 'Prodotti trasportati', tipo: 'testo', obbligatorio: true },
      {
        chiave: 'lotto_origine',
        etichetta: 'Lotto o preparazione',
        tipo: 'lotto',
        obbligatorio: false,
      },
      {
        chiave: 'mezzo',
        etichetta: 'Mezzo o contenitore',
        tipo: 'testo',
        obbligatorio: false,
      },
      { chiave: 'destinazione', etichetta: 'Destinazione', tipo: 'testo', obbligatorio: false },
      { chiave: 'partenza', etichetta: 'Partenza', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'temperatura_partenza',
        etichetta: 'Temperatura alla partenza',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      { chiave: 'arrivo', etichetta: 'Arrivo', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'temperatura_arrivo',
        etichetta: 'Temperatura all’arrivo',
        tipo: 'numero',
        unita: '°C',
        decimali: 1,
        obbligatorio: false,
      },
      {
        chiave: 'durata',
        etichetta: 'Durata del trasporto',
        tipo: 'durata',
        da: 'partenza',
        a: 'arrivo',
        obbligatorio: false,
      },
      {
        chiave: 'mezzo_pulito',
        etichetta: 'Mezzo e contenitori puliti',
        tipo: 'si_no',
        obbligatorio: false,
      },
      { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ],
  },
];

export const schemaModelloNuovo = z.object({
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  tipo: z.enum(TIPI_MODELLO),
  campi: schemaCampi,
});
export type DatiModelloNuovo = z.input<typeof schemaModelloNuovo>;

export const schemaModificaModello = z.object({
  nome: z.string().trim().min(1).max(120).optional(),
  campi: schemaCampi.optional(),
  attivo: z.boolean().optional(),
});

export const schemaModello = z
  .object({
    id: z.uuid(),
    tipo: z.enum(TIPI_MODELLO),
    nome: z.string(),
    template: z.string().nullable(),
    versione: z.number().int(),
    campi: z.array(schemaCampo),
    attivo: z.boolean(),
  })
  .meta({ id: 'ModelloRegistro' });
export type ModelloRegistro = z.infer<typeof schemaModello>;
export const schemaElencoModelli = z.object({ modelli: z.array(schemaModello) });
export const schemaElencoTemplate = z.object({
  template: z.array(
    z.object({
      codice: z.string(),
      tipo: z.enum(TIPI_MODELLO),
      nome: z.string(),
      campi: z.array(schemaCampo),
    }),
  ),
});
