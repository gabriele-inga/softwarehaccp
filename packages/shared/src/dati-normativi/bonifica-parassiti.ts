/**
 * Trattamenti che uccidono i parassiti nei prodotti della pesca (pesci pinnati e molluschi
 * cefalopodi crudi o praticamente crudi, marinati o salati): Reg. (CE) n. 853/2004, All. III,
 * sez. VIII, cap. III, parte D (testo consolidato 28.10.2021). Valori di legge per i parassiti
 * diversi dai trematodi, mostrati come riferimento: non sono limiti precaricati dei punti di
 * controllo, che restano dell'azienda (Q-026).
 * Fonte: docs/ricerche/F-144-etichette-abbattimento.md
 */

export const FONTE_BONIFICA = 'Reg. (CE) n. 853/2004, All. III, sez. VIII, cap. III, parte D';

export interface TrattamentoParassiti {
  codice: 'congelamento_20' | 'congelamento_35' | 'cottura_60';
  /** Punto della parte D. */
  punto: string;
  /** Temperatura in °C: in ogni parte della massa (congelamento) o al centro (cottura). */
  temperaturaC: number;
  /** Durata minima in minuti. */
  durataMinuti: number;
}

export const TRATTAMENTI_PARASSITI: readonly TrattamentoParassiti[] = [
  { codice: 'congelamento_20', punto: '2, lettera a)', temperaturaC: -20, durataMinuti: 24 * 60 },
  { codice: 'congelamento_35', punto: '2, lettera b)', temperaturaC: -35, durataMinuti: 15 * 60 },
  // Esenzione dal congelamento: riscaldamento prima del consumo.
  { codice: 'cottura_60', punto: '3, lettera a)', temperaturaC: 60, durataMinuti: 1 },
];
