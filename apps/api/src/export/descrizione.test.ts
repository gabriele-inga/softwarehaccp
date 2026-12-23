/** F-298: riferimento di ogni tipo di esportazione, ricavato dai parametri salvati. */
import { TIPI_EXPORT, type TipoExport } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { riferimentoExport, type LettoreNomi } from './descrizione.js';

const ID = '11111111-2222-4333-8444-555555555555';
const PUNTO = '66666666-7777-4888-8999-000000000000';
const SEDE = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

/** Lettore finto con nomi di esempio. */
const lettore: LettoreNomi = {
  sede: (id) => Promise.resolve(id === SEDE ? 'Sede Centro' : null),
  ricetta: () => Promise.resolve('Torta di mele'),
  menu: () => Promise.resolve('Menu pranzo'),
  modelloDocumento: () => Promise.resolve('Scheda di non conformità'),
  compilazione: () => Promise.resolve('Verbale del 3 marzo'),
  modelloRegistro: () => Promise.resolve('Temperature frigo'),
  punto: () => Promise.resolve('Frigo 1'),
  verifica: () => Promise.resolve('Audit di primavera'),
  verbale: () => Promise.resolve('Visita del 20/12/2026'),
};

/** Lettore che non vede nulla (dati di un'altra azienda o cancellati). */
const nulla = () => Promise.resolve(null);
const cieco: LettoreNomi = {
  sede: nulla,
  ricetta: nulla,
  menu: nulla,
  modelloDocumento: nulla,
  compilazione: nulla,
  modelloRegistro: nulla,
  punto: nulla,
  verifica: nulla,
  verbale: nulla,
};

const PERIODO = { dal: '2026-12-01', al: '2026-12-22' };
const casi: Record<
  TipoExport,
  { sedeId: string | null; parametri: unknown; atteso: string | null; lotto?: string }
> = {
  prova: { sedeId: null, parametri: {}, atteso: null },
  registri: { sedeId: SEDE, parametri: PERIODO, atteso: 'Sede Centro' },
  nc: { sedeId: SEDE, parametri: PERIODO, atteso: 'Sede Centro' },
  pacchetto_ispezione: { sedeId: SEDE, parametri: PERIODO, atteso: 'Sede Centro' },
  piano: { sedeId: SEDE, parametri: { versioneId: ID, numero: 3 }, atteso: 'Sede Centro' },
  contaminazione_crociata: { sedeId: SEDE, parametri: {}, atteso: 'Sede Centro' },
  manuale_autocontrollo: { sedeId: SEDE, parametri: { manualeId: ID }, atteso: 'Sede Centro' },
  completo: { sedeId: null, parametri: {}, atteso: null },
  matrice_allergeni: { sedeId: null, parametri: {}, atteso: null },
  organigramma: { sedeId: null, parametri: { sedi: null }, atteso: null },
  report_confronto: { sedeId: null, parametri: PERIODO, atteso: null },
  etichetta_prodotto: {
    sedeId: null,
    parametri: { ricettaId: ID, lotto: 'L-42', dataProduzione: '2026-12-22' },
    atteso: 'Torta di mele',
    lotto: 'L-42',
  },
  scheda_prodotto: { sedeId: null, parametri: { ricettaId: ID }, atteso: 'Torta di mele' },
  allergeni_menu: {
    sedeId: null,
    parametri: { menuId: ID, formato: 'cartello', versione: 2, stampatoIl: '2026-12-22T10:00Z' },
    atteso: 'Menu pranzo',
  },
  modulo_vuoto: {
    sedeId: null,
    parametri: { modelloId: 'scheda-nc' },
    atteso: 'Scheda di non conformità',
  },
  documento_compilato: {
    sedeId: SEDE,
    parametri: { compilazioneId: ID },
    atteso: 'Verbale del 3 marzo',
  },
  registro_vuoto: {
    sedeId: SEDE,
    parametri: { modelloRegistroId: ID, puntoId: PUNTO, righe: 25 },
    atteso: 'Temperature frigo · Frigo 1',
  },
  verifica_interna: { sedeId: SEDE, parametri: { verificaId: ID }, atteso: 'Audit di primavera' },
  verbale_visita: { sedeId: SEDE, parametri: { verbaleId: ID }, atteso: 'Visita del 20/12/2026' },
};

describe('riferimento delle esportazioni (F-298)', () => {
  it.each(TIPI_EXPORT.map((t) => [t] as const))('%s', async (tipo) => {
    const c = casi[tipo];
    const r = await riferimentoExport({ tipo, sedeId: c.sedeId, parametri: c.parametri }, lettore);
    expect(r).toEqual({ riferimento: c.atteso, lotto: c.lotto ?? null });
  });

  it('scheda di tutti i prodotti e foglio di registro senza punto', async () => {
    expect(
      await riferimentoExport(
        { tipo: 'scheda_prodotto', sedeId: null, parametri: { ricettaId: null } },
        lettore,
      ),
    ).toEqual({ riferimento: null, lotto: null });
    expect(
      await riferimentoExport(
        {
          tipo: 'registro_vuoto',
          sedeId: SEDE,
          parametri: { modelloRegistroId: ID, puntoId: null, righe: 25 },
        },
        lettore,
      ),
    ).toEqual({ riferimento: 'Temperature frigo', lotto: null });
  });

  it('nessun nome di ciò che non si vede; parametri non validi senza errori', async () => {
    for (const tipo of TIPI_EXPORT) {
      const c = casi[tipo];
      const r = await riferimentoExport({ tipo, sedeId: c.sedeId, parametri: c.parametri }, cieco);
      expect(r.riferimento).toBeNull();
      const s = await riferimentoExport({ tipo, sedeId: null, parametri: { a: 1 } }, lettore);
      expect(s.riferimento).toBeNull();
    }
  });
});
