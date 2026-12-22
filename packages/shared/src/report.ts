/**
 * Report avanzati (F-099, funzione Pro `report_avanzati`): confronto tra sedi e tra due periodi
 * dell'indice di completamento, delle NC aperte e chiuse e dei fuori limite. Stesse definizioni
 * del cruscotto (F-073/F-074): nessun giudizio di conformità.
 */
import { z } from 'zod';

/** Giorni al massimo di ciascun periodo (parametro tecnico). */
export const GIORNI_MAX_REPORT = 366;

const giorno = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
const spostaGiorno = (d: string, n: number) =>
  new Date((giorno(d) + n) * 86_400_000).toISOString().slice(0, 10);

/** Periodo di uguale durata che termina il giorno prima di `dal`. */
export function periodoPrecedente(dal: string, al: string): { dal: string; al: string } {
  const durata = giorno(al) - giorno(dal);
  const fine = spostaGiorno(dal, -1);
  return { dal: spostaGiorno(fine, -durata), al: fine };
}

const periodoValido = (dal: string, al: string) => {
  const g = giorno(al) - giorno(dal);
  return g >= 0 && g < GIORNI_MAX_REPORT;
};

export const schemaFiltriConfronto = z
  .object({
    dal: z.iso.date(),
    al: z.iso.date(),
    confrontoDal: z.iso.date().optional(),
    confrontoAl: z.iso.date().optional(),
  })
  .refine((f) => periodoValido(f.dal, f.al), { error: 'Periodo non valido', path: ['al'] })
  .refine((f) => (f.confrontoDal === undefined) === (f.confrontoAl === undefined), {
    error: 'Indica inizio e fine del periodo di confronto',
    path: ['confrontoAl'],
  })
  .refine(
    (f) => !f.confrontoDal || !f.confrontoAl || periodoValido(f.confrontoDal, f.confrontoAl),
    { error: 'Periodo di confronto non valido', path: ['confrontoAl'] },
  );
export type FiltriConfronto = z.input<typeof schemaFiltriConfronto>;

export const schemaValoriPeriodo = z.object({
  attesi: z.number().int(),
  inFinestra: z.number().int(),
  indice: z.number().int().min(0).max(100).nullable(),
  fuoriLimite: z.number().int(),
  ncAperte: z.number().int(),
  ncChiuse: z.number().int(),
});
export type ValoriPeriodo = z.infer<typeof schemaValoriPeriodo>;

export const schemaConfrontoSedi = z
  .object({
    dal: z.iso.date(),
    al: z.iso.date(),
    confrontoDal: z.iso.date(),
    confrontoAl: z.iso.date(),
    sedi: z.array(
      z.object({
        sedeId: z.uuid(),
        nome: z.string(),
        periodo: schemaValoriPeriodo,
        confronto: schemaValoriPeriodo,
      }),
    ),
    totale: z.object({ periodo: schemaValoriPeriodo, confronto: schemaValoriPeriodo }),
  })
  .meta({ id: 'ConfrontoSedi' });
export type ConfrontoSedi = z.infer<typeof schemaConfrontoSedi>;

/** F-099: parametri dell'esportazione PDF (sedi già filtrate per permesso alla richiesta). */
export const schemaParametriConfronto = z.object({
  dal: z.iso.date(),
  al: z.iso.date(),
  confrontoDal: z.iso.date(),
  confrontoAl: z.iso.date(),
  sedi: z.array(z.uuid()),
});

interface Totali {
  attesi: number;
  inFinestra: number;
  ncAperte: number;
  ncChiuse: number;
  fuoriLimite: number;
}

const valori = (t: Totali): ValoriPeriodo => ({
  attesi: t.attesi,
  inFinestra: t.inFinestra,
  indice: t.attesi > 0 ? Math.floor((Math.min(t.inFinestra, t.attesi) * 100) / t.attesi) : null,
  fuoriLimite: t.fuoriLimite,
  ncAperte: t.ncAperte,
  ncChiuse: t.ncChiuse,
});

const somma = (l: readonly Totali[]): Totali =>
  l.reduce(
    (s, t) => ({
      attesi: s.attesi + t.attesi,
      inFinestra: s.inFinestra + t.inFinestra,
      ncAperte: s.ncAperte + t.ncAperte,
      ncChiuse: s.ncChiuse + t.ncChiuse,
      fuoriLimite: s.fuoriLimite + t.fuoriLimite,
    }),
    { attesi: 0, inFinestra: 0, ncAperte: 0, ncChiuse: 0, fuoriLimite: 0 },
  );

/** Compone il report dai totali grezzi di ogni sede nei due periodi (indice come il cruscotto). */
export function componiConfronto(
  periodi: { dal: string; al: string; confrontoDal: string; confrontoAl: string },
  sedi: readonly { sedeId: string; nome: string; periodo: Totali; confronto: Totali }[],
): ConfrontoSedi {
  return {
    ...periodi,
    sedi: sedi.map((s) => ({
      sedeId: s.sedeId,
      nome: s.nome,
      periodo: valori(s.periodo),
      confronto: valori(s.confronto),
    })),
    totale: {
      periodo: valori(somma(sedi.map((s) => s.periodo))),
      confronto: valori(somma(sedi.map((s) => s.confronto))),
    },
  };
}

/** Righe CSV del report (una per sede e periodo, più i totali). */
export function righeCsvConfronto(c: ConfrontoSedi): {
  intestazione: string[];
  righe: (string | number | null)[][];
} {
  const riga = (sede: string, periodo: string, v: ValoriPeriodo) => [
    sede,
    periodo,
    v.attesi,
    v.inFinestra,
    v.indice,
    v.fuoriLimite,
    v.ncAperte,
    v.ncChiuse,
  ];
  // F-405: date gg/mm/aaaa come nelle altre esportazioni.
  const it = (giorno: string) => giorno.split('-').reverse().join('/');
  const p = `${it(c.dal)} – ${it(c.al)}`;
  const q = `${it(c.confrontoDal)} – ${it(c.confrontoAl)}`;
  return {
    intestazione: [
      'Sede',
      'Periodo',
      'Controlli attesi',
      'Eseguiti in finestra',
      'Indice di completamento (%)',
      'Fuori limite',
      'NC aperte nel periodo',
      'NC chiuse nel periodo',
    ],
    righe: [
      ...c.sedi.flatMap((s) => [riga(s.nome, p, s.periodo), riga(s.nome, q, s.confronto)]),
      riga('Totale', p, c.totale.periodo),
      riga('Totale', q, c.totale.confronto),
    ],
  };
}
