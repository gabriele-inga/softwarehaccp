/**
 * F-233: cultura della sicurezza alimentare della sede demo (ricerca
 * docs/ricerche/F-233-cultura-sicurezza-alimentare.md, "Dati demo"): due comunicazioni al
 * personale (una con presa visione, confermata da Ahmed), una riunione registrata come evidenza,
 * una segnalazione di Ahmed trasformata in NC da Giulia, nessun questionario (resta
 * spento). La checklist di verifica di esempio si crea dalla pagina, senza frequenza. Testi
 * dimostrativi, non indicazioni normative.
 */
import { giornoDemo, type ContestoDemo } from './base.js';

// F-257: giorni nel fuso della demo (Europe/Rome), non in UTC.
const giorno = (n: number) => giornoDemo(n);

export async function seminaCultura(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie, sedeId } = ctx;
  const giulia = cookie.get('giulia@esempio.it') ?? '';
  const ahmed = cookie.get('ahmed@esempio.it') ?? '';
  const base = `${t}/sedi/${sedeId}/cultura`;

  await api.chiama(
    'POST',
    `${base}/evidenze`,
    {
      data: giorno(-20),
      componente: 'comunicazione',
      tipo: 'Riunione o briefing sulla sicurezza alimentare',
      descrizione:
        'Riunione di inizio stagione: ripasso delle regole di igiene in cucina e dei nuovi piatti con allergeni.',
      partecipanti: 'Giulia Verdi, Ahmed, personale di sala',
    },
    giulia,
  );
  const procedura = await api.chiama<{ id: string }>(
    'POST',
    `${base}/comunicazioni`,
    {
      titolo: 'Nuovo dispenser per il lavaggio delle mani',
      testo:
        'In cucina c’è un nuovo dispenser a pedale accanto al lavello: usatelo sempre prima di toccare gli alimenti pronti.',
      presaVisione: true,
    },
    giulia,
  );
  await api.chiama(
    'POST',
    `${base}/comunicazioni`,
    {
      titolo: 'Turni della prossima settimana',
      testo: 'I turni sono appesi in bacheca. Chi ha bisogno di cambi lo dica entro venerdì.',
    },
    giulia,
  );
  await api.chiama(
    'POST',
    `${base}/comunicazioni/${procedura.corpo.id}/presa-visione`,
    undefined,
    ahmed,
  );
  const segnalazione = await api.chiama<{ id: string }>(
    'POST',
    `${base}/segnalazioni`,
    { testo: 'La guarnizione della cella frigo dei latticini non chiude bene.' },
    ahmed,
  );
  await api.chiama(
    'POST',
    `${base}/segnalazioni/${segnalazione.corpo.id}/gestione`,
    { azione: 'nc', titolo: 'Cella frigo latticini: guarnizione da sostituire' },
    giulia,
  );
}
