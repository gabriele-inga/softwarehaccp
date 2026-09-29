import { describe, expect, it as caso } from 'vitest';
import { i18next } from './index.js';
import { it } from './it.js';

function testi(oggetto: object, prefisso = ''): [string, string][] {
  return Object.entries(oggetto).flatMap(([chiave, valore]: [string, unknown]) =>
    typeof valore === 'string'
      ? [[`${prefisso}${chiave}`, valore] as [string, string]]
      : testi(valore as object, `${prefisso}${chiave}.`),
  );
}

describe('testi italiani', () => {
  caso('i18next è inizializzato in italiano in modo sincrono', () => {
    expect(i18next.isInitialized).toBe(true);
    expect(i18next.language).toBe('it');
    expect(i18next.t('nav:registri')).toBe('Registri');
  });

  caso('nessun testo vuoto', () => {
    for (const [chiave, valore] of testi(it)) expect(valore.trim(), chiave).not.toBe('');
  });

  caso('nessuna dicitura di certificazione o di conformità garantita', () => {
    for (const [chiave, valore] of testi(it)) {
      expect(valore, chiave).not.toMatch(/certificat|garantit|garantisc/i);
    }
  });
});
