import { describe, expect, it } from 'vitest';
import {
  CONFIG_PIANI,
  FUNZIONI,
  funzioniEffettive,
  haFunzione,
  PIANI,
  pianoDi,
  schemaFeatureFlags,
} from './piani.js';

describe('piani e feature flag (F-013)', () => {
  it('ogni piano include quelle del piano inferiore', () => {
    for (const f of CONFIG_PIANI.base.funzioni) expect(CONFIG_PIANI.pro.funzioni).toContain(f);
    for (const f of CONFIG_PIANI.pro.funzioni)
      expect(CONFIG_PIANI.enterprise.funzioni).toContain(f);
    expect(PIANI).toEqual(['base', 'pro', 'enterprise']);
  });

  it('le eccezioni del tenant accendono e spengono singole funzioni', () => {
    expect(funzioniEffettive('base', {})).toEqual([]);
    expect(funzioniEffettive('base', { sso: true })).toEqual(['sso']);
    const pro = funzioniEffettive('pro', { notifiche_push: false });
    expect(pro).not.toContain('notifiche_push');
    expect(pro).toContain('offline_completo');
    expect(funzioniEffettive('enterprise', {})).toHaveLength(FUNZIONI.length);
  });

  it('flag non validi ignorati; piano sconosciuto = base', () => {
    expect(schemaFeatureFlags.parse({ sso: true, inventata: true, audit_interni: 'si' })).toEqual({
      sso: true,
    });
    expect(schemaFeatureFlags.parse(null)).toEqual({});
    expect(schemaFeatureFlags.parse([1, 2])).toEqual({});
    expect(pianoDi('pro')).toBe('pro');
    expect(pianoDi('platino')).toBe('base');
    expect(pianoDi(null)).toBe('base');
  });

  it('haFunzione sul contesto', () => {
    expect(haFunzione({ funzioni: ['sso'] }, 'sso')).toBe(true);
    expect(haFunzione({ funzioni: [] }, 'sso')).toBe(false);
  });
});
