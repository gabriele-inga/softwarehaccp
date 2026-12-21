/** Risposte finte di F-353. */
import type { Opzioni } from '../api/cambi.js';

const PRO = [
  'notifiche_push',
  'offline_completo',
  'editor_diagrammi',
  'calendario_attivita',
  'audit_interni',
  'report_avanzati',
  'antivirus_upload',
];
const TESTI: Record<string, string> = {
  attivazione_dopo_prova: 'Attivazione al termine della prova',
  sospensione: 'Sospensione dell’account',
  riattivazione: 'Riattivazione dell’account',
  disdetta: 'Disdetta del servizio',
  ripristino: 'Ripristino dopo una disdetta',
  cambio_piano: 'Cambio di piano',
  cambio_funzioni: 'Modifica delle funzioni incluse',
};
const PASSAGGI: [string, string | null, string | null, string][] = [
  ['cambia_stato', 'prova', 'attivo', 'attivazione_dopo_prova'],
  ['cambia_stato', 'prova', 'sospeso', 'sospensione'],
  ['cambia_stato', 'attivo', 'sospeso', 'sospensione'],
  ['cambia_stato', 'sospeso', 'attivo', 'riattivazione'],
  ['cambia_stato', 'prova', 'disdetto', 'disdetta'],
  ['cambia_stato', 'attivo', 'disdetto', 'disdetta'],
  ['cambia_stato', 'sospeso', 'disdetto', 'disdetta'],
  ['cambia_stato', 'disdetto', 'sospeso', 'ripristino'],
  ['cambia_piano', null, null, 'cambio_piano'],
  ['cambia_eccezioni', null, null, 'cambio_funzioni'],
];

export const OPZIONI: Opzioni = {
  // «Correzione» per prima: l'ordine del servizio non è garantito.
  passaggi: PASSAGGI.flatMap(([azione, da, a, causale]) => [
    { azione, da, a, causale: 'correzione', testo: 'Correzione di un errore' },
    { azione, da, a, causale, testo: TESTI[causale] ?? '' },
  ]),
  configPiani: {
    base: { funzioni: [], sedi: 1, storageGb: 5 },
    pro: { funzioni: PRO, sedi: 5, storageGb: 25 },
    enterprise: {
      funzioni: [
        ...PRO,
        'white_label',
        'sso',
        'api_pubblica',
        'accesso_supporto',
        'vista_aggregata_studio',
      ],
      sedi: null,
      storageGb: null,
    },
  },
};
