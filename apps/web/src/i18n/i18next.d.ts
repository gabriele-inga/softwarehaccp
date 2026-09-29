import 'i18next';
import type { it } from './it.js';

// Chiavi di traduzione tipizzate: `t('nav:registri')` è verificato da tsc.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'comune';
    resources: typeof it;
  }
}
