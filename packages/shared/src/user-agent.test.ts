/** Dispositivo dallo user agent (F-124). */
import { describe, expect, it } from 'vitest';
import { descriviUserAgent } from './user-agent.js';

describe('descriviUserAgent', () => {
  it('browser e sistema comuni', () => {
    expect(
      descriviUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36',
      ),
    ).toBe('Chrome su Android');
    expect(
      descriviUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Safari su iPhone');
    expect(
      descriviUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36 Edg/129.0',
      ),
    ).toBe('Edge su Windows');
    expect(
      descriviUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0'),
    ).toBe('Firefox su Linux');
    expect(descriviUserAgent('curl/8.0')).toBeNull();
    expect(descriviUserAgent(null)).toBeNull();
  });
});
