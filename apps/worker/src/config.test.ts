import { describe, expect, it } from 'vitest';
import { leggiConfigWorker } from './config.js';

describe('leggiConfigWorker', () => {
  it('usa 30 giorni (ESEMPIO) se la variabile manca', () => {
    expect(leggiConfigWorker({})).toEqual({ puliziaAuthGiorni: 30 });
  });

  it('legge una soglia personalizzata', () => {
    expect(leggiConfigWorker({ PULIZIA_AUTH_GIORNI: '90' })).toEqual({ puliziaAuthGiorni: 90 });
  });

  it.each(['0', '-5', '1.5', 'trenta'])('rifiuta PULIZIA_AUTH_GIORNI=%s', (valore) => {
    expect(() => leggiConfigWorker({ PULIZIA_AUTH_GIORNI: valore })).toThrow(/PULIZIA_AUTH_GIORNI/);
  });

  it('legge la cartella delle ancore di audit, se indicata', () => {
    expect(leggiConfigWorker({ ANCORAGGIO_AUDIT_DIR: '/srv/ancore' })).toEqual({
      puliziaAuthGiorni: 30,
      ancoraggioCartella: '/srv/ancore',
    });
    expect(() => leggiConfigWorker({ ANCORAGGIO_AUDIT_DIR: '  ' })).toThrow(/ANCORAGGIO_AUDIT_DIR/);
  });
});
