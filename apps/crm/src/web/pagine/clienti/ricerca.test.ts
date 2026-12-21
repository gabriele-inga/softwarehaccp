import { describe, expect, it } from 'vitest';
import { schemaCerca } from '../../../server/aziende/filtri.js';
import {
  conOrdine,
  conScelta,
  INDICATORI,
  leggiRicerca,
  ORDINAMENTI,
  ordineAttivo,
  ordineDopoClic,
  PER_PAGINA,
  PIANI,
  quantiFiltri,
  STATI,
  STATI_COMMERCIALI,
  VISTE,
} from './ricerca.js';

const ID = '00000000-0000-4000-8000-0000000000e1';

describe('parametri dell’elenco nell’indirizzo', () => {
  it('tiene i valori ammessi e butta tutto il resto, compreso il testo cercato', () => {
    const buona = {
      vista: 'in_scadenza',
      stato: 'prova',
      piano: 'pro',
      indicatore: 'a_rischio',
      statoCommerciale: 'cliente',
      etichetta: ID,
      ordina: 'nome',
      direzione: 'desc',
      pagina: 3,
    };
    expect(leggiRicerca({ ...buona, cerca: 'Mario Rossi', altro: 1 })).toEqual(buona);
    expect(
      leggiRicerca({
        vista: 'tutte',
        stato: ['prova'],
        piano: '<script>',
        etichetta: 'cliente difficile',
        ordina: 'id; drop',
        direzione: 'asc',
        pagina: '-1',
      }),
    ).toEqual({});
    for (const pagina of [0, 1, 1.5, 100_001, 'x']) expect(leggiRicerca({ pagina })).toEqual({});
  });

  it('ogni valore proposto dalla pagina è accettato dal servizio', () => {
    const casi = [
      ...VISTE.map((vista) => ({ vista })),
      ...STATI.map((stato) => ({ stato })),
      ...PIANI.map((piano) => ({ piano })),
      ...INDICATORI.map((indicatore) => ({ indicatore })),
      ...STATI_COMMERCIALI.map((statoCommerciale) => ({ statoCommerciale })),
      ...ORDINAMENTI.flatMap((ordina) => [
        { ordina, direzione: 'asc' },
        { ordina, direzione: 'desc' },
      ]),
      { etichetta: ID, pagina: 100_000 },
    ];
    for (const caso of casi) {
      const corpo = { pagina: 1, ...leggiRicerca(caso), perPagina: PER_PAGINA };
      expect(corpo).toMatchObject(caso);
      expect(schemaCerca.safeParse(corpo).success, JSON.stringify(caso)).toBe(true);
    }
  });

  it('un filtro nuovo riparte dalla prima pagina e tiene il resto', () => {
    expect(conScelta({ vista: 'in_scadenza', pagina: 4 }, { stato: 'prova' })).toEqual({
      vista: 'in_scadenza',
      stato: 'prova',
    });
    expect(conScelta({ stato: 'prova', piano: 'pro' }, { stato: undefined })).toEqual({
      piano: 'pro',
    });
    expect(
      quantiFiltri(
        leggiRicerca({ stato: 'prova', etichetta: ID, vista: 'in_scadenza', pagina: 2 }),
      ),
    ).toBe(2);
  });
});

describe('ordine', () => {
  it('senza scelta vale quello della vista', () => {
    expect(ordineAttivo({})).toEqual({ campo: 'ultimo_accesso', verso: 'desc' });
    expect(ordineAttivo({ vista: 'in_scadenza' })).toEqual({ campo: 'fine_prova', verso: 'asc' });
    expect(ordineAttivo({ vista: 'da_richiamare' })).toBeUndefined();
    expect(ordineAttivo({ ordina: 'nome' })).toEqual({ campo: 'nome', verso: 'asc' });
  });

  it('l’intestazione comincia dal verso più utile e poi lo inverte', () => {
    const primo = ordineDopoClic('iscrizione', undefined);
    expect(primo).toEqual({ campo: 'iscrizione', verso: 'desc' });
    expect(ordineDopoClic('iscrizione', primo)).toEqual({ campo: 'iscrizione', verso: 'asc' });
    expect(ordineDopoClic('indicatore', primo)).toEqual({ campo: 'indicatore', verso: 'asc' });
  });

  it('nell’indirizzo non va l’ordine di partenza', () => {
    expect(
      conOrdine({ ordina: 'nome', pagina: 2 }, { campo: 'ultimo_accesso', verso: 'desc' }),
    ).toEqual({});
    expect(conOrdine({ vista: 'da_richiamare', ordina: 'nome' }, undefined)).toEqual({
      vista: 'da_richiamare',
    });
    expect(conOrdine({}, { campo: 'ultimo_accesso', verso: 'asc' })).toEqual({
      ordina: 'ultimo_accesso',
      direzione: 'asc',
    });
  });
});
