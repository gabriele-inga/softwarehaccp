/**
 * F-346: a quale modulo del programma appartiene un'operazione (docs/12-crm.md §2.3). Si ricava
 * solo da `entita_tipo`. Un tipo non previsto finisce in `altro` e non si perde mai: la somma dei
 * moduli è sempre il totale. `moduli.test.ts` avvisa quando nel codice compare un tipo nuovo.
 */
export const MODULI_CRM = [
  'registri',
  'non_conformita',
  'documenti',
  'piano_haccp',
  'tracciabilita',
  'etichette',
  'fornitori',
  'formazione',
  'manutenzioni',
  'pulizie',
  'configurazione',
  'utenti',
  'esportazioni',
  'altro',
] as const;
export type ModuloCrm = (typeof MODULI_CRM)[number];

/** Tipi di entità scritti dal programma nell'audit log, per modulo. */
export const TIPI_PER_MODULO_CRM: Record<Exclude<ModuloCrm, 'altro'>, readonly string[]> = {
  registri: [
    'checklist_verifica',
    'controllo_atteso',
    'esito_analisi',
    'modello_registro',
    'registrazione',
    'verifica_interna',
    'voce_campionamento',
  ],
  non_conformita: ['gravita_nc', 'non_conformita'],
  documenti: [
    'adempimento_regionale',
    'categoria_documento',
    'compilazione_documento',
    'documento',
    'documento_testo',
    'documento_versione',
    'emergenza',
    'emergenza_tipo',
    'manuale_autocontrollo',
    'modello_documento',
    'planimetria_locale',
    'scia_sede',
  ],
  piano_haccp: [
    'contaminazione_crociata',
    'fase_processo',
    'manuale_haccp',
    'matrice_rischio',
    'pericolo',
    'piano',
    'piano_sezione',
    'piano_versione',
    'procedura',
    'proposta_piano',
    'punto_controllo',
    'punto_critico',
    'riesame_piano',
    'riferimento_normativo',
  ],
  tracciabilita: [
    'avviso_richiamo',
    'avviso_richiamo_stampa',
    'cliente',
    'codice_prodotto',
    'ddt',
    'food_cost_prodotto',
    'formato_codice_lotto',
    'lotto',
    'lotto_produzione',
    'preparazione',
    'ricetta',
    'richiamo',
    'scheda_prodotto',
    'spedizione',
  ],
  etichette: [
    'durata_interna',
    'etichetta_interna',
    'etichetta_prodotto',
    'formato_stampa_etichetta',
    'giacenza_etichettata',
    'impostazioni_etichetta_interna',
    'impostazioni_giacenze',
    'layout_etichetta',
    'menu_allergeni',
    'stampa_etichetta_prodotto',
    'traduzione_etichetta',
  ],
  fornitori: [
    'codice_materia_prima',
    'criterio_qualifica',
    'fornitore',
    'fornitore_rivalutazione',
    'materia_prima',
    'materia_prima_scheda',
    'qualifica_fornitori_config',
    'scorta_minima_materia',
  ],
  formazione: [
    'addetto',
    'attestato_formazione',
    'comunicazione_personale',
    'cultura_impostazioni',
    'evidenza_cultura',
    'idoneita_manipolazione',
    'impostazioni_igiene_personale',
    'presa_visione_comunicazione',
    'segnalazione_personale',
  ],
  manutenzioni: [
    'attrezzatura',
    'manutenzione_intervento',
    'manutenzione_piano',
    'strumento_misura',
    'verifica_strumento',
  ],
  pulizie: ['contenitore_rifiuti', 'prodotto_pulizia', 'voce_piano_pulizie'],
  configurazione: [
    'azienda',
    'conservazione_dati',
    'dati_legali_azienda',
    'dispositivo',
    'file',
    'locale',
    'profilo_regionale',
    'regola_notifica',
    'sede',
  ],
  utenti: ['accesso_ispettore', 'invito', 'membership', 'responsabile_haccp', 'utente'],
  esportazioni: ['audit_log', 'export_job', 'report_confronto', 'statistica'],
};

const MODULO_DI = new Map<string, ModuloCrm>(
  Object.entries(TIPI_PER_MODULO_CRM).flatMap(([modulo, tipi]) =>
    tipi.map((t) => [t, modulo as ModuloCrm] as const),
  ),
);

export function moduloCrm(entitaTipo: string): ModuloCrm {
  return MODULO_DI.get(entitaTipo) ?? 'altro';
}
