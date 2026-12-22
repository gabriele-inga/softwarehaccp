/** Righe dei lotti consumati nei moduli di produzione (F-204, F-273): valori e conversioni. */
import { numeroOppureNull, type ConsumoLotto, type DettaglioRicetta } from '@haccp/shared';

/**
 * Quantità scritta all'italiana (F-400): `null` se vuota, `NaN` se non valida o negativa, così una
 * riga con «-3» o «1e3» risulta incompleta invece di diventare 3 o 13.
 */
export const numero = (v: string) => numeroOppureNull(v, { negativi: false });

/** Riga di consumo: `l:<id>` lotto ricevuto, `p:<id>` lotto di produzione. */
export interface RigaConsumo {
  scelta: string;
  quantita: string;
  /** Dalla composizione della ricetta: limita le scelte all'ingrediente. */
  materiaPrimaId?: string | undefined;
  sottoRicettaId?: string | undefined;
  nome?: string | undefined;
}

export const rigaVuota = (): RigaConsumo => ({ scelta: '', quantita: '' });

/** Una riga per ingrediente della ricetta; una sola riga libera se non c'è una composizione. */
export const righeDaComposizione = (
  composizione: DettaglioRicetta['composizione'],
): RigaConsumo[] =>
  composizione.length === 0
    ? [rigaVuota()]
    : composizione.map((c) => ({
        ...rigaVuota(),
        materiaPrimaId: c.materiaPrimaId ?? undefined,
        sottoRicettaId: c.sottoRicettaId ?? undefined,
        nome: c.nome,
      }));

const completa = (r: RigaConsumo) => Boolean(r.scelta && numero(r.quantita));

/** Collaudo M-08: quantità senza lotto, o lotto senza quantità: non si ignora in silenzio. */
export const righeAMeta = (righe: readonly RigaConsumo[]) =>
  righe.some((r) => Boolean(r.scelta) !== Boolean(numero(r.quantita)));

export const nessunaRiga = (righe: readonly RigaConsumo[]) => !righe.some(completa);

export const consumiDaRighe = (righe: readonly RigaConsumo[]): ConsumoLotto[] =>
  righe.filter(completa).map((r) => {
    const quantita = numero(r.quantita) ?? 0;
    const id = r.scelta.slice(2);
    return r.scelta.startsWith('l:')
      ? { lottoId: id, quantita }
      : { lottoProduzioneId: id, quantita };
  });
