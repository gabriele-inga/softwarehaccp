/**
 * Banca dati degli ingredienti (F-313, corsia B; F-293; docs/06): ricerca negli alimenti della
 * Banca dati svizzera dei valori nutritivi V 7.1 (USAV, nomi in italiano) e di Ciqual 2025
 * (ANSES, Licence Ouverte 2.0, nomi in francese e inglese) per proporre i valori nutrizionali
 * nella scheda di una materia prima. Dati di riferimento uguali per tutte le aziende (nessuna
 * tabella, nessun dato aziendale), letti dai file generati da `scripts/genera-usav.py` e
 * `scripts/genera-ciqual.py` senza modificarne i valori. Lettura come le schede delle materie
 * prime.
 * Fonti: docs/ricerche/F-313-banca-dati-ingredienti.md, docs/ricerche/F-293-banche-dati-nutrizionali.md
 */
import { readFileSync } from 'node:fs';
import {
  CODICI_NUTRIENTI,
  RICERCA_BANCA_DATI,
  schemaErrore,
  schemaParametriTenant,
  schemaRicercaBancaDati,
  type AlimentoBancaDati,
  type CodiceNutriente,
  type ValoreCiqual,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { richiediLetturaSchede } from '../materie-prime/rotte.js';
import { contesto } from '../tenant/ambito.js';
import { cercaVoci, voce, type Voce } from './ricerca.js';
import { leggiUsav } from './usav.js';

/** Valore dei file (Ciqual e USAV): vuoto = non noto, `t` = tracce, `<x` = minore di x. */
export function valoreCiqual(s: string): ValoreCiqual | null {
  if (s === '') return null;
  if (s === 't') return { valore: 0, nota: 'tracce' };
  const minore = s.startsWith('<');
  const n = Number(minore ? s.slice(1) : s);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Valore della banca dati non valido: ${s}`);
  return { valore: n, nota: minore ? 'minore' : null };
}

/** Righe del file TSV → alimenti (l'intestazione deve avere i codici dei nutrienti). */
export function leggiTsvCiqual(testo: string): AlimentoBancaDati[] {
  const [intest, ...righe] = testo.split('\n').filter((r) => r !== '');
  const colonne = (intest ?? '').split('\t');
  const nutrienti = colonne.slice(3) as CodiceNutriente[];
  if (
    colonne.slice(0, 3).join() !== 'codice,nome_fr,nome_en' ||
    nutrienti.some((c) => !CODICI_NUTRIENTI.includes(c))
  )
    throw new Error('Intestazione del file Ciqual inattesa');
  return righe.map((r) => {
    const c = r.split('\t');
    const valori: AlimentoBancaDati['valori'] = {};
    nutrienti.forEach((n, i) => {
      const v = valoreCiqual(c[i + 3] ?? '');
      if (v) valori[n] = v;
    });
    return {
      fonte: 'ciqual',
      codice: c[0] ?? '',
      nome: c[1] ?? '',
      altroNome: c[2] || null,
      categoria: null,
      riferimento: '100g',
      valori,
    };
  });
}

let voci: Voce[] | null = null;
/** Caricamento alla prima ricerca (circa 4700 alimenti, meno di 1 MB). */
function bancaDati(): Voce[] {
  voci ??= [
    ...leggiUsav(valoreCiqual),
    ...leggiTsvCiqual(readFileSync(new URL('./ciqual-2025.tsv', import.meta.url), 'utf8')),
  ].map(voce);
  return voci;
}

/**
 * Alimenti il cui nome contiene tutte le parole cercate, anche con errori di battitura: prima i
 * più simili, a parità quelli con il nome in italiano.
 */
export function cercaAlimenti(q: string): { alimenti: AlimentoBancaDati[]; altri: boolean } {
  const trovati = cercaVoci(q, bancaDati());
  return {
    alimenti: trovati.slice(0, RICERCA_BANCA_DATI.risultati),
    altri: trovati.length > RICERCA_BANCA_DATI.risultati,
  };
}

export function rotteBancaDati(istanza: FastifyInstance): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  app.get(
    '/banca-dati/alimenti',
    {
      schema: {
        tags: ['materie-prime'],
        summary:
          'Ricerca per nome negli alimenti di riferimento (USAV V 7.1 in italiano, Ciqual 2025 in francese o inglese)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({
          q: z.string().trim().min(RICERCA_BANCA_DATI.min).max(RICERCA_BANCA_DATI.max),
        }),
        response: { 200: schemaRicercaBancaDati, 400: schemaErrore, 403: schemaErrore },
      },
    },
    (req) => {
      richiediLetturaSchede(contesto(req));
      return Promise.resolve(cercaAlimenti(req.query.q));
    },
  );
}
