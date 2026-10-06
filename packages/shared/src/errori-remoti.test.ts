/** Invio degli errori a Sentry/GlitchTip (F-015): DSN, evento senza dati personali, no-op. */
import { describe, expect, it, vi } from 'vitest';
import {
  creaTracciatoErrori,
  eventoErrore,
  leggiDsn,
  mascheraDatiPersonali,
} from './errori-remoti.js';

describe('errori remoti', () => {
  it('legge il DSN di Sentry e di GlitchTip (anche con un percorso)', () => {
    expect(leggiDsn('https://abc123@o1.ingest.de.sentry.io/42')).toEqual({
      url: 'https://o1.ingest.de.sentry.io/api/42/store/',
      chiave: 'abc123',
    });
    expect(leggiDsn('https://k@glitchtip.esempio.it/sub/7')?.url).toBe(
      'https://glitchtip.esempio.it/sub/api/7/store/',
    );
    expect(leggiDsn('non un url')).toBeNull();
    expect(leggiDsn('https://host/42')).toBeNull();
    expect(leggiDsn('https://k@host/progetto')).toBeNull();
  });

  it('evento con soli identificativi; email mascherate nel messaggio', () => {
    const e = new Error('duplicate key (email)=(mario.rossi@esempio.it) already exists');
    const ev = eventoErrore(
      e,
      { componente: 'api', requestId: 'r1', tenantId: 't1', userId: 'u1' },
      { ambiente: 'test' },
    );
    expect(ev.exception.values[0]?.value).toBe('duplicate key (email)=([email]) already exists');
    expect(ev.tags).toEqual({ componente: 'api', request_id: 'r1', tenant_id: 't1' });
    expect(ev.user).toEqual({ id: 'u1' });
    expect(JSON.stringify(ev)).not.toContain('mario.rossi');
    expect(mascheraDatiPersonali('a@b.it e c.d@e.com')).toBe('[email] e [email]');
  });

  it('senza DSN non invia nulla; con DSN invia e non fallisce mai', async () => {
    const f = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('rete'));
    await creaTracciatoErrori({ ambiente: 'test', fetch: f }).cattura(new Error('x'), {
      componente: 'api',
    });
    expect(f).not.toHaveBeenCalled();
    const t = creaTracciatoErrori({ dsn: 'https://k@h.it/1', ambiente: 'test', fetch: f });
    await expect(t.cattura(new Error('x'), { componente: 'worker' })).resolves.toBeUndefined();
    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0] ?? [];
    expect(url).toBe('https://h.it/api/1/store/');
    expect(String((init?.headers as Record<string, string>)['x-sentry-auth'])).toContain(
      'sentry_key=k',
    );
  });
});
