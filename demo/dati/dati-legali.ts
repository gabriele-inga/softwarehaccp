/**
 * F-171: titolare, sede legale, REA, PEC e visura della "Trattoria da Esempio"; SCIA della sede
 * con la ricevuta. Tutti dati fittizi di pura dimostrazione (codice fiscale formalmente valido
 * ma inventato, numeri e protocolli di fantasia). Li inserisce la consulente Anna Rossi.
 */
import { pdfDemo, type ContestoDemo } from './base.js';

export async function seminaDatiLegali(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  await api.chiama(
    'PATCH',
    `${t}/azienda/dati-legali`,
    {
      titolareNome: 'Marco',
      titolareCognome: 'Bianchi',
      titolareCodiceFiscale: 'BNCMRC80A01H501C',
      titolareQualifica: 'Legale rappresentante',
      titolareEmail: 'marco@esempio.it',
      sedeLegaleIndirizzo: 'Via Roma 1',
      sedeLegaleComune: 'Roma',
      sedeLegaleProvincia: 'RM',
      sedeLegaleCap: '00100',
      numeroRea: 'RM-0000000 (demo)',
      cameraCommercio: 'Roma (demo)',
      pec: 'trattoria@pec.esempio.it',
    },
    rossi,
  );
  const visura = await api.carica(t, rossi, {
    nome: 'Visura camerale - Trattoria da Esempio.pdf',
    mime: 'application/pdf',
    contenuto: pdfDemo('Visura camerale - documento dimostrativo'),
    funzionalita: 'documenti',
    sedeId: null,
  });
  await api.chiama(
    'POST',
    `${t}/azienda/dati-legali/visura`,
    { fileId: visura, dataDocumento: '2026-11-03' },
    rossi,
  );
  await api.chiama(
    'PATCH',
    `${t}/sedi/${sedeId}/scia`,
    {
      numeroProtocollo: 'SUAP-DEMO-0042',
      dataPresentazione: '2025-03-15',
      comuneSuap: 'SUAP del Comune di Roma (demo)',
      attivitaDichiarate: 'Ristorazione con somministrazione di alimenti e bevande',
    },
    rossi,
  );
  const ricevuta = await api.carica(t, rossi, {
    nome: 'Ricevuta SCIA - Via Roma 1.pdf',
    mime: 'application/pdf',
    contenuto: pdfDemo('Ricevuta SCIA - documento dimostrativo'),
    funzionalita: 'documenti',
    sedeId,
  });
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/scia/ricevuta`,
    { fileId: ricevuta, dataDocumento: '2025-03-16' },
    rossi,
  );
}
