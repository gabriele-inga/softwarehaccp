import { describe, expect, it } from 'vitest';
import { FileExcel, leggiFileCsv } from './ImportaEsporta.js';

describe('leggiFileCsv (F-405)', () => {
  it('legge UTF-8 e, se non lo è, Windows-1252 (CSV di Excel in italiano)', async () => {
    await expect(leggiFileCsv(new Blob(['Nome\nCaffè'], { type: 'text/csv' }))).resolves.toBe(
      'Nome\nCaffè',
    );
    // «Caffè;Pâté» in Windows-1252: è = 0xE8, â = 0xE2, é = 0xE9.
    const cp1252 = new Uint8Array([0x43, 0x61, 0x66, 0x66, 0xe8, 0x3b, 0x50, 0xe2, 0x74, 0xe9]);
    await expect(leggiFileCsv(new Blob([cp1252]))).resolves.toBe('Caffè;Pâté');
  });

  it('rifiuta un file Excel rinominato .csv (.xlsx e .xls)', async () => {
    const xlsx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const xls = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]);
    await expect(leggiFileCsv(new Blob([xlsx]))).rejects.toBeInstanceOf(FileExcel);
    await expect(leggiFileCsv(new Blob([xls]))).rejects.toBeInstanceOf(FileExcel);
  });

  it('un file vuoto o cortissimo non è scambiato per Excel', async () => {
    await expect(leggiFileCsv(new Blob([]))).resolves.toBe('');
    await expect(leggiFileCsv(new Blob(['PK']))).resolves.toBe('PK');
  });
});
