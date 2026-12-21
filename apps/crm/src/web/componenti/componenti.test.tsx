// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ErroreApi } from '../api/errori.js';
import { it as testi } from '../i18n/it.js';
import { calcolaScadenza } from '../sessione/scadenza.js';
import '../test/aiuti.js';
import { applicaTema, temaEffettivo } from '../tema.js';
import { fraseErrore } from './AvvisoErrore.js';
import { tracciatoQr } from './CodiceQr.js';
import { erroreLunghezzaPassword, MisuraPassword } from './MisuraPassword.js';
import { dataOra, oraTra } from './ora.js';

describe('misura della password', () => {
  it('quindici tacche, piene quanti sono i caratteri, e la frase su quanti ne mancano', () => {
    const { rerender } = render(<MisuraPassword password={'a'.repeat(4)} />);
    const tacche = () => screen.getByTestId('misura-password').children;
    expect(tacche()).toHaveLength(15);
    expect([...tacche()].filter((t) => t.hasAttribute('data-piena'))).toHaveLength(4);
    expect(screen.getByText(testi.misuraPassword.mancano(4, 11))).toBeTruthy();
    rerender(<MisuraPassword password={'a'.repeat(1)} />);
    expect(screen.getByText('1 carattere su 15: ne mancano 14.')).toBeTruthy();
    rerender(<MisuraPassword password={'a'.repeat(14)} />);
    expect(screen.getByText('14 caratteri su 15: ne manca 1.')).toBeTruthy();
    rerender(<MisuraPassword password={'a'.repeat(40)} />);
    expect([...tacche()].filter((t) => t.hasAttribute('data-piena'))).toHaveLength(15);
    expect(screen.getByText(/40 caratteri: la lunghezza va bene\./)).toBeTruthy();
  });

  it('un’emoji vale un carattere, come per il servizio (P-006)', () => {
    const password = `${'a'.repeat(13)}🍕`;
    render(<MisuraPassword password={password} />);
    expect(screen.getByText('14 caratteri su 15: ne manca 1.')).toBeTruthy();
    expect(erroreLunghezzaPassword(password)).toBe(testi.campi.passwordCorta(1));
    expect(erroreLunghezzaPassword(`${password}b`)).toBeUndefined();
    expect(erroreLunghezzaPassword('🍕'.repeat(128))).toBeUndefined();
  });

  it('da 15 a 128 caratteri', () => {
    expect(erroreLunghezzaPassword('a'.repeat(14))).toBe(testi.campi.passwordCorta(1));
    expect(erroreLunghezzaPassword('a'.repeat(15))).toBeUndefined();
    expect(erroreLunghezzaPassword('una frase con spazi e accenti è ok')).toBeUndefined();
    expect(erroreLunghezzaPassword('a'.repeat(128))).toBeUndefined();
    expect(erroreLunghezzaPassword('a'.repeat(129))).toBe(testi.campi.passwordLunga);
  });
});

describe('QR', () => {
  it('unisce i moduli scuri di ogni riga in rettangoli', () => {
    expect(
      tracciatoQr([
        [true, true, false, true],
        [false, false, false, false],
        [false, true, true, true],
      ]),
    ).toBe('M0 0h2v1h-2zM3 0h1v1h-1zM1 2h3v1h-3z');
  });
});

describe('scadenza della sessione', () => {
  const scadenze = { inattivitaTraSecondi: 600, assolutaTraSecondi: 3600 };
  it('vince la più vicina, contata da quando è arrivata la risposta', () => {
    expect(calcolaScadenza(scadenze, 1_000_000, 1_000_000)).toEqual({
      resta: 600,
      motivo: 'inattivita',
    });
    expect(calcolaScadenza(scadenze, 1_000_000, 1_000_000 + 590_000)).toEqual({
      resta: 10,
      motivo: 'inattivita',
    });
    expect(calcolaScadenza(scadenze, 1_000_000, 1_000_000 + 900_000).resta).toBe(0);
  });
  it('a parità, o se è più vicina, conta quella delle 12 ore', () => {
    expect(
      calcolaScadenza({ inattivitaTraSecondi: 1800, assolutaTraSecondi: 60 }, 0, 0).motivo,
    ).toBe('assoluta');
    expect(calcolaScadenza({ inattivitaTraSecondi: 60, assolutaTraSecondi: 60 }, 0, 0).motivo).toBe(
      'assoluta',
    );
  });
});

describe('ore e frasi d’errore', () => {
  it('l’ora di sblocco è quella di Roma, arrotondata al minuto dopo', () => {
    const adesso = new Date('2026-12-20T09:32:10.000Z');
    expect(oraTra(900, adesso)).toBe('10:48');
    expect(oraTra(0, new Date('2026-07-01T09:32:00.000Z'))).toBe('11:32');
    expect(dataOra('2026-12-20T08:48:00.000Z')).toBe('20/12/2026, 09:48');
  });

  it('le frasi vengono solo da it.ts, scelte da stato e codice', () => {
    const adesso = new Date('2026-12-20T09:32:10.000Z');
    expect(fraseErrore(new ErroreApi(0, 'RETE'))).toBe(testi.errori.rete);
    expect(fraseErrore(new ErroreApi(503, 'SCONOSCIUTO'))).toBe(testi.errori.servizio);
    expect(fraseErrore(new ErroreApi(403, 'CONFERMA_ERRATA'))).toBe(testi.errori.confermaErrata);
    expect(fraseErrore(new ErroreApi(400, 'QUALCOSA_DI_NUOVO'))).toBe(testi.errori.generico);
    expect(fraseErrore(new ErroreApi(503, 'OCCUPATO', 2))).toBe(testi.errori.occupato);
    expect(fraseErrore(new ErroreApi(400, 'HOST_NON_AMMESSO'))).toBe(
      testi.errori.richiestaNonAmmessa,
    );
    expect(fraseErrore(new ErroreApi(403, 'RICHIESTA_NON_AMMESSA'))).toBe(
      testi.errori.richiestaNonAmmessa,
    );
    expect(fraseErrore(new ErroreApi(400, 'PASSWORD_NON_ACCETTATA'))).toBe(
      testi.errori.passwordNonAccettata,
    );
    expect(fraseErrore(new ErroreApi(400, 'VALIDAZIONE'))).toBe(testi.errori.datiNonValidi);
    expect(fraseErrore(new ErroreApi(429, 'TROPPI_TENTATIVI', 900), adesso)).toBe(
      testi.errori.bloccatoFinoAlle('10:48'),
    );
    expect(fraseErrore(new ErroreApi(429, 'TROPPI_TENTATIVI'))).toBe(testi.errori.bloccato);
    expect(fraseErrore(new Error('altro'))).toBe(testi.errori.generico);
  });
});

describe('tema', () => {
  it('«come il sistema» segue il sistema; le scelte esplicite no', () => {
    expect(temaEffettivo('sistema', true)).toBe('scuro');
    expect(temaEffettivo('sistema', false)).toBe('chiaro');
    expect(temaEffettivo('chiaro', true)).toBe('chiaro');
    expect(applicaTema('scuro')).toBe('scuro');
    expect(document.documentElement.getAttribute('data-tema')).toBe('scuro');
    applicaTema('chiaro');
  });
});
