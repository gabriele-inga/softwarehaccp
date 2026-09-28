import { describe, expect, it } from 'vitest';
import { formattaData } from './index.js';

describe('formattaData', () => {
  it('usa il formato italiano gg/mm/aaaa', () => {
    expect(formattaData(new Date('2026-03-15T10:00:00Z'))).toBe('15/03/2026');
  });

  it('applica il fuso Europe/Rome (23:30 UTC del 31/12 è già il 1° gennaio)', () => {
    expect(formattaData(new Date('2026-12-31T23:30:00Z'))).toBe('01/01/2027');
  });
});
