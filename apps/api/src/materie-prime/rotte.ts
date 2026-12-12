/**
 * Schede delle materie prime (F-301, corsia B; docs/06): nutrienti per 100 g/ml, allergeni e
 * tracce (All. II Reg. 1169/2011), costo d'acquisto, peso unitario e densità. Lettura con
 * `anagrafica` o `config_registri` in lettura (chi compone le ricette); scrittura con
 * `anagrafica` in scrittura, come l'anagrafica delle materie prime (F-139). Ogni modifica va
 * nell'audit log con prima/dopo.
 */
import {
  audit,
  elencoSchedeMaterie,
  leggiMateriaPrima,
  leggiSchedaMateria,
  salvaSchedaMateria,
  withTenant,
  type CampiMateriaPrimaScheda,
  type Db,
  type RigaMateriaPrimaScheda,
} from '@haccp/db';
import {
  can,
  mancanzeScheda,
  nutrientiMancanti,
  ordinaAllergeni,
  schemaDatiSchedaMateria,
  schemaElencoSchedeMaterie,
  schemaErrore,
  schemaNutrienti,
  schemaParametriTenant,
  schemaSchedaMateria,
  tracceDoppie,
  type CodiceAllergene,
  type SchedaMateria,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

interface Materia {
  id: string;
  nome: string;
  unita: string | null;
  attiva: boolean;
}

/** Valori letti dal DB: tiene solo i codici noti (difesa contro dati scritti a mano). */
const nutrientiLetti = (v: unknown) => {
  const r = schemaNutrienti.safeParse(v);
  return r.success ? r.data : {};
};
const allergeniLetti = (v: readonly string[] | null) =>
  v === null ? null : ordinaAllergeni(v as CodiceAllergene[]);

export function schedaPubblica(m: Materia, s: RigaMateriaPrimaScheda | null): SchedaMateria {
  const nutrienti = nutrientiLetti(s?.nutrienti);
  const allergeni = allergeniLetti(s?.allergeni ?? null);
  const costoAcquisto = s?.costoAcquisto ?? null;
  const costoUnita = (s?.costoUnita ?? null) as SchedaMateria['costoUnita'];
  return {
    materiaPrimaId: m.id,
    nome: m.nome,
    unita: m.unita,
    attiva: m.attiva,
    nutrienti,
    riferimentoNutrienti: s?.riferimentoNutrienti === '100ml' ? '100ml' : '100g',
    baseNutrienti: (s?.baseNutrienti ?? null) as SchedaMateria['baseNutrienti'],
    fonteNutrienti: s?.fonteNutrienti ?? null,
    allergeni,
    tracce: allergeniLetti(s?.tracce ?? null),
    fonteAllergeni: s?.fonteAllergeni ?? null,
    costoAcquisto,
    costoUnita,
    costoAggiornatoIl: s?.costoAggiornatoIl ?? null,
    pesoUnitarioG: s?.pesoUnitarioG ?? null,
    densitaGMl: s?.densitaGMl ?? null,
    aggiornatoIl: s ? s.aggiornatoIl.toISOString() : null,
    mancanze: mancanzeScheda({ nutrienti, allergeni, costoAcquisto, costoUnita }),
    nutrientiMancanti: nutrientiMancanti(nutrienti),
  };
}

export function richiediLetturaSchede(ctx: ContestoRichiesta) {
  const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
  const puo = sedi.some(
    (s) => can(ctx, 'anagrafica', 'lettura', s) || can(ctx, 'config_registri', 'lettura', s),
  );
  if (!puo) richiedi(ctx, 'anagrafica', 'lettura');
}

const CAMPI = [
  'nutrienti',
  'riferimentoNutrienti',
  'baseNutrienti',
  'fonteNutrienti',
  'allergeni',
  'tracce',
  'fonteAllergeni',
  'costoAcquisto',
  'costoUnita',
  'costoAggiornatoIl',
  'pesoUnitarioG',
  'densitaGMl',
] as const;

export function rotteMateriePrime(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriMateria = z.object({ tenantId: z.uuid(), materiaId: z.uuid() });

  app.get(
    '/materie-prime/schede',
    {
      schema: {
        tags: ['materie-prime'],
        summary: 'Schede delle materie prime (solo attive, salvo `tutte`) con i dati mancanti',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tutte: z.stringbool().optional() }),
        response: { 200: schemaElencoSchedeMaterie, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaSchede(ctx);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoSchedeMaterie(tx, req.query.tutte === true),
      );
      return { schede: righe.map((r) => schedaPubblica(r.materia, r.scheda)) };
    },
  );

  app.get(
    '/materie-prime/:materiaId/scheda',
    {
      schema: {
        tags: ['materie-prime'],
        summary: 'Scheda di una materia prima (vuota se mai compilata)',
        security: [{ sessione: [] }],
        params: parametriMateria,
        response: { 200: schemaSchedaMateria, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaSchede(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const m = await leggiMateriaPrima(tx, req.params.materiaId);
        if (!m) throw nonTrovato();
        return schedaPubblica(m, await leggiSchedaMateria(tx, m.id));
      });
    },
  );

  app.put(
    '/materie-prime/:materiaId/scheda',
    {
      schema: {
        tags: ['materie-prime'],
        summary: 'Compila o aggiorna la scheda (cambiano solo i campi inviati)',
        security: [{ sessione: [] }],
        params: parametriMateria,
        body: schemaDatiSchedaMateria,
        response: { 200: schemaSchedaMateria, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const m = await leggiMateriaPrima(tx, req.params.materiaId);
        if (!m) throw nonTrovato();
        const vecchia = await leggiSchedaMateria(tx, m.id);
        const prima = schedaPubblica(m, vecchia);
        const allergeni = b.allergeni === undefined ? prima.allergeni : b.allergeni;
        const tracce = b.tracce === undefined ? prima.tracce : b.tracce;
        const doppie = tracceDoppie(allergeni, tracce);
        if (doppie.length > 0)
          throw new ErroreApi(
            422,
            'TRACCIA_GIA_ALLERGENE',
            'Un allergene presente non va indicato anche come traccia',
            { allergeni: doppie },
          );
        const costo = b.costoAcquisto === undefined ? prima.costoAcquisto : b.costoAcquisto;
        const unita = b.costoUnita === undefined ? prima.costoUnita : b.costoUnita;
        if ((costo === null) !== (unita === null))
          throw new ErroreApi(
            422,
            'COSTO_INCOMPLETO',
            'Il costo d’acquisto va indicato con la sua unità',
          );
        const campi: Partial<CampiMateriaPrimaScheda> = Object.fromEntries(
          CAMPI.flatMap((k) => (b[k] === undefined ? [] : [[k, b[k]]])),
        );
        if (campi.allergeni)
          campi.allergeni = ordinaAllergeni(campi.allergeni as CodiceAllergene[]);
        if (campi.tracce) campi.tracce = ordinaAllergeni(campi.tracce as CodiceAllergene[]);
        const riga = await salvaSchedaMateria(tx, ctx.tenantId, m.id, {
          ...campi,
          aggiornatoDa: ctx.userId,
        });
        const dopo = schedaPubblica(m, riga);
        await audit(tx, contestoAudit(ctx), {
          azione: vecchia ? 'modifica' : 'crea',
          entitaTipo: 'materia_prima_scheda',
          entitaId: riga.id,
          prima: vecchia ? senzaDerivati(prima) : undefined,
          dopo: senzaDerivati(dopo),
        });
        return dopo;
      });
    },
  );
}

/** Nell'audit solo i dati inseriti, non quelli calcolati. */
function senzaDerivati(s: SchedaMateria) {
  return Object.fromEntries(
    Object.entries(s).filter(
      ([k]) => !['mancanze', 'nutrientiMancanti', 'aggiornatoIl'].includes(k),
    ),
  );
}
