/** Etichetta di prodotto: dati comuni (F-335, F-337) su PostgreSQL reale. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;
const A = randomUUID();
const U = randomUUID();

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'A')`;
  await admin`insert into utente (id, email) values (${U}, ${`${U}@esempio.test`})`;
});
afterAll(async () => {
  await admin.end({ timeout: 5 });
});

/** Un'etichetta nuova con le sole colonne indicate, oltre a quelle necessarie. */
async function crea(colonne: Record<string, unknown>) {
  const ricetta = randomUUID();
  await admin`insert into ricetta (id, tenant_id, nome) values (${ricetta}, ${A}, ${ricetta})`;
  const riga = { tenant_id: A, ricetta_id: ricetta, aggiornato_da: U, ...colonne };
  const [creata] = await admin`insert into etichetta_prodotto ${admin(riga)} returning *`;
  return creata;
}

describe('etichetta di prodotto: dati comuni', () => {
  it('senza i dati nuovi resta com’era: per 100 g e nessuna dichiarazione presunta', async () => {
    expect(await crea({})).toMatchObject({
      stabilimento: null,
      stabilimento_omesso: false,
      marchio_paese: null,
      marchio_numero: null,
      nutrizione_per: '100g',
      densita_g_ml: null,
      importatore_uk: null,
      paese_produzione: null,
      origine_ingredienti: null,
      contaminazioni: null,
    });
  });

  it('marchio di identificazione: paese e numero insieme, paese in due lettere maiuscole', async () => {
    await expect(crea({ marchio_paese: 'IT', marchio_numero: 'X 0000' })).resolves.toBeDefined();
    for (const marchio of [
      { marchio_paese: 'IT' },
      { marchio_numero: 'X 0000' },
      { marchio_paese: 'it', marchio_numero: 'X 0000' },
      { marchio_paese: 'ITA', marchio_numero: 'X 0000' },
    ])
      await expect(crea(marchio)).rejects.toThrow(/etichetta_prodotto_marchio/);
  });

  it('valori per 100 g o 100 ml, densità solo positiva; paese di produzione in due lettere', async () => {
    // ESEMPIO – valore dimostrativo: densità usata solo per la prova.
    await expect(crea({ nutrizione_per: '100ml', densita_g_ml: 1.03 })).resolves.toBeDefined();
    await expect(crea({ nutrizione_per: 'porzione' })).rejects.toThrow(
      /etichetta_prodotto_nutrizione_per/,
    );
    await expect(crea({ densita_g_ml: 0 })).rejects.toThrow(/etichetta_prodotto_nutrizione_per/);
    await expect(crea({ paese_produzione: 'Italia' })).rejects.toThrow(
      /etichetta_prodotto_paese_produzione/,
    );
  });

  it('contaminazioni: «nessuna» è diverso da «non ancora valutate»', async () => {
    expect(await crea({ contaminazioni: [] })).toMatchObject({ contaminazioni: [] });
  });
});
