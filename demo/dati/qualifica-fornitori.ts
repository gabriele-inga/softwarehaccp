/**
 * F-232: qualifica fornitori demo. La consulente (Anna Rossi) attiva la qualifica, carica il
 * modello di esempio (prassi, non obbligo) e ne attiva due criteri, aggiunge un criterio
 * "documento" (scheda tecnica) e valuta i fornitori: la latteria qualificata con la scheda
 * tecnica caricata, la carne con riserva, l'ortofrutta sospesa (al ricevimento compare
 * l'avviso). Soglie e intervalli sono valori dimostrativi, non indicazioni normative.
 */
import { giornoDemo, pdfDemo, type ContestoDemo } from './base.js';

// F-257: giorni nel fuso della demo (Europe/Rome), non in UTC.
const giorno = (n: number) => giornoDemo(n);

export async function seminaQualificaFornitori(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie, fornitori } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  const marco = cookie.get('marco@esempio.it') ?? '';
  const latteria = fornitori.get('Latteria Val di Sole (demo)');
  const carni = fornitori.get('Carni Rossi (demo)');
  const ortofrutta = fornitori.get('Ortofrutta Bianchi (demo)');
  if (!latteria || !carni || !ortofrutta) return;

  // ESEMPIO – valori dimostrativi: riesame proposto dopo 2 NC, rivalutazione annuale.
  await api.chiama(
    'PATCH',
    `${t}/qualifica-fornitori`,
    {
      attiva: true,
      sogliaNcRiesame: 2,
      rivalutazioneIntervallo: { ogni: 12, unita: 'mesi' },
      preavvisoRivalutazioneGiorni: 30,
    },
    rossi,
  );
  await api.chiama('POST', `${t}/qualifica-fornitori/criteri/esempio`, undefined, rossi);
  const { criteri } = (
    await api.chiama<{ criteri: { id: string; nome: string }[] }>(
      'GET',
      `${t}/qualifica-fornitori`,
      undefined,
      rossi,
    )
  ).corpo;
  const attiva = async (nome: string, obbligatorio: boolean) => {
    const c = criteri.find((x) => x.nome === nome);
    if (c)
      await api.chiama(
        'PATCH',
        `${t}/qualifica-fornitori/criteri/${c.id}`,
        { attivo: true, obbligatorio },
        rossi,
      );
    return c?.id ?? null;
  };
  const identificato = await attiva('Fornitore identificato', true);
  const numero = await attiva('Numero di registrazione o riconoscimento verificato', false);

  const categoria = (
    await api.chiama<{ id: string }>(
      'POST',
      `${t}/categorie-documento`,
      { nome: 'Schede tecniche fornitori (demo)' },
      marco,
    )
  ).corpo.id;
  await api.chiama(
    'POST',
    `${t}/qualifica-fornitori/criteri`,
    {
      nome: 'Scheda tecnica del prodotto',
      tipoRisposta: 'documento',
      categoriaDocumentoId: categoria,
      obbligatorio: true,
      fonte: 'Esempio demo',
      ordine: 200,
    },
    rossi,
  );

  // Anagrafica ampliata della latteria e scheda tecnica (archivio documenti, F-055).
  await api.chiama(
    'PATCH',
    `${t}/fornitori/${latteria}`,
    {
      tipo: 'Produttore',
      indirizzo: 'Via dei Prati 3, Malè (TN)',
      numeroRiconoscimento: 'IT 00 000 CE (demo)',
      numeroVerificatoIl: giorno(-20),
      numeroVerificatoDove: 'Elenchi del Ministero della Salute',
      origineAnimale: true,
      trasporto: 'proprio',
      temperaturaControllata: true,
    },
    rossi,
  );
  const fileId = await api.carica(t, marco, {
    nome: 'Scheda tecnica mozzarella (demo).pdf',
    mime: 'application/pdf',
    contenuto: pdfDemo('Scheda tecnica mozzarella - documento dimostrativo'),
    funzionalita: 'documenti',
    sedeId: null,
  });
  await api.chiama(
    'POST',
    `${t}/documenti`,
    {
      titolo: 'Scheda tecnica mozzarella',
      categoriaId: categoria,
      sedeId: null,
      fileId,
      fornitoreId: latteria,
      scadenza: giorno(300),
    },
    marco,
  );

  const valuta = (fornitoreId: string, corpo: object) =>
    api.chiama('POST', `${t}/fornitori/${fornitoreId}/valutazioni`, corpo, rossi);
  const si = (id: string | null) => (id ? [{ criterioId: id, valore: 'si' }] : []);
  await valuta(latteria, {
    stato: 'qualificato',
    motivazione: 'Documentazione completa, numero di riconoscimento verificato.',
    esiti: [...si(identificato), ...si(numero)],
  });
  await valuta(carni, {
    stato: 'qualificato_con_riserva',
    motivazione: 'In attesa della scheda tecnica richiesta al fornitore.',
    esiti: si(identificato),
  });
  await valuta(ortofrutta, {
    stato: 'sospeso',
    motivazione: 'Due consegne con merce danneggiata: sospeso fino a nuovo accordo.',
    esiti: si(identificato),
    prossimaRivalutazioneIl: giorno(20),
  });
}
