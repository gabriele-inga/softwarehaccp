/**
 * F-224: contenitori dei rifiuti della demo. ESEMPIO – valore dimostrativo: contenitori,
 * depositi e frequenza sono di fantasia; il Reg. CE 852/2004 (all. II, cap. VI) chiede di
 * rimuovere i rifiuti «al più presto» senza fissare una frequenza
 * (docs/ricerche/F-224-rifiuti.md).
 */
import type { ContestoDemo } from './base.js';

export async function seminaRifiuti(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie, locali } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  const crea = (corpo: object) => api.chiama('POST', `${t}/sedi/${sedeId}/rifiuti`, corpo, rossi);
  await crea({
    nome: 'Bidone organico (demo)',
    localeId: locali.get('Cucina'),
    tipoRifiuto: 'Organico',
    deposito: 'Area rifiuti nel cortile (esempio)',
    chiudibile: true,
    // ESEMPIO – valore dimostrativo: una volta al giorno, a fine servizio.
    frequenza: {
      tipo: 'ricorrente',
      periodo: 'giornaliera',
      orari: ['23:00'],
      finestraMinuti: 120,
    },
    valoriEsempio: true,
  });
  await crea({
    nome: 'Contenitore oli esausti (demo)',
    localeId: locali.get('Cucina'),
    tipoRifiuto: 'Oli di frittura esausti',
    deposito: 'Ritiro della ditta autorizzata (esempio)',
    chiudibile: true,
  });
  await crea({
    nome: 'Carta e cartone (demo)',
    localeId: locali.get('Magazzino'),
    tipoRifiuto: 'Imballaggi',
  });
}
