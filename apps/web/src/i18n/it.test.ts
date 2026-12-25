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

  caso('ogni sezione di primo livello sta in un solo file di it/ e finisce in it', () => {
    const moduli = import.meta.glob<Record<string, object>>('./it/*.ts', { eager: true });
    const sezioni = Object.values(moduli).flatMap((m) =>
      Object.values(m).flatMap((testi) => Object.keys(testi)),
    );
    expect(new Set(sezioni).size, 'sezione ripetuta in due file').toBe(sezioni.length);
    expect([...sezioni].sort()).toEqual(Object.keys(it).sort());
  });

  caso('nessun testo vuoto', () => {
    for (const [chiave, valore] of testi(it)) expect(valore.trim(), chiave).not.toBe('');
  });

  caso('nessuna dicitura di certificazione o di conformità garantita', () => {
    // F-438: i nomi di legge di SCIA e PEC contengono «certificata» e non promettono nulla.
    const nomiDiLegge =
      /segnalazione certificata di inizio attività|posta elettronica certificata/gi;
    for (const [chiave, valore] of testi(it)) {
      expect(valore.replace(nomiDiLegge, ''), chiave).not.toMatch(/certificat|garantit|garantisc/i);
    }
  });

  caso('F-083: niente "a norma", "conforme alla legge" né firma digitale o qualificata', () => {
    for (const [chiave, valore] of testi(it)) {
      expect(valore, chiave).not.toMatch(
        /\ba norma\b|conformità garantita|conforme alla (legge|normativa)|firma (digitale|qualificata)/i,
      );
    }
  });

  caso('F-083: le pagine legali dichiarano di essere segnaposto da validare con un legale', () => {
    expect(it.legale.segnaposto).toContain('DA VALIDARE CON UN LEGALE');
  });
});
