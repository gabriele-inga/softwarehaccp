import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cifra, decifra } from './cifratura.js';
import {
  codiceTotp,
  daBase32,
  generaCodiciBackup,
  hashCodiceBackup,
  inBase32,
  PERIODO_SECONDI,
  uriOtpauth,
  verificaTotp,
} from './totp.js';

// Vettori di prova di RFC 6238 (appendice B, SHA-1), ridotti a 6 cifre come RFC 4226.
const SEGRETO_RFC = Buffer.from('12345678901234567890');

describe('TOTP', () => {
  it.each([
    [59, '94287082'],
    [1111111109, '07081804'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
  ])('al tempo %i il codice è %s', (secondi, atteso) => {
    const passo = Math.floor(secondi / PERIODO_SECONDI);
    expect(codiceTotp(SEGRETO_RFC, passo, 8)).toBe(atteso);
    expect(codiceTotp(SEGRETO_RFC, passo)).toBe(atteso.slice(2));
  });

  it('accetta il codice corrente e quelli adiacenti, non oltre', () => {
    const adesso = 1_700_000_000_000;
    const passo = Math.floor(adesso / 1000 / PERIODO_SECONDI);
    expect(verificaTotp(SEGRETO_RFC, codiceTotp(SEGRETO_RFC, passo), adesso)).toBe(passo);
    expect(verificaTotp(SEGRETO_RFC, codiceTotp(SEGRETO_RFC, passo - 1), adesso)).toBe(passo - 1);
    expect(verificaTotp(SEGRETO_RFC, codiceTotp(SEGRETO_RFC, passo + 1), adesso)).toBe(passo + 1);
    expect(verificaTotp(SEGRETO_RFC, codiceTotp(SEGRETO_RFC, passo - 2), adesso)).toBeNull();
    expect(verificaTotp(SEGRETO_RFC, '12345', adesso)).toBeNull();
    expect(verificaTotp(SEGRETO_RFC, 'abcdef', adesso)).toBeNull();
  });

  it('base32 andata e ritorno (RFC 4648)', () => {
    expect(inBase32(Buffer.from('foobar'))).toBe('MZXW6YTBOI');
    expect(daBase32('mzxw 6ytb-oi').toString()).toBe('foobar');
    const b = randomBytes(20);
    expect(daBase32(inBase32(b)).equals(b)).toBe(true);
    expect(() => daBase32('1!')).toThrow();
  });

  it('URI otpauth con emittente e parametri standard', () => {
    const uri = new URL(uriOtpauth(Buffer.from('foobar'), 'anna@esempio.it', 'Registri HACCP'));
    expect(uri.protocol).toBe('otpauth:');
    expect(uri.host).toBe('totp');
    expect(decodeURIComponent(uri.pathname)).toBe('/Registri HACCP:anna@esempio.it');
    expect(uri.searchParams.get('secret')).toBe('MZXW6YTBOI');
    expect(uri.searchParams.get('digits')).toBe('6');
  });
});

describe('codici di backup', () => {
  it('10 codici distinti; hash indipendente da maiuscole e trattino', () => {
    const codici = generaCodiciBackup();
    expect(new Set(codici).size).toBe(10);
    for (const c of codici) expect(c).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/);
    const c = codici[0] ?? '';
    expect(hashCodiceBackup(c.toUpperCase().replace('-', ''))).toBe(hashCodiceBackup(c));
    expect(hashCodiceBackup(c)).not.toContain(c.replace('-', ''));
  });
});

describe('cifratura AES-256-GCM', () => {
  const chiave = randomBytes(32);

  it('decifra solo con la stessa chiave e lo stesso utente', () => {
    const dati = randomBytes(20);
    const cifrato = cifra(chiave, dati, 'utente-a');
    expect(cifrato).not.toContain(dati.toString('base64url'));
    expect(decifra(chiave, cifrato, 'utente-a').equals(dati)).toBe(true);
    expect(() => decifra(chiave, cifrato, 'utente-b')).toThrow();
    expect(() => decifra(randomBytes(32), cifrato, 'utente-a')).toThrow();
    // Due cifrature dello stesso dato sono diverse (IV casuale).
    expect(cifra(chiave, dati, 'utente-a')).not.toBe(cifrato);
  });

  it('rifiuta un testo manomesso', () => {
    const cifrato = cifra(chiave, Buffer.from('segreto'), 'u');
    const parti = cifrato.split('.');
    const testo = Buffer.from(parti[3] ?? '', 'base64url');
    testo[0] = (testo[0] ?? 0) ^ 1;
    parti[3] = testo.toString('base64url');
    expect(() => decifra(chiave, parti.join('.'), 'u')).toThrow();
    expect(() => decifra(chiave, 'v2.a.b.c', 'u')).toThrow();
  });
});
