/** F-124: dispositivo leggibile da uno user agent ("Chrome su Android"); `null` se ignoto. */
import { z } from 'zod';

const BROWSER: readonly [RegExp, string][] = [
  [/Edg\//, 'Edge'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/OPR\/|Opera/, 'Opera'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SISTEMA: readonly [RegExp, string][] = [
  [/Android/, 'Android'],
  [/iPhone|iPod/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'Mac'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

export function descriviUserAgent(ua: string | null | undefined): string | null {
  if (!ua) return null;
  const browser = BROWSER.find(([r]) => r.test(ua))?.[1];
  const sistema = SISTEMA.find(([r]) => r.test(ua))?.[1];
  if (browser && sistema) return `${browser} su ${sistema}`;
  return browser ?? sistema ?? null;
}

export const schemaMieiAccessi = z.object({
  accessi: z.array(
    z.object({
      il: z.iso.datetime({ offset: true }),
      azione: z.string(),
      ip: z.string().nullable(),
      dispositivo: z.string().nullable(),
    }),
  ),
});
export type MieiAccessi = z.infer<typeof schemaMieiAccessi>;
