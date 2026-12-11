/**
 * Banca dati degli ingredienti (F-313, corsia B; docs/06): ricerca negli alimenti di Ciqual 2025
 * (ANSES, Licence Ouverte 2.0) per proporre i valori nutrizionali nella scheda di una materia
 * prima. Dati di riferimento uguali per tutte le aziende (nessuna tabella, nessun dato
 * aziendale), letti dal file generato da `scripts/genera-ciqual.py` senza modificarne i valori.
 * Lettura come le schede delle materie prime.
 * Fonte: docs/ricerche/F-313-banca-dati-ingredienti.md
 */
import { readFileSync } from 'node:fs';
import {
  CODICI_NUTRIENTI,
  RICERCA_BANCA_DATI,
  schemaErrore,
  schemaParametriTenant,
  schemaRicercaBancaDati,
  testoRicerca,
  type AlimentoBancaDati,
  type CodiceNutriente,
  type ValoreCiqual,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { richiediLetturaSchede } from '../materie-prime/rotte.js';
import { contesto } from '../tenant/ambito.js';

interface Voce {
  alimento: AlimentoBancaDati;
  testo: string;
}

/** Valore del file: vuoto = non noto, `t` = tracce, `<x` = minore di x. */
export function valoreCiqual(s: string): ValoreCiqual | null {
  if (s === '') return null;
  if (s === 't') return { valore: 0, nota: 'tracce' };
  const minore = s.startsWith('<');
  const n = Number(minore ? s.slice(1) : s);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Valore Ciqual non valido: ${s}`);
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
    return { codice: c[0] ?? '', nomeFr: c[1] ?? '', nomeEn: c[2] ?? '', valori };
  });
}

let voci: Voce[] | null = null;
/** Caricamento alla prima ricerca (circa 3500 alimenti, mezzo MB). */
function bancaDati(): Voce[] {
  voci ??= leggiTsvCiqual(readFileSync(new URL('./ciqual-2025.tsv', import.meta.url), 'utf8')).map(
    (a) => ({ alimento: a, testo: testoRicerca(`${a.nomeFr} ${a.nomeEn}`) }),
  );
  return voci;
}

/** Alimenti che contengono tutte le parole cercate (in francese o in inglese). */
export function cercaCiqual(q: string): { alimenti: AlimentoBancaDati[]; altri: boolean } {
  const parole = testoRicerca(q).split(' ').filter(Boolean);
  if (parole.length === 0) return { alimenti: [], altri: false };
  const trovati = bancaDati().filter((v) =>
    parole.every((p) => v.testo.split(' ').some((w) => w.startsWith(p))),
  );
  // Prima i nomi più corti (di solito l'alimento base, non le preparazioni).
  trovati.sort((a, b) => a.alimento.nomeFr.length - b.alimento.nomeFr.length);
  return {
    alimenti: trovati.slice(0, RICERCA_BANCA_DATI.risultati).map((v) => v.alimento),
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
        summary: 'Ricerca negli alimenti di Ciqual 2025 (ANSES, Licence Ouverte 2.0)',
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
      return Promise.resolve(cercaCiqual(req.query.q));
    },
  );
}
