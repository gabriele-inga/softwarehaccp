/**
 * F-221: strumenti di misura della sede con tarature e verifiche. Tolleranze, intervalli e
 * preavvisi sono valori dimostrativi scelti per mostrare gli stati (non indicazioni normative):
 * una sonda con la taratura in scadenza e il rapporto allegato, un termometro fuori
 * tolleranza con la sua NC, una bilancia senza verifiche programmate. Una registrazione del
 * "Frigo carni" indica la sonda usata.
 */
import { randomUUID } from 'node:crypto';
import { pdfDemo, type ContestoDemo } from './base.js';

const giorno = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

export async function seminaStrumenti(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie } = ctx;
  const marco = cookie.get('marco@esempio.it') ?? '';
  const base = `${t}/sedi/${sedeId}`;
  const attrezzature = (
    await api.chiama<{ attrezzature: { id: string; nome: string }[] }>(
      'GET',
      `${base}/attrezzature`,
      undefined,
      marco,
    )
  ).corpo.attrezzature;
  const attrezzatura = (nome: string) => attrezzature.find((a) => a.nome === nome)?.id ?? null;
  const crea = async (dati: object) =>
    (await api.chiama<{ id: string }>('POST', `${base}/strumenti`, dati, marco)).corpo.id;

  // ESEMPIO – valore dimostrativo: tolleranza ±0,5 °C, taratura annuale, preavviso 60 giorni.
  const sonda = await crea({
    nome: 'Sonda a infissione 1',
    tipo: 'sonda',
    attrezzaturaId: attrezzatura('Frigo carni'),
    codice: 'SN-0001',
    marcaModello: 'Sonda digitale (demo)',
    unitaMisura: '°C',
    tolleranza: 0.5,
    intervallo: { ogni: 12, unita: 'mesi' },
    preavvisoGiorni: 60,
  });
  const certificato = await api.carica(t, marco, {
    nome: 'Rapporto di taratura - Sonda a infissione 1.pdf',
    mime: 'application/pdf',
    contenuto: pdfDemo('Rapporto di taratura - documento dimostrativo'),
    funzionalita: 'manutenzioni',
    sedeId,
  });
  // Taratura di circa 11 mesi fa: la prossima cade tra poco più di un mese ("in scadenza").
  await api.chiama(
    'POST',
    `${base}/strumenti/${sonda}/verifiche`,
    {
      tipo: 'taratura',
      eseguitaIl: giorno(-325),
      eseguitaDaTesto: 'Laboratorio Metrologia Esempio Srl',
      valoreRiferimento: 0,
      valoreLetto: 0.2,
      certificati: [certificato],
    },
    marco,
  );

  // ESEMPIO – valore dimostrativo: tolleranza ±1 °C, verifica interna semestrale.
  const termometro = await crea({
    nome: 'Termometro frigo latticini',
    tipo: 'termometro',
    attrezzaturaId: attrezzatura('Frigo latticini'),
    unitaMisura: '°C',
    tolleranza: 1,
    intervallo: { ogni: 6, unita: 'mesi' },
  });
  await api.chiama(
    'POST',
    `${base}/strumenti/${termometro}/verifiche`,
    {
      tipo: 'verifica',
      eseguitaIl: giorno(-3),
      eseguitaDaTesto: 'Giulia (confronto con la sonda tarata)',
      valoreRiferimento: 3,
      valoreLetto: 4.8,
      note: 'Il termometro segna quasi 2 °C in più della sonda di riferimento',
      apriNc: true,
    },
    marco,
  );

  // Nessuna tolleranza né scadenza configurate: "nessuna verifica programmata".
  await crea({ nome: 'Bilancia cucina', tipo: 'bilancia', unitaMisura: 'g' });

  // Una misura di ieri del "Frigo carni" fatta con la sonda (fuori dalle finestre di oggi, così
  // i controlli da fare restano quelli dello storico F-049).
  const punti = (
    await api.chiama<{ punti: { id: string; nome: string }[] }>(
      'GET',
      `${base}/punti-controllo`,
      undefined,
      marco,
    )
  ).corpo.punti;
  const frigo = punti.find((p) => p.nome === 'Frigo carni');
  if (frigo) {
    await api.chiama(
      'POST',
      `${base}/registrazioni`,
      {
        id: randomUUID(),
        puntoId: frigo.id,
        eseguitaIl: new Date(Date.now() - 26 * 3_600_000).toISOString(),
        valori: { temperatura: 3.1 },
        strumentoId: sonda,
      },
      marco,
    );
  }
}
