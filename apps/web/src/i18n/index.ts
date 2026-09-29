import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { it } from './it.js';

export const LINGUA_PREDEFINITA = 'it';

// Risorse incluse nel bundle: inizializzazione sincrona, nessun flash di chiavi grezze.
void i18next.use(initReactI18next).init({
  lng: LINGUA_PREDEFINITA,
  fallbackLng: LINGUA_PREDEFINITA,
  resources: { it },
  defaultNS: 'comune',
  ns: Object.keys(it),
  initAsync: false,
  interpolation: { escapeValue: false }, // React esegue già l'escape
  returnNull: false,
});

export { i18next };
