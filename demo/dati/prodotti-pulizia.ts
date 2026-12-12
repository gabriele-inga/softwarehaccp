/**
 * F-225: prodotti di pulizia e sanificazione della demo, collegati a due voci del piano pulizie
 * (create in `haccp.ts`). ESEMPIO – valore dimostrativo: nomi, dosaggi, tempi di contatto e
 * verifiche sono di fantasia; nella realtà si copiano dalla scheda tecnica del prodotto.
 */
import type { ContestoDemo } from './base.js';

interface Voce {
  id: string;
  superficie: string;
}

export async function seminaProdottiPulizia(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  const crea = async (corpo: object) =>
    (await api.chiama<{ id: string }>('POST', `${t}/prodotti-pulizia`, corpo, rossi)).corpo.id;
  const sgrassatore = await crea({
    nome: 'Sgrassatore (demo)',
    tipo: 'detergente',
    dosaggio: '20 ml per litro d’acqua (esempio)',
    tempoContattoMinuti: 5,
    risciacquo: true,
  });
  const sanificante = await crea({
    nome: 'Sanificante (demo)',
    tipo: 'sanificante',
    dosaggio: 'Pronto all’uso (esempio)',
    tempoContattoMinuti: 10,
    risciacquo: true,
  });
  await crea({ nome: 'Detergente pavimenti (demo)', tipo: 'detergente' });

  const { voci } = (
    await api.chiama<{ voci: Voce[] }>('GET', `${t}/sedi/${sedeId}/piano-pulizie`, undefined, rossi)
  ).corpo;
  const collega = async (superficie: string, prodottoId: string) => {
    const v = voci.find((x) => x.superficie === superficie);
    if (!v) return;
    await api.chiama(
      'PATCH',
      `${t}/sedi/${sedeId}/piano-pulizie/${v.id}`,
      { prodottoId, prodotto: null, verifica: 'Controllo visivo (esempio)' },
      rossi,
    );
  };
  await collega('Piani di lavoro', sgrassatore);
  await collega('Taglieri', sanificante);

  // F-323: il sanificante sulla coppia «Farina» della matrice della contaminazione crociata.
  const marco = cookie.get('marco@esempio.it') ?? '';
  const url = `${t}/sedi/${sedeId}/contaminazioni`;
  const { righe } = (
    await api.chiama<{ righe: { id: string; sorgente: string }[] }>('GET', url, undefined, marco)
  ).corpo;
  const farina = righe.find((r) => r.sorgente === 'Farina');
  if (farina)
    await api.chiama('PATCH', `${url}/${farina.id}`, { prodottoPuliziaId: sanificante }, marco);
}
