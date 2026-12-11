/**
 * F-222: piano di campionamento della sede demo, con ogni voce collegata a un pericolo del piano
 * HACCP. Criteri, frequenze e preavvisi sono valori dimostrativi scelti per mostrare gli stati
 * (non indicazioni normative né del consulente): un tampone sul banco con esito soddisfacente e
 * referto allegato, un prodotto con un esito non soddisfacente e la sua NC, l'acqua di rete
 * senza campionamenti programmati.
 */
import { pdfDemo, type ContestoDemo } from './base.js';

const giorno = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

export async function seminaAnalisi(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie } = ctx;
  const marco = cookie.get('marco@esempio.it') ?? '';
  const giulia = cookie.get('giulia@esempio.it') ?? '';
  const base = `${t}/sedi/${sedeId}/analisi`;
  const pericoli = (
    await api.chiama<{ pericoli: { id: string; categoria: string }[] }>(
      'GET',
      `${base}/pericoli`,
      undefined,
      marco,
    )
  ).corpo.pericoli;
  const biologici = pericoli.filter((p) => p.categoria === 'biologico');
  const pericolo = (n: number) => (biologici[n] ?? biologici[0] ?? pericoli[0])?.id;
  if (!pericolo(0)) return;
  const crea = async (dati: object) =>
    (await api.chiama<{ id: string; parametri: { id: string }[] }>('POST', base, dati, marco))
      .corpo;

  // ESEMPIO – valore dimostrativo: tampone trimestrale con avviso 15 giorni prima; criteri da
  // definire dal consulente HACCP con il laboratorio.
  const tampone = await crea({
    nome: 'Tampone piano di lavoro gastronomia',
    matrice: 'superficie',
    oggetto: 'Banco di preparazione in cucina',
    pericoloId: pericolo(0),
    motivazione: 'Verifica dell’efficacia di pulizia e sanificazione (esempio)',
    laboratorio: 'Laboratorio Analisi Esempio Srl',
    parametri: [
      {
        nome: 'Listeria monocytogenes',
        criterio: { tipo: 'assenza', quantita: 'sulla superficie campionata' },
      },
      {
        nome: 'Carica batterica totale',
        criterio: { tipo: 'limite', limite: 100, unita: 'ufc/cm²' },
      },
    ],
    intervallo: { ogni: 3, unita: 'mesi' },
    preavvisoGiorni: 15,
  });
  const referto = await api.carica(t, marco, {
    nome: 'Referto R-2026-118 - tampone banco.pdf',
    mime: 'application/pdf',
    contenuto: pdfDemo('Referto di laboratorio - documento dimostrativo'),
    funzionalita: 'registri',
    sedeId,
  });
  const [listeria, carica] = tampone.parametri.map((p) => p.id);
  await api.chiama(
    'POST',
    `${base}/${tampone.id}/esiti`,
    {
      campionatoIl: giorno(-40),
      laboratorio: 'Laboratorio Analisi Esempio Srl',
      numeroReferto: 'R-2026-118',
      refertoIl: giorno(-35),
      referti: [referto],
      risultati: [
        { parametroId: listeria, rilevato: false, testo: 'Non rilevata' },
        { parametroId: carica, valore: 10, minoreDi: true, testo: '< 10 ufc/cm²' },
      ],
    },
    giulia,
  );

  // ESEMPIO – valore dimostrativo: criteri del Reg. (CE) 2073/2005 usati solo come esempio
  // (fonte: docs/ricerche/F-222-analisi-laboratorio.md), da confermare con il consulente.
  const prodotto = await crea({
    nome: 'Carne macinata preparata in sede',
    matrice: 'alimento',
    oggetto: 'Macinato per ragù',
    pericoloId: pericolo(1),
    laboratorio: 'Laboratorio Analisi Esempio Srl',
    parametri: [
      {
        nome: 'Escherichia coli',
        criterio: { tipo: 'limite', limite: 50, limiteMassimo: 500, unita: 'ufc/g' },
        fonte: 'ESEMPIO – Reg. (CE) 2073/2005, all. I, cap. 2, 2.1.6',
      },
      {
        nome: 'Salmonella',
        criterio: { tipo: 'assenza', quantita: 'in 25 g' },
        fonte: 'ESEMPIO – Reg. (CE) 2073/2005, all. I, cap. 1, 1.4',
      },
    ],
    intervallo: { ogni: 6, unita: 'mesi' },
    preavvisoGiorni: 30,
  });
  const [ecoli, salmonella] = prodotto.parametri.map((p) => p.id);
  await api.chiama(
    'POST',
    `${base}/${prodotto.id}/esiti`,
    {
      campionatoIl: giorno(-12),
      laboratorio: 'Laboratorio Analisi Esempio Srl',
      numeroReferto: 'R-2026-131',
      refertoIl: giorno(-8),
      risultati: [
        { parametroId: ecoli, valore: 820 },
        { parametroId: salmonella, rilevato: false, testo: 'Non rilevata in 25 g' },
      ],
      note: 'Esempio dimostrativo di esito non soddisfacente.',
      apriNc: true,
    },
    giulia,
  );

  // Acqua di rete: voce senza frequenza (non programmata), da completare.
  await crea({
    nome: 'Acqua di rete',
    matrice: 'acqua',
    oggetto: 'Rubinetto lavello cucina',
    pericoloId: pericolo(0),
    motivazione: 'Da valutare con il consulente in base alla fonte di approvvigionamento',
    parametri: [{ nome: 'Escherichia coli' }, { nome: 'Enterococchi' }],
  });
}
